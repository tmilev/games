#include "base64.h"

namespace base64 {

namespace {
const char kTable[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
}  // namespace

std::string encode(const std::vector<unsigned char>& bytes) {
  std::string out;
  out.reserve(((bytes.size() + 2) / 3) * 4);
  for (size_t i = 0; i < bytes.size(); i += 3) {
    unsigned int b0 = bytes[i];
    unsigned int b1 = (i + 1 < bytes.size()) ? bytes[i + 1] : 0;
    unsigned int b2 = (i + 2 < bytes.size()) ? bytes[i + 2] : 0;
    unsigned int triple = (b0 << 16) | (b1 << 8) | b2;
    out.push_back(kTable[(triple >> 18) & 0x3F]);
    out.push_back(kTable[(triple >> 12) & 0x3F]);
    out.push_back((i + 1 < bytes.size()) ? kTable[(triple >> 6) & 0x3F] : '=');
    out.push_back((i + 2 < bytes.size()) ? kTable[triple & 0x3F] : '=');
  }
  return out;
}

std::vector<uint8_t> decode(const std::string& input) {
  std::vector<int> T(256, -1);
  for (int i = 0; i < 64; ++i) {
    T[static_cast<unsigned char>(kTable[i])] = i;
  }

  std::vector<uint8_t> out;
  int val = 0;
  int valb = -8;
  for (unsigned char c : input) {
    if (T[c] == -1) {
      continue;
    }
    val = (val << 6) + T[c];
    valb += 6;
    if (valb >= 0) {
      out.push_back(static_cast<uint8_t>((val >> valb) & 0xFF));
      valb -= 8;
    }
  }
  return out;
}

}  // namespace base64
