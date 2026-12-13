#include "http_headers.h"
#include "https_client.h"

#include <arpa/inet.h>
#include <cassert>
#include <cstring>
#include <iostream>
#include <netinet/in.h>
#include <string>
#include <sys/socket.h>
#include <thread>
#include <unistd.h>

namespace {

void testConstructRequestAndToString() {
  std::map<std::string, std::string> headers = {{"X-Test", "1"}};
  HttpsClient::OutgoingRequest req = HttpsClient::constructRequest(
      "example.com", "8080", "POST", "/api/test", headers, "hello", false);
  assert(req.host == "example.com");
  assert(req.port == "8080");
  assert(req.method == "POST");
  assert(req.path == "/api/test");
  assert(!req.useTls);

  std::string raw = req.toString();
  assert(raw.find("POST /api/test HTTP/1.1\r\n") == 0);
  assert(raw.find("Host: example.com\r\n") != std::string::npos);
  assert(raw.find("Content-Length: 5\r\n") != std::string::npos);
  assert(raw.find("X-Test: 1\r\n") != std::string::npos);
  assert(raw.find("\r\n\r\nhello") != std::string::npos);
}

void testParseHeaders() {
  std::string raw =
      "HTTP/1.1 200 OK\r\n"
      "Content-Type:   application/json \r\n"
      "X-Custom-Header: value\r\n";
  std::map<std::string, std::string> headers = HttpHeaders::parseHeaders(raw);
  assert(headers.size() == 2);
  assert(headers["content-type"] == "application/json");
  assert(headers["x-custom-header"] == "value");

  std::map<std::string, std::string> out;
  HttpHeaders::parseHeaders(raw, out);
  assert(out == headers);
}

int startLoopbackServer(const std::string& rawResponse, bool keepOpen) {
  int serverFd = ::socket(AF_INET, SOCK_STREAM, 0);
  assert(serverFd >= 0);

  int opt = 1;
  ::setsockopt(serverFd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  addr.sin_port = 0;
  assert(::bind(serverFd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == 0);
  assert(::listen(serverFd, 1) == 0);

  socklen_t len = sizeof(addr);
  assert(::getsockname(serverFd, reinterpret_cast<sockaddr*>(&addr), &len) == 0);
  int port = ntohs(addr.sin_port);

  std::thread([serverFd, rawResponse, keepOpen]() {
    int clientFd = ::accept(serverFd, nullptr, nullptr);
    if (clientFd >= 0) {
      char buf[1024];
      ::recv(clientFd, buf, sizeof(buf), 0);
      ::send(clientFd, rawResponse.data(), rawResponse.size(), 0);
      if (keepOpen) {
        std::this_thread::sleep_for(std::chrono::milliseconds(200));
      }
      ::close(clientFd);
    }
    ::close(serverFd);
  }).detach();

  return port;
}

void testHttpContentLengthKeepAlive() {
  std::string respPayload =
      "HTTP/1.1 200 OK\r\n"
      "Content-Length: 13\r\n"
      "Content-Type: text/plain\r\n"
      "\r\n"
      "Hello, world!";
  int port = startLoopbackServer(respPayload, true);

  HttpsClient::OutgoingRequest req = HttpsClient::constructRequest(
      "127.0.0.1", std::to_string(port), "GET", "/hello", {}, "", false);
  HttpsClient::Response resp;
  assert(HttpsClient::request(req, resp));
  assert(resp.status == 200);
  assert(resp.body == "Hello, world!");
  assert(resp.headers["content-type"] == "text/plain");
}

void testHttpChunkedResponse() {
  std::string respPayload =
      "HTTP/1.1 200 OK\r\n"
      "Transfer-Encoding: chunked\r\n"
      "\r\n"
      "5\r\nHello\r\n"
      "6\r\n World\r\n"
      "0\r\n\r\n";
  int port = startLoopbackServer(respPayload, false);

  HttpsClient::OutgoingRequest req = HttpsClient::constructRequest(
      "127.0.0.1", std::to_string(port), "GET", "/chunked", {}, "", false);
  HttpsClient::Response resp;
  assert(HttpsClient::request(req, resp));
  assert(resp.status == 200);
  assert(resp.body == "Hello World");
}

}  // namespace

int main() {
  testConstructRequestAndToString();
  testParseHeaders();
  testHttpContentLengthKeepAlive();
  testHttpChunkedResponse();
  std::cout << "All https_client tests passed!\n";
  return 0;
}
