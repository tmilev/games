#pragma once

#include <string>

namespace StringUtilities {

std::string trim(const std::string& s);
std::string toLower(const std::string& s);
int hexVal(char c);
bool urlDecode(const std::string& in, std::string& out);

}  // namespace StringUtilities
