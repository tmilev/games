#include "client_connection.h"
#include "websocket/websocket.h"

#include <cstring>
#include <sys/socket.h>

namespace {

class ClientFrameReader : public websocket::FrameReader {
 public:
  ClientFrameReader(int fileDescriptor, SSL* ssl, std::string& buffer)
      : fileDescriptor_(fileDescriptor), ssl_(ssl), buffer_(buffer) {}

  ssize_t readBytes(void* dst, size_t length) override {
    if (!this->buffer_.empty()) {
      size_t toCopy = std::min(length, this->buffer_.size());
      std::memcpy(dst, this->buffer_.data(), toCopy);
      this->buffer_.erase(0, toCopy);
      return static_cast<ssize_t>(toCopy);
    }
    if (this->ssl_ != nullptr) {
      return ::SSL_read(this->ssl_, dst, static_cast<int>(length));
    }
    return ::recv(this->fileDescriptor_, dst, length, 0);
  }

 private:
  int fileDescriptor_;
  SSL* ssl_;
  std::string& buffer_;
};

}  // namespace
#include "auth.h"
#include "file_utilities.h"
#include "string_utilities.h"

#include <algorithm>
#include <cerrno>
#include <cstdlib>
#include <dirent.h>
#include <fcntl.h>
#include <iostream>
#include <sstream>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
#include <unordered_map>
#include <vector>

namespace {

std::string mimeTypeForPath(const std::string& path) {
  static const std::unordered_map<std::string, std::string> kMimeTypes = {
    {".html", "text/html; charset=utf-8"},
    {".htm", "text/html; charset=utf-8"},
    {".css", "text/css; charset=utf-8"},
    {".js", "application/javascript; charset=utf-8"},
    {".mjs", "application/javascript; charset=utf-8"},
    {".json", "application/json; charset=utf-8"},
    {".png", "image/png"},
    {".jpg", "image/jpeg"},
    {".jpeg", "image/jpeg"},
    {".gif", "image/gif"},
    {".svg", "image/svg+xml"},
    {".ico", "image/x-icon"},
    {".webp", "image/webp"},
    {".wasm", "application/wasm"},
    {".txt", "text/plain; charset=utf-8"},
    {".md", "text/markdown; charset=utf-8"},
    {".xml", "application/xml; charset=utf-8"},
  };
  size_t dot = path.rfind('.');
  if (dot == std::string::npos) {
    return "application/octet-stream";
  }
  std::string ext = StringUtilities::toLower(path.substr(dot));
  auto it = kMimeTypes.find(ext);
  if (it != kMimeTypes.end()) {
    return it->second;
  }
  return "application/octet-stream";
}

// Sends all `length` bytes on `fileDescriptor`, retrying on EINTR.
// Relies on the socket's SO_SNDTIMEO (5s per ::send() call, not total loop time);
// returns false on timeout (EAGAIN/EWOULDBLOCK) or any other send error.
bool sendAll(int fileDescriptor, const char* data, size_t length) {
  size_t sent = 0;
  while (sent < length) {
    ssize_t n = ::send(
      fileDescriptor, data + sent, length - sent, MSG_NOSIGNAL
    );
    if (n == 0) {
      // Peer closed the connection or no bytes were accepted.
      return false;
    }
    if (n < 0) {
      if (errno == EINTR) {
        // Interrupted by a signal before sending; retry immediately.
        continue;
      }
      // Timeout (EAGAIN/EWOULDBLOCK) or fatal socket error (e.g., EPIPE/ECONNRESET).
      return false;
    }
    sent += static_cast<size_t>(n);
  }
  return true;
}

std::string makeEtag(const struct stat& st) {
  std::ostringstream responseStream;
  responseStream << "\"" << std::hex << static_cast<unsigned long long>(st.st_mtime)
      << "-" << static_cast<unsigned long long>(st.st_size) << "\"";
  return responseStream.str();
}

}  // namespace

