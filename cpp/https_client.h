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
};

bool request(
  const OutgoingRequest& req,
  int& statusOut,
  std::string& responseBodyOut,
  std::string* errorOut = nullptr,
  std::map<std::string, std::string>* responseHeadersOut = nullptr
);

bool request(
  const std::string& host,
  const std::string& port,
  const std::string& method,
  const std::string& path,
  const std::map<std::string, std::string>& headers,
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut,
  std::string* errorOut = nullptr,
  std::map<std::string, std::string>* responseHeadersOut = nullptr
);

}  // namespace HttpsClient
