#pragma once

#include "api_handler.h"
#include "configuration.h"
#include "database/database.h"
#include "file_utilities.h"
#include "request.h"

#include <atomic>
#include <memory>
#include <openssl/ssl.h>
#include <string>
#include <unordered_map>
#include <vector>

class ClientConnection {
public:
  ClientConnection(int clientFd,
                   const std::string& clientAddress,
                   const ServerConfiguration& configuration,
                   const std::string& canonicalRoot,
                   const std::atomic<bool>& serverRunning,
                   database::Database* database,
                   const std::unordered_map<std::string, std::unique_ptr<ApiHandler>>* apiHandlers = nullptr,
                   SSL_CTX* sslContext = nullptr);
  ~ClientConnection();

  ClientConnection(const ClientConnection&) = delete;
  ClientConnection& operator=(const ClientConnection&) = delete;

  void run();

private:
  int clientFileDescriptor_;
  std::string clientAddress_;
  const ServerConfiguration& configuration_;
  const std::string& canonicalRoot_;
  const std::atomic<bool>& serverRunning_;
  database::Database* database_ = nullptr;
  // Map from decoded API path (e.g., "/api/artworks") to its registered ApiHandler.
  const std::unordered_map<std::string, std::unique_ptr<ApiHandler>>* apiHandlers_ = nullptr;
  SSL_CTX* sslContext_ = nullptr;
  SSL* ssl_ = nullptr;
  std::string buffer_;
  bool keepAlive_ = true;

  bool sendAllBytes(const char* data, size_t length);
  bool handleApiRequest(const IncomingRequest& request, const std::string& decodedPath);
  bool handlePluginApiRequest(
    const IncomingRequest& request,
    const std::string& decodedPath,
    int& statusOut,
    std::string& bodyOut
  );

  bool processNextRequest();
  bool readRawHeaders(std::string& rawHeaders);
  bool handleRequest(const IncomingRequest& request);
  bool isInsideRoot(const std::string& resolvedPath) const;
  bool resolveFilePath(const std::string& decodedPath,
                       const std::string& method,
                       std::string& resolvedPath,
                       struct stat& fileStat,
                       bool& isDirectory);
  bool sendDirectoryListing(const std::string& dirPath,
                            const std::string& decodedPath,
                            const std::string& method);
  bool sendNotModified(const std::string& etag, const std::string& method, const std::string& decodedPath);
  bool sendRangeNotSatisfiable(off_t fileSize);
  bool sendFileResponse(const std::string& resolvedPath,
                        const IncomingRequest& request,
                        const std::string& decodedPath,
                        const struct stat& fileStat,
                        const std::string& etag);
  bool sendFileBody(const FileUtilities::FileDescriptor& fileDescriptor,
                    off_t rangeStart,
                    off_t contentLength);
  void sendSimpleResponse(int status, const std::string& reason, const std::string& body, bool keepAlive);
};
