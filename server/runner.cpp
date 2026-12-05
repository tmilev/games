#include "runner.h"

#include "http_server.h"

#include <chrono>
#include <csignal>
#include <cstdlib>
#include <iostream>
#include <sstream>
#include <thread>

namespace {

HttpServer* g_server = nullptr;
ServerMonitor* g_monitor = nullptr;

void handleSignal(int) {
  if (g_server != nullptr) {
    g_server->stop();
  }
  if (g_monitor != nullptr) {
    g_monitor->stop();
  }
}

int runServeProcess(const ServerConfig& config) {
  HttpServer server(config);
  if (!server.start()) {
    return 1;
  }

  g_server = &server;
  std::signal(SIGINT, handleSignal);
  std::signal(SIGTERM, handleSignal);

  std::cout << "Serving " << config.rootDir << " on http://" << config.host << ":" << server.port() << std::endl;
  server.run();
  g_server = nullptr;
  return 0;
}

}  // namespace

ServerMonitor::ServerMonitor(const std::string& executablePath, const ServerConfig& config, int pollIntervalMs)
    : executablePath_(executablePath), config_(config), pollIntervalMs_(pollIntervalMs) {}

void ServerMonitor::stop() {
  this->active_.store(false);
}

std::string ServerMonitor::buildServeCommand() const {
  std::ostringstream cmd;
  cmd << "\"" << this->executablePath_ << "\""
      << " --host \"" << this->config_.host << "\""
      << " --port " << this->config_.port
      << " --root \"" << this->config_.rootDir << "\"";
  if (this->config_.verbose) {
    cmd << " --verbose";
  }
  return cmd.str();
}

void ServerMonitor::runLoop() {
  std::string cmd = buildServeCommand();
  while (this->active_.load()) {
    int status = std::system(cmd.c_str());
    if (!this->active_.load()) {
      break;
    }
    std::cerr << "[ServerMonitor] Server process exited (status=" << status
              << "), restarting in " << this->pollIntervalMs_ << "ms...\n";
    std::this_thread::sleep_for(std::chrono::milliseconds(this->pollIntervalMs_));
  }
}

int runServer(int argc, char** argv) {
  ServerConfig config;
  bool shouldExit = false;
  if (!config.parseArgs(argc, argv, shouldExit)) {
    return 1;
  }
  if (shouldExit) {
    return 0;
  }

  if (config.monitorProcess) {
    ServerMonitor monitor(argv[0], config);
    g_monitor = &monitor;
    std::signal(SIGINT, handleSignal);
    std::signal(SIGTERM, handleSignal);

    monitor.runLoop();
    g_monitor = nullptr;
    return 0;
  }

  return runServeProcess(config);
}
