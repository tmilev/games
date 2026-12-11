#pragma once

#include "websocket/websocket.h"
#include "websocket_handler.h"

#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>
#include <vector>

// Wraps an upgraded ClientConnection with its WebSocket session state and send mutex.
struct WebSocketPeer {
  explicit WebSocketPeer(std::unique_ptr<ClientConnection> connection);
  ~WebSocketPeer();

  bool sendText(const std::string& payload);
  bool sendControlFrame(const std::string& payload, int opcode);
  bool isHost() const { return this->playerId == 0; }

  std::unique_ptr<ClientConnection> connection;
  std::mutex sendMutex;
  bool closed = false;
  std::string sessionId;
  int playerId = -1;
};

// Thread-safe relay for host-authoritative multiplayer sessions.
// A single SessionManager instance is shared by all "/ws/multiplayer" connections.
// SessionManager owns each upgraded ClientConnection (via WebSocketPeer) and runs its
// receive loop on the caller's thread.
// The host (playerId 0) runs all game logic; guests (playerId >= 1) send inputs to the host,
// and the host broadcasts authoritative state to all guests.
class SessionManager : public WebSocketHandler {
 public:
  void runConnection(std::unique_ptr<ClientConnection> connection, const Url& url) override;

  int joinSession(const std::string& sessionId, bool requestedToBeHost, const std::shared_ptr<WebSocketPeer>& peer);
  void leaveSession(const WebSocketPeer& peer);
  void relayFromHost(const std::string& sessionId, const std::string& payload);
  void relayFromGuest(const std::string& sessionId, int playerId, const std::string& payload);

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
    std::shared_ptr<WebSocketPeer>& hostToNotifyOut
  );
  void removePeerLockGuarded(
    const WebSocketPeer& peer,
    std::shared_ptr<WebSocketPeer>& hostToNotifyOut,
    std::vector<std::shared_ptr<WebSocketPeer>>& guestsToNotifyOut
  );
  std::vector<std::shared_ptr<WebSocketPeer>> getGuestsLockGuarded(const std::string& sessionId);
  std::shared_ptr<WebSocketPeer> getHostLockGuarded(const std::string& sessionId);

  std::mutex mutex_;
  std::unordered_map<std::string, Session> sessions_;
};
