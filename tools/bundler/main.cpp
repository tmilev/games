#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include "base64.h"
#include "json.h"
#include "configuration_utilities.h"

bool startsWith(const std::string& str, const std::string& prefix) {
  return str.size() >= prefix.size() && str.compare(0, prefix.size(), prefix) == 0;
}

std::string trim(const std::string& str) {
  size_t start = 0;
  while (start < str.size() && (str[start] == ' ' || str[start] == '\t' || str[start] == '\r')) {
    ++start;
  }
  size_t end = str.size();
  while (end > start && (str[end - 1] == ' ' || str[end - 1] == '\t' || str[end - 1] == '\r')) {
    --end;
  }
  return str.substr(start, end - start);
}

std::string extractModuleKey(const std::string& pathStr) {
  return std::filesystem::path(pathStr).filename().string();
}

std::string rewriteImportLine(const std::string& trimmed) {
  size_t braceOpen = trimmed.find('{');
  size_t braceClose = trimmed.find('}');
  size_t fromPos = trimmed.find("from ");
  if (braceOpen == std::string::npos || braceClose == std::string::npos || fromPos == std::string::npos) {
    return "// " + trimmed;
  }
  std::string names = trimmed.substr(braceOpen, braceClose - braceOpen + 1);
  size_t q1 = trimmed.find_first_of("'\"", fromPos);
  size_t q2 = trimmed.find_first_of("'\"", q1 + 1);
  if (q1 == std::string::npos || q2 == std::string::npos) {
    return "// " + trimmed;
  }
  std::string target = extractModuleKey(trimmed.substr(q1 + 1, q2 - q1 - 1));
  return "const " + names + " = require('" + target + "');";
}

std::string extractExportedIdentifier(const std::string& afterExport) {
  // Expects: [async] function Name..., class Name..., const Name = ..., let Name = ..., var Name = ...
  std::istringstream iss(afterExport);
  std::string keyword;
  std::string name;
  iss >> keyword;
  if (keyword == "async") {
    iss >> keyword;
  }
  iss >> name;
  size_t cut = name.find_first_of("({=;:");
  if (cut != std::string::npos) {
    name = name.substr(0, cut);
  }
  return name;
}

std::string processModuleToFunction(const std::string& source) {
  std::istringstream iss(source);
  std::ostringstream out;
  std::vector<std::string> exportedNames;
  std::string line;

  while (std::getline(iss, line)) {
    std::string trimmed = trim(line);
    if (startsWith(trimmed, "import ")) {
      out << "  " << rewriteImportLine(trimmed) << "\n";
      continue;
    }
    if (startsWith(trimmed, "export ")) {
      size_t exportPos = line.find("export ");
      std::string rest = line.substr(exportPos + 7);
      std::string ident = extractExportedIdentifier(rest);
      if (!ident.empty()) {
        exportedNames.push_back(ident);
      }
      out << "  " << line.substr(0, exportPos) << rest << "\n";
      continue;
    }
    out << "  " << line << "\n";
  }

  for (size_t i = 0; i < exportedNames.size(); ++i) {
    out << "  exports." << exportedNames[i] << " = " << exportedNames[i] << ";\n";
  }
  return out.str();
}

bool endsWith(const std::string& str, const std::string& suffix) {
  if (str.size() < suffix.size()) {
    return false;
  }
  return str.compare(str.size() - suffix.size(), suffix.size(), suffix) == 0;
}

bool injectHeadScripts(const std::string& configPath, std::string& html) {
  json::JsonElement config;
  std::string err;
  if (!tools::loadJsonFile(configPath, config, true, &err)) {
    std::cerr << "[-] " << err << "\n";
    return false;
  }
  if (!config.isObject() || !config.contains("head_scripts") || !config["head_scripts"].isArray()) {
    return true;
  }
  std::ostringstream scripts;
  const auto& arr = config["head_scripts"].asArray();
  for (const auto& item : arr) {
    if (!item || !item->isString() || item->asString().empty()) {
      continue;
    }
    scripts << "  <script src=\"" << item->asString() << "\"></script>\n";
  }
  std::string injected = scripts.str();
  if (injected.empty()) {
    return true;
  }
  size_t headClose = html.find("</head>");
  if (headClose != std::string::npos) {
    html.insert(headClose, injected);
  }
  return true;
}

