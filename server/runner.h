#pragma once

#include "configuration.h"

#include <atomic>
#include <chrono>
#include <string>

class ServerMonitor {
public:
  ServerMonitor(const std::string& executablePath, const ServerConfiguration& configuration, int pollIntervalMs = 1500);

  void runLoop();
  void stop();

private:
  std::string executablePath_;
  ServerConfiguration configuration_;
  int pollIntervalMs_;
  std::atomic<bool> active_{true};

  std::string buildServeCommand() const;
};

int runServer(int argc, char** argv, std::chrono::steady_clock::time_point startTime);
