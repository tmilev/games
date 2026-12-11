#pragma once

#include <string>
#include <unordered_map>

// Parses a request target or URL into its path and query parameters.
class Url {
 public:
  static Url parse(const std::string& rawUrl);

  const std::string& rawPath() const { return this->rawPath_; }
  const std::string& decodedPath() const { return this->decodedPath_; }
  bool isPathValid() const { return this->pathValid_; }

  bool hasQueryParameter(const std::string& key) const;
  std::string queryParameter(const std::string& key) const;

 private:
  std::string rawPath_;
  std::string decodedPath_;
  bool pathValid_ = false;
  std::unordered_map<std::string, std::string> queryParameters_;
};
