#pragma once

#include <map>
#include <string>

namespace HttpsClient {

struct OutgoingRequest {
  std::string host;
  std::string port = "443";
  std::string method = "GET";
  std::string path = "/";
  std::map<std::string, std::string> headers;
  std::string body;
  bool useTls = true;

  std::string toString() const;
};

struct Response {
  int status = 0;
  std::string body;
  std::map<std::string, std::string> headers;
  std::string error;
};

OutgoingRequest constructRequest(
  const std::string& host,
  const std::string& port,
  const std::string& method,
  const std::string& path,
  const std::map<std::string, std::string>& headers = {},
  const std::string& body = "",
  bool useTls = true
);

bool request(const OutgoingRequest& outgoingRequest, Response& responseOut);

}  // namespace HttpsClient
