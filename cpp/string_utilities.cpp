#include "string_utilities.h"

namespace StringUtilities {

std::string trim(const std::string& s) {
  size_t start = s.find_first_not_of(" \t\r\n");
  if (start == std::string::npos) {
    return "";
  }
  size_t end = s.find_last_not_of(" \t\r\n");
  return s.substr(start, end - start + 1);
}

std::string toLower(const std::string& s) {
  std::string out = s;
  for (size_t i = 0; i < out.size(); ++i) {
    if (out[i] >= 'A' && out[i] <= 'Z') {
      out[i] = static_cast<char>(out[i] - 'A' + 'a');
    }
  }
  return out;
}

int hexVal(char c) {
  if (c >= '0' && c <= '9') {
    return c - '0';
  }
  if (c >= 'a' && c <= 'f') {
    return c - 'a' + 10;
  }
  if (c >= 'A' && c <= 'F') {
    return c - 'A' + 10;
  }
  return -1;
}

bool urlDecode(const std::string& in, std::string& out) {
  out.clear();
  out.reserve(in.size());
  for (size_t i = 0; i < in.size(); ++i) {
    if (in[i] != '%') {
      out.push_back(in[i]);
      continue;
    }
    if (i + 2 >= in.size()) {
      return false;
    }
    int hi = hexVal(in[i + 1]);
    int lo = hexVal(in[i + 2]);
    if (hi < 0 || lo < 0) {
      return false;
    }
    char decoded = static_cast<char>((hi << 4) | lo);
    if (decoded == '\0') {
      return false;
    }
    out.push_back(decoded);
    i += 2;
  }
  return true;
}

std::vector<std::string> split(const std::string& input, char delimiter) {
  std::vector<std::string> parts;
  size_t start = 0;
  while (start <= input.size()) {
    size_t delimiterPosition = input.find(delimiter, start);
    if (delimiterPosition == std::string::npos) {
      parts.push_back(input.substr(start));
      break;
    }
    parts.push_back(input.substr(start, delimiterPosition - start));
    start = delimiterPosition + 1;
  }
  return parts;
}

std::string bytesToHex(const unsigned char* data, size_t len) {
  static const char hexDigits[] = "0123456789abcdef";
  std::string out;
  out.reserve(len * 2);
  for (size_t i = 0; i < len; ++i) {
    out.push_back(hexDigits[(data[i] >> 4) & 0x0F]);
    out.push_back(hexDigits[data[i] & 0x0F]);
  }
  return out;
}

bool hexToBytes(const std::string& hex, std::vector<unsigned char>& out) {
  if (hex.size() % 2 != 0) {
    return false;
  }
  out.clear();
  out.reserve(hex.size() / 2);
  for (size_t i = 0; i < hex.size(); i += 2) {
    int hi = hexVal(hex[i]);
    int lo = hexVal(hex[i + 1]);
    if (hi < 0 || lo < 0) {
      return false;
    }
    out.push_back(static_cast<unsigned char>((hi << 4) | lo));
  }
  return true;
}

}  // namespace StringUtilities
