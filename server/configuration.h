#pragma once

#include <cstdint>
#include <string>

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
  bool loadFromJsonFile(const std::string& path);
  bool writeDefaultJsonFile(const std::string& path) const;
};
