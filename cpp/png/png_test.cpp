#include "png.h"
#include "png_diffing.h"

#include <cassert>
#include <iostream>
#include <string>
#include <vector>

namespace {

void testDecodeRepoPngs() {
  png::Image hero;
  std::string err;
  bool ok = png::decodeFile("../../games/drpg/assets/hero/hero.png", hero, &err);
  assert(ok && err.empty());
  assert(hero.width == 32 && hero.height == 32);
  assert(hero.rgba.size() == static_cast<size_t>(hero.width) * hero.height * 4);

  png::Image walkRef;
  ok = png::decodeFile("../../games/drpg/tests/data/reference/final_frame_test_walk_character.png", walkRef, &err);
  assert(ok && err.empty());
  assert(walkRef.width == 1024 && walkRef.height == 768);
  assert(walkRef.rgba.size() == static_cast<size_t>(walkRef.width) * walkRef.height * 4);

  // Verify self-comparison produces zero diff.
  png::DiffResult same = png::compareImages(walkRef, walkRef, 0);
  assert(!same.sizeMismatch);
  assert(same.totalPixels == 1024ULL * 768ULL);
  assert(same.diffPixels == 0);
  assert(same.maxChannelDiff == 0);
}

void testCompareImagesTolerance() {
  png::Image a{2, 2, {
    10, 20, 30, 255,  40, 50, 60, 255,
    70, 80, 90, 255,  100, 110, 120, 255
  }};
  png::Image b = a;
  b.rgba[0] = 14;   // +4 within tolerance 5
  b.rgba[4] = 48;   // +8 exceeds tolerance 5

  png::DiffResult res = png::compareImages(a, b, 5);
  assert(!res.sizeMismatch);
  assert(res.totalPixels == 4);
  assert(res.diffPixels == 1);
  assert(res.maxChannelDiff == 8);

  png::Image smaller{1, 2, {10, 20, 30, 255, 70, 80, 90, 255}};
  png::DiffResult mismatch = png::compareImages(a, smaller, 5);
  assert(mismatch.sizeMismatch);
}

void testInvalidPngs() {
  png::Image img;
  std::string err;
  assert(!png::decode({1, 2, 3, 4}, img, &err));
  assert(!err.empty());

  err.clear();
  assert(!png::decode({137, 80, 78, 71, 13, 10, 26, 10, 0, 0}, img, &err));
  assert(!err.empty());
}

}  // namespace

int main() {
  testDecodeRepoPngs();
  testCompareImagesTolerance();
  testInvalidPngs();
  std::cout << "PNG_TEST_PASS\n";
  return 0;
}
