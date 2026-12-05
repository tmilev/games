#include "file_utilities.h"

#include <algorithm>
#include <cstdlib>
#include <dirent.h>
#include <fstream>
#include <iostream>
#include <sys/stat.h>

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

bool listDirectory(const std::string& dirPath, std::vector<std::string>& entriesOut) {
  entriesOut.clear();
  DIR* dir = ::opendir(dirPath.c_str());
  if (dir == nullptr) {
    return false;
  }

  struct dirent* entry = nullptr;
  while ((entry = ::readdir(dir)) != nullptr) {
    std::string name(entry->d_name);
    if (name == "." || name == "..") {
      continue;
    }
    struct stat entryStat {};
    std::string fullPath = dirPath + "/" + name;
    if (::stat(fullPath.c_str(), &entryStat) == 0 && S_ISDIR(entryStat.st_mode)) {
      name += "/";
    }
    entriesOut.push_back(name);
  }
  ::closedir(dir);
  std::sort(entriesOut.begin(), entriesOut.end());
  return true;
}

void writeStringToFileOrCrash(const std::string& path, const std::string& content) {
  std::ofstream output(path);
  if (!output.is_open() || !(output << content)) {
    std::cerr << "Fatal: failed to write file: " << path << "\n";
    std::abort();
  }
}

}  // namespace FileUtilities
