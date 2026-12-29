#pragma once

#include "png.h"

#include <cstdint>

namespace png {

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

// Compares two RGBA8 images pixel-by-pixel with per-channel tolerance.
DiffResult compareImages(const Image& a, const Image& b, uint8_t channelTolerance = 0);

}  // namespace png
