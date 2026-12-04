#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace base64 {

std::string encode(const std::vector<unsigned char>& bytes);
std::vector<uint8_t> decode(const std::string& input);

}  // namespace base64
