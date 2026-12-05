#include "header_parser.h"
#include "string_utilities.h"

#include <cstdlib>

bool HeaderParser::parseRange(const std::string& header, off_t fileSize, off_t& start, off_t& end) {
  if (fileSize <= 0) {
    return false;
  }
  const std::string prefix = "bytes=";
  if (header.rfind(prefix, 0) != 0) {
    return false;
  }
  std::string spec = header.substr(prefix.size());
  if (spec.find(',') != std::string::npos) {
    return false;
  }
  size_t dash = spec.find('-');
  if (dash == std::string::npos) {
    return false;
  }
  std::string startStr = trim(spec.substr(0, dash));
  std::string endStr = trim(spec.substr(dash + 1));
  if (startStr.empty() && endStr.empty()) {
    return false;
  }
  if (startStr.empty()) {
    long long suffix = std::atoll(endStr.c_str());
    if (suffix <= 0) {
      return false;
    }
    start = (suffix >= fileSize) ? 0 : (fileSize - static_cast<off_t>(suffix));
    end = fileSize - 1;
    return true;
  }
  start = static_cast<off_t>(std::atoll(startStr.c_str()));
  if (start < 0 || start >= fileSize) {
    return false;
  }
  if (endStr.empty()) {
    end = fileSize - 1;
  } else {
    end = static_cast<off_t>(std::atoll(endStr.c_str()));
    if (end < start) {
      return false;
    }
    if (end >= fileSize) {
      end = fileSize - 1;
    }
  }
  return true;
}
