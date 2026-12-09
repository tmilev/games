#ifndef SERVER_ACME_CHALLENGES_H
#define SERVER_ACME_CHALLENGES_H

#include <mutex>
#include <string>
#include <unordered_map>

// Thread-safe store of active ACME (Automatic Certificate Management Environment,
// RFC 8555) HTTP-01 challenge responses served at /.well-known/acme-challenge/<token>.
class AcmeChallenges {
 public:
  void set(const std::string& token, const std::string& keyAuthorization) {
    std::lock_guard<std::mutex> lock(this->mutex_);
    this->challenges_[token] = keyAuthorization;
  }

  void clear(const std::string& token) {
    std::lock_guard<std::mutex> lock(this->mutex_);
    this->challenges_.erase(token);
  }

  std::string get(const std::string& token) const {
    std::lock_guard<std::mutex> lock(this->mutex_);
    auto it = this->challenges_.find(token);
    return (it != this->challenges_.end()) ? it->second : "";
  }

 private:
  mutable std::mutex mutex_;
  // Maps challenge token -> keyAuthorization. 
  // Stored as a map so multiple SANs
  // (Subject Alternative Names, 
  // e.g. somesite.org and www.somesite.org) on a single
  // certificate can be verified concurrently.
  std::unordered_map<std::string, std::string> challenges_;
};

#endif  // SERVER_ACME_CHALLENGES_H
