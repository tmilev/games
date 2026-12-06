#include "configuration.h"
#include "http_server.h"

#include <arpa/inet.h>
#include <cassert>
#include <cctype>
#include <cstring>
#include <iostream>
#include <netinet/in.h>
#include <sstream>
#include <string>
#include <sys/socket.h>
#include <thread>
#include <unistd.h>

namespace {

std::string sendHttpRequest(uint16_t port, const std::string& rawRequest) {
  int fd = ::socket(AF_INET, SOCK_STREAM, 0);
  assert(fd >= 0);

  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(port);
  assert(::inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr) == 1);
  assert(::connect(fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) == 0);

  size_t sent = 0;
  while (sent < rawRequest.size()) {
    ssize_t n = ::send(fd, rawRequest.data() + sent, rawRequest.size() - sent, 0);
    assert(n > 0);
    sent += static_cast<size_t>(n);
  }

  std::string response;
  char buf[4096];
  while (true) {
    ssize_t n = ::recv(fd, buf, sizeof(buf), 0);
    if (n <= 0) {
      break;
    }
    response.append(buf, static_cast<size_t>(n));
  }
  ::close(fd);
  return response;
}

int parseStatusCode(const std::string& response) {
  size_t sp1 = response.find(' ');
  assert(sp1 != std::string::npos);
  return std::atoi(response.c_str() + sp1 + 1);
}

std::string findHeader(const std::string& response, const std::string& headerNameLower) {
  size_t headerEnd = response.find("\r\n\r\n");
  std::string headers = (headerEnd == std::string::npos) ? response : response.substr(0, headerEnd);
  std::istringstream stream(headers);
  std::string line;
  while (std::getline(stream, line)) {
    if (!line.empty() && line.back() == '\r') {
      line.pop_back();
    }
    size_t colon = line.find(':');
    if (colon == std::string::npos) {
      continue;
    }
    std::string key = line.substr(0, colon);
    for (size_t i = 0; i < key.size(); ++i) {
      key[i] = static_cast<char>(std::tolower(static_cast<unsigned char>(key[i])));
    }
    if (key == headerNameLower) {
      size_t valStart = colon + 1;
      while (valStart < line.size() && line[valStart] == ' ') {
        ++valStart;
      }
      return line.substr(valStart);
    }
  }
  return "";
}

void testStaticServingAndSecurity(uint16_t port) {
  std::string rootResp = sendHttpRequest(port, "GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(rootResp) == 200);

  std::string jsResp = sendHttpRequest(port, "HEAD /drpg/src/game.js HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(jsResp) == 200);
  assert(findHeader(jsResp, "content-type").find("application/javascript") == 0);

  std::string notFoundResp = sendHttpRequest(port, "GET /does_not_exist_12345 HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(notFoundResp) == 404);

  std::string traversalResp = sendHttpRequest(port, "GET /../../../../../../../../etc/passwd HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(traversalResp) == 403);
}

void testEtagAndRange(uint16_t port) {
  std::string headResp = sendHttpRequest(port, "HEAD /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(headResp) == 200);
  std::string etag = findHeader(headResp, "etag");
  assert(!etag.empty());

  std::string notModResp = sendHttpRequest(
    port,
    "GET /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nIf-None-Match: " + etag + "\r\nConnection: close\r\n\r\n"
  );
  assert(parseStatusCode(notModResp) == 304);

  std::string rangeResp = sendHttpRequest(
    port,
    "GET /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nRange: bytes=0-15\r\nConnection: close\r\n\r\n"
  );
  assert(parseStatusCode(rangeResp) == 206);
}

}  // namespace

int main() {
  ServerConfiguration config;
  config.host = "127.0.0.1";
  config.httpPort = 18778;
  config.httpsPort = 0;
  config.rootDir = "../games";
  config.redirectHttpToHttps = false;

  HttpServer server(config);
  assert(server.start());
  std::thread serverThread(&HttpServer::run, &server);

  testStaticServingAndSecurity(server.httpPort());
  testEtagAndRange(server.httpPort());

  server.stop();
  serverThread.join();
  std::cout << "All webserver tests passed!\n";
  return 0;
}
