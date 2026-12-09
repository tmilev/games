#pragma once

#include <map>
#include <string>

namespace HttpsClient {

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
