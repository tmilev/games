#pragma once

namespace Signals {

// Installs handlers for fatal signals (SIGSEGV, SIGABRT, SIGBUS, SIGFPE, SIGILL)
// that log a timestamped backtrace to stderr before re-raising.
// Also ignores SIGPIPE so writing to a closed client socket returns EPIPE instead
// of terminating the process.
void installFatalSignalHandlers();

}  // namespace Signals
