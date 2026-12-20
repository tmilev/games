#include <cerrno>
#include <chrono>
#include <csignal>
#include <cstdio>
#include <ctime>
#include <fcntl.h>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

#include "base64/base64.h"
#include "database/database.h"
#include "json/json.h"
#include "process_utilities.h"
#include "https_client.h"
#include "time_utilities.h"

namespace {

bool isLocalPortListening(int port) {
  int fd = socket(AF_INET, SOCK_STREAM, 0);
  if (fd < 0) {
    return false;
  }
  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(static_cast<uint16_t>(port));
  addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  bool listening = (connect(fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) == 0);
  close(fd);
  return listening;
}

bool getMtime(const std::string& path, struct timespec& outMtime) {
  struct stat st {};
  if (stat(path.c_str(), &st) != 0) {
    return false;
  }
  outMtime = st.st_mtim;
  return true;
}

bool timespecEqual(const struct timespec& a, const struct timespec& b) {
  return a.tv_sec == b.tv_sec && a.tv_nsec == b.tv_nsec;
}

class DevServer {
 public:
  explicit DevServer(std::string serverBin)
      : serverBin_(std::move(serverBin)) {}

  ~DevServer() {
    this->stop();
  }

  DevServer(const DevServer&) = delete;
  DevServer& operator=(const DevServer&) = delete;

  int run() {
    if (!this->checkLocalConfiguration() ||
        !this->buildLocalWebServer() ||
        !this->buildLocalTools()) {
      return 1;
    }
    if (!getMtime(this->serverBin_, this->lastMtime_)) {
      std::cerr << "[devserver] Could not stat " << this->serverBin_ << "\n";
      return 1;
    }
    this->lastDrpgJsMtime_ = this->getLatestDrpgJsMtime();
    std::cout << "[devserver] Watching games/drpg (initial mtime="
              << this->lastDrpgJsMtime_.time_since_epoch().count() << ")" << std::endl;

    sigset_t stopSignals;
    sigemptyset(&stopSignals);
    sigaddset(&stopSignals, SIGINT);
    sigaddset(&stopSignals, SIGTERM);
    if (sigprocmask(SIG_BLOCK, &stopSignals, nullptr) != 0) {
      std::perror("sigprocmask");
      return 1;
    }

    std::cout << "[devserver] Starting web server...\n";
    if (!this->start()) {
      return 1;
    }
    this->maybeLaunchChrome();

    const struct timespec pollInterval {0, 500000000L};  // 500ms
    while (true) {
      int sig = sigtimedwait(&stopSignals, nullptr, &pollInterval);
      if (sig > 0) {
        break;
      }
      if (sig < 0 && errno != EAGAIN && errno != EINTR) {
        std::perror("sigtimedwait");
        break;
      }

      if (!this->checkAndRestart()) {
        return 1;
      }
      this->checkAndRebuildDrpg();
    }

    std::cout << "[devserver] Shutting down...\n";
    this->stop();
    return 0;
  }

 private:

