#include "session_manager.h"
#include "client_connection.h"
#include <iostream>
#include "websocket/websocket.h"

#include <vector>

WebSocketPeer::WebSocketPeer(std::unique_ptr<ClientConnection> connection)
    : connection(std::move(connection)) {}

WebSocketPeer::~WebSocketPeer() {
  this->stopWriter();
}

void WebSocketPeer::startWriter() {
  this->writerThread = std::thread(&WebSocketPeer::writerLoop, this);
}

void WebSocketPeer::stopWriter() {
  {
    std::lock_guard<std::mutex> lock(this->sendMutex);
    this->sendQueueClosed = true;
  }
  this->sendCondition.notify_all();
  if (this->writerThread.joinable()) {
    this->writerThread.join();
  }
}

bool WebSocketPeer::dequeueNextFrameToSend(std::vector<uint8_t>& frameOut) {
  std::unique_lock<std::mutex> lock(this->sendMutex);
  this->sendCondition.wait(lock, [this]() {
    return !this->sendQueue.empty() || this->sendQueueClosed;
  });
  if (this->sendQueue.empty()) {
    return false;
  }
  frameOut = std::move(this->sendQueue.front());
  this->sendQueue.pop();
  return true;
}

bool WebSocketPeer::sendNextQueuedFrame() {
  std::vector<uint8_t> frame;
  if (!this->dequeueNextFrameToSend(frame)) {
    return false;
  }
  if (!this->connection->sendAllBytesFromVector(frame)) {
    std::lock_guard<std::mutex> lock(this->sendMutex);
    this->sendQueueClosed = true;
    return false;
  }
  return true;
}

void WebSocketPeer::writerLoop() {
  while (this->sendNextQueuedFrame()) {
  }
}

bool WebSocketPeer::enqueueFrameLockGuarded(std::vector<uint8_t> frame, bool closeAfter) {
  std::lock_guard<std::mutex> lock(this->sendMutex);
  if (this->sendQueueClosed) {
    return false;
  }
  this->sendQueue.push(std::move(frame));
  if (closeAfter) {
    this->sendQueueClosed = true;
  }
  return true;
}

bool WebSocketPeer::enqueueFrameAndNotify(std::vector<uint8_t> frame, bool closeAfter) {
  if (!this->enqueueFrameLockGuarded(std::move(frame), closeAfter)) {
    return false;
  }
  this->sendCondition.notify_one();
  return true;
}

bool WebSocketPeer::sendText(const std::string& payload) {
  std::vector<uint8_t> frame = websocket::encodeFrame(payload, websocket::Opcode::Text, false);
  return this->enqueueFrameAndNotify(std::move(frame), /*closeAfter=*/false);
}

bool WebSocketPeer::sendControlFrame(const std::string& payload, int opcode) {
  auto wsOpcode = static_cast<websocket::Opcode>(opcode);
  std::vector<uint8_t> frame = websocket::encodeFrame(payload, wsOpcode, false);
  return this->enqueueFrameAndNotify(std::move(frame), wsOpcode == websocket::Opcode::Close);
}

SessionManager::SessionManager(size_t maxSessions, size_t maxGuestsPerSession)
    : maxSessions_(maxSessions), maxGuestsPerSession_(maxGuestsPerSession) {}

void SessionManager::runConnection(
  std::unique_ptr<ClientConnection> connection,
  const Url& url,
  const std::string& authenticatedEmail
) {
  auto peer = std::make_shared<WebSocketPeer>(std::move(connection));
  peer->email = authenticatedEmail;
  peer->startWriter();

  std::string sessionId = url.queryParameter("session");
  std::string role = url.queryParameter("role");

  if (sessionId.empty()) {
    peer->sendText("{\"type\":\"error\",\"message\":\"Missing session parameter\"}");
    peer->sendControlFrame("", static_cast<int>(websocket::Opcode::Close));
    return;
  }

  bool requestedToBeHost = (role == "host");
  std::string errorMessage;
  int connectionId = this->joinSession(sessionId, requestedToBeHost, peer, errorMessage);
  if (connectionId < 0) {
    peer->sendText("{\"type\":\"error\",\"message\":\"" + errorMessage + "\"}");
    peer->sendControlFrame("", static_cast<int>(websocket::Opcode::Close));
    return;
  }

  peer->sessionId = sessionId;
  peer->connectionId = connectionId;
  peer->sendText("{\"type\":\"welcome\",\"connectionId\":" + std::to_string(connectionId) +
                 ",\"isHost\":" + std::string(requestedToBeHost ? "true" : "false") + "}");

  std::unique_ptr<websocket::FrameReader> reader = peer->connection->createFrameReader();
  while (peer->connection->isServerRunning() && this->processNextFrame(*peer, *reader)) {
  }

  this->leaveSession(*peer);
  peer->stopWriter();
}

