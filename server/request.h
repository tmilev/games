#pragma once

#include <map>
#include <string>
#include <sys/types.h>

class IncomingRequest {
public:
  void clear();
  bool parseHeaders(const std::string& rawHeaders, int& errorStatus, std::string& errorReason, std::string& errorBody);

  const std::string& rawHeaders() const { return this->rawHeaders_; }
  const std::string& method() const { return this->method_; }
  const std::string& target() const { return this->target_; }
  const std::string& version() const { return this->version_; }
  const std::map<std::string, std::string>& headers() const { return this->headers_; }
  const std::string& body() const { return this->body_; }
  void setBody(std::string body) { this->body_ = std::move(body); }

  bool hasHeader(const std::string& key) const;
  std::string headerValue(const std::string& key) const;
  bool keepAlive() const;

  // Parses a single-range HTTP Range header ("bytes=start-end", "bytes=start-",
  // or "bytes=-suffix") against `fileSize`. Returns false if invalid or out of bounds.
  bool parseRange(off_t fileSize, off_t& start, off_t& end) const;

private:
  std::string rawHeaders_;
  std::string method_;
  std::string target_;
  std::string version_;
  std::map<std::string, std::string> headers_;
  std::string body_;
};
