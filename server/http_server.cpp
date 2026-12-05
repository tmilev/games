#include "http_server.h"
#include "client_connection.h"
#include "file_utilities.h"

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

HttpServer::HttpServer(const ServerConfiguration& configuration) : configuration_(configuration) {}

HttpServer::~HttpServer() {
  this->stop();
}

bool HttpServer::start() {
  if (!FileUtilities::resolveRealPath(this->configuration_.rootDir, this->canonicalRoot_)) {
    std::cerr << "Invalid root directory: " << this->configuration_.rootDir << " (" << std::strerror(errno) << ")\n";
    return false;
  }

  this->listenFileDescriptor_ = ::socket(AF_INET, SOCK_STREAM, 0);
  if (this->listenFileDescriptor_ < 0) {
    std::cerr << "socket() failed: " << std::strerror(errno) << "\n";
    return false;
  }

  int opt = 1;
  ::setsockopt(listenFileDescriptor_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(this->configuration_.port);
  if (::inet_pton(AF_INET, this->configuration_.host.c_str(), &addr.sin_addr) != 1) {
    std::cerr << "Invalid bind host: " << this->configuration_.host << "\n";
    ::close(listenFileDescriptor_);
    this->listenFileDescriptor_ = -1;
    return false;
  }

  if (::bind(this->listenFileDescriptor_, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) < 0) {
    std::cerr << "bind() failed: " << std::strerror(errno) << "\n";
    ::close(listenFileDescriptor_);
    this->listenFileDescriptor_ = -1;
    return false;
  }

  if (::listen(this->listenFileDescriptor_, 128) < 0) {
    std::cerr << "listen() failed: " << std::strerror(errno) << "\n";
    ::close(listenFileDescriptor_);
    this->listenFileDescriptor_ = -1;
    return false;
  }

  socklen_t addrLen = sizeof(addr);
  if (::getsockname(this->listenFileDescriptor_, reinterpret_cast<struct sockaddr*>(&addr), &addrLen) == 0) {
    this->boundPort_ = ntohs(addr.sin_port);
  } else {
    this->boundPort_ = this->configuration_.port;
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
  listenPollFd.fd = this->listenFileDescriptor_;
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
  int clientFd = ::accept(this->listenFileDescriptor_, reinterpret_cast<struct sockaddr*>(&clientAddr), &clientLen);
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
  if (this->listenFileDescriptor_ >= 0) {
    ::close(listenFileDescriptor_);
    this->listenFileDescriptor_ = -1;
  }
}

void HttpServer::handleClient(int clientFd, const std::string& clientAddr) {
  ClientConnection connection(clientFd, clientAddr, this->configuration_, this->canonicalRoot_, this->running_);
  connection.run();
}