bool SessionManager::processNextFrame(WebSocketPeer& peer, websocket::FrameReader& reader) {
  websocket::Frame frame = websocket::readFrame(reader);
  if (!frame.ok) {
    return false;
  }
  if (frame.opcode == websocket::Opcode::Close) {
    peer.sendControlFrame("", static_cast<int>(websocket::Opcode::Close));
    return false;
  }
  if (frame.opcode == websocket::Opcode::Ping) {
    return peer.sendControlFrame(frame.payload, static_cast<int>(websocket::Opcode::Pong));
  }
  if (frame.opcode == websocket::Opcode::Text) {
    size_t pingPos = frame.payload.find("\"type\":\"ping\"");
    if (pingPos != std::string::npos) {
      std::string pongPayload = frame.payload;
      pongPayload.replace(pingPos, 13, "\"type\":\"pong\"");
      peer.sendText(pongPayload);
      return true;
    }
  }
  if (frame.opcode == websocket::Opcode::Text || frame.opcode == websocket::Opcode::Binary) {
    if (!frame.finalFragment) {
      peer.fragmentedOpcode = frame.opcode;
      peer.fragmentedPayload = std::move(frame.payload);
      return true;
    }
    if (peer.isHost()) {
      this->relayFromHost(peer.sessionId, frame.payload);
    } else {
      this->relayFromGuest(peer.sessionId, peer.connectionId, peer.email, frame.payload);
    }
    return true;
  }
  if (frame.opcode == websocket::Opcode::Continuation) {
    peer.fragmentedPayload.append(frame.payload);
    if (!frame.finalFragment) {
      return true;
    }
    std::string fullPayload = std::move(peer.fragmentedPayload);
    peer.fragmentedPayload.clear();
    if (peer.isHost()) {
      this->relayFromHost(peer.sessionId, fullPayload);
    } else {
      this->relayFromGuest(peer.sessionId, peer.connectionId, peer.email, fullPayload);
    }
    return true;
  }
  return true;
}

int SessionManager::insertPeerLockGuarded(
  const std::string& sessionId,
  bool requestedToBeHost,
  const std::shared_ptr<WebSocketPeer>& peer,
  std::shared_ptr<WebSocketPeer>& hostToNotifyOut,
  std::string& errorMessageOut
) {
  std::lock_guard<std::mutex> lock(this->mutex_);
  auto it = this->sessions_.find(sessionId);
  if (requestedToBeHost) {
    if (it != this->sessions_.end()) {
      // Reject so another client cannot hijack an existing host's session.
      errorMessageOut = "Session already has an active host";
      return -1;
    }
    if (this->sessions_.size() >= this->maxSessions_) {
      errorMessageOut = "Maximum number of active sessions reached";
      return -1;
    }
    Session& session = this->sessions_[sessionId];
    session.host = peer;
    return 0;
  }

  if (it == this->sessions_.end() || !it->second.host) {
    // Reject guest if the session does not exist or has no active host.
    errorMessageOut = "Session not found";
    return -1;
  }
  if (it->second.guests.size() >= this->maxGuestsPerSession_) {
    errorMessageOut = "Session is full";
    return -1;
  }
  int assignedId = it->second.nextGuestId++;
  it->second.guests[assignedId] = peer;
  hostToNotifyOut = it->second.host;
  return assignedId;
}

