#include "http_server.h"
#include "string_utilities.h"

#include <arpa/inet.h>
#include <cerrno>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <iostream>
#include <netinet/in.h>
#include <poll.h>
#include <sstream>
#include <sys/socket.h>
#include <sys/stat.h>
#include <thread>
#include <unistd.h>
#include <unordered_map>
#include <vector>

namespace {

int hexVal(char c) {
  if (c >= '0' && c <= '9') {
    return c - '0';
  }
  if (c >= 'a' && c <= 'f') {
    return c - 'a' + 10;
  }
  if (c >= 'A' && c <= 'F') {
    return c - 'A' + 10;
  }
  return -1;
}

bool urlDecode(const std::string& in, std::string& out) {
  out.clear();
  out.reserve(in.size());
  for (size_t i = 0; i < in.size(); ++i) {
    if (in[i] == '%') {
      if (i + 2 >= in.size()) {
        return false;
      }
      int hi = hexVal(in[i + 1]);
      int lo = hexVal(in[i + 2]);
      if (hi < 0 || lo < 0) {
        return false;
      }
      char decoded = static_cast<char>((hi << 4) | lo);
      if (decoded == '\0') {
        return false;
      }
      out.push_back(decoded);
      i += 2;
    } else {
      out.push_back(in[i]);
    }
  }
  return true;
}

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

bool sendAll(int fd, const char* data, size_t len) {
  size_t sent = 0;
  while (sent < len) {
    ssize_t n = ::send(fd, data + sent, len - sent, MSG_NOSIGNAL);
    if (n <= 0) {
      if (n < 0 && errno == EINTR) {
        continue;
      }
      return false;
    }
    sent += static_cast<size_t>(n);
  }
  return true;
}

void sendSimpleResponse(int fd, int status, const std::string& reason, const std::string& body, bool keepAlive) {
  std::ostringstream oss;
  oss << "HTTP/1.1 " << status << " " << reason << "\r\n"
    << "Content-Type: text/plain; charset=utf-8\r\n"
    << "Content-Length: " << body.size() << "\r\n"
    << "Connection: " << (keepAlive ? "keep-alive" : "close") << "\r\n"
    << "\r\n"
    << body;
  std::string resp = oss.str();
  sendAll(fd, resp.data(), resp.size());
}

bool parseRangeHeader(const std::string& header, off_t fileSize, off_t& start, off_t& end) {
  if (fileSize <= 0) {
    return false;
  }
  const std::string prefix = "bytes=";
  if (header.rfind(prefix, 0) != 0) {
    return false;
  }
  std::string spec = header.substr(prefix.size());
  if (spec.find(',') != std::string::npos) {
    return false;
  }
  size_t dash = spec.find('-');
  if (dash == std::string::npos) {
    return false;
  }
  std::string startStr = trim(spec.substr(0, dash));
  std::string endStr = trim(spec.substr(dash + 1));
  if (startStr.empty() && endStr.empty()) {
    return false;
  }
  if (startStr.empty()) {
    long long suffix = std::atoll(endStr.c_str());
    if (suffix <= 0) {
      return false;
    }
    start = (suffix >= fileSize) ? 0 : (fileSize - static_cast<off_t>(suffix));
    end = fileSize - 1;
    return true;
  }
  start = static_cast<off_t>(std::atoll(startStr.c_str()));
  if (start < 0 || start >= fileSize) {
    return false;
  }
  if (endStr.empty()) {
    end = fileSize - 1;
  } else {
    end = static_cast<off_t>(std::atoll(endStr.c_str()));
    if (end < start) {
      return false;
    }
    if (end >= fileSize) {
      end = fileSize - 1;
    }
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

HttpServer::HttpServer(const ServerConfig& config) : config_(config) {}

HttpServer::~HttpServer() {
  stop();
}

bool HttpServer::start() {
  char* resolved = ::realpath(config_.rootDir.c_str(), nullptr);
  if (!resolved) {
    std::cerr << "Invalid root directory: " << config_.rootDir << " (" << std::strerror(errno) << ")\n";
    return false;
  }
  canonicalRoot_ = resolved;
  ::free(resolved);

  listenFd_ = ::socket(AF_INET, SOCK_STREAM, 0);
  if (listenFd_ < 0) {
    std::cerr << "socket() failed: " << std::strerror(errno) << "\n";
    return false;
  }

  int opt = 1;
  ::setsockopt(listenFd_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(config_.port);
  if (::inet_pton(AF_INET, config_.host.c_str(), &addr.sin_addr) != 1) {
    std::cerr << "Invalid bind host: " << config_.host << "\n";
    ::close(listenFd_);
    listenFd_ = -1;
    return false;
  }

  if (::bind(listenFd_, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) < 0) {
    std::cerr << "bind() failed: " << std::strerror(errno) << "\n";
    ::close(listenFd_);
    listenFd_ = -1;
    return false;
  }

  if (::listen(listenFd_, 128) < 0) {
    std::cerr << "listen() failed: " << std::strerror(errno) << "\n";
    ::close(listenFd_);
    listenFd_ = -1;
    return false;
  }

  socklen_t addrLen = sizeof(addr);
  if (::getsockname(listenFd_, reinterpret_cast<struct sockaddr*>(&addr), &addrLen) == 0) {
    boundPort_ = ntohs(addr.sin_port);
  } else {
    boundPort_ = config_.port;
  }

  running_.store(true);
  return true;
}

void HttpServer::run() {
  while (running_.load()) {
    struct pollfd pfd {};
    pfd.fd = listenFd_;
    pfd.events = POLLIN;
    int ret = ::poll(&pfd, 1, 200);
    if (ret < 0) {
      if (errno == EINTR) {
        continue;
      }
      break;
    }
    if (ret == 0 || !(pfd.revents & POLLIN)) {
      continue;
    }

    struct sockaddr_in clientAddr {};
    socklen_t clientLen = sizeof(clientAddr);
    int clientFd = ::accept(listenFd_, reinterpret_cast<struct sockaddr*>(&clientAddr), &clientLen);
    if (clientFd < 0) {
      if (errno == EINTR || errno == EAGAIN) {
        continue;
      }
      break;
    }

    char ipBuf[INET_ADDRSTRLEN] = {};
    ::inet_ntop(AF_INET, &clientAddr.sin_addr, ipBuf, sizeof(ipBuf));
    std::string ipStr(ipBuf);

    std::thread(&HttpServer::handleClient, this, clientFd, ipStr).detach();
  }
}

void HttpServer::stop() {
  running_.store(false);
  if (listenFd_ >= 0) {
    ::close(listenFd_);
    listenFd_ = -1;
  }
}

void HttpServer::handleClient(int clientFd, const std::string& clientAddr) {
  struct timeval tv {};
  tv.tv_sec = 5;
  tv.tv_usec = 0;
  ::setsockopt(clientFd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
  ::setsockopt(clientFd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));

  std::string buffer;
  for (int reqCount = 0; reqCount < 64 && running_.load(); ++reqCount) {
    size_t headerEnd = buffer.find("\r\n\r\n");
    while (headerEnd == std::string::npos) {
      if (buffer.size() > 16384) {
        sendSimpleResponse(clientFd, 431, "Request Header Fields Too Large", "Headers too large\n", false);
        ::close(clientFd);
        return;
      }
      char chunk[4096];
      ssize_t n = ::recv(clientFd, chunk, sizeof(chunk), 0);
      if (n <= 0) {
        ::close(clientFd);
        return;
      }
      buffer.append(chunk, static_cast<size_t>(n));
      headerEnd = buffer.find("\r\n\r\n");
    }

    std::string rawHeaders = buffer.substr(0, headerEnd);
    buffer.erase(0, headerEnd + 4);

    std::istringstream iss(rawHeaders);
    std::string requestLine;
    if (!std::getline(iss, requestLine)) {
      sendSimpleResponse(clientFd, 400, "Bad Request", "Empty request\n", false);
      break;
    }
    requestLine = trim(requestLine);

    std::istringstream lineStream(requestLine);
    std::string method;
    std::string target;
    std::string version;
    if (!(lineStream >> method >> target >> version)) {
      sendSimpleResponse(clientFd, 400, "Bad Request", "Malformed request line\n", false);
      break;
    }

    std::unordered_map<std::string, std::string> headers;
    std::string line;
    while (std::getline(iss, line)) {
      size_t colon = line.find(':');
      if (colon != std::string::npos) {
        std::string key = toLower(trim(line.substr(0, colon)));
        std::string val = trim(line.substr(colon + 1));
        headers[key] = val;
      }
    }

    bool keepAlive = (version == "HTTP/1.1");
    auto connIt = headers.find("connection");
    if (connIt != headers.end()) {
      std::string connVal = toLower(connIt->second);
      if (connVal == "close") {
        keepAlive = false;
      } else if (connVal == "keep-alive") {
        keepAlive = true;
      }
    }

    if (method != "GET" && method != "HEAD") {
      sendSimpleResponse(clientFd, 405, "Method Not Allowed", "Method not allowed\n", keepAlive);
      if (!keepAlive) {
        break;
      }
      continue;
    }

    size_t qPos = target.find('?');
    std::string rawPath = (qPos == std::string::npos) ? target : target.substr(0, qPos);
    std::string decodedPath;
    if (!urlDecode(rawPath, decodedPath) || decodedPath.empty() || decodedPath[0] != '/') {
      sendSimpleResponse(clientFd, 400, "Bad Request", "Invalid path\n", keepAlive);
      if (!keepAlive) {
        break;
      }
      continue;
    }

    std::string candidate = canonicalRoot_ + decodedPath;
    char* resolved = ::realpath(candidate.c_str(), nullptr);
    if (!resolved) {
      sendSimpleResponse(clientFd, 404, "Not Found", "Not found\n", keepAlive);
      if (config_.verbose) {
        std::cout << clientAddr << " " << method << " " << decodedPath << " -> 404\n";
      }
      if (!keepAlive) {
        break;
      }
      continue;
    }
    std::string resolvedStr(resolved);
    ::free(resolved);

    bool insideRoot = (resolvedStr == canonicalRoot_) ||
              (resolvedStr.size() > canonicalRoot_.size() &&
               resolvedStr.compare(0, canonicalRoot_.size(), canonicalRoot_) == 0 &&
               resolvedStr[canonicalRoot_.size()] == '/');
    if (!insideRoot) {
      sendSimpleResponse(clientFd, 403, "Forbidden", "Forbidden\n", keepAlive);
      if (config_.verbose) {
        std::cout << clientAddr << " " << method << " " << decodedPath << " -> 403\n";
      }
      if (!keepAlive) {
        break;
      }
      continue;
    }

    struct stat st {};
    if (::stat(resolvedStr.c_str(), &st) != 0) {
      sendSimpleResponse(clientFd, 404, "Not Found", "Not found\n", keepAlive);
      if (!keepAlive) {
        break;
      }
      continue;
    }

    if (S_ISDIR(st.st_mode)) {
      std::string indexPath = resolvedStr + "/index.html";
      if (::stat(indexPath.c_str(), &st) != 0 || !S_ISREG(st.st_mode)) {
        sendSimpleResponse(clientFd, 404, "Not Found", "Not found\n", keepAlive);
        if (!keepAlive) {
          break;
        }
        continue;
      }
      resolvedStr = indexPath;
    } else if (!S_ISREG(st.st_mode)) {
      sendSimpleResponse(clientFd, 403, "Forbidden", "Forbidden\n", keepAlive);
      if (!keepAlive) {
        break;
      }
      continue;
    }

    std::string etag = makeEtag(st);
    auto inmIt = headers.find("if-none-match");
    if (inmIt != headers.end() && inmIt->second == etag) {
      std::ostringstream oss;
      oss << "HTTP/1.1 304 Not Modified\r\n"
        << "ETag: " << etag << "\r\n"
        << "Cache-Control: no-cache\r\n"
        << "Connection: " << (keepAlive ? "keep-alive" : "close") << "\r\n\r\n";
      std::string resp = oss.str();
      sendAll(clientFd, resp.data(), resp.size());
      if (config_.verbose) {
        std::cout << clientAddr << " " << method << " " << decodedPath << " -> 304\n";
      }
      if (!keepAlive) {
        break;
      }
      continue;
    }

    off_t fileSize = st.st_size;
    off_t rangeStart = 0;
    off_t rangeEnd = (fileSize > 0) ? (fileSize - 1) : 0;
    bool isPartial = false;

    auto rangeIt = headers.find("range");
    if (rangeIt != headers.end()) {
      if (!parseRangeHeader(rangeIt->second, fileSize, rangeStart, rangeEnd)) {
        std::ostringstream oss;
        oss << "HTTP/1.1 416 Range Not Satisfiable\r\n"
          << "Content-Range: bytes */" << fileSize << "\r\n"
          << "Content-Length: 0\r\n"
          << "Connection: " << (keepAlive ? "keep-alive" : "close") << "\r\n\r\n";
        std::string resp = oss.str();
        sendAll(clientFd, resp.data(), resp.size());
        if (!keepAlive) {
          break;
        }
        continue;
      }
      isPartial = true;
    }

    int fileFd = ::open(resolvedStr.c_str(), O_RDONLY);
    if (fileFd < 0) {
      sendSimpleResponse(clientFd, 500, "Internal Server Error", "Failed to open file\n", keepAlive);
      if (!keepAlive) {
        break;
      }
      continue;
    }

    off_t contentLen = (fileSize == 0) ? 0 : (rangeEnd - rangeStart + 1);
    std::ostringstream hdr;
    hdr << "HTTP/1.1 " << (isPartial ? "206 Partial Content" : "200 OK") << "\r\n"
      << "Content-Type: " << mimeTypeForPath(resolvedStr) << "\r\n"
      << "Content-Length: " << contentLen << "\r\n"
      << "Accept-Ranges: bytes\r\n"
      << "ETag: " << etag << "\r\n"
      << "Cache-Control: no-cache\r\n"
      << "Connection: " << (keepAlive ? "keep-alive" : "close") << "\r\n";
    if (isPartial) {
      hdr << "Content-Range: bytes " << rangeStart << "-" << rangeEnd << "/" << fileSize << "\r\n";
    }
    hdr << "\r\n";

    std::string hdrStr = hdr.str();
    if (!sendAll(clientFd, hdrStr.data(), hdrStr.size())) {
      ::close(fileFd);
      break;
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
        if (!sendAll(clientFd, fileBuf, static_cast<size_t>(r))) {
          remaining = -1;
          break;
        }
        remaining -= r;
      }
      if (remaining < 0) {
        ::close(fileFd);
        break;
      }
    }

    ::close(fileFd);
    if (config_.verbose) {
      std::cout << clientAddr << " " << method << " " << decodedPath << " -> " << (isPartial ? 206 : 200) << "\n";
    }
    if (!keepAlive) {
      break;
    }
  }

  ::close(clientFd);
}
