#pragma once

#include <string>
#include <sys/types.h>

class HeaderParser {
public:
  // Parses a single-range HTTP Range header ("bytes=start-end", "bytes=start-",
  // or "bytes=-suffix") against `fileSize`. Returns false if invalid or out of bounds.
  static bool parseRange(const std::string& header, off_t fileSize, off_t& start, off_t& end);
};