int SessionManager::joinSession(
  const std::string& sessionId,
  bool requestedToBeHost,
  const std::shared_ptr<WebSocketPeer>& peer,
  std::string& errorMessageOut
) {
  if (sessionId.empty() || !peer) {
    errorMessageOut = "Invalid session or peer";
    return -1;
  }

  std::shared_ptr<WebSocketPeer> hostToNotify;
  int assignedId = this->insertPeerLockGuarded(
    sessionId,
    requestedToBeHost,
    peer,
    hostToNotify,
    errorMessageOut
  );
  if (assignedId < 0) {
    return -1;
  }

  if (hostToNotify) {
    std::string emailField = peer->email.empty() ? "" : ",\"email\":\"" + peer->email + "\"";
    hostToNotify->sendText(
      "{\"type\":\"guest_connected\",\"connectionId\":" + std::to_string(assignedId) + emailField + "}"
    );
  }
  return assignedId;
}

void SessionManager::removePeerLockGuarded(
  const WebSocketPeer& peer,
  std::shared_ptr<WebSocketPeer>& hostToNotifyOut,
  std::vector<std::shared_ptr<WebSocketPeer>>& guestsToNotifyOut
) {
  std::lock_guard<std::mutex> lock(this->mutex_);
  auto it = this->sessions_.find(peer.sessionId);
  if (it == this->sessions_.end()) {
    return;
  }

  if (peer.isHost()) {
    for (const auto& entry : it->second.guests) {
      guestsToNotifyOut.push_back(entry.second);
    }
    this->sessions_.erase(it);
  } else {
    it->second.guests.erase(peer.connectionId);
    hostToNotifyOut = it->second.host;
  }
}

void SessionManager::leaveSession(const WebSocketPeer& peer) {
  if (peer.sessionId.empty() || peer.connectionId < 0) {
    return;
  }

  std::shared_ptr<WebSocketPeer> hostToNotify;
  std::vector<std::shared_ptr<WebSocketPeer>> guestsToNotify;
  this->removePeerLockGuarded(peer, hostToNotify, guestsToNotify);

  for (const auto& guest : guestsToNotify) {
    guest->sendText("{\"type\":\"host_left\"}");
  }
  if (hostToNotify) {
    std::string emailField = peer.email.empty() ? "" : ",\"email\":\"" + peer.email + "\"";
    hostToNotify->sendText(
      "{\"type\":\"guest_disconnected\",\"connectionId\":" + std::to_string(peer.connectionId) + emailField + "}"
    );
  }
}

std::vector<std::shared_ptr<WebSocketPeer>> SessionManager::getGuestsLockGuarded(
  const std::string& sessionId
) {
  std::vector<std::shared_ptr<WebSocketPeer>> targets;
  std::lock_guard<std::mutex> lock(this->mutex_);
  auto it = this->sessions_.find(sessionId);
  if (it == this->sessions_.end()) {
    return targets;
  }
  targets.reserve(it->second.guests.size());
  for (const auto& entry : it->second.guests) {
    targets.push_back(entry.second);
  }
  return targets;
}

std::shared_ptr<WebSocketPeer> SessionManager::getHostLockGuarded(const std::string& sessionId) {
  std::lock_guard<std::mutex> lock(this->mutex_);
  auto it = this->sessions_.find(sessionId);
  if (it == this->sessions_.end()) {
    return nullptr;
  }
  return it->second.host;
}

void SessionManager::relayFromHost(const std::string& sessionId, const std::string& payload) {
  std::vector<std::shared_ptr<WebSocketPeer>> targets = this->getGuestsLockGuarded(sessionId);
  // sendText() only enqueues the frame and wakes each guest's dedicated writer thread,
  // so this loop is non-blocking and all guests perform socket I/O in parallel.
  for (const auto& guest : targets) {
    if (!guest->sendText(payload)) {
      std::cerr << "[WS sendText failed] connectionId=" << guest->connectionId << " bytes=" << payload.size() << std::endl;
    }
  }
}

void SessionManager::relayFromGuest(
  const std::string& sessionId,
  int connectionId,
  const std::string& email,
  const std::string& payload
) {
  std::shared_ptr<WebSocketPeer> host = this->getHostLockGuarded(sessionId);
  if (host) {
    std::string emailField = email.empty() ? "" : ",\"email\":\"" + email + "\"";
    host->sendText("{\"type\":\"guest_message\",\"connectionId\":" + std::to_string(connectionId) +
                   emailField + ",\"payload\":" + payload + "}");
  }
}
