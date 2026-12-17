#include "http_server.h"
#include "certbot/acme.h"
#include "client_connection.h"
#include "file_utilities.h"

#include <arpa/inet.h>
#include <cerrno>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <netinet/in.h>
#include <openssl/err.h>
#include <poll.h>
#include <sys/socket.h>
#include <thread>
#include <unistd.h>
#include <vector>

HttpServer::HttpServer(const ServerConfiguration& configuration) : configuration_(configuration) {}

HttpServer::~HttpServer() {
  this->stop();
}

bool HttpServer::bindAndListen(uint16_t requestedPort, int& listenFileDescriptorOut, uint16_t& boundPortOut) {
  listenFileDescriptorOut = ::socket(AF_INET, SOCK_STREAM, 0);
  if (listenFileDescriptorOut < 0) {
    std::cerr << "socket() failed: " << std::strerror(errno) << "\n";
    return false;
  }

  int opt = 1;
  ::setsockopt(listenFileDescriptorOut, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(requestedPort);
  if (::inet_pton(AF_INET, this->configuration_.host.c_str(), &addr.sin_addr) != 1) {
    std::cerr << "Invalid bind host: " << this->configuration_.host << "\n";
    ::close(listenFileDescriptorOut);
    listenFileDescriptorOut = -1;
    return false;
  }

  if (::bind(listenFileDescriptorOut, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) < 0) {
    std::cerr << "bind() failed: " << std::strerror(errno) << "\n";
    ::close(listenFileDescriptorOut);
    listenFileDescriptorOut = -1;
    return false;
  }

  if (::listen(listenFileDescriptorOut, 128) < 0) {
    std::cerr << "listen() failed: " << std::strerror(errno) << "\n";
    ::close(listenFileDescriptorOut);
    listenFileDescriptorOut = -1;
    return false;
  }

  socklen_t addrLen = sizeof(addr);
  if (::getsockname(listenFileDescriptorOut, reinterpret_cast<struct sockaddr*>(&addr), &addrLen) == 0) {
    boundPortOut = ntohs(addr.sin_port);
  } else {
    boundPortOut = requestedPort;
  }
  return true;
}

bool HttpServer::initializeSslContext() {
  if (!this->reloadSslContext()) {
    std::cerr << "Failed to initialize TLS context.\n";
    ERR_print_errors_fp(stderr);
    this->stop();
    return false;
  }
  return true;
}

bool HttpServer::resolveRootDirectory() {
  if (!FileUtilities::resolveRealPath(this->configuration_.rootDir, this->canonicalRoot_)) {
    std::cerr << "Invalid root directory: " << this->configuration_.rootDir << " (" << std::strerror(errno) << ")\n";
    return false;
  }
  return true;
}

void HttpServer::registerApiHandler(
  const std::string& path,
  std::unique_ptr<ApiHandler> handler
) {
  if (handler) {
    this->apiHandlers_[path] = std::move(handler);
  }
}

void HttpServer::registerWebSocketHandler(
  const std::string& path,
  std::unique_ptr<WebSocketHandler> handler
) {
  if (handler) {
    this->webSocketHandlers_[path] = std::move(handler);
  }
}

void HttpServer::initializeDatabase() {
  this->database_.registerIndex("users", "email");
  this->database_.registerIndex("users", "activationToken");
  this->database_.registerIndex("users", "resetToken");
  this->database_.registerIndex("sessions", "token");
  for (auto it = this->apiHandlers_.begin(); it != this->apiHandlers_.end(); ++it) {
    it->second->registerIndexes(this->database_);
  }
  std::string dbError;
  if (!this->database_.load(&dbError)) {
    std::cerr << "Database load warning: " << dbError << "\n";
  }
  this->database_.startBackupThread();
}

bool HttpServer::start() {
  if (!this->resolveRootDirectory()) {
    return false;
  }
  this->initializeDatabase();

  if (this->configuration_.useTls() && !this->initializeSslContext()) {
    return false;
  }

  if (this->configuration_.httpPort > 0) {
    if (!this->bindAndListen(this->configuration_.httpPort, this->httpListenFileDescriptor_, this->boundHttpPort_)) {
      this->stop();
      return false;
    }
  }

  if (this->configuration_.useTls()) {
    if (!this->bindAndListen(this->configuration_.httpsPort, this->httpsListenFileDescriptor_, this->boundHttpsPort_)) {
      this->stop();
      return false;
    }
  }

  if (this->httpListenFileDescriptor_ < 0 && this->httpsListenFileDescriptor_ < 0) {
    std::cerr << "No HTTP or HTTPS port configured\n";
    this->stop();
    return false;
  }

  this->pollDescriptors_.clear();
  if (this->httpListenFileDescriptor_ >= 0) {
    this->pollDescriptors_.push_back({this->httpListenFileDescriptor_, POLLIN, 0});
  }
  if (this->httpsListenFileDescriptor_ >= 0) {
    this->pollDescriptors_.push_back({this->httpsListenFileDescriptor_, POLLIN, 0});
  }

  // A server with 4096-worker HTTP thread pool 
  // starts in 110-150 ms
  // on a dev laptop.
  // With 32 workers-worker threadpool, it starts in 6-12 ms.
  // Larger threadpool guuards agasint slow/stalled connections 
  // (e.g. Slowloris) cannot 
  // too-easily exhaust all workers under blocking I/O.
  // Here, we recall that Slowloris means an attacker
  // opens many connections and sends
  // partial HTTP headers very slowly to tie up
  // worker threads with minimal bandwidth.
  // TODO: Migrate to an async/epoll event-loop 
  // architecture so thousands of concurrent
  // connections (e.g. 10k+) can send and receive 
  // simultaneously on far fewer threads.
  this->httpThreadPool_ = std::make_unique<ThreadPool>(this->configuration_.httpThreadPoolSize);
  this->running_.store(true);
  this->certRenewalThread_ = std::thread(&HttpServer::runCertRenewalLoop, this);
  return true;
}

void HttpServer::run() {
  while (this->running_.load()) {
    if (!this->acceptNextConnection()) {
      break;
    }
  }
}

void HttpServer::acceptFromDescriptor(int listenFileDescriptor, SSL_CTX* sslContext) {
  struct sockaddr_in clientAddr {};
  socklen_t clientLen = sizeof(clientAddr);
  int clientFd = ::accept(listenFileDescriptor, reinterpret_cast<struct sockaddr*>(&clientAddr), &clientLen);
  if (clientFd < 0) {
    return;
  }

  char ipBuffer[INET_ADDRSTRLEN] = {};
  ::inet_ntop(AF_INET, &clientAddr.sin_addr, ipBuffer, sizeof(ipBuffer));
  std::string clientIpString(ipBuffer);

  this->registerActiveClient(clientFd);
  this->httpThreadPool_->enqueue([this, clientFd, clientIpString, sslContext]() {
    this->handleClient(clientFd, clientIpString, sslContext);
    this->unregisterActiveClient(clientFd);
  });
}

bool HttpServer::acceptNextConnection() {
  if (this->pollDescriptors_.empty()) {
    return false;
  }

  int ret = ::poll(this->pollDescriptors_.data(), this->pollDescriptors_.size(), 200);
  if (ret < 0) {
    return errno == EINTR;
  }
  if (ret == 0) {
    return true;
  }

  for (const struct pollfd& entry : this->pollDescriptors_) {
    if (entry.revents & POLLIN) {
      SSL_CTX* sslContext = nullptr;
      if (entry.fd == this->httpsListenFileDescriptor_)  {
        // HTTPS connection.
        std::lock_guard<std::mutex> lock(this->sslContextMutex_);
        sslContext = this->sslContext_.get();
      }
      this->acceptFromDescriptor(entry.fd, sslContext);
    }
  }
  return true;
}

void HttpServer::setAcmeChallenge(const std::string& token, const std::string& keyAuthorization) {
  this->acmeChallenges_.set(token, keyAuthorization);
}

void HttpServer::clearAcmeChallenge(const std::string& token) {
  this->acmeChallenges_.clear(token);
}

std::string HttpServer::getAcmeChallenge(const std::string& token) const {
  return this->acmeChallenges_.get(token);
}

bool certExpiresWithinDays(const std::string& certPath, int days) {
  FILE* file = std::fopen(certPath.c_str(), "r");
  if (file == nullptr) {
    return true;
  }
  X509* cert = PEM_read_X509(file, nullptr, nullptr, nullptr);
  std::fclose(file);
  if (cert == nullptr) {
    return true;
  }
  const ASN1_TIME* notAfter = X509_get0_notAfter(cert);
  int diffDays = 0;
  int diffSecs = 0;
  bool expiring = true;
  if (
    notAfter != nullptr && 
    ASN1_TIME_diff(
      &diffDays, &diffSecs, nullptr, notAfter
    ) == 1
  ) {
    int totalDays = (diffDays < 0 || diffSecs < 0) ? 0 : diffDays;
    std::cout << "[certbot] Checked certificate " << certPath
              << ": valid for " << totalDays << " more day(s).\n";
    expiring = (diffDays < days) || (diffDays == days && diffSecs <= 0);
  }
  X509_free(cert);
  return expiring;
}

std::string extractDomainFromBaseUrl(const std::string& baseUrl) {
  size_t schemeEnd = baseUrl.find("://");
  size_t hostStart = (schemeEnd == std::string::npos) ? 0 : schemeEnd + 3;
  size_t hostEnd = baseUrl.find_first_of(":/", hostStart);
  return (hostEnd == std::string::npos)
    ? baseUrl.substr(hostStart)
    : baseUrl.substr(hostStart, hostEnd - hostStart);
}

bool HttpServer::reloadSslContext() {
  std::shared_ptr<SSL_CTX> newContext(SSL_CTX_new(TLS_server_method()), SSL_CTX_free);
  if (!newContext) {
    return false;
  }
  if (SSL_CTX_use_certificate_chain_file(newContext.get(), this->configuration_.certificateFile.c_str()) <= 0 ||
      SSL_CTX_use_PrivateKey_file(newContext.get(), this->configuration_.privateKeyFile.c_str(), SSL_FILETYPE_PEM) <= 0 ||
      !SSL_CTX_check_private_key(newContext.get())) {
    return false;
  }
  std::lock_guard<std::mutex> lock(this->sslContextMutex_);
  this->sslContext_ = std::move(newContext);
  return true;
}

void HttpServer::renewCertificateIfNeeded(const std::string& domain) {
  if (!certExpiresWithinDays(this->configuration_.certificateFile, 30)) {
    return;
  }
  std::cout << "[certbot] Certificate for " << domain << " expires within 30 days; renewing...\n";
  certbot::AcmeClient acme(false);
  if (!acme.generateAccountKey() || !acme.fetchDirectory()) {
    return;
  }
  certbot::HttpChallenge challenge = acme.prepareHttpChallenge(domain);
  if (!challenge.ok) {
    return;
  }
  this->setAcmeChallenge(challenge.token, challenge.keyAuthorization);
  bool ok = acme.completeCertificateIssuance(
    domain,
    challenge,
    this->configuration_.certificateFile,
    this->configuration_.privateKeyFile
  );
  this->clearAcmeChallenge(challenge.token);
  if (ok && this->reloadSslContext()) {
    std::cout << "[certbot] Renewed and hot-reloaded SSL certificate for " << domain << "\n";
  }
}

void HttpServer::runCertRenewalLoop() {
  std::string domain = extractDomainFromBaseUrl(this->configuration_.publicBaseUrl);
  if (!this->configuration_.useTls() || domain.empty() ||
      domain == "localhost" || domain == "127.0.0.1") {
    // Skip ACME renewal when running without TLS or on a local development host.
    return;
  }

  while (this->running_.load()) {
    this->renewCertificateIfNeeded(domain);
    if (!this->certRenewalSleeper_.sleepFor(std::chrono::hours(12))) {
      break;
    }
  }
}

void HttpServer::requestStop() {
  this->running_.store(false);
}

void HttpServer::stop() {
  this->running_.store(false);
  this->certRenewalSleeper_.stop();
  this->shutdownActiveClients();
  if (this->httpThreadPool_) {
    this->httpThreadPool_->stop();
  }
  if (this->certRenewalThread_.joinable()) {
    this->certRenewalThread_.join();
  }
  this->pollDescriptors_.clear();
  if (this->httpListenFileDescriptor_ >= 0) {
    ::close(this->httpListenFileDescriptor_);
    this->httpListenFileDescriptor_ = -1;
  }
  if (this->httpsListenFileDescriptor_ >= 0) {
    ::close(this->httpsListenFileDescriptor_);
    this->httpsListenFileDescriptor_ = -1;
  }
  this->resetSslContext();
}

void HttpServer::handleClient(int clientFd, const std::string& clientAddr, SSL_CTX* sslContext) {
  auto connection = std::make_unique<ClientConnection>(
    clientFd,
    clientAddr,
    this->configuration_,
    this->canonicalRoot_,
    this->running_,
    &this->database_,
    &this->apiHandlers_,
    sslContext,
    &this->acmeChallenges_,
    this->webSocketHandlers_
  );
  connection->run();
  WebSocketHandler* handler = connection->upgradedWebSocketHandler();
  if (handler != nullptr) {
    // The HTTP connection has been upgraded to a WebSocket connection.
    // Continue processing on the same thread.
    Url url = connection->upgradedUrl();
    std::string email = connection->upgradedEmail();
    ClientConnection* rawConnection = connection.release();
    std::thread([handler, rawConnection, url, email]() {
      std::unique_ptr<ClientConnection> upgradedConnection(rawConnection);
      handler->runConnection(std::move(upgradedConnection), url, email);
    }).detach();
  }
}

void HttpServer::registerActiveClient(int clientFileDescriptor) {
  std::lock_guard<std::mutex> lock(this->activeClientsMutex_);
  this->activeClientDescriptors_.insert(clientFileDescriptor);
}

void HttpServer::unregisterActiveClient(int clientFileDescriptor) {
  std::lock_guard<std::mutex> lock(this->activeClientsMutex_);
  this->activeClientDescriptors_.erase(clientFileDescriptor);
}

void HttpServer::shutdownActiveClients() {
  std::lock_guard<std::mutex> lock(this->activeClientsMutex_);
  for (int fd : this->activeClientDescriptors_) {
    ::shutdown(fd, SHUT_RDWR);
  }
}

void HttpServer::resetSslContext() {
  std::lock_guard<std::mutex> lock(this->sslContextMutex_);
  this->sslContext_.reset();
}
