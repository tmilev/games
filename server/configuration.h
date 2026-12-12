#pragma once

#include <cstdint>
#include <string>
#include <unordered_set>

#include "json/json.h"

struct ServerConfiguration {
  std::string host = "127.0.0.1";
  uint16_t httpPort = 8080;
  uint16_t httpsPort = 0;
  std::string rootDir = "games";
  std::string certificateFile;
  std::string privateKeyFile;
  bool verbose = false;
  bool monitorProcess = false;
  bool redirectHttpToHttps = false;
  size_t httpThreadPoolSize = 32;
  size_t maxMultiplayerSessions = 50;
  size_t maxGuestsPerSession = 20;
  std::string googleClientId;
  std::string googleClientSecret;
  std::string googleRedirectUri = "https://localhost:8443/api/auth/google/callback";
  std::string mailgunApiKey;
  std::string mailgunDomain = "milevi.org";
  std::string mailgunFrom = "Games Portal <noreply@milevi.org>";
  std::string publicBaseUrl = "https://localhost:8443";
  std::unordered_set<std::string> admins;

  bool useTls() const {
    return !this->certificateFile.empty() && !this->privateKeyFile.empty() && this->httpsPort > 0;
  }

  // Loads configuration from configuration.json (if present), creating a default
  // one if missing and no CLI arguments were passed, then applies CLI overrides.
  bool fromArgumentsAndConfigurationJson(int argc, char** argv, bool& shouldExit);

  // Parses CLI arguments into this configuration. Sets shouldExit=true on --help.
  // Returns false on invalid arguments.
  bool parseArgs(int argc, char** argv, bool& shouldExit);

  static void printUsage(const char* prog);

private:
  json::JsonElement toJson() const;
  bool fromJson(const json::JsonElement& parsed);
  bool loadFromJsonFile(const std::string& path);
  bool writeDefaultJsonFile(const std::string& path) const;
};
