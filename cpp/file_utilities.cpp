#include "file_utilities.h"

#include <cstdlib>

namespace FileUtilities {

bool resolveRealPath(const std::string& path, std::string& resolvedOut) {
  resolvedOut.clear();
  char* resolved = ::realpath(path.c_str(), nullptr);
  if (resolved == nullptr) {
    return false;
  }
  resolvedOut.assign(resolved);
  ::free(resolved);
  return true;
}

}  // namespace FileUtilities
