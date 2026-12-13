#pragma once

#include <map>
#include <string>

namespace HttpHeaders {

void parseHeaders(const std::string& headerBlock, std::map<std::string, std::string>& headersOut);
std::map<std::string, std::string> parseHeaders(const std::string& headerBlock);

}  // namespace HttpHeaders
