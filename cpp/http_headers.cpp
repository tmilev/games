#include "http_headers.h"

#include <cctype>

namespace HttpHeaders {

namespace {

void parseHeaderLine(const std::string& line, std::map<std::string, std::string>& headersOut) {
  size_t colon = line.find(':');
  if (colon == std::string::npos) {
    return;
  }
  std::string key = line.substr(0, colon);
  for (size_t i = 0; i < key.size(); ++i) {
    key[i] = static_cast<char>(std::tolower(static_cast<unsigned char>(key[i])));
  }
  std::string value = line.substr(colon + 1);
  size_t valueStart = value.find_first_not_of(" \t");
  if (valueStart == std::string::npos) {
    value.clear();
  } else {
    size_t valueEnd = value.find_last_not_of(" \t");
    value = value.substr(valueStart, valueEnd - valueStart + 1);
  }
  headersOut[key] = value;
}

}  // namespace

void parseHeaders(const std::string& headerBlock, std::map<std::string, std::string>& headersOut) {
  headersOut.clear();
  size_t firstLineEnd = headerBlock.find("\r\n");
  if (firstLineEnd == std::string::npos) {
    return;
  }
  size_t position = firstLineEnd + 2;
  while (position < headerBlock.size()) {
    size_t nextLineEnd = headerBlock.find("\r\n", position);
    std::string line = (nextLineEnd == std::string::npos)
        ? headerBlock.substr(position)
        : headerBlock.substr(position, nextLineEnd - position);
    parseHeaderLine(line, headersOut);
    if (nextLineEnd == std::string::npos) {
      break;
    }
    position = nextLineEnd + 2;
  }
}

std::map<std::string, std::string> parseHeaders(const std::string& headerBlock) {
  std::map<std::string, std::string> headers;
  parseHeaders(headerBlock, headers);
  return headers;
}

}  // namespace HttpHeaders
