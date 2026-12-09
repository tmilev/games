#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace base64 {

// Encodes bytes using standard Base64 (RFC 4648 §4, with '+' '/' and '=' padding).
std::string encode(const std::vector<unsigned char>& bytes);

// Encodes bytes using URL-safe Base64url (RFC 4648 §5, with '-' '_' and no '=' padding).
std::string encodeUrl(const std::vector<unsigned char>& bytes);

// Decodes a Base64 or Base64url-encoded string into raw bytes.
std::vector<uint8_t> decode(const std::string& input);

}  // namespace base64
