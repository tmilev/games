#include "https_client.h"

#include <cctype>
#include <cstdlib>
#include <cstring>
#include <netdb.h>
#include <openssl/ssl.h>
#include <sstream>
#include <sys/socket.h>
#include <sys/types.h>
#include <unistd.h>

namespace HttpsClient {

namespace {

int connectTcp(const std::string& host, const std::string& port, std::string* errorOut) {
  struct addrinfo hints {};
  hints.ai_family = AF_UNSPEC;
  hints.ai_socktype = SOCK_STREAM;

  struct addrinfo* res = nullptr;
  int rc = ::getaddrinfo(host.c_str(), port.c_str(), &hints, &res);
  if (rc != 0 || res == nullptr) {
    if (errorOut != nullptr) {
      *errorOut = std::string("getaddrinfo failed: ") + gai_strerror(rc);
    }
    return -1;
  }

  int sockFd = -1;
  for (struct addrinfo* p = res; p != nullptr; p = p->ai_next) {
    sockFd = ::socket(p->ai_family, p->ai_socktype, p->ai_protocol);
    if (sockFd < 0) {
      continue;
    }
    if (::connect(sockFd, p->ai_addr, p->ai_addrlen) == 0) {
      break;
    }
    ::close(sockFd);
    sockFd = -1;
  }
  ::freeaddrinfo(res);

  if (sockFd < 0 && errorOut != nullptr) {
    *errorOut = "Failed to connect to " + host + ":" + port;
  }
  return sockFd;
}

std::string decodeChunkedBody(const std::string& raw) {
  std::string out;
  size_t pos = 0;
  while (pos < raw.size()) {
    size_t lineEnd = raw.find("\r\n", pos);
    if (lineEnd == std::string::npos) {
      break;
    }
    std::string hexLen = raw.substr(pos, lineEnd - pos);
    size_t semi = hexLen.find(';');
    if (semi != std::string::npos) {
      hexLen = hexLen.substr(0, semi);
    }
    size_t chunkLen = static_cast<size_t>(std::strtoull(hexLen.c_str(), nullptr, 16));
    pos = lineEnd + 2;
    if (chunkLen == 0) {
      break;
    }
    if (pos + chunkLen > raw.size()) {
      out.append(raw, pos, raw.size() - pos);
      break;
    }
    out.append(raw, pos, chunkLen);
    pos += chunkLen + 2;
  }
  return out;
}

}  // namespace

bool request(
  const std::string& host,
  const std::string& port,
  const std::string& method,
  const std::string& path,
  const std::map<std::string, std::string>& headers,
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut,
  std::string* errorOut,
  std::map<std::string, std::string>* responseHeadersOut
) {
  int sockFd = connectTcp(host, port, errorOut);
  if (sockFd < 0) {
    return false;
  }

  SSL_CTX* ctx = SSL_CTX_new(TLS_client_method());
  if (ctx == nullptr) {
    ::close(sockFd);
    if (errorOut != nullptr) {
      *errorOut = "SSL_CTX_new failed";
    }
    return false;
  }
  SSL_CTX_set_default_verify_paths(ctx);

  SSL* ssl = SSL_new(ctx);
  if (ssl == nullptr) {
    SSL_CTX_free(ctx);
    ::close(sockFd);
    if (errorOut != nullptr) {
      *errorOut = "SSL_new failed";
    }
    return false;
  }

  SSL_set_tlsext_host_name(ssl, host.c_str());
  SSL_set_fd(ssl, sockFd);
  if (SSL_connect(ssl) != 1) {
    SSL_free(ssl);
    SSL_CTX_free(ctx);
    ::close(sockFd);
    if (errorOut != nullptr) {
      *errorOut = "SSL_connect failed";
    }
    return false;
  }

  std::ostringstream req;
  req << method << " " << path << " HTTP/1.1\r\n"
      << "Host: " << host << "\r\n"
      << "Connection: close\r\n";
  for (auto it = headers.begin(); it != headers.end(); ++it) {
    req << it->first << ": " << it->second << "\r\n";
  }
  if (!body.empty()) {
    req << "Content-Length: " << body.size() << "\r\n";
  }
  req << "\r\n" << body;

  std::string reqStr = req.str();
  size_t totalSent = 0;
  while (totalSent < reqStr.size()) {
    int written = SSL_write(ssl, reqStr.data() + totalSent, static_cast<int>(reqStr.size() - totalSent));
    if (written <= 0) {
      SSL_free(ssl);
      SSL_CTX_free(ctx);
      ::close(sockFd);
      if (errorOut != nullptr) {
        *errorOut = "SSL_write failed";
      }
      return false;
    }
    totalSent += static_cast<size_t>(written);
  }

  std::string rawResp;
  char buf[4096];
  while (true) {
    int n = SSL_read(ssl, buf, sizeof(buf));
    if (n <= 0) {
      break;
    }
    rawResp.append(buf, static_cast<size_t>(n));
  }

  SSL_shutdown(ssl);
  SSL_free(ssl);
  SSL_CTX_free(ctx);
  ::close(sockFd);

  size_t headerEnd = rawResp.find("\r\n\r\n");
  if (headerEnd == std::string::npos) {
    if (errorOut != nullptr) {
      *errorOut = "Invalid HTTP response";
    }
    return false;
  }

  std::string headerBlock = rawResp.substr(0, headerEnd);
  std::string rawBody = rawResp.substr(headerEnd + 4);

  statusOut = 0;
  size_t firstLineEnd = headerBlock.find("\r\n");
  std::string statusLine = (firstLineEnd == std::string::npos)
    ? headerBlock
    : headerBlock.substr(0, firstLineEnd);
  size_t sp1 = statusLine.find(' ');
  if (sp1 != std::string::npos) {
    statusOut = std::atoi(statusLine.c_str() + sp1 + 1);
  }

  if (responseHeadersOut != nullptr && firstLineEnd != std::string::npos) {
    responseHeadersOut->clear();
    size_t pos = firstLineEnd + 2;
    while (pos < headerBlock.size()) {
      size_t lineEnd = headerBlock.find("\r\n", pos);
      std::string line = (lineEnd == std::string::npos)
        ? headerBlock.substr(pos)
        : headerBlock.substr(pos, lineEnd - pos);
      size_t colon = line.find(':');
      if (colon != std::string::npos) {
        std::string key = line.substr(0, colon);
        for (size_t i = 0; i < key.size(); ++i) {
          key[i] = static_cast<char>(std::tolower(static_cast<unsigned char>(key[i])));
        }
        size_t valStart = colon + 1;
        while (valStart < line.size() && (line[valStart] == ' ' || line[valStart] == '\t')) {
          ++valStart;
        }
        (*responseHeadersOut)[key] = line.substr(valStart);
      }
      if (lineEnd == std::string::npos) {
        break;
      }
      pos = lineEnd + 2;
    }
  }

  std::string lowerHeaders = headerBlock;
  for (size_t i = 0; i < lowerHeaders.size(); ++i) {
    lowerHeaders[i] = static_cast<char>(std::tolower(static_cast<unsigned char>(lowerHeaders[i])));
  }
  if (lowerHeaders.find("transfer-encoding: chunked") != std::string::npos) {
    responseBodyOut = decodeChunkedBody(rawBody);
  } else {
    responseBodyOut = std::move(rawBody);
  }
  return true;
}

bool request(
  const OutgoingRequest& req,
  int& statusOut,
  std::string& responseBodyOut,
  std::string* errorOut,
  std::map<std::string, std::string>* responseHeadersOut
) {
  return request(
    req.host,
    req.port,
    req.method,
    req.path,
    req.headers,
    req.body,
    statusOut,
    responseBodyOut,
    errorOut,
    responseHeadersOut
  );
}

}  // namespace HttpsClient
