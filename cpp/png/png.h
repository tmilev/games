#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace png {

struct Image {
  uint32_t width = 0;
  uint32_t height = 0;
  std::vector<uint8_t> rgba;  // Row-major, 4 bytes per pixel (R, G, B, A).
};

// Decodes PNG bytes into an RGBA8 image. Returns false and populates outError on failure.
bool decode(const std::vector<uint8_t>& pngBytes, Image& outImage, std::string* outError = nullptr);

// Reads and decodes a PNG file from disk into an RGBA8 image.
bool decodeFile(const std::string& path, Image& outImage, std::string* outError = nullptr);

}  // namespace png
