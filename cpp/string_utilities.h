#pragma once

#include <cstddef>
#include <string>
#include <vector>

namespace StringUtilities {

std::string trim(const std::string& s);
std::string toLower(const std::string& s);
int hexVal(char c);
bool urlDecode(const std::string& in, std::string& out);
std::string bytesToHex(const unsigned char* data, size_t len);
bool hexToBytes(const std::string& hex, std::vector<unsigned char>& out);

}  // namespace StringUtilities
