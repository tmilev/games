#pragma once

#include "configuration.h"

#include <atomic>
#include <string>
#include <unordered_map>

class ClientConnection {
public:
  ClientConnection(int clientFd,
                   const std::string& clientAddress,
                   const ServerConfig& config,
                   const std::string& canonicalRoot,
                   const std::atomic<bool>& serverRunning);
  ~ClientConnection();

  ClientConnection(const ClientConnection&) = delete;
  ClientConnection& operator=(const ClientConnection&) = delete;

  void run();

private:
  int clientFd_;
  std::string clientAddress_;
  const ServerConfig& config_;
  const std::string& canonicalRoot_;
  const std::atomic<bool>& serverRunning_;
  std::string buffer_;
  bool keepAlive_ = true;

  bool processNextRequest();
  bool readRawHeaders(std::string& rawHeaders);
  bool parseRequest(const std::string& rawHeaders,
                    std::string& method,
                    std::string& target,
                    std::unordered_map<std::string, std::string>& headers);
  bool handleRequest(const std::string& method,
                     const std::string& target,
                     const std::unordered_map<std::string, std::string>& headers);
  bool resolveFilePath(const std::string& decodedPath,
                       const std::string& method,
                       std::string& resolvedPath,
                       struct stat& fileStat);
  bool sendNotModified(const std::string& etag, const std::string& method, const std::string& decodedPath);
  bool sendRangeNotSatisfiable(off_t fileSize);
  bool sendFileResponse(const std::string& resolvedPath,
                        const std::string& method,
                        const std::string& decodedPath,
                        const struct stat& fileStat,
                        const std::string& etag,
                        const std::unordered_map<std::string, std::string>& headers);
  void sendSimpleResponse(int status, const std::string& reason, const std::string& body, bool keepAlive);
};
