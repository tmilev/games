#pragma once

#include "url.h"

#include <memory>
#include <string>

class ClientConnection;

// Plugin interface for WebSocket endpoints registered on HttpServer
// (e.g., "/ws/multiplayer").
class WebSocketHandler {
 public:
  virtual ~WebSocketHandler() = default;

  // Takes ownership of an upgraded ClientConnection and runs its WebSocket
  // message loop on the caller's thread until the connection closes.
  virtual void runConnection(
    std::unique_ptr<ClientConnection> connection,
    const Url& url,
    const std::string& authenticatedEmail = ""
  ) = 0;
};