ClientConnection::ClientConnection(int clientFd,
                                   const std::string& clientAddress,
                                   const ServerConfiguration& configuration,
                                   const std::string& canonicalRoot,
                                   const std::atomic<bool>& serverRunning,
                                   database::Database* database,
                                   const std::unordered_map<std::string, std::unique_ptr<ApiHandler>>* apiHandlers,
                                   SSL_CTX* sslContext,
                                   const AcmeChallenges* acmeChallenges)
    : clientFileDescriptor_(clientFd),
      clientAddress_(clientAddress),
      configuration_(configuration),
      canonicalRoot_(canonicalRoot),
      serverRunning_(serverRunning),
      database_(database),
      apiHandlers_(apiHandlers),
      sslContext_(sslContext),
      acmeChallenges_(acmeChallenges) {
  struct timeval tv {};
  tv.tv_sec = 5;
  tv.tv_usec = 0;
  ::setsockopt(this->clientFileDescriptor_, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
  ::setsockopt(this->clientFileDescriptor_, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
}

ClientConnection::~ClientConnection() {
  if (this->ssl_ != nullptr) {
    SSL_shutdown(this->ssl_);
    SSL_free(this->ssl_);
    this->ssl_ = nullptr;
  }
  if (this->clientFileDescriptor_ >= 0) {
    ::close(this->clientFileDescriptor_);
    this->clientFileDescriptor_ = -1;
  }
}

void ClientConnection::run() {
  if (this->sslContext_ != nullptr) {
    this->ssl_ = SSL_new(this->sslContext_);
    if (this->ssl_ == nullptr) {
      return;
    }
    SSL_set_fd(this->ssl_, this->clientFileDescriptor_);
    if (SSL_accept(this->ssl_) <= 0) {
      return;
    }
  }

  while (this->serverRunning_.load()) {
    if (!this->processNextRequest()) {
      return;
    }
  }
}

bool ClientConnection::sendAllBytes(const char* data, size_t length) {
  if (this->ssl_ == nullptr) {
    return sendAll(this->clientFileDescriptor_, data, length);
  }
  size_t sent = 0;
  while (sent < length) {
    int n = SSL_write(this->ssl_, data + sent, static_cast<int>(length - sent));
    if (n <= 0) {
      return false;
    }
    sent += static_cast<size_t>(n);
  }
  return true;
}

bool ClientConnection::processNextRequest() {
  std::string rawHeaders;
  if (!this->readRawHeaders(rawHeaders)) {
    return false;
  }

  IncomingRequest request;
  int errorStatus = 0;
  std::string errorReason;
  std::string errorBody;
  if (!request.parseHeaders(rawHeaders, errorStatus, errorReason, errorBody)) {
    this->sendSimpleResponse(errorStatus, errorReason, errorBody, false);
    return false;
  }

  this->keepAlive_ = request.keepAlive();

  if (request.hasHeader("content-length")) {
    constexpr size_t kMaxBodySize = 1048576;  // 1 MB
    size_t contentLength = static_cast<size_t>(std::strtoull(request.headerValue("content-length").c_str(), nullptr, 10));
    if (contentLength > kMaxBodySize) {
      this->sendSimpleResponse(413, "Payload Too Large", "Payload too large\n", false);
      return false;
    }
    std::vector<char> chunk(8192);
    while (this->buffer_.size() < contentLength) {
      ssize_t n = (this->ssl_ != nullptr)
                      ? SSL_read(this->ssl_, chunk.data(), static_cast<int>(chunk.size()))
                      : ::recv(this->clientFileDescriptor_, chunk.data(), chunk.size(), 0);
      if (n <= 0) {
        return false;
      }
      this->buffer_.append(chunk.data(), static_cast<size_t>(n));
    }
    request.setBody(this->buffer_.substr(0, contentLength));
    this->buffer_.erase(0, contentLength);
  }

  return this->handleRequest(request) && this->keepAlive_;
}

bool ClientConnection::readRawHeaders(std::string& rawHeaders) {
  constexpr size_t kMaxHeaderBufferSize = 65536;
  std::vector<char> chunk(kMaxHeaderBufferSize);
  size_t headerEnd = this->buffer_.find("\r\n\r\n");
  while (headerEnd == std::string::npos) {
    if (this->buffer_.size() > kMaxHeaderBufferSize) {
      this->sendSimpleResponse(
        431, 
        "Request Header Fields Too Large", 
        "Headers too large\n", 
        false
      );
      return false;
    }
    ssize_t n = (this->ssl_ != nullptr)
                    ? SSL_read(this->ssl_, chunk.data(), static_cast<int>(chunk.size()))
                    : ::recv(this->clientFileDescriptor_, chunk.data(), chunk.size(), 0);
    if (n <= 0) {
      // n == 0: peer closed; 
      // n < 0: 5s SO_RCVTIMEO timeout or socket error.
      // Returning false should end the connection loop.
      return false;
    }
    this->buffer_.append(chunk.data(), static_cast<size_t>(n));
    headerEnd = this->buffer_.find("\r\n\r\n");
  }
  rawHeaders = this->buffer_.substr(0, headerEnd);
  this->buffer_.erase(0, headerEnd + 4);
  return true;
}

bool ClientConnection::handlePluginApiRequest(
  const IncomingRequest& request,
  const std::string& decodedPath,
  int& statusOut,
  std::string& bodyOut
) {
  if (this->apiHandlers_ == nullptr) {
    return false;
  }
  auto it = this->apiHandlers_->find(decodedPath);
  if (it == this->apiHandlers_->end()) {
    return false;
  }
  Auth::AuthApiHandler authHelper(*this->database_, this->configuration_, this->ssl_ != nullptr);
  ApiContext context{ *this->database_, authHelper.authenticatedUserId(request.headers()) };
  return it->second->handleRequest(request, decodedPath, context, statusOut, bodyOut);
}

bool ClientConnection::handleApiRequest(const IncomingRequest& request, const std::string& decodedPath) {
  int apiStatus = 200;
  std::string apiBody;
  std::string setCookie;
  std::string redirectLocation;
  bool handled = Auth::handleApiRequest(
    *this->database_,
    this->configuration_,
    this->ssl_ != nullptr,
    request,
    decodedPath,
    apiStatus,
    apiBody,
    setCookie,
    redirectLocation
  );
  if (!handled) {
    handled = this->handlePluginApiRequest(request, decodedPath, apiStatus, apiBody);
  }
  if (!handled) {
    return false;
  }
  std::ostringstream responseStream;
  if (apiStatus == 302 && !redirectLocation.empty()) {
    responseStream << "HTTP/1.1 302 Found\r\n"
                   << "Location: " << redirectLocation << "\r\n"
                   << "Content-Length: 0\r\n";
  } else {
    responseStream << "HTTP/1.1 " << apiStatus << " OK\r\n"
                   << "Content-Type: application/json; charset=utf-8\r\n"
                   << "Content-Length: " << apiBody.size() << "\r\n";
  }
  if (!setCookie.empty()) {
    responseStream << "Set-Cookie: " << setCookie << "\r\n";
  }
  responseStream << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n\r\n" << apiBody;
  std::string responseString = responseStream.str();
  return this->sendAllBytes(responseString.data(), responseString.size());
}

bool ClientConnection::handleAcmeChallenge(const IncomingRequest& request) {
  const std::string acmePrefix = "/.well-known/acme-challenge/";
  if (this->acmeChallenges_ == nullptr || request.method() != "GET" ||
      request.target().rfind(acmePrefix, 0) != 0) {
    return false;
  }
  std::string token = request.target().substr(acmePrefix.size());
  std::string keyAuth = this->acmeChallenges_->get(token);
  if (keyAuth.empty()) {
    return false;
  }
  this->sendSimpleResponse(200, "OK", keyAuth, this->keepAlive_);
  return true;
}

bool ClientConnection::handleWebSocketUpgrade(const IncomingRequest& request) {
  if (!request.hasHeader("upgrade") || !request.hasHeader("sec-websocket-key")) {
    return false;
  }
  std::string upgradeHeader = StringUtilities::toLower(request.headerValue("upgrade"));
  if (upgradeHeader != "websocket") {
    return false;
  }

  std::string acceptKey = websocket::computeAcceptKey(request.headerValue("sec-websocket-key"));
  std::ostringstream responseStream;
  responseStream << "HTTP/1.1 101 Switching Protocols\r\n"
                 << "Upgrade: websocket\r\n"
                 << "Connection: Upgrade\r\n"
                 << "Sec-WebSocket-Accept: " << acceptKey << "\r\n\r\n";
  std::string responseString = responseStream.str();
  if (!this->sendAllBytes(responseString.data(), responseString.size())) {
    return true;
  }

  this->runWebSocketSession();
  return true;
}

void ClientConnection::runWebSocketSession() {
  ClientFrameReader reader(this->clientFileDescriptor_, this->ssl_, this->buffer_);

  while (this->serverRunning_.load() && this->processNextWebSocketFrame(reader)) {
  }
}

bool ClientConnection::processNextWebSocketFrame(websocket::FrameReader& reader) {
  websocket::Frame frame = websocket::readFrame(reader);
  if (!frame.ok) {
    return false;
  }
  if (frame.opcode == websocket::Opcode::Close) {
    std::vector<uint8_t> closeFrame = websocket::encodeFrame("", websocket::Opcode::Close, false);
    this->sendAllBytes(reinterpret_cast<const char*>(closeFrame.data()), closeFrame.size());
    return false;
  }
  if (frame.opcode == websocket::Opcode::Ping) {
    std::vector<uint8_t> pongFrame = websocket::encodeFrame(frame.payload, websocket::Opcode::Pong, false);
    return this->sendAllBytes(reinterpret_cast<const char*>(pongFrame.data()), pongFrame.size());
  }
  if (frame.opcode == websocket::Opcode::Text || frame.opcode == websocket::Opcode::Binary) {
    std::vector<uint8_t> echoFrame = websocket::encodeFrame(frame.payload, frame.opcode, false);
    return this->sendAllBytes(reinterpret_cast<const char*>(echoFrame.data()), echoFrame.size());
  }
  return true;
}

bool ClientConnection::redirectToHttps(const IncomingRequest& request) {
  std::string hostHeader = request.headerValue("host");
  size_t colon = hostHeader.find(':');
  std::string hostName = (colon != std::string::npos) ? hostHeader.substr(0, colon) : hostHeader;
  if (hostName.empty()) {
    hostName = this->configuration_.host;
  }
  std::ostringstream responseStream;
  responseStream << "HTTP/1.1 301 Moved Permanently\r\n"
                 << "Location: https://" << hostName;
  if (this->configuration_.httpsPort != 443) {
    responseStream << ":" << this->configuration_.httpsPort;
  }
  responseStream << request.target() << "\r\n"
                 << "Content-Length: 0\r\n"
                 << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n\r\n";
  std::string responseString = responseStream.str();
  return this->sendAllBytes(responseString.data(), responseString.size());
}

bool ClientConnection::handleRequest(const IncomingRequest& request) {
  if (this->handleAcmeChallenge(request)) {
    return true;
  }

  if (this->ssl_ == nullptr && this->configuration_.redirectHttpToHttps && this->configuration_.useTls()) {
    return this->redirectToHttps(request);
  }

  if (this->handleWebSocketUpgrade(request)) {
    return false;
  }

  const std::string& method = request.method();
  const std::string& target = request.target();
  size_t qPos = target.find('?');
  std::string rawPath = (qPos == std::string::npos) ? target : target.substr(0, qPos);
  std::string decodedPath;
  if (!StringUtilities::urlDecode(rawPath, decodedPath) || decodedPath.empty() || decodedPath[0] != '/') {
    this->sendSimpleResponse(400, "Bad Request", "Invalid path\n", this->keepAlive_);
    return true;
  }

  if (this->database_ != nullptr && decodedPath.rfind("/api/", 0) == 0) {
    if (this->handleApiRequest(request, decodedPath)) {
      return true;
    }
  }

  if (method != "GET" && method != "HEAD") {
    this->sendSimpleResponse(405, "Method Not Allowed", "Method not allowed\n", this->keepAlive_);
    return true;
  }

  std::string resolvedPath;
  struct stat fileStat {};
  bool isDirectory = false;
  if (!this->resolveFilePath(decodedPath, method, resolvedPath, fileStat, isDirectory)) {
    return true;
  }

  if (isDirectory) {
    return this->sendDirectoryListing(resolvedPath, decodedPath, method);
  }

  std::string etag = makeEtag(fileStat);
  if (request.hasHeader("if-none-match") && request.headerValue("if-none-match") == etag) {
    return this->sendNotModified(etag, method, decodedPath);
  }

  return this->sendFileResponse(resolvedPath, request, decodedPath, fileStat, etag);
}

bool ClientConnection::isInsideRoot(const std::string& resolvedPath) const {
  if (resolvedPath == this->canonicalRoot_) {
    return true;
  }
  return resolvedPath.size() > this->canonicalRoot_.size() &&
         resolvedPath.compare(0, this->canonicalRoot_.size(), this->canonicalRoot_) == 0 &&
         resolvedPath[this->canonicalRoot_.size()] == '/';
}

bool ClientConnection::resolveFilePath(const std::string& decodedPath,
                                       const std::string& method,
                                       std::string& resolvedPath,
                                       struct stat& fileStat,
                                       bool& isDirectory) {
  isDirectory = false;
  // Canonicalize the candidate path (collapsing '.', '..', and symlinks)
  // so we can enforce that it stays strictly inside canonicalRoot_.
  std::string candidate = this->canonicalRoot_ + decodedPath;
  if (!FileUtilities::resolveRealPath(candidate, resolvedPath)) {
    this->sendSimpleResponse(404, "Not Found", "Not found\n", this->keepAlive_);
    if (this->configuration_.verbose) {
      std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> 404\n";
    }
    return false;
  }

  if (!this->isInsideRoot(resolvedPath)) {
    this->sendSimpleResponse(403, "Forbidden", "Forbidden\n", this->keepAlive_);
    if (this->configuration_.verbose) {
      std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> 403\n";
    }
    return false;
  }

  if (::stat(resolvedPath.c_str(), &fileStat) != 0) {
    this->sendSimpleResponse(404, "Not Found", "Not found\n", this->keepAlive_);
    return false;
  }

  if (S_ISDIR(fileStat.st_mode)) {
    std::string indexPath = resolvedPath + "/index.html";
    if (::stat(indexPath.c_str(), &fileStat) == 0 && S_ISREG(fileStat.st_mode)) {
      resolvedPath = indexPath;
      return true;
    }
    isDirectory = true;
    return true;
  } else if (!S_ISREG(fileStat.st_mode)) {
    this->sendSimpleResponse(403, "Forbidden", "Forbidden\n", this->keepAlive_);
    return false;
  }

  return true;
}

std::string buildDirectoryListingHtml(const std::string& decodedPath,
                                      const std::vector<std::string>& entries) {
  std::string baseHref = decodedPath;
  if (baseHref.empty() || baseHref.back() != '/') {
    baseHref += "/";
  }

  std::ostringstream body;
  body << "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Index of "
       << decodedPath << "</title></head><body><h1>Index of "
       << decodedPath << "</h1><ul>";
  if (decodedPath != "/") {
    body << "<li><a href=\"../\">../</a></li>";
  }
  for (const std::string& name : entries) {
    body << "<li><a href=\"" << baseHref << name << "\">" << name << "</a></li>";
  }
  body << "</ul></body></html>\n";
  return body.str();
}

bool ClientConnection::sendDirectoryListing(const std::string& dirPath,
                                            const std::string& decodedPath,
                                            const std::string& method) {
  std::vector<std::string> entries;
  if (!FileUtilities::listDirectory(dirPath, entries)) {
    this->sendSimpleResponse(500, "Internal Server Error", "Failed to open directory\n", this->keepAlive_);
    return true;
  }

  std::string bodyStr = buildDirectoryListingHtml(decodedPath, entries);

  std::ostringstream headersStream;
  headersStream << "HTTP/1.1 200 OK\r\n"
                << "Content-Type: text/html; charset=utf-8\r\n"
                << "Content-Length: " << bodyStr.size() << "\r\n"
                << "Cache-Control: no-cache\r\n"
                << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n\r\n";
  std::string headersString = headersStream.str();
  if (!this->sendAllBytes( headersString.data(), headersString.size())) {
    return false;
  }
  if (method == "GET" && !bodyStr.empty()) {
    if (!this->sendAllBytes( bodyStr.data(), bodyStr.size())) {
      return false;
    }
  }
  if (this->configuration_.verbose) {
    std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> 200 (dir)\n";
  }
  return true;
}

bool ClientConnection::sendNotModified(const std::string& etag,
                                       const std::string& method,
                                       const std::string& decodedPath) {
  std::ostringstream responseStream;
  responseStream << "HTTP/1.1 304 Not Modified\r\n"
      << "ETag: " << etag << "\r\n"
      << "Cache-Control: no-cache\r\n"
      << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n\r\n";
  std::string resp = responseStream.str();
  bool ok = this->sendAllBytes( resp.data(), resp.size());
  if (this->configuration_.verbose) {
    std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> 304\n";
  }
  return ok;
}

bool ClientConnection::sendRangeNotSatisfiable(off_t fileSize) {
  std::ostringstream responseStream;
  responseStream << "HTTP/1.1 416 Range Not Satisfiable\r\n"
      << "Content-Range: bytes */" << fileSize << "\r\n"
      << "Content-Length: 0\r\n"
      << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n\r\n";
  std::string resp = responseStream.str();
  return this->sendAllBytes( resp.data(), resp.size());
}

bool ClientConnection::sendFileResponse(const std::string& resolvedPath,
                                        const IncomingRequest& request,
                                        const std::string& decodedPath,
                                        const struct stat& fileStat,
                                        const std::string& etag) {
  const std::string& method = request.method();
  off_t fileSize = fileStat.st_size;
  off_t rangeStart = 0;
  off_t rangeEnd = (fileSize > 0) ? (fileSize - 1) : 0;
  bool isPartial = false;

  if (request.hasHeader("range")) {
    if (!request.parseRange(fileSize, rangeStart, rangeEnd)) {
      this->sendRangeNotSatisfiable(fileSize);
      return true;
    }
    isPartial = true;
  }

  FileUtilities::FileDescriptor fileDescriptor(::open(resolvedPath.c_str(), O_RDONLY | O_NOFOLLOW));
  if (!fileDescriptor.isValid()) {
    this->sendSimpleResponse(500, "Internal Server Error", "Failed to open file\n", this->keepAlive_);
    return true;
  }

  off_t contentLength = (fileSize == 0) ? 0 : (rangeEnd - rangeStart + 1);
  std::ostringstream headersStream;
  headersStream << "HTTP/1.1 " << (isPartial ? "206 Partial Content" : "200 OK") << "\r\n"
                << "Content-Type: " << mimeTypeForPath(resolvedPath) << "\r\n"
                << "Content-Length: " << contentLength << "\r\n"
                << "Accept-Ranges: bytes\r\n"
                << "ETag: " << etag << "\r\n"
                << "Cache-Control: no-cache\r\n"
                << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n";
  if (isPartial) {
    headersStream << "Content-Range: bytes " << rangeStart << "-" << rangeEnd << "/" << fileSize << "\r\n";
  }
  headersStream << "\r\n";

  std::string headersString = headersStream.str();
  if (!this->sendAllBytes( headersString.data(), headersString.size())) {
    return false;
  }

  if (method == "GET" && contentLength > 0) {
    if (!this->sendFileBody(fileDescriptor, rangeStart, contentLength)) {
      return false;
    }
  }
  if (this->configuration_.verbose) {
    std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> " << (isPartial ? 206 : 200) << "\n";
  }
  return true;
}

bool ClientConnection::sendFileBody(const FileUtilities::FileDescriptor& fileDescriptor,
                                    off_t rangeStart,
                                    off_t contentLength) {
  if (rangeStart > 0) {
    ::lseek(fileDescriptor.get(), rangeStart, SEEK_SET);
  }
  constexpr size_t kFileReadBufferSize = 1024 * 1024;
  std::vector<char> fileBuffer(kFileReadBufferSize);
  off_t remaining = contentLength;
  while (remaining > 0) {
    size_t toRead = (remaining < static_cast<off_t>(fileBuffer.size()))
                        ? static_cast<size_t>(remaining)
                        : fileBuffer.size();
    ssize_t bytesRead = ::read(fileDescriptor.get(), fileBuffer.data(), toRead);
    if (bytesRead <= 0) {
      break;
    }
    if (!this->sendAllBytes( fileBuffer.data(), static_cast<size_t>(bytesRead))) {
      return false;
    }
    remaining -= bytesRead;
  }
  return true;
}

void ClientConnection::sendSimpleResponse(int status,
                                          const std::string& reason,
                                          const std::string& body,
                                          bool keepAlive) {
  std::ostringstream responseStream;
  responseStream << "HTTP/1.1 " << status << " " << reason << "\r\n"
      << "Content-Type: text/plain; charset=utf-8\r\n"
      << "Content-Length: " << body.size() << "\r\n"
      << "Connection: " << (keepAlive ? "keep-alive" : "close") << "\r\n"
      << "\r\n"
      << body;
  std::string resp = responseStream.str();
  this->sendAllBytes( resp.data(), resp.size());
}
