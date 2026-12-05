#include "http_server.h"
#include "client_connection.h"

#include <arpa/inet.h>
#include <cerrno>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <thread>
#include <unistd.h>

HttpServer::HttpServer(const ServerConfig& config) : config_(config) {}

HttpServer::~HttpServer() {
  this->stop();
}

bool HttpServer::start() {
  char* resolved = ::realpath(this->config_.rootDir.c_str(), nullptr);
  if (!resolved) {
    std::cerr << "Invalid root directory: " << this->config_.rootDir << " (" << std::strerror(errno) << ")\n";
    return false;
  }
  this->canonicalRoot_ = resolved;
  ::free(resolved);

  this->listenFd_ = ::socket(AF_INET, SOCK_STREAM, 0);
  if (this->listenFd_ < 0) {
    std::cerr << "socket() failed: " << std::strerror(errno) << "\n";
    return false;
  }

  int opt = 1;
  ::setsockopt(listenFd_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(this->config_.port);
  if (::inet_pton(AF_INET, this->config_.host.c_str(), &addr.sin_addr) != 1) {
    std::cerr << "Invalid bind host: " << this->config_.host << "\n";
    ::close(listenFd_);
    this->listenFd_ = -1;
    return false;
  }

  if (::bind(this->listenFd_, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) < 0) {
    std::cerr << "bind() failed: " << std::strerror(errno) << "\n";
    ::close(listenFd_);
    this->listenFd_ = -1;
    return false;
  }

  if (::listen(this->listenFd_, 128) < 0) {
    std::cerr << "listen() failed: " << std::strerror(errno) << "\n";
    ::close(listenFd_);
    this->listenFd_ = -1;
    return false;
  }

  socklen_t addrLen = sizeof(addr);
  if (::getsockname(this->listenFd_, reinterpret_cast<struct sockaddr*>(&addr), &addrLen) == 0) {
    this->boundPort_ = ntohs(addr.sin_port);
  } else {
    this->boundPort_ = this->config_.port;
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

bool HttpServer::acceptNextConnection() {
  struct pollfd listenPollFd {};
  listenPollFd.fd = this->listenFd_;
  listenPollFd.events = POLLIN;
  int ret = ::poll(&listenPollFd, 1, 200);
  if (ret < 0) {
    return errno == EINTR;
  }
  if (ret == 0 || !(listenPollFd.revents & POLLIN)) {
    return true;
  }

  struct sockaddr_in clientAddr {};
  socklen_t clientLen = sizeof(clientAddr);
  int clientFd = ::accept(this->listenFd_, reinterpret_cast<struct sockaddr*>(&clientAddr), &clientLen);
  if (clientFd < 0) {
    return (errno == EINTR || errno == EAGAIN);
  }

  char ipBuffer[INET_ADDRSTRLEN] = {};
  ::inet_ntop(AF_INET, &clientAddr.sin_addr, ipBuffer, sizeof(ipBuffer));
  std::string clientIpString(ipBuffer);

  std::thread(&HttpServer::handleClient, this, clientFd, clientIpString).detach();
  return true;
}

void HttpServer::stop() {
  this->running_.store(false);
  if (this->listenFd_ >= 0) {
    ::close(listenFd_);
    this->listenFd_ = -1;
  }
}

void HttpServer::handleClient(int clientFd, const std::string& clientAddr) {
  ClientConnection connection(clientFd, clientAddr, this->config_, this->canonicalRoot_, this->running_);
  connection.run();
}