  bool checkLocalConfiguration() const {
    const std::string configurationPath = "server/configuration/configuration.json";
    const std::string personalLocalPath = ".agents/rules/personal/local_server.json";
    if (!std::filesystem::exists(personalLocalPath)) {
      std::cout << "[devserver] Creating default " << personalLocalPath << "\n";
      std::error_code ec;
      std::filesystem::create_directories(".agents/rules/personal", ec);
      json::JsonElement configurationTemplate(json::JsonObject{});
      configurationTemplate["host"] = json::JsonElement("127.0.0.1");
      configurationTemplate["httpPort"] = json::JsonElement(8080);
      configurationTemplate["httpsPort"] = json::JsonElement(8443);
      configurationTemplate["rootDir"] = json::JsonElement("games");
      configurationTemplate["certificateFile"] = json::JsonElement("server/configuration/cert.pem");
      configurationTemplate["privateKeyFile"] = json::JsonElement("server/configuration/key.pem");
      configurationTemplate["verbose"] = json::JsonElement(false);
      configurationTemplate["monitorProcess"] = json::JsonElement(false);
      configurationTemplate["redirectHttpToHttps"] = json::JsonElement(false);
      configurationTemplate["googleClientId"] = json::JsonElement(nullptr);
      configurationTemplate["googleClientSecret"] = json::JsonElement(nullptr);
      configurationTemplate["googleRedirectUri"] = json::JsonElement("https://localhost:8443/api/auth/google/callback");
      configurationTemplate["mailgunApiKey"] = json::JsonElement(nullptr);
      configurationTemplate["mailgunDomain"] = json::JsonElement("mg.example.com");
      configurationTemplate["mailgunFrom"] = json::JsonElement("Games Portal <noreply@mg.example.com>");
      configurationTemplate["publicBaseUrl"] = json::JsonElement("https://localhost:8443");
      std::ofstream out(personalLocalPath);
      if (out.is_open()) {
        out << configurationTemplate.serialize(true) << "\n";
      }
    }
    if (!std::filesystem::exists(configurationPath)) {
      if (std::filesystem::exists(personalLocalPath)) {
        std::cout << "[devserver] Copying " << personalLocalPath << " -> " << configurationPath << "\n";
        std::error_code ec;
        std::filesystem::create_directories("server/configuration", ec);
        std::filesystem::copy_file(personalLocalPath, configurationPath, ec);
        if (ec) {
          std::cerr << "[devserver] Failed to copy " << personalLocalPath << ": " << ec.message() << "\n";
          return false;
        }
      } else {
        return true;
      }
    }

    std::ifstream input(configurationPath);
    if (!input.is_open()) {
      std::cerr << "[devserver] Missing " << configurationPath << "\n";
      return false;
    }
    std::ostringstream buf;
    buf << input.rdbuf();
    json::JsonElement parsed;
    std::string err;
    if (!json::JsonElement::parse(buf.str(), parsed, &err) || !parsed.isObject()) {
      std::cerr << "[devserver] Invalid JSON in " << configurationPath << ": " << err << "\n";
      return false;
    }

    if (parsed.contains("certificateFile") && parsed["certificateFile"].isString() &&
        parsed.contains("privateKeyFile") && parsed["privateKeyFile"].isString()) {
      const std::string& certPath = parsed["certificateFile"].asString();
      const std::string& keyPath = parsed["privateKeyFile"].asString();
      if (!certPath.empty() && !keyPath.empty() &&
          (!std::filesystem::exists(certPath) || !std::filesystem::exists(keyPath))) {
        std::cout << "[devserver] Generating self-signed TLS certificate...\n";
        int certStatus = ProcessUtilities::runCommand({
          "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
          "-keyout", keyPath, "-out", certPath, "-days", "365", "-subj", "/CN=localhost"
        });
        if (certStatus != 0) {
          std::cerr << "[devserver] Failed to generate TLS certificate.\n";
          return false;
        }
      }
    }
    return true;
  }

  bool buildLocalWebServer() const {
    std::cout << "[devserver] Building web server...\n";
    int serverBuild = ProcessUtilities::runCommand({"make", "-C", "server"});
    if (serverBuild != 0) {
      std::cerr << "[devserver] Web server build failed with status " << serverBuild << "\n";
      return false;
    }
    return true;
  }

  bool buildLocalTools() const {
    std::cout << "[devserver] Building tools...\n";
    int toolsBuild = ProcessUtilities::runCommand({"make", "-C", "tools"});
    if (toolsBuild != 0) {
      std::cerr << "[devserver] Tools build failed with status " << toolsBuild << "\n";
      return false;
    }
    return true;
  }

  bool start() {
    pid_t pid = fork();
    if (pid < 0) {
      std::perror("fork");
      return false;
    }
    if (pid == 0) {
      sigset_t emptyMask;
      sigemptyset(&emptyMask);
      sigprocmask(SIG_SETMASK, &emptyMask, nullptr);

      char* cArgs[] = {const_cast<char*>(this->serverBin_.c_str()), nullptr};

      execvp(cArgs[0], cArgs);
      std::perror("execvp");
      _exit(127);
    }
    this->childPid_ = pid;
    return true;
  }

  void maybeLaunchChrome() const {
    if (isLocalPortListening(9222)) {
      return;
    }
    if (!std::filesystem::exists(".agents/scripts/launch_chrome.sh")) {
      return;
    }
    for (int i = 0; i < 30; ++i) {
      if (isLocalPortListening(8443)) {
        break;
      }
      std::this_thread::sleep_for(std::chrono::milliseconds(100));
    }
    std::cout << "[devserver] Launching Chrome...\n";
    ProcessUtilities::runCommand({
      "./.agents/scripts/launch_chrome.sh",
      "--background",
      "https://localhost:8443/index.html"
    });
  }

