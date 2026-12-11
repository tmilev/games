#include "string_utilities.h"

#include <cassert>
#include <iostream>
#include <string>
#include <vector>

namespace {

void testSplitEmptyString() {
  std::vector<std::string> parts = StringUtilities::split("", '&');
  assert(parts.size() == 1);
  assert(parts[0].empty());
}

void testSplitDelimiterNotFound() {
  std::vector<std::string> parts = StringUtilities::split("hello", '&');
  assert(parts.size() == 1);
  assert(parts[0] == "hello");
}

void testSplitMultipleParts() {
  std::vector<std::string> parts = StringUtilities::split("a=1&b=2&c=3", '&');
  assert(parts.size() == 3);
  assert(parts[0] == "a=1");
  assert(parts[1] == "b=2");
  assert(parts[2] == "c=3");
}

void testSplitLeadingTrailingAndConsecutiveDelimiters() {
  std::vector<std::string> parts = StringUtilities::split("&a&&", '&');
  assert(parts.size() == 4);
  assert(parts[0].empty());
  assert(parts[1] == "a");
  assert(parts[2].empty());
  assert(parts[3].empty());
}

}  // namespace

int main() {
  testSplitEmptyString();
  testSplitDelimiterNotFound();
  testSplitMultipleParts();
  testSplitLeadingTrailingAndConsecutiveDelimiters();
  std::cout << "All string_utilities tests passed!" << std::endl;
  return 0;
}
