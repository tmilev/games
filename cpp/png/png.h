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

struct DiffResult {
  bool sizeMismatch = false;
  uint32_t widthA = 0;
  uint32_t heightA = 0;
  uint32_t widthB = 0;
  uint32_t heightB = 0;
  uint64_t totalPixels = 0;
  uint64_t diffPixels = 0;
  uint8_t maxChannelDiff = 0;
};

// Decodes PNG bytes into an RGBA8 image. Returns false and populates outError on failure.
bool decode(const std::vector<uint8_t>& pngBytes, Image& outImage, std::string* outError = nullptr);

// Reads and decodes a PNG file from disk into an RGBA8 image.
bool decodeFile(const std::string& path, Image& outImage, std::string* outError = nullptr);

// Compares two RGBA8 images pixel-by-pixel with per-channel tolerance.
DiffResult compareImages(const Image& a, const Image& b, uint8_t channelTolerance = 0);

}  // namespace png
