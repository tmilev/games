#pragma once

#include <string>
#include <unistd.h>
#include <vector>

namespace FileUtilities {

class FileDescriptor {
public:
  explicit FileDescriptor(int descriptor = -1) : descriptor_(descriptor) {}
  ~FileDescriptor() {
    if (this->descriptor_ >= 0) {
      ::close(this->descriptor_);
    }
  }

  FileDescriptor(const FileDescriptor&) = delete;
  FileDescriptor& operator=(const FileDescriptor&) = delete;

  bool isValid() const { return this->descriptor_ >= 0; }
  int get() const { return this->descriptor_; }

private:
  int descriptor_ = -1;
};

// Resolves `path` using ::realpath() and stores the result in `resolvedOut`.
// Returns false on failure (leaving `resolvedOut` empty).
bool resolveRealPath(const std::string& path, std::string& resolvedOut);

// Lists entries in `dirPath` (excluding "." and ".."), appending "/" to
// subdirectories, sorted lexicographically. Returns false if opendir() fails.
bool listDirectory(const std::string& dirPath, std::vector<std::string>& entriesOut);

// Writes `content` to `path`, or logs an error and aborts the process on failure.
void writeStringToFileOrCrash(const std::string& path, const std::string& content);

}  // namespace FileUtilities
