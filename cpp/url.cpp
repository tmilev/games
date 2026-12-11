#include "url.h"
#include "string_utilities.h"

namespace {

void parseQueryPair(
  const std::string& pair,
  std::unordered_map<std::string, std::string>& queryParametersOut
) {
  if (pair.empty()) {
    return;
  }
  size_t equalsPosition = pair.find('=');
  std::string rawKey = (equalsPosition == std::string::npos) ? pair : pair.substr(0, equalsPosition);
  std::string rawValue = (equalsPosition == std::string::npos) ? "" : pair.substr(equalsPosition + 1);

  std::string decodedKey;
  if (!StringUtilities::urlDecode(rawKey, decodedKey)) {
    decodedKey = rawKey;
  }
  std::string decodedValue;
  if (!StringUtilities::urlDecode(rawValue, decodedValue)) {
    decodedValue = rawValue;
  }
  if (!decodedKey.empty()) {
    queryParametersOut[decodedKey] = decodedValue;
  }
}

}  // namespace

Url Url::parse(const std::string& rawUrl) {
  Url result;
  size_t queryStartPosition = rawUrl.find('?');
  result.rawPath_ = (queryStartPosition == std::string::npos)
                        ? rawUrl
                        : rawUrl.substr(0, queryStartPosition);
  result.pathValid_ = StringUtilities::urlDecode(result.rawPath_, result.decodedPath_) &&
                      !result.decodedPath_.empty() &&
                      result.decodedPath_[0] == '/';

  if (queryStartPosition == std::string::npos) {
    return result;
  }

  std::string query = rawUrl.substr(queryStartPosition + 1);
  for (const std::string& pair : StringUtilities::split(query, '&')) {
    parseQueryPair(pair, result.queryParameters_);
  }
  return result;
}

bool Url::hasQueryParameter(const std::string& key) const {
  return this->queryParameters_.find(key) != this->queryParameters_.end();
}

std::string Url::queryParameter(const std::string& key) const {
  auto it = this->queryParameters_.find(key);
  if (it == this->queryParameters_.end()) {
    return "";
  }
  return it->second;
}