  void stop() {
    if (this->childPid_ <= 0) {
      return;
    }
    kill(this->childPid_, SIGTERM);
    int status = 0;
    waitpid(this->childPid_, &status, 0);
    this->childPid_ = -1;
  }

  bool hasServerBinaryChanged() {
    struct timespec currentMtime {};
    if (!getMtime(this->serverBin_, currentMtime) ||
        timespecEqual(currentMtime, this->lastMtime_)) {
      return false;
    }
    std::this_thread::sleep_for(std::chrono::milliseconds(100));
    getMtime(this->serverBin_, currentMtime);
    this->lastMtime_ = currentMtime;
    return true;
  }

  bool checkAndRestart() {
    int status = 0;
    pid_t exited = waitpid(this->childPid_, &status, WNOHANG);
    if (exited == this->childPid_) {
      this->childPid_ = -1;
      std::cout << "[devserver] Web server exited; restarting...\n";
      return this->start();
    }

    if (this->hasServerBinaryChanged()) {
      std::cout << "[devserver] Detected rebuild of " << this->serverBin_ << "; restarting...\n";
      this->stop();
      return this->start();
    }
    return true;
  }

  std::filesystem::file_time_type getLatestDrpgJsMtime() const {
    std::filesystem::file_time_type latest = std::filesystem::file_time_type::min();
    std::error_code errorCode;
    if (!std::filesystem::exists("games/drpg", errorCode)) {
      return latest;
    }
    for (const std::filesystem::directory_entry& entry :
         std::filesystem::recursive_directory_iterator("games/drpg", errorCode)) {
      if (errorCode || !entry.is_regular_file(errorCode)) {
        continue;
      }
      std::string filename = entry.path().filename().string();
      if (filename.size() < 3 || filename.compare(filename.size() - 3, 3, ".js") != 0) {
        continue;
      }
      const std::string bundleSuffix = ".bundle.js";
      if (filename.size() >= bundleSuffix.size() &&
          filename.compare(filename.size() - bundleSuffix.size(), bundleSuffix.size(), bundleSuffix) == 0) {
        continue;
      }
      std::filesystem::file_time_type mtime = entry.last_write_time(errorCode);
      if (!errorCode && mtime > latest) {
        latest = mtime;
      }
    }
    return latest;
  }

  void checkAndRebuildDrpg() {
    std::filesystem::file_time_type latest = this->getLatestDrpgJsMtime();
    if (latest > this->lastDrpgJsMtime_) {
      this->lastDrpgJsMtime_ = latest;
      std::cout << "[devserver] Detected .js change in games/drpg; rebuilding..." << std::endl;
      int rc = ProcessUtilities::runCommand({"make", "-C", "games/drpg"});
      if (rc != 0) {
        std::cerr << "[devserver] drpg rebuild failed with status " << rc << "\n";
      }
      std::cout << "Continuing to watch for changes ..." << std::endl;
    }
  }

  std::string serverBin_;
  pid_t childPid_ = -1;
  struct timespec lastMtime_ {};
  std::filesystem::file_time_type lastDrpgJsMtime_ = std::filesystem::file_time_type::min();
};

}  // namespace

std::string resolveAdminEmail();
int seedArtworksForUser(const std::string& email);
int exportArtworksForUser(const std::string& email);

class Deployer {
 public:
  bool isGitWorkingTreeClean() {
    return ProcessUtilities::runCommand({"git", "diff", "--quiet"}) == 0 &&
           ProcessUtilities::runCommand({"git", "diff", "--cached", "--quiet"}) == 0;
  }