int buildHtml(const std::string& inHtmlPath, const std::string& outHtmlPath,
              const std::string& bundleName, const std::string& configPath) {
  std::ifstream inFile(inHtmlPath);
  if (!inFile.is_open()) {
    std::cerr << "[-] Failed to open input HTML: " << inHtmlPath << "\n";
    return 1;
  }
  std::ostringstream buffer;
  buffer << inFile.rdbuf();
  std::string html = buffer.str();

  if (!bundleName.empty()) {
    const std::string target = "drpg.bundle.js";
    size_t pos = html.find(target);
    if (pos != std::string::npos) {
      html.replace(pos, target.size(), bundleName);
    }
  }

  if (!injectHeadScripts(configPath, html)) {
    return 1;
  }

  std::ofstream outFile(outHtmlPath);
  if (!outFile.is_open()) {
    std::cerr << "[-] Failed to open output HTML: " << outHtmlPath << "\n";
    return 1;
  }
  outFile << html;
  std::cout << "[+] Generated HTML -> " << outHtmlPath << "\n";
  return 0;
}

int buildBase64JavascriptExport(const std::string& exportName, const std::string& inPath, const std::string& outPath) {
  std::ifstream inFile(inPath, std::ios::binary);
  if (!inFile.is_open()) {
    std::cerr << "[-] Failed to open input file: " << inPath << "\n";
    return 1;
  }
  std::vector<unsigned char> bytes((std::istreambuf_iterator<char>(inFile)), std::istreambuf_iterator<char>());
  std::ofstream outFile(outPath);
  if (!outFile.is_open()) {
    std::cerr << "[-] Failed to open output file: " << outPath << "\n";
    return 1;
  }
  outFile << "/**\n * Generated from " << inPath << " - do not edit by hand.\n */\n"
          << "/** @const {string} */\n"
          << "export const " << exportName << " = '" << base64::encode(bytes) << "';\n";
  std::cout << "[+] Encoded base64 export " << exportName << " -> " << outPath << "\n";
  return 0;
}

bool appendExtraScripts(const std::string& configPath,
                        std::vector<std::string>& inputs,
                        std::vector<std::string>& extraEntryKeys) {
  json::JsonElement config;
  std::string err;
  if (!tools::loadJsonFile(configPath, config, true, &err)) {
    std::cerr << "[-] " << err << "\n";
    return false;
  }
  if (!config.isObject() || !config.contains("extra_scripts") || !config["extra_scripts"].isArray()) {
    return true;
  }
  std::filesystem::path configDir = std::filesystem::path(configPath).parent_path();
  const auto& arr = config["extra_scripts"].asArray();
  for (const auto& item : arr) {
    if (!item || !item->isString() || item->asString().empty()) {
      continue;
    }
    std::string scriptPath = item->asString();
    if (!std::filesystem::exists(scriptPath) && !configDir.empty()) {
      std::filesystem::path rel = configDir / scriptPath;
      if (std::filesystem::exists(rel)) {
        scriptPath = rel.string();
      }
    }
    inputs.push_back(scriptPath);
    extraEntryKeys.push_back(extractModuleKey(scriptPath));
  }
  return true;
}

