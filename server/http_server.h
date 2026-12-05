#pragma once

#include "configuration.h"

#include <atomic>
#include <cstdint>
#include <string>

class HttpServer {
public:
  explicit HttpServer(const ServerConfiguration& configuration);
  ~HttpServer();

  HttpServer(const HttpServer&) = delete;
  HttpServer& operator=(const HttpServer&) = delete;

  // Binds and listens; returns false on socket/bind/listen error.
  bool start();

  // Runs the accept loop until stop() is called.
  void run();

  // Signals the accept loop to exit and closes the listening socket.
  void stop();

  uint16_t port() const { return boundPort_; }
  bool isRunning() const { return running_.load(); }

private:
  ServerConfiguration configuration_;
  std::string canonicalRoot_;
  int listenFileDescriptor_ = -1;
  uint16_t boundPort_ = 0;
  std::atomic<bool> running_{false};

  bool acceptNextConnection();
  void handleClient(int clientFd, const std::string& clientAddr);
};
