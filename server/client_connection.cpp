#include "client_connection.h"
#include "header_parser.h"
#include "string_utilities.h"

#include <cerrno>
#include <cstdlib>
#include <fcntl.h>
#include <iostream>
#include <sstream>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
#include <unordered_map>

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
  std::string ext = toLower(path.substr(dot));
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
  std::ostringstream oss;
  oss << "\"" << std::hex << static_cast<unsigned long long>(st.st_mtime)
      << "-" << static_cast<unsigned long long>(st.st_size) << "\"";
  return oss.str();
}

}  // namespace

ClientConnection::ClientConnection(int clientFd,
                                   const std::string& clientAddress,
                                   const ServerConfig& config,
                                   const std::string& canonicalRoot,
                                   const std::atomic<bool>& serverRunning)
    : clientFd_(clientFd),
      clientAddress_(clientAddress),
      config_(config),
      canonicalRoot_(canonicalRoot),
      serverRunning_(serverRunning) {
  struct timeval tv {};
  tv.tv_sec = 5;
  tv.tv_usec = 0;
  ::setsockopt(clientFd_, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
  ::setsockopt(clientFd_, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
}

ClientConnection::~ClientConnection() {
  if (this->clientFd_ >= 0) {
    ::close(clientFd_);
    this->clientFd_ = -1;
  }
}

void ClientConnection::run() {
  while (this->serverRunning_.load()) {
    if (!processNextRequest()) {
      return;
    }
  }
}

bool ClientConnection::processNextRequest() {
  std::string rawHeaders;
  if (!readRawHeaders(rawHeaders)) {
    return false;
  }

  std::string method;
  std::string target;
  std::unordered_map<std::string, std::string> headers;
  if (!parseRequest(rawHeaders, method, target, headers)) {
    return false;
  }

  return handleRequest(method, target, headers) && this->keepAlive_;
}

bool ClientConnection::readRawHeaders(std::string& rawHeaders) {
  size_t headerEnd = this->buffer_.find("\r\n\r\n");
  while (headerEnd == std::string::npos) {
    if (this->buffer_.size() > 16384) {
      sendSimpleResponse(431, "Request Header Fields Too Large", "Headers too large\n", false);
      return false;
    }
    char chunk[4096];
    ssize_t n = ::recv(this->clientFd_, chunk, sizeof(chunk), 0);
    if (n <= 0) {
      return false;
    }
    this->buffer_.append(chunk, static_cast<size_t>(n));
    headerEnd = this->buffer_.find("\r\n\r\n");
  }
  rawHeaders = this->buffer_.substr(0, headerEnd);
  this->buffer_.erase(0, headerEnd + 4);
  return true;
}

bool ClientConnection::parseRequest(const std::string& rawHeaders,
                                    std::string& method,
                                    std::string& target,
                                    std::unordered_map<std::string, std::string>& headers) {
  std::istringstream iss(rawHeaders);
  std::string requestLine;
  if (!std::getline(iss, requestLine)) {
    sendSimpleResponse(400, "Bad Request", "Empty request\n", false);
    return false;
  }
  requestLine = trim(requestLine);

  std::istringstream lineStream(requestLine);
  std::string version;
  if (!(lineStream >> method >> target >> version)) {
    sendSimpleResponse(400, "Bad Request", "Malformed request line\n", false);
    return false;
  }

  std::string line;
  while (std::getline(iss, line)) {
    size_t colon = line.find(':');
    if (colon != std::string::npos) {
      std::string key = toLower(trim(line.substr(0, colon)));
      std::string val = trim(line.substr(colon + 1));
      headers[key] = val;
    }
  }

  this->keepAlive_ = (version == "HTTP/1.1");
  auto connIt = headers.find("connection");
  if (connIt != headers.end()) {
    std::string connVal = toLower(connIt->second);
    if (connVal == "close") {
      this->keepAlive_ = false;
    } else if (connVal == "keep-alive") {
      this->keepAlive_ = true;
    }
  }
  return true;
}

bool ClientConnection::handleRequest(const std::string& method,
                                     const std::string& target,
                                     const std::unordered_map<std::string, std::string>& headers) {
  if (method != "GET" && method != "HEAD") {
    sendSimpleResponse(405, "Method Not Allowed", "Method not allowed\n", this->keepAlive_);
    return true;
  }

  size_t qPos = target.find('?');
  std::string rawPath = (qPos == std::string::npos) ? target : target.substr(0, qPos);
  std::string decodedPath;
  if (!urlDecode(rawPath, decodedPath) || decodedPath.empty() || decodedPath[0] != '/') {
    sendSimpleResponse(400, "Bad Request", "Invalid path\n", this->keepAlive_);
    return true;
  }

  std::string resolvedPath;
  struct stat fileStat {};
  if (!resolveFilePath(decodedPath, method, resolvedPath, fileStat)) {
    return true;
  }

  std::string etag = makeEtag(fileStat);
  auto inmIt = headers.find("if-none-match");
  if (inmIt != headers.end() && inmIt->second == etag) {
    return sendNotModified(etag, method, decodedPath);
  }

  return sendFileResponse(resolvedPath, method, decodedPath, fileStat, etag, headers);
}

bool ClientConnection::resolveFilePath(const std::string& decodedPath,
                                       const std::string& method,
                                       std::string& resolvedPath,
                                       struct stat& fileStat) {
  std::string candidate = this->canonicalRoot_ + decodedPath;
  char* resolved = ::realpath(candidate.c_str(), nullptr);
  if (!resolved) {
    sendSimpleResponse(404, "Not Found", "Not found\n", this->keepAlive_);
    if (this->config_.verbose) {
      std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> 404\n";
    }
    return false;
  }
  resolvedPath.assign(resolved);
  ::free(resolved);

  bool insideRoot = (resolvedPath == this->canonicalRoot_) ||
                    (resolvedPath.size() > this->canonicalRoot_.size() &&
                     resolvedPath.compare(0, this->canonicalRoot_.size(), this->canonicalRoot_) == 0 &&
                     resolvedPath[this->canonicalRoot_.size()] == '/');
  if (!insideRoot) {
    sendSimpleResponse(403, "Forbidden", "Forbidden\n", this->keepAlive_);
    if (this->config_.verbose) {
      std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> 403\n";
    }
    return false;
  }

  if (::stat(resolvedPath.c_str(), &fileStat) != 0) {
    sendSimpleResponse(404, "Not Found", "Not found\n", this->keepAlive_);
    return false;
  }

  if (S_ISDIR(fileStat.st_mode)) {
    std::string indexPath = resolvedPath + "/index.html";
    if (::stat(indexPath.c_str(), &fileStat) != 0 || !S_ISREG(fileStat.st_mode)) {
      sendSimpleResponse(404, "Not Found", "Not found\n", this->keepAlive_);
      return false;
    }
    resolvedPath = indexPath;
  } else if (!S_ISREG(fileStat.st_mode)) {
    sendSimpleResponse(403, "Forbidden", "Forbidden\n", this->keepAlive_);
    return false;
  }

  return true;
}

bool ClientConnection::sendNotModified(const std::string& etag,
                                       const std::string& method,
                                       const std::string& decodedPath) {
  std::ostringstream oss;
  oss << "HTTP/1.1 304 Not Modified\r\n"
      << "ETag: " << etag << "\r\n"
      << "Cache-Control: no-cache\r\n"
      << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n\r\n";
  std::string resp = oss.str();
  bool ok = sendAll(this->clientFd_, resp.data(), resp.size());
  if (this->config_.verbose) {
    std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> 304\n";
  }
  return ok;
}

bool ClientConnection::sendRangeNotSatisfiable(off_t fileSize) {
  std::ostringstream oss;
  oss << "HTTP/1.1 416 Range Not Satisfiable\r\n"
      << "Content-Range: bytes */" << fileSize << "\r\n"
      << "Content-Length: 0\r\n"
      << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n\r\n";
  std::string resp = oss.str();
  return sendAll(this->clientFd_, resp.data(), resp.size());
}

bool ClientConnection::sendFileResponse(const std::string& resolvedPath,
                                        const std::string& method,
                                        const std::string& decodedPath,
                                        const struct stat& fileStat,
                                        const std::string& etag,
                                        const std::unordered_map<std::string, std::string>& headers) {
  off_t fileSize = fileStat.st_size;
  off_t rangeStart = 0;
  off_t rangeEnd = (fileSize > 0) ? (fileSize - 1) : 0;
  bool isPartial = false;

  auto rangeIt = headers.find("range");
  if (rangeIt != headers.end()) {
    if (!HeaderParser::parseRange(rangeIt->second, fileSize, rangeStart, rangeEnd)) {
      sendRangeNotSatisfiable(fileSize);
      return true;
    }
    isPartial = true;
  }

  int fileFd = ::open(resolvedPath.c_str(), O_RDONLY);
  if (fileFd < 0) {
    sendSimpleResponse(500, "Internal Server Error", "Failed to open file\n", this->keepAlive_);
    return true;
  }

  off_t contentLen = (fileSize == 0) ? 0 : (rangeEnd - rangeStart + 1);
  std::ostringstream hdr;
  hdr << "HTTP/1.1 " << (isPartial ? "206 Partial Content" : "200 OK") << "\r\n"
      << "Content-Type: " << mimeTypeForPath(resolvedPath) << "\r\n"
      << "Content-Length: " << contentLen << "\r\n"
      << "Accept-Ranges: bytes\r\n"
      << "ETag: " << etag << "\r\n"
      << "Cache-Control: no-cache\r\n"
      << "Connection: " << (this->keepAlive_ ? "keep-alive" : "close") << "\r\n";
  if (isPartial) {
    hdr << "Content-Range: bytes " << rangeStart << "-" << rangeEnd << "/" << fileSize << "\r\n";
  }
  hdr << "\r\n";

  std::string hdrStr = hdr.str();
  if (!sendAll(this->clientFd_, hdrStr.data(), hdrStr.size())) {
    ::close(fileFd);
    return false;
  }

  if (method == "GET" && contentLen > 0) {
    if (rangeStart > 0) {
      ::lseek(fileFd, rangeStart, SEEK_SET);
    }
    char fileBuf[16384];
    off_t remaining = contentLen;
    while (remaining > 0) {
      size_t toRead = (remaining < static_cast<off_t>(sizeof(fileBuf)))
                          ? static_cast<size_t>(remaining)
                          : sizeof(fileBuf);
      ssize_t r = ::read(fileFd, fileBuf, toRead);
      if (r <= 0) {
        break;
      }
      if (!sendAll(this->clientFd_, fileBuf, static_cast<size_t>(r))) {
        ::close(fileFd);
        return false;
      }
      remaining -= r;
    }
  }

  ::close(fileFd);
  if (this->config_.verbose) {
    std::cout << this->clientAddress_ << " " << method << " " << decodedPath << " -> " << (isPartial ? 206 : 200) << "\n";
  }
  return true;
}

void ClientConnection::sendSimpleResponse(int status,
                                          const std::string& reason,
                                          const std::string& body,
                                          bool keepAlive) {
  std::ostringstream oss;
  oss << "HTTP/1.1 " << status << " " << reason << "\r\n"
      << "Content-Type: text/plain; charset=utf-8\r\n"
      << "Content-Length: " << body.size() << "\r\n"
      << "Connection: " << (keepAlive ? "keep-alive" : "close") << "\r\n"
      << "\r\n"
      << body;
  std::string resp = oss.str();
  sendAll(this->clientFd_, resp.data(), resp.size());
}
