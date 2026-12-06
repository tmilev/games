#pragma once

#include <chrono>
#include <condition_variable>
#include <ctime>
#include <mutex>
#include <string>

namespace TimeUtilities {

// Sleeps for a given duration unless interrupted by `stop()`.
class InterruptibleSleeper {
 public:
  // Sleeps for `duration`. Returns true if the full duration elapsed,
  // or false if `stop()` was called.
  template <typename Rep, typename Period>
  bool sleepFor(std::chrono::duration<Rep, Period> duration) {
    std::unique_lock<std::mutex> lock(this->mutex_);
    return !this->conditionVariable_.wait_for(
      lock, duration, [this]() { return this->stopped_; }
    );
  }

  void stop() {
    {
      std::lock_guard<std::mutex> lock(this->mutex_);
      this->stopped_ = true;
    }
    this->conditionVariable_.notify_all();
  }

  void reset() {
    std::lock_guard<std::mutex> lock(this->mutex_);
    this->stopped_ = false;
  }

 private:
  std::mutex mutex_;
  std::condition_variable conditionVariable_;
  bool stopped_ = false;
};

inline std::string formatLocalNow(const char* format) {
  std::time_t now = std::time(nullptr);
  std::tm tmNow{};
  localtime_r(&now, &tmNow);
  char buf[64]{};
  std::strftime(buf, sizeof(buf), format, &tmNow);
  return std::string(buf);
}

}  // namespace TimeUtilities
