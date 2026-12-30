#include "runner.h"

#include "../games/asset_editor/artworks_api.h"
#include "../games/music_editor/music_scores_api.h"
#include "http_server.h"
#include "session_manager.h"

#include <chrono>
#include <csignal>
#include <cstdlib>
#include <iostream>
#include <memory>
#include <sstream>
#include <thread>

namespace {

HttpServer* g_server = nullptr;
ServerMonitor* g_monitor = nullptr;

void handleSignal(int) {
  if (g_server != nullptr) {
    g_server->requestStop();
  }
  if (g_monitor != nullptr) {
    g_monitor->stop();
  }
}

int runServeProcess(
  const ServerConfiguration& configuration,
  std::chrono::steady_clock::time_point startTime
) {
  HttpServer server(configuration);
  server.registerApiHandler("/api/artworks", std::make_unique<ArtworksApiHandler>());
  server.registerApiHandler("/api/music_scores", std::make_unique<MusicScoresApiHandler>());
  // Thread budget:
  // httpThreadPoolSize + maxMultiplayerSessions * (1 + maxGuestsPerSession) * 2.
  // (each WebSocket peer uses 2 threads: reader + writer). 
  // Keep total well below systemd TasksMax
  // if using systemd to launch the server.
  server.registerWebSocketHandler(
    "/ws/multiplayer",
    std::make_unique<SessionManager>(
      configuration.maxMultiplayerSessions,
      configuration.maxGuestsPerSession
    )
  );
  if (!server.start()) {
    return 1;
  }

  g_server = &server;
  std::signal(SIGINT, handleSignal);
  std::signal(SIGTERM, handleSignal);

  if (server.httpPort() > 0) {
    std::cout << "Serving " << configuration.rootDir << " on http://" << configuration.host << ":" << server.httpPort() << std::endl;
  }
  if (server.httpsPort() > 0) {
    std::cout << "Serving " << configuration.rootDir << " on https://" << configuration.host << ":" << server.httpsPort() << std::endl;
  }
  auto startupMs = std::chrono::duration_cast<std::chrono::milliseconds>(
                     std::chrono::steady_clock::now() - startTime
                   ).count();
  std::time_t now = std::time(nullptr);
  std::tm localTime{};
  localtime_r(&now, &localTime);
  char timeBuf[32];
  std::strftime(timeBuf, sizeof(timeBuf), "%m-%d %H:%M:%S", &localTime);
  std::cout << "[" << timeBuf << "] Server initialized in " << startupMs << " ms" << std::endl;
  server.run();
  g_server = nullptr;
  return 0;
}

}  // namespace

ServerMonitor::ServerMonitor(const std::string& executablePath, const ServerConfiguration& configuration, int pollIntervalMs)
    : executablePath_(executablePath), configuration_(configuration), pollIntervalMs_(pollIntervalMs) {}

void ServerMonitor::stop() {
  this->active_.store(false);
}

std::string ServerMonitor::buildServeCommand() const {
  std::ostringstream cmd;
  cmd << "\"" << this->executablePath_ << "\""
      << " --host \"" << this->configuration_.host << "\""
      << " --http-port " << this->configuration_.httpPort
      << " --https-port " << this->configuration_.httpsPort
      << " --root \"" << this->configuration_.rootDir << "\"";
  if (!this->configuration_.certificateFile.empty()) {
    cmd << " --cert \"" << this->configuration_.certificateFile << "\"";
  }
  if (!this->configuration_.privateKeyFile.empty()) {
    cmd << " --key \"" << this->configuration_.privateKeyFile << "\"";
  }
  if (this->configuration_.verbose) {
    cmd << " --verbose";
  }
  if (this->configuration_.redirectHttpToHttps) {
    cmd << " --redirect-https";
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

int runServer(int argc, char** argv, std::chrono::steady_clock::time_point startTime) {
  ServerConfiguration configuration;
  bool shouldExit = false;
  if (!configuration.fromArgumentsAndConfigurationJson(argc, argv, shouldExit)) {
    return 1;
  }
  if (shouldExit) {
    return 0;
  }

  if (configuration.monitorProcess) {
    ServerMonitor monitor(argv[0], configuration);
    g_monitor = &monitor;
    std::signal(SIGINT, handleSignal);
    std::signal(SIGTERM, handleSignal);

    monitor.runLoop();
    g_monitor = nullptr;
    return 0;
  }

  return runServeProcess(configuration, startTime);
}
