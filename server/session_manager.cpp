#include "session_manager.h"
#include "client_connection.h"
#include "websocket/websocket.h"

#include <vector>

WebSocketPeer::WebSocketPeer(std::unique_ptr<ClientConnection> connection)
    : connection(std::move(connection)) {}

WebSocketPeer::~WebSocketPeer() = default;

bool WebSocketPeer::sendText(const std::string& payload) {
  std::vector<uint8_t> frame = websocket::encodeFrame(payload, websocket::Opcode::Text, false);
  std::lock_guard<std::mutex> lock(this->sendMutex);
  if (this->closed) {
    // Peer already sent/received Close.
    // We are about to leaveSession on that peer. 
    // However, our sendText has raced with the leaveSession and 
    // we are right in between the peer closing and the leaveSession cleaning up the peer.
    // Skip sending in the brief time 
    // window when leaveSession() hasn't cleaned up the peer yet.
    return false;
  }
  return this->connection->sendAllBytes(reinterpret_cast<const char*>(frame.data()), frame.size());
}

bool WebSocketPeer::sendControlFrame(const std::string& payload, int opcode) {
  auto wsOpcode = static_cast<websocket::Opcode>(opcode);
  std::vector<uint8_t> frame = websocket::encodeFrame(payload, wsOpcode, false);
  std::lock_guard<std::mutex> lock(this->sendMutex);
  if (this->closed) {
    // Peer already sent/received Close. 
    // Skip sending in the brief time 
    // window when leaveSession() hasn't cleaned up the peer yet.
    return false;
  }
  bool sent = this->connection->sendAllBytes(reinterpret_cast<const char*>(frame.data()), frame.size());
  if (wsOpcode == websocket::Opcode::Close) {
    this->closed = true;
  }
  return sent;
}

void SessionManager::runConnection(std::unique_ptr<ClientConnection> connection, const Url& url) {
  auto peer = std::make_shared<WebSocketPeer>(std::move(connection));
  std::string sessionId = url.queryParameter("session");
  std::string role = url.queryParameter("role");

  if (sessionId.empty()) {
    peer->sendText("{\"type\":\"error\",\"message\":\"Missing session parameter\"}");
    peer->sendControlFrame("", static_cast<int>(websocket::Opcode::Close));
    return;
  }

  bool requestedToBeHost = (role == "host");
  int playerId = this->joinSession(sessionId, requestedToBeHost, peer);
  if (playerId < 0) {
    peer->sendText("{\"type\":\"error\",\"message\":\"Session not found or host already exists\"}");
    peer->sendControlFrame("", static_cast<int>(websocket::Opcode::Close));
    return;
  }

  peer->sessionId = sessionId;
  peer->playerId = playerId;
  peer->sendText("{\"type\":\"welcome\",\"playerId\":" + std::to_string(playerId) +
                 ",\"isHost\":" + std::string(requestedToBeHost ? "true" : "false") + "}");

  std::unique_ptr<websocket::FrameReader> reader = peer->connection->createFrameReader();
  while (peer->connection->isServerRunning() && this->processNextFrame(*peer, *reader)) {
  }

  this->leaveSession(*peer);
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
  if (frame.opcode == websocket::Opcode::Text || frame.opcode == websocket::Opcode::Binary) {
    if (peer.isHost()) {
      this->relayFromHost(peer.sessionId, frame.payload);
    } else {
      this->relayFromGuest(peer.sessionId, peer.playerId, frame.payload);
    }
    return true;
  }
  return true;
}

int SessionManager::insertPeerLockGuarded(
  const std::string& sessionId,
  bool requestedToBeHost,
  const std::shared_ptr<WebSocketPeer>& peer,
  std::shared_ptr<WebSocketPeer>& hostToNotifyOut
) {
  std::lock_guard<std::mutex> lock(this->mutex_);
  auto it = this->sessions_.find(sessionId);
  if (requestedToBeHost) {
    if (it != this->sessions_.end()) {
      // Reject so another client cannot hijack an existing host's session.
      return -1;
    }
    Session& session = this->sessions_[sessionId];
    session.host = peer;
    return 0;
  }

  if (it == this->sessions_.end() || !it->second.host) {
    // Reject guest if the session does not exist or has no active host.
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
  const std::shared_ptr<WebSocketPeer>& peer
) {
  if (sessionId.empty() || !peer) {
    return -1;
  }

  std::shared_ptr<WebSocketPeer> hostToNotify;
  int assignedId = this->insertPeerLockGuarded(sessionId, requestedToBeHost, peer, hostToNotify);
  if (assignedId < 0) {
    return -1;
  }

  if (hostToNotify) {
    hostToNotify->sendText("{\"type\":\"player_joined\",\"playerId\":" + std::to_string(assignedId) + "}");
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
    it->second.guests.erase(peer.playerId);
    hostToNotifyOut = it->second.host;
  }
}

void SessionManager::leaveSession(const WebSocketPeer& peer) {
  if (peer.sessionId.empty() || peer.playerId < 0) {
    return;
  }

  std::shared_ptr<WebSocketPeer> hostToNotify;
  std::vector<std::shared_ptr<WebSocketPeer>> guestsToNotify;
  this->removePeerLockGuarded(peer, hostToNotify, guestsToNotify);

  for (const auto& guest : guestsToNotify) {
    guest->sendText("{\"type\":\"host_left\"}");
  }
  if (hostToNotify) {
    hostToNotify->sendText("{\"type\":\"player_left\",\"playerId\":" + std::to_string(peer.playerId) + "}");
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
  for (const auto& guest : targets) {
    guest->sendText(payload);
  }
}

void SessionManager::relayFromGuest(
  const std::string& sessionId,
  int playerId,
  const std::string& payload
) {
  std::shared_ptr<WebSocketPeer> host = this->getHostLockGuarded(sessionId);
  if (host) {
    host->sendText("{\"type\":\"guest_message\",\"playerId\":" + std::to_string(playerId) +
                   ",\"payload\":" + payload + "}");
  }
}
