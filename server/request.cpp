#include "request.h"
#include "string_utilities.h"

#include <cstdlib>
#include <sstream>

void IncomingRequest::clear() {
  this->rawHeaders_.clear();
  this->method_.clear();
  this->target_.clear();
  this->version_.clear();
  this->headers_.clear();
}

bool IncomingRequest::parseHeaders(const std::string& rawHeaders,
                           int& errorStatus,
                           std::string& errorReason,
                           std::string& errorBody) {
  this->clear();
  this->rawHeaders_ = rawHeaders;

  std::istringstream headersStream(rawHeaders);
  std::string requestLine;
  if (!std::getline(headersStream, requestLine)) {
    errorStatus = 400;
    errorReason = "Bad Request";
    errorBody = "Empty request\n";
    return false;
  }
  requestLine = StringUtilities::trim(requestLine);

  std::istringstream lineStream(requestLine);
  if (!(lineStream >> this->method_ >> this->target_ >> this->version_)) {
    errorStatus = 400;
    errorReason = "Bad Request";
    errorBody = "Malformed request line\n";
    return false;
  }

  std::string line;
  while (std::getline(headersStream, line)) {
    size_t colon = line.find(':');
    if (colon != std::string::npos) {
      std::string key = StringUtilities::toLower(StringUtilities::trim(line.substr(0, colon)));
      std::string value = StringUtilities::trim(line.substr(colon + 1));
      this->headers_[key] = value;
    }
  }
  return true;
}

bool IncomingRequest::hasHeader(const std::string& key) const {
  return this->headers_.find(key) != this->headers_.end();
}

std::string IncomingRequest::headerValue(const std::string& key) const {
  auto it = this->headers_.find(key);
  if (it == this->headers_.end()) {
    return "";
  }
  return it->second;
}

bool IncomingRequest::keepAlive() const {
  bool result = (this->version_ == "HTTP/1.1");
  auto connectionIterator = this->headers_.find("connection");
  if (connectionIterator != this->headers_.end()) {
    std::string connectionValue = StringUtilities::toLower(connectionIterator->second);
    if (connectionValue == "close") {
      result = false;
    } else if (connectionValue == "keep-alive") {
      result = true;
    }
  }
  return result;
}

bool IncomingRequest::parseRange(off_t fileSize, off_t& start, off_t& end) const {
  if (fileSize <= 0) {
    return false;
  }
  std::string header = this->headerValue("range");
  if (header.empty()) {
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
  std::string startStr = StringUtilities::trim(spec.substr(0, dash));
  std::string endStr = StringUtilities::trim(spec.substr(dash + 1));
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
