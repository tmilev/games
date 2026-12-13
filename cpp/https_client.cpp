#include "https_client.h"
#include "http_headers.h"

#include <cctype>
#include <cstdlib>
#include <cstring>
#include <netdb.h>
#include <openssl/ssl.h>
#include <sstream>
#include <sys/socket.h>
#include <sys/types.h>
#include <unistd.h>
#include <vector>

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


class HttpClient {
 public:
  ~HttpClient() {
    this->cleanup();
  }

  bool execute(const OutgoingRequest& outgoingRequest, Response& responseOut) {
    this->request_ = &outgoingRequest;
    this->response_ = &responseOut;
    if (!this->openConnection() || !this->sendRequest() || !this->readRawResponse()) {
      return false;
    }
    return this->parseResponse();
  }

 private:
  const OutgoingRequest* request_ = nullptr;
  Response* response_ = nullptr;
  int socketFd_ = -1;
  SSL_CTX* sslContext_ = nullptr;
  SSL* ssl_ = nullptr;
  std::string rawResponse_;
  size_t headerEnd_ = std::string::npos;

  bool fail(const std::string& message) {
    this->response_->error = message;
    return false;
  }

  bool openConnection() {
    this->socketFd_ = connectTcp(this->request_->host, this->request_->port, &this->response_->error);
    if (this->socketFd_ < 0) {
      return false;
    }
    if (!this->request_->useTls) {
      return true;
    }
    this->sslContext_ = SSL_CTX_new(TLS_client_method());
    if (this->sslContext_ == nullptr) {
      return this->fail("SSL_CTX_new failed");
    }
    SSL_CTX_set_default_verify_paths(this->sslContext_);
    this->ssl_ = SSL_new(this->sslContext_);
    if (this->ssl_ == nullptr) {
      return this->fail("SSL_new failed");
    }
    SSL_set_tlsext_host_name(this->ssl_, this->request_->host.c_str());
    SSL_set_fd(this->ssl_, this->socketFd_);
    if (SSL_connect(this->ssl_) != 1) {
      return this->fail("SSL_connect failed");
    }
    return true;
  }

  bool sendRequest() {
    const std::string requestString = this->request_->toString();
    size_t totalSent = 0;
    while (totalSent < requestString.size()) {
      int written = this->request_->useTls
          ? SSL_write(this->ssl_, requestString.data() + totalSent, static_cast<int>(requestString.size() - totalSent))
          : static_cast<int>(::send(this->socketFd_, requestString.data() + totalSent, requestString.size() - totalSent, 0));
      if (written <= 0) {
        return this->fail(this->request_->useTls ? "SSL_write failed" : "send failed");
      }
      totalSent += static_cast<size_t>(written);
    }
    return true;
  }

  void tryParseHeaders(bool& hasContentLength, size_t& contentLength) {
    if (this->headerEnd_ != std::string::npos) {
      return;
    }
    this->headerEnd_ = this->rawResponse_.find("\r\n\r\n");
    if (this->headerEnd_ == std::string::npos) {
      return;
    }
    this->response_->headers = HttpHeaders::parseHeaders(this->rawResponse_.substr(0, this->headerEnd_));
    auto contentLengthIterator = this->response_->headers.find("content-length");
    if (contentLengthIterator != this->response_->headers.end() && !contentLengthIterator->second.empty()) {
      hasContentLength = true;
      contentLength = static_cast<size_t>(std::strtoull(contentLengthIterator->second.c_str(), nullptr, 10));
    }
  }

  bool readRawResponse() {
    std::vector<char> buffer(65536);
    bool hasContentLength = false;
    size_t contentLength = 0;
    while (true) {
      int n = this->request_->useTls
          ? SSL_read(this->ssl_, buffer.data(), static_cast<int>(buffer.size()))
          : static_cast<int>(::recv(this->socketFd_, buffer.data(), buffer.size(), 0));
      if (n <= 0) {
        break;
      }
      this->rawResponse_.append(buffer.data(), static_cast<size_t>(n));
      this->tryParseHeaders(hasContentLength, contentLength);
      if (this->headerEnd_ != std::string::npos && hasContentLength &&
          this->rawResponse_.size() >= this->headerEnd_ + 4 + contentLength) {
        break;
      }
    }
    if (this->headerEnd_ == std::string::npos) {
      return this->fail("Invalid HTTP response");
    }
    return true;
  }

  bool parseResponse() {
    const std::string headerBlock = this->rawResponse_.substr(0, this->headerEnd_);
    const std::string rawBody = this->rawResponse_.substr(this->headerEnd_ + 4);

    this->response_->status = 0;
    size_t firstLineEnd = headerBlock.find("\r\n");
    std::string statusLine = (firstLineEnd == std::string::npos)
        ? headerBlock
        : headerBlock.substr(0, firstLineEnd);
    size_t firstSpace = statusLine.find(" ");
    if (firstSpace != std::string::npos) {
      this->response_->status = std::atoi(statusLine.c_str() + firstSpace + 1);
    }

    std::map<std::string, std::string>::const_iterator transferEncodingIterator = this->response_->headers.find("transfer-encoding");
    if (transferEncodingIterator != this->response_->headers.end() && transferEncodingIterator->second.find("chunked") != std::string::npos) {
      this->response_->body = decodeChunkedBody(rawBody);
    } else {
      this->response_->body = rawBody;
    }
    return true;
  }

  void cleanup() {
    if (this->ssl_ != nullptr) {
      SSL_shutdown(this->ssl_);
      SSL_free(this->ssl_);
      this->ssl_ = nullptr;
    }
    if (this->sslContext_ != nullptr) {
      SSL_CTX_free(this->sslContext_);
      this->sslContext_ = nullptr;
    }
    if (this->socketFd_ >= 0) {
      ::close(this->socketFd_);
      this->socketFd_ = -1;
    }
  }
};

}  // namespace

std::string OutgoingRequest::toString() const {
  std::ostringstream requestStream;
  requestStream << this->method << " " << this->path << " HTTP/1.1\r\n";
  requestStream << "Host: " << this->host << "\r\n";
  requestStream << "Connection: close\r\n";
  if (!this->body.empty()) {
    requestStream << "Content-Length: " << this->body.size() << "\r\n";
  }
  for (std::map<std::string, std::string>::const_iterator it = this->headers.begin();
       it != this->headers.end();
       ++it) {
    requestStream << it->first << ": " << it->second << "\r\n";
  }
  requestStream << "\r\n" << this->body;
  return requestStream.str();
}

bool request(const OutgoingRequest& outgoing, Response& responseOut) {
  HttpClient client;
  return client.execute(outgoing, responseOut);
}

OutgoingRequest constructRequest(
  const std::string& host,
  const std::string& port,
  const std::string& method,
  const std::string& path,
  const std::map<std::string, std::string>& headers,
  const std::string& body,
  bool useTls
) {
  OutgoingRequest outgoingRequest;
  outgoingRequest.host = host;
  outgoingRequest.port = port;
  outgoingRequest.method = method;
  outgoingRequest.path = path;
  outgoingRequest.headers = headers;
  outgoingRequest.body = body;
  outgoingRequest.useTls = useTls;
  return outgoingRequest;
}

}  // namespace HttpsClient
