#include "png_diffing.h"

#include <cstdlib>

namespace png {

DiffResult compareImages(const Image& a, const Image& b, uint8_t channelTolerance) {
  DiffResult result;
  result.widthA = a.width;
  result.heightA = a.height;
  result.widthB = b.width;
  result.heightB = b.height;

  if (a.width != b.width || a.height != b.height ||
      a.rgba.size() != b.rgba.size() ||
      a.rgba.size() != static_cast<size_t>(a.width) * a.height * 4) {
    result.sizeMismatch = true;
    return result;
  }

  result.totalPixels = static_cast<uint64_t>(a.width) * a.height;
  for (size_t i = 0; i < a.rgba.size(); i += 4) {
    uint8_t pixelMaxDiff = 0;
    for (int c = 0; c < 4; ++c) {
      uint8_t diff = static_cast<uint8_t>(std::abs(static_cast<int>(a.rgba[i + c]) - static_cast<int>(b.rgba[i + c])));
      if (diff > pixelMaxDiff) {
        pixelMaxDiff = diff;
      }
    }
    if (pixelMaxDiff > result.maxChannelDiff) {
      result.maxChannelDiff = pixelMaxDiff;
    }
    if (pixelMaxDiff > channelTolerance) {
      result.diffPixels++;
    }
  }
  return result;
}

}  // namespace png
