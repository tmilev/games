#pragma once

#include <string>
#include "json.h"

namespace tools {

// Loads and parses a JSON file into `outJson`.
// If `optional` is true and `path` is empty or does not exist, returns true
// (leaving `outJson` untouched). On open or parse failure, populates `outError`
// (when non-null) and returns false.
bool loadJsonFile(const std::string& path, json::JsonElement& outJson,
                  bool optional = false, std::string* outError = nullptr);

}  // namespace tools
