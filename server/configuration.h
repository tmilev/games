#pragma once

#include <cstdint>
#include <string>

struct ServerConfiguration {
  std::string host = "127.0.0.1";
  uint16_t port = 8080;
  std::string rootDir = "games";
  bool verbose = false;
  bool monitorProcess = false;

  // Parses CLI arguments into this configuration. Sets shouldExit=true on --help.
  // Returns false on invalid arguments.
  bool parseArgs(int argc, char** argv, bool& shouldExit);

  static void printUsage(const char* prog);
};
