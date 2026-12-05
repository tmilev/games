#include "configuration.h"

#include <cstdlib>
#include <iostream>

void ServerConfiguration::printUsage(const char* prog) {
  std::cout << "Usage: " << prog << " [options]\n"
            << "  --host <ip>         Bind address (default: 127.0.0.1)\n"
            << "  --http-port <port>  HTTP bind port, 0 to disable (default: 8080)\n"
            << "  --https-port <port> HTTPS bind port, 0 to disable (default: 0)\n"
            << "  --root <dir>    Document root directory (default: games)\n"
            << "  --cert <file>   TLS certificate file (PEM)\n"
            << "  --key <file>    TLS private key file (PEM)\n"
            << "  --verbose       Log requests to stdout\n"
            << "  --help          Show this help message\n";
}

bool ServerConfiguration::parseArgs(int argc, char** argv, bool& shouldExit) {
  shouldExit = false;
  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--host" && i + 1 < argc) {
      host = argv[++i];
    } else if ((arg == "--http-port" || arg == "--port") && i + 1 < argc) {
      int p = std::atoi(argv[++i]);
      if (p < 0 || p > 65535) {
        std::cerr << "Invalid HTTP port\n";
        return false;
      }
      httpPort = static_cast<uint16_t>(p);
    } else if (arg == "--https-port" && i + 1 < argc) {
      int p = std::atoi(argv[++i]);
      if (p < 0 || p > 65535) {
        std::cerr << "Invalid HTTPS port\n";
        return false;
      }
      httpsPort = static_cast<uint16_t>(p);
    } else if (arg == "--root" && i + 1 < argc) {
      rootDir = argv[++i];
    } else if (arg == "--cert" && i + 1 < argc) {
      certificateFile = argv[++i];
    } else if (arg == "--key" && i + 1 < argc) {
      privateKeyFile = argv[++i];
    } else if (arg == "--verbose") {
      verbose = true;
    } else if (arg == "--redirect-https") {
      redirectHttpToHttps = true;
    } else if (arg == "--monitor") {
      monitorProcess = true;
    } else if (arg == "--help" || arg == "-h") {
      this->printUsage(argv[0]);
      shouldExit = true;
      return true;
    } else {
      std::cerr << "Unknown or incomplete argument: " << arg << "\n";
      this->printUsage(argv[0]);
      return false;
    }
  }
  return true;
}
