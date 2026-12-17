#pragma once

#include "websocket/websocket.h"
#include "websocket_handler.h"

#include <condition_variable>
#include <memory>
#include <mutex>
#include <queue>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

// Wraps an upgraded ClientConnection with its WebSocket session state and async send queue.
// Concurrency model: each peer has a reader thread (running SessionManager::runConnection) and
// a dedicated writer thread (writerLoop). Other threads never write to the socket directly;
// they push frames onto sendQueue under sendMutex and wake the writer thread, so broadcasts
// are non-blocking and all peers send in parallel.
struct WebSocketPeer {
  explicit WebSocketPeer(std::unique_ptr<ClientConnection> connection);
  ~WebSocketPeer();

  bool sendText(const std::string& payload);
  bool sendControlFrame(const std::string& payload, int opcode);
  bool isHost() const { return this->connectionId == 0; }
  void startWriter();
  void stopWriter();

  std::unique_ptr<ClientConnection> connection;
  std::mutex sendMutex;
  std::condition_variable sendCondition;
  std::queue<std::vector<uint8_t>> sendQueue;
  std::thread writerThread;
  bool sendQueueClosed = false;
  std::string sessionId;
  int connectionId = -1;
  std::string email;
  std::string fragmentedPayload;
  websocket::Opcode fragmentedOpcode = websocket::Opcode::Text;

 private:
  bool enqueueFrameLockGuarded(std::vector<uint8_t> frame, bool closeAfter);
  bool enqueueFrameAndNotify(std::vector<uint8_t> frame, bool closeAfter);
  bool dequeueNextFrameToSend(std::vector<uint8_t>& frameOut);
  bool sendNextQueuedFrame();
  void writerLoop();
};

// Thread-safe relay for host-authoritative multiplayer sessions.
// A single SessionManager instance is shared by all "/ws/multiplayer" connections.
// SessionManager owns each upgraded ClientConnection (via WebSocketPeer) and runs its
// receive loop on the caller's thread.
// The host (connectionId 0) runs all game logic; guests (connectionId >= 1) send inputs to the host,
// and the host broadcasts authoritative state to all guests.
class SessionManager : public WebSocketHandler {
 public:
  explicit SessionManager(size_t maxSessions = 64, size_t maxGuestsPerSession = 16);

  void runConnection(
    std::unique_ptr<ClientConnection> connection,
    const Url& url,
    const std::string& authenticatedEmail = ""
  ) override;

  int joinSession(
    const std::string& sessionId,
    bool requestedToBeHost,
    const std::shared_ptr<WebSocketPeer>& peer,
    std::string& errorMessageOut
  );
  void leaveSession(const WebSocketPeer& peer);
  void relayFromHost(const std::string& sessionId, const std::string& payload);
  void relayFromGuest(
    const std::string& sessionId,
    int connectionId,
    const std::string& email,
    const std::string& payload
  );

 private:
  struct Session {
    std::shared_ptr<WebSocketPeer> host;
    std::unordered_map<int, std::shared_ptr<WebSocketPeer>> guests;
    int nextGuestId = 1;
  };

  bool processNextFrame(WebSocketPeer& peer, websocket::FrameReader& reader);
  int insertPeerLockGuarded(
    const std::string& sessionId,
    bool requestedToBeHost,
    const std::shared_ptr<WebSocketPeer>& peer,
    std::shared_ptr<WebSocketPeer>& hostToNotifyOut,
    std::string& errorMessageOut
  );
  void removePeerLockGuarded(
    const WebSocketPeer& peer,
    std::shared_ptr<WebSocketPeer>& hostToNotifyOut,
    std::vector<std::shared_ptr<WebSocketPeer>>& guestsToNotifyOut
  );
  std::vector<std::shared_ptr<WebSocketPeer>> getGuestsLockGuarded(const std::string& sessionId);
  std::shared_ptr<WebSocketPeer> getHostLockGuarded(const std::string& sessionId);

  size_t maxSessions_;
  size_t maxGuestsPerSession_;
  std::mutex mutex_;
  std::unordered_map<std::string, Session> sessions_;
};
