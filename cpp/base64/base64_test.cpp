#include "base64.h"

#include <cassert>
#include <iostream>
#include <string>
#include <vector>

namespace {

std::vector<unsigned char> toBytes(const std::string& s) {
  return std::vector<unsigned char>(s.begin(), s.end());
}

void testStandardBase64() {
  assert(base64::encode(toBytes("")) == "");
  assert(base64::encode(toBytes("f")) == "Zg==");
  assert(base64::encode(toBytes("fo")) == "Zm8=");
  assert(base64::encode(toBytes("foo")) == "Zm9v");
  assert(base64::encode(toBytes("foobar")) == "Zm9vYmFy");

  std::vector<unsigned char> binary = {0xFB, 0xFF, 0xBF};
  assert(base64::encode(binary) == "+/+/");
  assert(base64::decode("+/+/") == binary);
  assert(base64::decode("Zm9v") == toBytes("foo"));
  assert(base64::decode("Zm8=") == toBytes("fo"));
  assert(base64::decode("Zg==") == toBytes("f"));
}

void testBase64Url() {
  assert(base64::encodeUrl(toBytes("")) == "");
  assert(base64::encodeUrl(toBytes("f")) == "Zg");
  assert(base64::encodeUrl(toBytes("fo")) == "Zm8");
  assert(base64::encodeUrl(toBytes("foo")) == "Zm9v");

  std::vector<unsigned char> binary = {0xFB, 0xFF, 0xBF};
  assert(base64::encodeUrl(binary) == "-_-_");
  assert(base64::decode("-_-_") == binary);
  assert(base64::decode("Zm8") == toBytes("fo"));
  assert(base64::decode("Zg") == toBytes("f"));
}

}  // namespace

int main() {
  testStandardBase64();
  testBase64Url();
  std::cout << "All base64 tests passed!\n";
  return 0;
}
