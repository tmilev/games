#pragma once

#include "acme_challenges.h"
#include "thread_pool.h"
#include "websocket_handler.h"
#include "api_handler.h"
#include "time_utilities.h"
#include <thread>
#include "configuration.h"
#include "database/database.h"

#include <atomic>
#include <cstdint>
#include <memory>
#include <openssl/ssl.h>
#include <poll.h>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

class HttpServer {
public:
  explicit HttpServer(const ServerConfiguration& configuration);
  ~HttpServer();

  HttpServer(const HttpServer&) = delete;
  HttpServer& operator=(const HttpServer&) = delete;

  // Registers a plugin API handler keyed by decoded request path (e.g., "/api/artworks").
  void registerApiHandler(const std::string& path, std::unique_ptr<ApiHandler> handler);
  void registerWebSocketHandler(const std::string& path, std::unique_ptr<WebSocketHandler> handler);

  // Binds and listens; returns false on socket/bind/listen error.
  bool start();

  // Runs the accept loop until stop() is called.
  void run();

  // Signals the accept loop to exit and closes the listening sockets.
  void requestStop();
  void stop();

  uint16_t httpPort() const { return this->boundHttpPort_; }
  uint16_t httpsPort() const { return this->boundHttpsPort_; }
  bool isRunning() const { return this->running_.load(); }

  void setAcmeChallenge(const std::string& token, const std::string& keyAuthorization);
  void clearAcmeChallenge(const std::string& token);
  std::string getAcmeChallenge(const std::string& token) const;

private:
  ServerConfiguration configuration_;
  database::Database database_;
  std::unordered_map<std::string, std::unique_ptr<ApiHandler>> apiHandlers_;
  std::string canonicalRoot_;
  int httpListenFileDescriptor_ = -1;
  int httpsListenFileDescriptor_ = -1;
  uint16_t boundHttpPort_ = 0;
  uint16_t boundHttpsPort_ = 0;
  std::atomic<bool> running_{false};
  std::shared_ptr<SSL_CTX> sslContext_;
  mutable std::mutex sslContextMutex_;
  std::vector<struct pollfd> pollDescriptors_;
  AcmeChallenges acmeChallenges_;
  std::unordered_map<std::string, std::unique_ptr<WebSocketHandler>> webSocketHandlers_;
  TimeUtilities::InterruptibleSleeper certRenewalSleeper_;
  std::thread certRenewalThread_;
  std::unique_ptr<ThreadPool> httpThreadPool_;
  std::mutex activeClientsMutex_;
  std::unordered_set<int> activeClientDescriptors_;

  bool resolveRootDirectory();
  void registerActiveClient(int clientFileDescriptor);
  void unregisterActiveClient(int clientFileDescriptor);
  void shutdownActiveClients();
  void resetSslContext();
  void initializeDatabase();
  bool initializeSslContext();
  bool reloadSslContext();
  void renewCertificateIfNeeded(const std::string& domain);
  void runCertRenewalLoop();
  bool bindAndListen(uint16_t requestedPort, int& listenFileDescriptorOut, uint16_t& boundPortOut);
  bool acceptNextConnection();
  void acceptFromDescriptor(int listenFileDescriptor, SSL_CTX* sslContext);
  void handleClient(int clientFd, const std::string& clientAddr, SSL_CTX* sslContext);
};
