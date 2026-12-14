#pragma once

#include <string>
#include <vector>

namespace ProcessUtilities {

/**
 * Run a command in a child process, inheriting the parent's stdout/stderr,
 * and return its exit code.
 */
int runCommand(const std::vector<std::string>& args);

/**
 * Run a command in a child process, capture its combined stdout and stderr
 * into `output`, and return its exit code.
 */
int runCommandCapture(const std::vector<std::string>& args, std::string& output);

}  // namespace ProcessUtilities
