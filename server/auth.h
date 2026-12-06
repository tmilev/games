#pragma once

#include <map>
#include <string>

#include "configuration.h"
#include "database/database.h"

namespace Auth {

std::string generateRandomHex(size_t numBytes);
std::string hashPassword(const std::string& password, const std::string& saltHex);
bool verifyPassword(
  const std::string& password,
  const std::string& saltHex,
  const std::string& expectedHashHex
);

bool handleApiRequest(
  database::Database& db,
  const ServerConfiguration& config,
  bool isHttps,
  const std::string& method,
  const std::string& path,
  const std::string& rawTarget,
  const std::map<std::string, std::string>& headers,
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut,
  std::string& redirectLocationOut
);

}  // namespace Auth
