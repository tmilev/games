#include "configuration.h"
#include "file_utilities.h"
#include "json/json.h"

#include <cstdlib>
#include <fstream>
#include <iostream>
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
  std::ostringstream buffer;
  buffer << input.rdbuf();

  json::JsonElement parsed;
  std::string errorMessage;
  if (!json::JsonElement::parse(buffer.str(), parsed, &errorMessage)) {
    std::cerr << "Failed to parse " << path << ": " << errorMessage << "\n";
    return false;
  }
  if (!parsed.isObject()) {
    std::cerr << "Invalid JSON root in " << path << " (expected object)\n";
    return false;
  }
  return this->fromJson(parsed);
}

bool ServerConfiguration::fromJson(const json::JsonElement& parsed) {
  if (!parsed.isObject()) {
    return false;
  }

  if (parsed.contains("host") && parsed["host"].isString()) {
    this->host = parsed["host"].asString();
  }
  if (parsed.contains("httpPort") && parsed["httpPort"].isInt()) {
    this->httpPort = static_cast<uint16_t>(parsed["httpPort"].asInt());
  }
  if (parsed.contains("httpThreadPoolSize") && parsed["httpThreadPoolSize"].isInt() &&
      parsed["httpThreadPoolSize"].asInt() > 0) {
    this->httpThreadPoolSize = static_cast<size_t>(parsed["httpThreadPoolSize"].asInt());
  }
  if (parsed.contains("maxMultiplayerSessions") && parsed["maxMultiplayerSessions"].isInt() &&
      parsed["maxMultiplayerSessions"].asInt() > 0) {
    this->maxMultiplayerSessions = static_cast<size_t>(parsed["maxMultiplayerSessions"].asInt());
  }
  if (parsed.contains("maxGuestsPerSession") && parsed["maxGuestsPerSession"].isInt() &&
      parsed["maxGuestsPerSession"].asInt() > 0) {
    this->maxGuestsPerSession = static_cast<size_t>(parsed["maxGuestsPerSession"].asInt());
  }
  if (parsed.contains("httpsPort") && parsed["httpsPort"].isInt()) {
    this->httpsPort = static_cast<uint16_t>(parsed["httpsPort"].asInt());
  }
  if (parsed.contains("rootDir") && parsed["rootDir"].isString()) {
    this->rootDir = parsed["rootDir"].asString();
  }
  if (parsed.contains("certificateFile") && parsed["certificateFile"].isString()) {
    this->certificateFile = parsed["certificateFile"].asString();
  }
  if (parsed.contains("privateKeyFile") && parsed["privateKeyFile"].isString()) {
    this->privateKeyFile = parsed["privateKeyFile"].asString();
  }
  if (parsed.contains("verbose") && parsed["verbose"].isBool()) {
    this->verbose = parsed["verbose"].asBool();
  }
  if (parsed.contains("monitorProcess") && parsed["monitorProcess"].isBool()) {
    this->monitorProcess = parsed["monitorProcess"].asBool();
  }
  if (parsed.contains("redirectHttpToHttps") && parsed["redirectHttpToHttps"].isBool()) {
    this->redirectHttpToHttps = parsed["redirectHttpToHttps"].asBool();
  }
  if (parsed.contains("googleClientId") && parsed["googleClientId"].isString()) {
    this->googleClientId = parsed["googleClientId"].asString();
  }
  if (parsed.contains("googleClientSecret") && parsed["googleClientSecret"].isString()) {
    this->googleClientSecret = parsed["googleClientSecret"].asString();
  }
  if (parsed.contains("googleRedirectUri") && parsed["googleRedirectUri"].isString()) {
    this->googleRedirectUri = parsed["googleRedirectUri"].asString();
  }
  if (parsed.contains("mailgunApiKey") && parsed["mailgunApiKey"].isString()) {
    this->mailgunApiKey = parsed["mailgunApiKey"].asString();
  }
  if (parsed.contains("mailgunDomain") && parsed["mailgunDomain"].isString()) {
    this->mailgunDomain = parsed["mailgunDomain"].asString();
  }
  if (parsed.contains("mailgunFrom") && parsed["mailgunFrom"].isString()) {
    this->mailgunFrom = parsed["mailgunFrom"].asString();
  }
  if (parsed.contains("publicBaseUrl") && parsed["publicBaseUrl"].isString()) {
    this->publicBaseUrl = parsed["publicBaseUrl"].asString();
  }
  if (parsed.contains("admins") && parsed["admins"].isArray()) {
    this->admins.clear();
    const json::JsonArray& arr = parsed["admins"].asArray();
    for (size_t i = 0; i < arr.size(); ++i) {
      if (arr[i] != nullptr && arr[i]->isString()) {
        this->admins.insert(arr[i]->asString());
      }
    }
  }
  return true;
}

json::JsonElement ServerConfiguration::toJson() const {
  json::JsonElement root(json::JsonObject{});
  root["host"] = json::JsonElement(this->host);
  root["httpPort"] = json::JsonElement(static_cast<int64_t>(this->httpPort));
  root["httpThreadPoolSize"] = json::JsonElement(static_cast<int64_t>(this->httpThreadPoolSize));
  root["maxMultiplayerSessions"] = json::JsonElement(static_cast<int64_t>(this->maxMultiplayerSessions));
  root["maxGuestsPerSession"] = json::JsonElement(static_cast<int64_t>(this->maxGuestsPerSession));
  root["httpsPort"] = json::JsonElement(static_cast<int64_t>(this->httpsPort));
  root["rootDir"] = json::JsonElement(this->rootDir);
  root["certificateFile"] = json::JsonElement(this->certificateFile);
  root["privateKeyFile"] = json::JsonElement(this->privateKeyFile);
  root["verbose"] = json::JsonElement(this->verbose);
  root["monitorProcess"] = json::JsonElement(this->monitorProcess);
  root["redirectHttpToHttps"] = json::JsonElement(this->redirectHttpToHttps);
  if (!this->googleClientId.empty()) {
    root["googleClientId"] = json::JsonElement(this->googleClientId);
  }
  if (!this->googleClientSecret.empty()) {
    root["googleClientSecret"] = json::JsonElement(this->googleClientSecret);
  }
  root["googleRedirectUri"] = json::JsonElement(this->googleRedirectUri);
  if (!this->mailgunApiKey.empty()) {
    root["mailgunApiKey"] = json::JsonElement(this->mailgunApiKey);
  }
  root["mailgunDomain"] = json::JsonElement(this->mailgunDomain);
  root["mailgunFrom"] = json::JsonElement(this->mailgunFrom);
  root["publicBaseUrl"] = json::JsonElement(this->publicBaseUrl);
  json::JsonArray adminsArr;
  for (auto it = this->admins.begin(); it != this->admins.end(); ++it) {
    adminsArr.push_back(std::make_unique<json::JsonElement>(*it));
  }
  root["admins"] = json::JsonElement(std::move(adminsArr));
  return root;
}

bool ServerConfiguration::writeDefaultJsonFile(const std::string& path) const {
  FileUtilities::writeStringToFileOrCrash(path, this->toJson().serialize(true) + "\n");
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
