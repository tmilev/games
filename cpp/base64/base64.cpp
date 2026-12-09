#include "base64.h"

#include <array>

namespace base64 {

namespace {
const char kStandardTable[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const char kUrlTable[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

std::string encodeWithTable(
  const std::vector<unsigned char>& bytes,
  const char* table,
  bool pad
) {
  std::string out;
  out.reserve(((bytes.size() + 2) / 3) * 4);
  for (size_t i = 0; i < bytes.size(); i += 3) {
    unsigned int b0 = bytes[i];
    unsigned int b1 = (i + 1 < bytes.size()) ? bytes[i + 1] : 0;
    unsigned int b2 = (i + 2 < bytes.size()) ? bytes[i + 2] : 0;
    unsigned int triple = (b0 << 16) | (b1 << 8) | b2;
    out.push_back(table[(triple >> 18) & 0x3F]);
    out.push_back(table[(triple >> 12) & 0x3F]);
    if (i + 1 < bytes.size()) {
      out.push_back(table[(triple >> 6) & 0x3F]);
    } else if (pad) {
      out.push_back('=');
    }
    if (i + 2 < bytes.size()) {
      out.push_back(table[triple & 0x3F]);
    } else if (pad) {
      out.push_back('=');
    }
  }
  return out;
}
constexpr std::array<int, 256> buildDecodeTable() {
  std::array<int, 256> table{};
  for (int i = 0; i < 256; ++i) {
    table[i] = -1;
  }
  for (int i = 0; i < 64; ++i) {
    table[static_cast<unsigned char>(kStandardTable[i])] = i;
  }
  table[static_cast<unsigned char>('-')] = 62;
  table[static_cast<unsigned char>('_')] = 63;
  return table;
}

constexpr std::array<int, 256> kDecodeTable = buildDecodeTable();
}  // namespace

std::string encode(const std::vector<unsigned char>& bytes) {
  return encodeWithTable(bytes, kStandardTable, true);
}

std::vector<uint8_t> decode(const std::string& input) {
  std::vector<uint8_t> out;
  int val = 0;
  int valb = -8;
  for (unsigned char c : input) {
    int d = kDecodeTable[c];
    if (d == -1) {
      continue;
    }
    val = (val << 6) + d;
    valb += 6;
    if (valb >= 0) {
      out.push_back(static_cast<uint8_t>((val >> valb) & 0xFF));
      valb -= 8;
    }
  }
  return out;
}

std::string encodeUrl(const std::vector<unsigned char>& bytes) {
  return encodeWithTable(bytes, kUrlTable, false);
}

}  // namespace base64
