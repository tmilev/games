#include <cerrno>
#include <chrono>
#include <csignal>
#include <cstdio>
#include <ctime>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

#include "json/json.h"

namespace {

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
    if (!this->buildWebServer() || !this->buildGames()) {
      return 1;
    }
    if (!getMtime(this->serverBin_, this->lastMtime_)) {
      std::cerr << "[devserver] Could not stat " << this->serverBin_ << "\n";
      return 1;
    }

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
    }

    std::cout << "[devserver] Shutting down...\n";
    this->stop();
    return 0;
  }

 public:
  static int runCommand(const std::vector<std::string>& args) {
    pid_t pid = fork();
    if (pid < 0) {
      std::perror("fork");
      return 1;
    }
    if (pid == 0) {
      std::vector<char*> cArgs;
      cArgs.reserve(args.size() + 1);
      for (const auto& arg : args) {
        cArgs.push_back(const_cast<char*>(arg.c_str()));
      }
      cArgs.push_back(nullptr);
      execvp(cArgs[0], cArgs.data());
      std::perror("execvp");
      _exit(127);
    }

    int status = 0;
    if (waitpid(pid, &status, 0) < 0) {
      std::perror("waitpid");
      return 1;
    }
    if (WIFEXITED(status)) {
      return WEXITSTATUS(status);
    }
    return 1;
  }

 private:

  bool buildWebServer() const {
    std::cout << "[devserver] Building web server...\n";
    int serverBuild = runCommand({"make", "-C", "server"});
    if (serverBuild != 0) {
      std::cerr << "[devserver] Web server build failed with status " << serverBuild << "\n";
      return false;
    }
    return true;
  }

  bool buildGames() const {
    std::cout << "[devserver] Building tools...\n";
    int toolsBuild = runCommand({"make", "-C", "tools"});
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

  std::string serverBin_;
  pid_t childPid_ = -1;
  struct timespec lastMtime_ {};
};

}  // namespace

int runSubcommand(const std::string& command) {
  if (command == "build") {
    return DevServer::runCommand({"make", "all"});
  }
  if (command == "test") {
    return DevServer::runCommand({"make", "test"});
  }
  if (command == "deploy") {
    std::ifstream input(".agents/rules/personal/production_server.json");
    if (!input.is_open()) {
      std::cerr << "[devserver] Missing .agents/rules/personal/production_server.json\n";
      return 1;
    }
    std::ostringstream buf;
    buf << input.rdbuf();
    json::JsonElement cfg;
    std::string err;
    if (!json::JsonElement::parse(buf.str(), cfg, &err) ||
        !cfg.contains("host") || !cfg["host"].isString() ||
        !cfg.contains("remoteDir") || !cfg["remoteDir"].isString()) {
      std::cerr << "[devserver] Invalid production_server.json\n";
      return 1;
    }

    if (DevServer::runCommand({"git", "diff", "--quiet"}) != 0 ||
        DevServer::runCommand({"git", "diff", "--cached", "--quiet"}) != 0) {
      std::cerr << "[devserver] Git working tree is not clean. Commit or stash changes first.\n";
      return 1;
    }

    std::time_t now = std::time(nullptr);
    std::tm tmNow{};
    localtime_r(&now, &tmNow);
    char dateBuf[32]{};
    std::strftime(dateBuf, sizeof(dateBuf), "deployed-%Y-%m-%d", &tmNow);
    std::string deployBranch(dateBuf);

    if (DevServer::runCommand({"git", "push", "origin", "main"}) != 0 ||
        DevServer::runCommand({"git", "branch", "-f", deployBranch, "main"}) != 0 ||
        DevServer::runCommand({"git", "push", "-f", "origin", deployBranch}) != 0) {
      return 1;
    }

    std::string remoteCmd =
      "cd " + cfg["remoteDir"].asString() +
      " && git fetch origin" +
      " && (git checkout " + deployBranch + " 2>/dev/null || git checkout -b " + deployBranch + " origin/" + deployBranch + ")" +
      " && git pull origin " + deployBranch +
      " && make -C server";
    return DevServer::runCommand({"ssh", cfg["host"].asString(), remoteCmd});
  }
  if (command == "restart") {
    std::ifstream input(".agents/rules/personal/production_server.json");
    if (!input.is_open()) {
      std::cerr << "[devserver] Missing .agents/rules/personal/production_server.json\n";
      return 1;
    }
    std::ostringstream buf;
    buf << input.rdbuf();
    json::JsonElement cfg;
    std::string err;
    if (!json::JsonElement::parse(buf.str(), cfg, &err) ||
        !cfg.contains("host") || !cfg["host"].isString() ||
        !cfg.contains("service") || !cfg["service"].isString()) {
      std::cerr << "[devserver] Invalid production_server.json\n";
      return 1;
    }
    std::string remoteCmd =
      "sudo systemctl restart " + cfg["service"].asString() +
      " && sudo systemctl is-active " + cfg["service"].asString();
    return DevServer::runCommand({"ssh", "-t", cfg["host"].asString(), remoteCmd});
  }
  if (command == "serve") {
    DevServer server("./server/bin/webserver");
    return server.run();
  }
  std::cerr << "Unknown command: " << command << "\n"
            << "Usage: dev.sh [serve|build|test|deploy|restart ...]\n";
  return 1;
}

int main(int argc, char* argv[]) {
  if (argc <= 1) {
    return runSubcommand("serve");
  }
  for (int i = 1; i < argc; ++i) {
    int status = runSubcommand(argv[i]);
    if (status != 0) {
      return status;
    }
  }
  return 0;
}