int main(int argc, char* argv[]) {
  std::string configPath;
  std::string inHtmlPath;
  std::string outHtmlPath;
  std::string bundleName;
  std::string base64ExportName;
  std::string base64InPath;
  std::string base64OutPath;
  bool htmlMode = false;
  bool base64Mode = false;
  std::vector<std::string> positional;

  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--config" && i + 1 < argc) {
      configPath = argv[++i];
    } else if (arg == "--bundle-name" && i + 1 < argc) {
      bundleName = argv[++i];
    } else if (arg == "--html" && i + 2 < argc) {
      htmlMode = true;
      inHtmlPath = argv[++i];
      outHtmlPath = argv[++i];
    } else if (arg == "--base64-export-javascript" && i + 3 < argc) {
      base64Mode = true;
      base64ExportName = argv[++i];
      base64InPath = argv[++i];
      base64OutPath = argv[++i];
    } else {
      positional.push_back(arg);
    }
  }

  if (htmlMode) {
    return buildHtml(inHtmlPath, outHtmlPath, bundleName, configPath);
  }
  if (base64Mode) {
    return buildBase64JavascriptExport(base64ExportName, base64InPath, base64OutPath);
  }

  if (positional.size() < 2) {
    std::cerr << "Usage: " << argv[0] << " [--config <config.json>] <output.js> <input1.js> [input2.js ...]\n";
    std::cerr << "   or: " << argv[0] << " --html <in.html> <out.html> [--bundle-name <name>] [--config <config.json>]\n";
    return 1;
  }

  std::string outputPath = positional[0];
  std::vector<std::string> inputs(positional.begin() + 1, positional.end());
  std::vector<std::string> extraEntryKeys;

  if (!appendExtraScripts(configPath, inputs, extraEntryKeys)) {
    return 1;
  }

  std::ostringstream bundle;
  bundle << "/**\n * Bundled Build (generated by tools/bundler)\n */\n(() => {\n'use strict';\n\n";
  bundle << "const modules = {\n";

  std::string entryKey;
  for (size_t i = 0; i < inputs.size(); ++i) {
    std::string inputPath = inputs[i];
    std::string key = extractModuleKey(inputPath);

    bundle << "  '" << key << "': (exports, require) => {\n";
    if (endsWith(inputPath, ".png")) {
      std::ifstream inFile(inputPath, std::ios::binary);
      if (!inFile.is_open()) {
        std::cerr << "[-] Failed to open input file: " << inputPath << "\n";
        return 1;
      }
      std::vector<unsigned char> bytes((std::istreambuf_iterator<char>(inFile)), std::istreambuf_iterator<char>());
      bundle << "    exports.default = 'data:image/png;base64," << base64::encode(bytes) << "';\n";
    } else {
      if (i < positional.size() - 1) {
        entryKey = key;
      }
      std::ifstream inFile(inputPath);
      if (!inFile.is_open()) {
        std::cerr << "[-] Failed to open input file: " << inputPath << "\n";
        return 1;
      }
      std::ostringstream buffer;
      buffer << inFile.rdbuf();
      bundle << processModuleToFunction(buffer.str());
    }
    bundle << "  }";
    if (i + 1 < inputs.size()) {
      bundle << ",";
    }
    bundle << "\n";
  }

  bundle << "};\n\n";
  bundle << "const cache = {};\n";
  bundle << "function require(name) {\n";
  bundle << "  if (cache[name]) {\n";
  bundle << "    return cache[name].exports;\n";
  bundle << "  }\n";
  bundle << "  const mod = { exports: {} };\n";
  bundle << "  cache[name] = mod;\n";
  bundle << "  modules[name](mod.exports, require);\n";
  bundle << "  return mod.exports;\n";
  bundle << "}\n\n";
  bundle << "require('" << entryKey << "');\n";
  for (const auto& extraKey : extraEntryKeys) {
    bundle << "require('" << extraKey << "');\n";
  }
  bundle << "})();\n";

  std::ofstream outFile(outputPath);
  if (!outFile.is_open()) {
    std::cerr << "[-] Failed to open output file: " << outputPath << "\n";
    return 1;
  }
  outFile << bundle.str();
  std::cout << "[+] Bundled " << inputs.size() << " isolated module(s) -> " << outputPath << "\n";
  return 0;
}