  int runArtworksSync(const std::string& action, const std::string& target, const std::string& token) {
    std::string host;
    std::string port = "8778";
    if (target == "local") {
      host = "127.0.0.1";
      port = "8443";
    } else if (target == "remote") {
      if (!this->loadConfig() || this->host_.empty()) {
        std::cerr << "[devserver] Failed to load remote host from production_server.json.\n";
        return 1;
      }
      size_t atPos = this->host_.find('@');
      host = (atPos != std::string::npos) ? this->host_.substr(atPos + 1) : this->host_;
    } else {
      std::cerr << "Usage: devserver " << action << " local|remote <auth_token>\n";
      return 1;
    }

    std::string adminEmail = resolveAdminEmail();
    if (!adminEmail.empty()) {
      std::cout << "[devserver] Target account email: " << adminEmail << "\n";
    }
    std::map<std::string, std::string> headers = {
      {"Cookie", "session=" + token},
      {"Content-Type", "application/json"}
    };

    if (action == "pull-artworks") {
      HttpsClient::OutgoingRequest req;
      req.method = "GET";
      req.host = host;
      req.port = port;
      req.path = "/api/artworks";
      req.headers = headers;
      HttpsClient::Response respData;
      if (!HttpsClient::request(req, respData) || respData.status != 200) {
        std::cerr << "[devserver] GET /api/artworks failed (status " << respData.status
                  << ", error: " << respData.error << "): " << respData.body << "\n";
        return 1;
      }
      json::JsonElement resp;
      std::string err;
      if (!json::JsonElement::parse(respData.body, resp, &err) || !resp.isObject() || !resp.contains("artworks")) {
        std::cerr << "[devserver] Invalid JSON response from /api/artworks.\n";
        return 1;
      }
      const auto& arr = resp["artworks"].asArray();
      size_t count = 0;
      size_t skipped = 0;
      const std::string prefix = "data:image/png;base64,";
      for (const auto& item : arr) {
        if (!item->isObject() || !item->contains("name") || !item->contains("dataUrl")) {
          continue;
        }
        std::string name = (*item)["name"].asString();
        if (name.empty() || name.front() == '/' || name.find('/') == std::string::npos || name.find("..") != std::string::npos) {
          ++skipped;
          continue;
        }
        std::string dataUrl = (*item)["dataUrl"].asString();
        if (dataUrl.rfind(prefix, 0) != 0) {
          continue;
        }
        std::vector<unsigned char> decoded = base64::decode(dataUrl.substr(prefix.size()));
        std::filesystem::path outPath = std::filesystem::path("games") / name;
        std::filesystem::create_directories(outPath.parent_path());
        std::ofstream out(outPath, std::ios::binary);
        out.write(reinterpret_cast<const char*>(decoded.data()), decoded.size());
        ++count;
      }
      std::cout << "[devserver] Pulled " << count << " artwork(s) from " << host << ":" << port << ".\n";
      if (skipped > 0) {
        std::cout << "[devserver] Skipped " << skipped << " non-relative artwork(s).\n";
      }
      return 0;
    }

    // push-artworks: scan games/ for .png files and POST each to /api/artworks.
    size_t count = 0;
    for (const auto& entry : std::filesystem::recursive_directory_iterator("games")) {
      if (!entry.is_regular_file() || entry.path().extension() != ".png") {
        continue;
      }
      std::ifstream in(entry.path(), std::ios::binary);
      std::vector<unsigned char> bytes((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
      std::string rel = std::filesystem::relative(entry.path(), "games").generic_string();
      if (rel.find("test") != std::string::npos) {
        continue;
      }
      json::JsonElement payload(json::JsonObject{});
      payload["name"] = json::JsonElement(rel);
      payload["dataUrl"] = json::JsonElement("data:image/png;base64," + base64::encode(bytes));
      HttpsClient::OutgoingRequest req;
      req.method = "POST";
      req.host = host;
      req.port = port;
      req.path = "/api/artworks";
      req.headers = headers;
      req.body = payload.serialize(false);
      HttpsClient::Response respData;
      if (!HttpsClient::request(req, respData) || (respData.status != 200 && respData.status != 201)) {
        std::cerr << "[devserver] POST /api/artworks failed for " << rel
                  << " (status " << respData.status << ", error: " << respData.error << "): " << respData.body << "\n";
        return 1;
      }
      ++count;
    }
    std::cout << "[devserver] Pushed " << count << " artwork(s) to " << host << ":" << port << ".\n";
    return 0;
  }

  int deploy() {
    if (!this->loadConfig() || !this->checkRemoteConfiguration()) {
      return 1;
    }
    if (!this->isGitWorkingTreeClean()) {
      std::cerr << "[devserver] Git working tree is not clean. Commit or stash changes first.\n";
      return 1;
    }
    // `make test` depends on `all` in the root Makefile, so this runs both the build and all unit tests once.
    if (ProcessUtilities::runCommand({"make", "test"}) != 0) {
      std::cerr << "[devserver] Build or unit tests failed. Aborting deploy.\n";
      return 1;
    }
    if (!this->isGitWorkingTreeClean()) {
      std::cerr << "[devserver] Build dirtied the git working tree (likely updated bundles). Commit changes before deploying.\n";
      return 1;
    }

    std::string deployBranch = TimeUtilities::formatLocalNow("deployed-%Y-%m-%d");

    if (ProcessUtilities::runCommand({"git", "push", "origin", "main"}) != 0 ||
        ProcessUtilities::runCommand({"git", "branch", "-f", deployBranch, "main"}) != 0 ||
        ProcessUtilities::runCommand({"git", "push", "-f", "origin", deployBranch}) != 0) {
      return 1;
    }

    std::string remoteCmd =
      "cd " + this->remoteDir_ +
      " && git fetch origin +refs/heads/*:refs/remotes/origin/*" +
      " && (git checkout " + deployBranch + " 2>/dev/null || git checkout -b " + deployBranch + " origin/" + deployBranch + ")" +
      " && git pull origin " + deployBranch +
      " && make -C server";
    return ProcessUtilities::runCommand({"ssh", this->host_, remoteCmd});
  }

  int restart() {
    if (!this->loadConfig() || !this->checkRemoteConfiguration()) {
      return 1;
    }
    std::string remoteCmd =
      "sudo systemctl restart " + this->service_ +
      " && sudo systemctl is-active " + this->service_;
    return ProcessUtilities::runCommand({"ssh", "-t", this->host_, remoteCmd});
  }

 private:
  void mergeRemoteConfiguration(json::JsonElement& remoteJson) const {
    const std::string kRemoteConfigurationKey = "remoteConfigurationJson";
    if (!this->localProdConfig_.contains(kRemoteConfigurationKey) ||
        !this->localProdConfig_[kRemoteConfigurationKey].isObject()) {
      return;
    }
    const json::JsonObject& remoteConfigurationObject =
      this->localProdConfig_[kRemoteConfigurationKey].asObject();
    for (auto it = remoteConfigurationObject.begin(); it != remoteConfigurationObject.end(); ++it) {
      // Precedence: non-null local remoteConfigurationJson values overwrite remote;
      // null/missing local values preserve the existing remote configuration.
      if (it->second != nullptr && !it->second->isNull()) {
        remoteJson[it->first] = *it->second;
      }
    }
    remoteJson["redirectHttpToHttps"] = json::JsonElement(true);
  }

  bool verifyRequiredKeys(const json::JsonElement& remoteJson) const {
    static const char* const requiredKeys[] = {
      "host",
      "mailgunApiKey",
      "googleClientId",
      "googleClientSecret",
      "certificateFile",
      "privateKeyFile"
    };
    for (const char* key : requiredKeys) {
      if (!remoteJson.contains(key) || !remoteJson[key].isString() ||
          remoteJson[key].asString().empty()) {
        std::cerr << "[devserver] Missing required secret '" << key
                  << "' in merged remote configuration.\n";
        return false;
      }
    }
    return true;
  }

  bool writeRemoteConfiguration(
    const std::string& cfgFile,
    const json::JsonElement& remoteJson
  ) const {
    std::string writeCmd = "ssh " + this->host_ + " \"cat > " + cfgFile + "\"";
    FILE* writePipe = popen(writeCmd.c_str(), "w");
    if (writePipe == nullptr) {
      std::cerr << "[devserver] Failed to open ssh pipe to update remote configuration.\n";
      return false;
    }
    std::string serialized = remoteJson.serialize(true) + "\n";
    fwrite(serialized.data(), 1, serialized.size(), writePipe);
    if (pclose(writePipe) != 0) {
      std::cerr << "[devserver] Failed to write remote " << cfgFile << "\n";
      return false;
    }
    std::cout << "[devserver] Updated remote " << cfgFile << "\n";
    return true;
  }

  bool readRemoteConfiguration(
    const std::string& cfgFile,
    json::JsonElement& remoteJsonOut
  ) const {
    std::string cmd = "ssh " + this->host_ + " \"cat " + cfgFile + "\"";
    FILE* pipe = popen(cmd.c_str(), "r");
    if (pipe == nullptr) {
      std::cerr << "[devserver] Failed to run ssh cat for remote configuration.\n";
      return false;
    }
    std::string remoteContent;
    char buf[65536];
    while (fgets(buf, sizeof(buf), pipe) != nullptr) {
      remoteContent += buf;
    }
    int rc = pclose(pipe);
    if (rc != 0 || remoteContent.empty()) {
      std::cerr << "[devserver] Failed to read remote " << cfgFile << "\n";
      return false;
    }

    std::string err;
    if (!json::JsonElement::parse(remoteContent, remoteJsonOut, &err) ||
        !remoteJsonOut.isObject()) {
      std::cerr << "[devserver] Invalid JSON in remote " << cfgFile << ": " << err << "\n";
      return false;
    }
    return true;
  }

  bool checkRemoteConfiguration() const {
    std::string cfgFile = this->remoteDir_ + "/server/configuration/configuration.json";
    json::JsonElement remoteJson;
    if (!this->readRemoteConfiguration(cfgFile, remoteJson)) {
      std::cout << "[devserver] Remote " << cfgFile << " not found; initializing from production_server.json\n";
      remoteJson = json::JsonElement(json::JsonObject{});
    }

    std::string originalSerialized = remoteJson.serialize(false);
    this->mergeRemoteConfiguration(remoteJson);
    if (!this->verifyRequiredKeys(remoteJson)) {
      return false;
    }

    if (remoteJson.serialize(false) != originalSerialized) {
      return this->writeRemoteConfiguration(cfgFile, remoteJson);
    }
    return true;
  }

  bool loadConfig() {
    std::ifstream input(".agents/rules/personal/production_server.json");
    if (!input.is_open()) {
      std::cerr << "[devserver] Missing .agents/rules/personal/production_server.json\n";
      return false;
    }
    std::ostringstream buf;
    buf << input.rdbuf();
    json::JsonElement cfg;
    std::string err;
    if (!json::JsonElement::parse(buf.str(), cfg, &err) ||
        !cfg.isObject() ||
        !cfg.contains("host") || !cfg["host"].isString() ||
        !cfg.contains("remoteDir") || !cfg["remoteDir"].isString() ||
        !cfg.contains("service") || !cfg["service"].isString()) {
      std::cerr << "[devserver] Invalid production_server.json\n";
      return false;
    }
    this->host_ = cfg["host"].asString();
    this->remoteDir_ = cfg["remoteDir"].asString();
    this->service_ = cfg["service"].asString();
    this->localProdConfig_ = std::move(cfg);
    return true;
  }

  std::string host_;
  std::string remoteDir_;
  std::string service_;
  json::JsonElement localProdConfig_;
};

std::string resolveAdminEmail() {
  const std::string configPath = "server/configuration/configuration.json";
  std::ifstream input(configPath);
  if (!input.is_open()) {
    std::cerr << "[devserver] Error: Missing " << configPath << "\n";
    return "";
  }
  std::string content((std::istreambuf_iterator<char>(input)), std::istreambuf_iterator<char>());
  json::JsonElement configJson;
  std::string err;
  if (!json::JsonElement::parse(content, configJson, &err) || !configJson.isObject()) {
    std::cerr << "[devserver] Error: Invalid JSON in " << configPath << ": " << err << "\n";
    return "";
  }
  const char* arrayKeys[] = {"admins", "adminEmails"};
  for (size_t k = 0; k < 2; ++k) {
    if (configJson.contains(arrayKeys[k]) && configJson[arrayKeys[k]].isArray()) {
      const json::JsonArray& admins = configJson[arrayKeys[k]].asArray();
      for (size_t i = 0; i < admins.size(); ++i) {
        if (admins[i] != nullptr && admins[i]->isString() && !admins[i]->asString().empty()) {
          return admins[i]->asString();
        }
      }
    }
  }
  if (configJson.contains("adminEmail") && configJson["adminEmail"].isString() &&
      !configJson["adminEmail"].asString().empty()) {
    return configJson["adminEmail"].asString();
  }
  std::cerr << "[devserver] Error: No admin user configured in " << configPath << ".\n";
  return "";
}

bool isWebserverRunning() {
  return std::system("pgrep -x webserver >/dev/null 2>&1") == 0;
}

int seedArtworksForUser(const std::string& email) {
  if (isWebserverRunning()) {
    std::cerr << "[devserver] Error: webserver is currently running. Stop it before running seed-artworks.\n";
    return 1;
  }
  database::Database db("database/production");
  db.registerIndex("users", "email");
  db.registerIndex("artworks", "userId");
  std::string err;
  if (!db.load(&err)) {
    std::cerr << "[devserver] Failed to load database: " << err << "\n";
    return 1;
  }

  std::vector<json::JsonElement> users = db.find(
    database::QueryFind("users", "email", json::JsonElement(email), 1)
  );
  if (users.empty() || !users[0].contains("id") || !users[0]["id"].isString()) {
    std::cerr << "[devserver] User not found: " << email << "\n";
    return 1;
  }
  std::string userId = users[0]["id"].asString();
  int64_t bytesUsed = 0;
  if (users[0].contains("bytesUsed") && users[0]["bytesUsed"].isNumber()) {
    bytesUsed = users[0]["bytesUsed"].asInt();
  }

  int count = 0;
  std::error_code ec;
  for (const auto& entry : std::filesystem::recursive_directory_iterator("games", ec)) {
    if (ec || !entry.is_regular_file() || entry.path().extension() != ".png") {
      continue;
    }
    std::ifstream in(entry.path(), std::ios::binary);
    if (!in.is_open()) {
      continue;
    }
    std::ostringstream buf;
    buf << in.rdbuf();
    std::string raw = buf.str();
    std::vector<unsigned char> bytes(raw.begin(), raw.end());
    std::string dataUrl = "data:image/png;base64," + base64::encode(bytes);

    std::string relName = std::filesystem::relative(entry.path(), "games", ec).generic_string();
    if (ec || relName.empty()) {
      relName = entry.path().filename().string();
    }
    json::JsonElement doc(json::JsonObject{});
    doc["userId"] = json::JsonElement(userId);
    doc["name"] = json::JsonElement(relName);
    doc["dataUrl"] = json::JsonElement(dataUrl);
    doc["updatedAt"] = json::JsonElement(static_cast<int64_t>(std::time(nullptr)));
    if (db.insert("artworks", doc, &err)) {
      bytesUsed += static_cast<int64_t>(dataUrl.size());
      ++count;
    }
  }

  db.update(
    database::QueryFind("users", "id", json::JsonElement(userId), 1),
    database::QueryUpdate{{
      {{"bytesUsed"}, json::JsonElement(bytesUsed)}
    }}
  );
  std::cout << "[devserver] Seeded " << count << " PNG artwork(s) for " << email << "\n";
  return 0;
}

int exportArtworksForUser(const std::string& email) {
  if (isWebserverRunning()) {
    std::cerr << "[devserver] Error: webserver is currently running. Stop it before running export-artworks.\n";
    return 1;
  }
  database::Database db("database/production");
  db.registerIndex("users", "email");
  db.registerIndex("artworks", "userId");
  std::string err;
  if (!db.load(&err)) {
    std::cerr << "[devserver] Failed to load database: " << err << "\n";
    return 1;
  }

  std::vector<json::JsonElement> users = db.find(
    database::QueryFind("users", "email", json::JsonElement(email), 1)
  );
  if (users.empty() || !users[0].contains("id") || !users[0]["id"].isString()) {
    std::cerr << "[devserver] User not found: " << email << "\n";
    return 1;
  }
  std::string userId = users[0]["id"].asString();

  std::vector<json::JsonElement> artworks = db.find(
    database::QueryFind("artworks", "userId", json::JsonElement(userId), 1000)
  );
  const std::string prefix = "data:image/png;base64,";
  int count = 0;
  for (size_t i = 0; i < artworks.size(); ++i) {
    if (!artworks[i].contains("name") || !artworks[i]["name"].isString() ||
        !artworks[i].contains("dataUrl") || !artworks[i]["dataUrl"].isString()) {
      continue;
    }
    const std::string& name = artworks[i]["name"].asString();
    const std::string& dataUrl = artworks[i]["dataUrl"].asString();
    if (name.empty() || name[0] == '/' || name.find("..") != std::string::npos ||
        dataUrl.rfind(prefix, 0) != 0) {
      continue;
    }
    std::vector<unsigned char> bytes = base64::decode(dataUrl.substr(prefix.size()));
    std::filesystem::path outPath = std::filesystem::path("games") / name;
    std::error_code ec;
    std::filesystem::create_directories(outPath.parent_path(), ec);
    std::ofstream out(outPath, std::ios::binary | std::ios::trunc);
    if (!out.is_open()) {
      continue;
    }
    out.write(reinterpret_cast<const char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
    ++count;
  }
  std::cout << "[devserver] Exported " << count << " PNG artwork(s) for " << email << "\n";
  return 0;
}

int runSubcommand(const std::string& command) {
  if (command == "build" || command == "make") {
    return ProcessUtilities::runCommand({"make", "all"});
  }
  if (command == "test") {
    bool npxIsInstalled = ProcessUtilities::runCommand({"sh", "-c", "command -v npx >/dev/null 2>&1"}) == 0;
    if (npxIsInstalled) {
      int compileStatus = runSubcommand("compile");
      if (compileStatus != 0) {
        return compileStatus;
      }
    } else {
      std::cout << "[devserver] npx not found; skipping Closure compile check.\n";
    }
    return ProcessUtilities::runCommand({"make", "test"});
  }
  if (command == "compile") {
    return ProcessUtilities::runCommand({
        "npx", "--yes", "google-closure-compiler", "--platform", "java",
        "--checks_only", "--warning_level=VERBOSE", "--jscomp_warning=lintChecks",
        "--jscomp_error=*", "--env=BROWSER",
        "--language_in=ECMASCRIPT_NEXT", "--externs", "games/drpg/externs.js",
        "--js", "games/drpg/src/**.js",
        "--js", "games/authentication/authentication.js"});
  }
  if (command == "deploy") {
    Deployer deployer;
    return deployer.deploy();
  }
  if (command == "restart") {
    Deployer deployer;
    return deployer.restart();
  }
  if (command == "serve") {
    std::error_code logDirError;
    std::filesystem::create_directories("logs", logDirError);
    std::time_t now = std::time(nullptr);
    std::tm localTime{};
    localtime_r(&now, &localTime);
    char logFilename[64];
    std::strftime(logFilename, sizeof(logFilename), "logs/devserver_%Y%m%d_%H%M%S.log", &localTime);
    int logPipe[2];
    if (::pipe(logPipe) == 0) {
      pid_t teePid = ::fork();
      if (teePid == 0) {
        ::close(logPipe[1]);
        int logFd = ::open(logFilename, O_WRONLY | O_CREAT | O_APPEND, 0644);
        char buffer[4096];
        ssize_t bytesRead = 0;
        while ((bytesRead = ::read(logPipe[0], buffer, sizeof(buffer))) > 0) {
          if (::write(STDOUT_FILENO, buffer, static_cast<size_t>(bytesRead)) < 0) {}
          if (logFd >= 0 && ::write(logFd, buffer, static_cast<size_t>(bytesRead)) < 0) {}
        }
        if (logFd >= 0) {
          ::close(logFd);
        }
        ::close(logPipe[0]);
        _exit(0);
      }
      ::close(logPipe[0]);
      if (teePid > 0) {
        ::dup2(logPipe[1], STDOUT_FILENO);
        ::dup2(logPipe[1], STDERR_FILENO);
      }
      ::close(logPipe[1]);
    }
    DevServer server("./server/bin/webserver");
    return server.run();
  }
  std::cerr << "Unknown command: " << command << "\n"
            << "Usage: devserver [serve|build|test|compile|deploy|restart|push-artworks <server> <email>|pull-artworks <server> <email>]\n";
  return 1;
}

int main(int argc, char* argv[]) {
  if (argc <= 1) {
    return runSubcommand("serve");
  }
  if (std::string(argv[1]) == "push-artworks" || std::string(argv[1]) == "pull-artworks") {
    std::string action = argv[1];
    if (argc < 4) {
      std::cerr << "Usage: devserver " << action << " <server> <email>\n";
      return 1;
    }
    Deployer deployer;
    return deployer.runArtworksSync(action, argv[2], argv[3]);
  }
  for (int i = 1; i < argc; ++i) {
    int status = runSubcommand(argv[i]);
    if (status != 0) {
      return status;
    }
  }
  return 0;
}
