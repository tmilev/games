#pragma once

#include <condition_variable>
#include <functional>
#include <mutex>
#include <queue>
#include <thread>
#include <vector>

// Fixed-size worker thread pool for short-lived HTTP/HTTPS connections.
class ThreadPool {
 public:
  explicit ThreadPool(size_t workerCount);
  ~ThreadPool();

  ThreadPool(const ThreadPool&) = delete;
  ThreadPool& operator=(const ThreadPool&) = delete;

  void enqueue(std::function<void()> task);
  void stop();

 private:
  bool enqueueTaskLockGuarded(std::function<void()> task);
  bool markStoppingLockGuarded();
  bool dequeueTask(std::function<void()>& taskOut);
  void workerLoop();

  std::vector<std::thread> workers_;
  std::queue<std::function<void()>> tasks_;
  std::mutex mutex_;
  std::condition_variable condition_;
  bool stopping_ = false;
};
