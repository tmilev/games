#pragma once

#include "configuration.h"
#include "database/database.h"

#include <atomic>
#include <cstdint>
#include <openssl/ssl.h>
#include <poll.h>
#include <string>
#include <vector>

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

  // Signals the accept loop to exit and closes the listening sockets.
  void stop();

  uint16_t httpPort() const { return this->boundHttpPort_; }
  uint16_t httpsPort() const { return this->boundHttpsPort_; }
  bool isRunning() const { return this->running_.load(); }

private:
  ServerConfiguration configuration_;
  database::Database database_;
  std::string canonicalRoot_;
  int httpListenFileDescriptor_ = -1;
  int httpsListenFileDescriptor_ = -1;
  uint16_t boundHttpPort_ = 0;
  uint16_t boundHttpsPort_ = 0;
  std::atomic<bool> running_{false};
  SSL_CTX* sslContext_ = nullptr;
  std::vector<struct pollfd> pollDescriptors_;

  bool resolveRootDirectory();
  void initializeDatabase();
  bool initializeSslContext();
  bool bindAndListen(uint16_t requestedPort, int& listenFileDescriptorOut, uint16_t& boundPortOut);
  bool acceptNextConnection();
  void acceptFromDescriptor(int listenFileDescriptor, SSL_CTX* sslContext);
  void handleClient(int clientFd, const std::string& clientAddr, SSL_CTX* sslContext);
};
