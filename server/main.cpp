#include "runner.h"

#include <chrono>

int main(int argc, char** argv) {
  auto startTime = std::chrono::steady_clock::now();
  return runServer(argc, argv, startTime);
}
