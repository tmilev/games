#include "runner.h"
#include "signals.h"

#include <chrono>

int main(int argc, char** argv) {
  Signals::installFatalSignalHandlers();
  auto startTime = std::chrono::steady_clock::now();
  return runServer(argc, argv, startTime);
}
