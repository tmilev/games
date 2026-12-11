#include "thread_pool.h"

ThreadPool::ThreadPool(size_t workerCount) {
  this->workers_.reserve(workerCount);
  for (size_t i = 0; i < workerCount; ++i) {
    this->workers_.emplace_back(&ThreadPool::workerLoop, this);
  }
}

ThreadPool::~ThreadPool() {
  this->stop();
}

bool ThreadPool::enqueueTaskLockGuarded(std::function<void()> task) {
  std::lock_guard<std::mutex> lock(this->mutex_);
  if (this->stopping_) {
    return false;
  }
  this->tasks_.push(std::move(task));
  return true;
}

bool ThreadPool::markStoppingLockGuarded() {
  std::lock_guard<std::mutex> lock(this->mutex_);
  if (this->stopping_) {
    return false;
  }
  this->stopping_ = true;
  return true;
}

void ThreadPool::enqueue(std::function<void()> task) {
  if (!this->enqueueTaskLockGuarded(std::move(task))) {
    return;
  }
  this->condition_.notify_one();
}

void ThreadPool::stop() {
  if (!this->markStoppingLockGuarded()) {
    return;
  }
  this->condition_.notify_all();
  for (std::thread& worker : this->workers_) {
    if (worker.joinable()) {
      worker.join();
    }
  }
}

bool ThreadPool::dequeueTask(std::function<void()>& taskOut) {
  std::unique_lock<std::mutex> lock(this->mutex_);
  this->condition_.wait(lock, [this]() {
    return !this->tasks_.empty() || this->stopping_;
  });
  if (this->tasks_.empty()) {
    return false;
  }
  taskOut = std::move(this->tasks_.front());
  this->tasks_.pop();
  return true;
}

void ThreadPool::workerLoop() {
  std::function<void()> task;
  while (this->dequeueTask(task)) {
    task();
  }
}
