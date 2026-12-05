#include "configuration.h"
#include "file_utilities.h"
#include "string_utilities.h"

#include <cstdlib>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>
#include <sys/stat.h>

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

namespace {

std::string resolveDefaultConfigurationPath() {
  struct stat dirStat {};
  if (::stat("server/configuration", &dirStat) == 0 && S_ISDIR(dirStat.st_mode)) {
    return "server/configuration/configuration.json";
  }
  return "configuration/configuration.json";
}

bool fileExists(const std::string& path) {
  struct stat fileStat {};
  return ::stat(path.c_str(), &fileStat) == 0;
}

}  // namespace

bool ServerConfiguration::loadFromJsonFile(const std::string& path) {
  std::ifstream input(path);
  if (!input.is_open()) {
    return false;
  }

  std::map<std::string, std::string> values;
  std::string line;
  while (std::getline(input, line)) {
    std::string trimmed = StringUtilities::trim(line);
    if (trimmed.empty() || trimmed == "{" || trimmed == "}") {
      continue;
    }
    if (trimmed.back() == ',') {
      trimmed.pop_back();
    }
    size_t colon = trimmed.find(':');
    if (colon == std::string::npos) {
      continue;
    }
    std::string key = StringUtilities::trim(trimmed.substr(0, colon));
    std::string val = StringUtilities::trim(trimmed.substr(colon + 1));
    if (key.size() >= 2 && key.front() == '"' && key.back() == '"') {
      key = key.substr(1, key.size() - 2);
    }
    if (val.size() >= 2 && val.front() == '"' && val.back() == '"') {
      val = val.substr(1, val.size() - 2);
    }
    values[key] = val;
  }

  if (values.count("host")) {
    this->host = values["host"];
  }
  if (values.count("httpPort")) {
    this->httpPort = static_cast<uint16_t>(std::atoi(values["httpPort"].c_str()));
  }
  if (values.count("httpsPort")) {
    this->httpsPort = static_cast<uint16_t>(std::atoi(values["httpsPort"].c_str()));
  }
  if (values.count("rootDir")) {
    this->rootDir = values["rootDir"];
  }
  if (values.count("certificateFile")) {
    this->certificateFile = values["certificateFile"];
  }
  if (values.count("privateKeyFile")) {
    this->privateKeyFile = values["privateKeyFile"];
  }
  if (values.count("verbose")) {
    this->verbose = (values["verbose"] == "true");
  }
  if (values.count("monitorProcess")) {
    this->monitorProcess = (values["monitorProcess"] == "true");
  }
  if (values.count("redirectHttpToHttps")) {
    this->redirectHttpToHttps = (values["redirectHttpToHttps"] == "true");
  }
  return true;
}

bool ServerConfiguration::writeDefaultJsonFile(const std::string& path) const {
  std::ostringstream out;
  out << "{\n"
      << "  \"host\": \"" << this->host << "\",\n"
      << "  \"httpPort\": " << this->httpPort << ",\n"
      << "  \"httpsPort\": " << this->httpsPort << ",\n"
      << "  \"rootDir\": \"" << this->rootDir << "\",\n"
      << "  \"certificateFile\": \"" << this->certificateFile << "\",\n"
      << "  \"privateKeyFile\": \"" << this->privateKeyFile << "\",\n"
      << "  \"verbose\": " << (this->verbose ? "true" : "false") << ",\n"
      << "  \"monitorProcess\": " << (this->monitorProcess ? "true" : "false") << ",\n"
      << "  \"redirectHttpToHttps\": " << (this->redirectHttpToHttps ? "true" : "false") << "\n"
      << "}\n";
  FileUtilities::writeStringToFileOrCrash(path, out.str());
  return true;
}

bool ServerConfiguration::fromArgumentsAndConfigurationJson(int argc, char** argv, bool& shouldExit) {
  std::string configPath = resolveDefaultConfigurationPath();
  if (fileExists(configPath)) {
    if (!this->loadFromJsonFile(configPath)) {
      return false;
    }
  } else if (argc <= 1) {
    std::cout << "Missing configuration.json, creating default at " << configPath << "\n";
    this->writeDefaultJsonFile(configPath);
  }

  return this->parseArgs(argc, argv, shouldExit);
}
