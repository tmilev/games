#include "signals.h"

#include <csignal>
#include <cstring>
#include <ctime>
#include <execinfo.h>
#include <unistd.h>

namespace Signals {

namespace {

void writeTwoDigits(char* out, int value) {
  out[0] = static_cast<char>('0' + ((value / 10) % 10));
  out[1] = static_cast<char>('0' + (value % 10));
}

// Uses only async-signal-safe calls (::write, stack buffers) because std::cout,
// std::string, or heap allocations can deadlock or crash inside a signal handler.
void handleFatalSignal(int signalNumber) {
  std::time_t now = ::time(nullptr);
  std::tm localTime{};
  localtime_r(&now, &localTime);
  char timePrefix[18] = "[00-00 00:00:00] ";
  writeTwoDigits(timePrefix + 1, localTime.tm_mon + 1);
  writeTwoDigits(timePrefix + 4, localTime.tm_mday);
  writeTwoDigits(timePrefix + 7, localTime.tm_hour);
  writeTwoDigits(timePrefix + 10, localTime.tm_min);
  writeTwoDigits(timePrefix + 13, localTime.tm_sec);
  ::write(STDERR_FILENO, timePrefix, sizeof(timePrefix) - 1);

  const char* prefix = "[FATAL] Caught signal ";
  ::write(STDERR_FILENO, prefix, std::strlen(prefix));

  char numberBuffer[16];
  int length = 0;
  int value = signalNumber;
  if (value == 0) {
    numberBuffer[length++] = '0';
  } else {
    char reversedDigits[16];
    int reversedLength = 0;
    while (value > 0 && reversedLength < 15) {
      reversedDigits[reversedLength++] = static_cast<char>('0' + (value % 10));
      value /= 10;
    }
    while (reversedLength > 0) {
      numberBuffer[length++] = reversedDigits[--reversedLength];
    }
  }
  numberBuffer[length++] = '\n';
  ::write(STDERR_FILENO, numberBuffer, static_cast<size_t>(length));

  void* frames[32];
  int frameCount = ::backtrace(frames, 32);
  ::backtrace_symbols_fd(frames, frameCount, STDERR_FILENO);

  std::signal(signalNumber, SIG_DFL);
  std::raise(signalNumber);
}

}  // namespace

void installFatalSignalHandlers() {
  std::signal(SIGPIPE, SIG_IGN);
  std::signal(SIGSEGV, handleFatalSignal);
  std::signal(SIGABRT, handleFatalSignal);
  std::signal(SIGBUS, handleFatalSignal);
  std::signal(SIGFPE, handleFatalSignal);
  std::signal(SIGILL, handleFatalSignal);
}

}  // namespace Signals
