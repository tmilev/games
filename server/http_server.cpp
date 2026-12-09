#include "http_server.h"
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
#if OPENSSL_VERSION_NUMBER >= 0x10100000L
  this->sslContext_ = SSL_CTX_new(TLS_server_method());
#else
  this->sslContext_ = SSL_CTX_new(SSLv23_server_method());
#endif
  if (this->sslContext_ == nullptr) {
    std::cerr << "SSL_CTX_new() failed\n";
    ERR_print_errors_fp(stderr);
    return false;
  }
  if (SSL_CTX_use_certificate_chain_file(this->sslContext_, this->configuration_.certificateFile.c_str()) <= 0) {
    std::cerr << "Failed to load TLS certificate: " << this->configuration_.certificateFile << "\n";
    ERR_print_errors_fp(stderr);
    this->stop();
    return false;
  }
  if (SSL_CTX_use_PrivateKey_file(this->sslContext_, this->configuration_.privateKeyFile.c_str(), SSL_FILETYPE_PEM) <= 0) {
    std::cerr << "Failed to load TLS private key: " << this->configuration_.privateKeyFile << "\n";
    ERR_print_errors_fp(stderr);
    this->stop();
    return false;
  }
  if (!SSL_CTX_check_private_key(this->sslContext_)) {
    std::cerr << "TLS private key does not match certificate\n";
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

  this->running_.store(true);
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

  std::thread(&HttpServer::handleClient, this, clientFd, clientIpString, sslContext).detach();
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
        sslContext = this->sslContext_;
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

void HttpServer::stop() {
  this->running_.store(false);
  this->pollDescriptors_.clear();
  if (this->httpListenFileDescriptor_ >= 0) {
    ::close(this->httpListenFileDescriptor_);
    this->httpListenFileDescriptor_ = -1;
  }
  if (this->httpsListenFileDescriptor_ >= 0) {
    ::close(this->httpsListenFileDescriptor_);
    this->httpsListenFileDescriptor_ = -1;
  }
  if (this->sslContext_ != nullptr) {
    SSL_CTX_free(this->sslContext_);
    this->sslContext_ = nullptr;
  }
}

void HttpServer::handleClient(int clientFd, const std::string& clientAddr, SSL_CTX* sslContext) {
  ClientConnection connection(
    clientFd,
    clientAddr,
    this->configuration_,
    this->canonicalRoot_,
    this->running_,
    &this->database_,
    &this->apiHandlers_,
    sslContext,
    &this->acmeChallenges_
  );
  connection.run();
}
