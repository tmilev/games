#include "configuration_utilities.h"

#include <filesystem>
#include <fstream>
#include <sstream>

namespace tools {

bool loadJsonFile(const std::string& path, json::JsonElement& outJson,
                  bool optional, std::string* outError) {
  if (optional && (path.empty() || !std::filesystem::exists(path))) {
    return true;
  }
  std::ifstream input(path);
  if (!input.is_open()) {
    if (outError != nullptr) {
      *outError = "Failed to open " + path;
    }
    return false;
  }
  std::ostringstream buffer;
  buffer << input.rdbuf();
  std::string parseError;
  if (!json::JsonElement::parse(buffer.str(), outJson, &parseError)) {
    if (outError != nullptr) {
      *outError = "Invalid JSON in " + path + ": " + parseError;
    }
    return false;
  }
  return true;
}

}  // namespace tools
