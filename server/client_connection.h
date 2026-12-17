#pragma once

#include "acme_challenges.h"
#include "api_handler.h"
#include "configuration.h"
#include "database/database.h"
#include "file_utilities.h"
#include "request.h"
#include "url.h"
#include "websocket/websocket.h"
#include "websocket_handler.h"

#include <atomic>
#include <memory>
#include <mutex>
#include <openssl/ssl.h>
#include <string>
#include <unordered_map>
#include <vector>

class ClientFrameReader : public websocket::FrameReader {
 public:
  ClientFrameReader(int fileDescriptor, SSL* ssl, std::string& buffer)
      : fileDescriptor_(fileDescriptor), ssl_(ssl), buffer_(buffer) {}

  ssize_t readBytes(void* dst, size_t length) override;

 private:
  int fileDescriptor_;
  SSL* ssl_;
  std::string& buffer_;
};

// Handles a single client socket (HTTP/HTTPS keep-alive or WebSocket handshake).
// Each instance runs in its own dedicated detached thread spawned by HttpServer::acceptFromDescriptor().
class ClientConnection {
public:
  ClientConnection(int clientFd,
                   const std::string& clientAddress,
                   const ServerConfiguration& configuration,
                   const std::string& canonicalRoot,
                   const std::atomic<bool>& serverRunning,
                   database::Database* database,
                   const std::unordered_map<std::string, std::unique_ptr<ApiHandler>>* apiHandlers,
                   SSL_CTX* sslContext,
                   const AcmeChallenges* acmeChallenges,
                   const std::unordered_map<std::string, std::unique_ptr<WebSocketHandler>>& webSocketHandlers);
  ~ClientConnection();

  ClientConnection(const ClientConnection&) = delete;
  ClientConnection& operator=(const ClientConnection&) = delete;

  void run();

  bool sendAllBytes(const char* data, size_t length);
  bool sendString(const std::string& text);
  bool sendAllBytesFromVector(const std::vector<uint8_t>& bytes);
  std::unique_ptr<websocket::FrameReader> createFrameReader();
  bool isServerRunning() const { return this->serverRunning_.load(); }
  WebSocketHandler* upgradedWebSocketHandler() const { return this->upgradedWebSocketHandler_; }
  const Url& upgradedUrl() const { return this->upgradedUrl_; }
  const std::string& upgradedEmail() const { return this->upgradedEmail_; }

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
  const AcmeChallenges* acmeChallenges_ = nullptr;
  const std::unordered_map<std::string, std::unique_ptr<WebSocketHandler>>& webSocketHandlers_;
  SSL* ssl_ = nullptr;
  std::string buffer_;
  bool keepAlive_ = true;
  WebSocketHandler* upgradedWebSocketHandler_ = nullptr;
  Url upgradedUrl_;
  std::string upgradedEmail_;
  bool handleApiRequest(const IncomingRequest& request, const std::string& decodedPath);
  bool handlePluginApiRequest(
    const IncomingRequest& request,
    const std::string& decodedPath,
    int& statusOut,
    std::string& bodyOut
  );

  // Runs on this connection's dedicated detached thread (so blocking I/O here does not block HttpServer).
  bool processNextRequest();
  bool readRawHeaders(std::string& rawHeaders);
  bool readRequestBody(IncomingRequest& request);
  bool handleRequest(const IncomingRequest& request);
  // Serves /.well-known/acme-challenge/<token> for ACME 
  // (Automatic Certificate Management Environment)
  // used to renew ssl certificates.
  bool handleAcmeChallenge(const IncomingRequest& request);
  WebSocketHandler* findWebSocketHandler(const std::string& decodedPath) const;
  bool handleWebSocketUpgrade(const IncomingRequest& request, const Url& url);
  bool redirectToHttps(const IncomingRequest& request);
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
