#pragma once

#include <string>

namespace FileUtilities {

// Resolves `path` using ::realpath() and stores the result in `resolvedOut`.
// Returns false on failure (leaving `resolvedOut` empty).
bool resolveRealPath(const std::string& path, std::string& resolvedOut);

}  // namespace FileUtilities
