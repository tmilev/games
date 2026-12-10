#include "command_line_runner.h"
#include "chromedriver.h"

#include <chrono>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <thread>
#include <sstream>
#include <string>
#include <vector>

std::string getTimestampString() {
  std::time_t now = std::time(nullptr);
  std::tm tmNow{};
  localtime_r(&now, &tmNow);
  std::ostringstream oss;
  oss << std::setfill('0')
      << std::setw(4) << (tmNow.tm_year + 1900)
      << std::setw(2) << (tmNow.tm_mon + 1)
      << std::setw(2) << tmNow.tm_mday
      << "-"
      << std::setw(2) << tmNow.tm_hour
      << std::setw(2) << tmNow.tm_min
      << std::setw(2) << tmNow.tm_sec;
  return oss.str();
}

std::string computeTimestampedPath(const std::string& primaryPath) {
  std::filesystem::path p(primaryPath);
  std::filesystem::path parentDir = p.parent_path();
  std::string stem = p.stem().string();
  std::string ext = p.extension().string();
  if (ext.empty()) {
    ext = ".png";
  }

  std::filesystem::path timestampedDir;
  if (parentDir.empty()) {
    timestampedDir = "timestamped";
  } else {
    timestampedDir = parentDir / "timestamped";
  }

  std::string timestampedFilename = stem + "-" + getTimestampString() + ext;
  return (timestampedDir / timestampedFilename).string();
}

void printUsage(const char* progName) {
  std::vector<std::string> candidatePaths;
  if (progName != nullptr) {
    std::filesystem::path exeDir = std::filesystem::path(progName).parent_path();
    candidatePaths.push_back((exeDir / "README.md").string());
    candidatePaths.push_back((exeDir / "../README.md").string());
  }
  candidatePaths.push_back("tools/chromedriver/README.md");
  candidatePaths.push_back("README.md");

  for (const std::string& candidate : candidatePaths) {
    if (std::filesystem::exists(candidate)) {
      std::ifstream file(candidate);
      if (file.is_open()) {
        std::cout << file.rdbuf();
        return;
      }
    }
  }

  std::cerr << "[-] Error: Could not find README.md help documentation.\n";
}

std::filesystem::path resolveScreenshotsDir(const char* argv0) {
  if (std::filesystem::exists("tools/chromedriver")) {
    return std::filesystem::path("tools/screenshots");
  }
  if (std::filesystem::exists("games/tools/chromedriver")) {
    return std::filesystem::path("games/tools/screenshots");
  }
  std::error_code ec;
  std::filesystem::path exePath = std::filesystem::weakly_canonical(argv0, ec);
  if (!ec && exePath.has_parent_path()) {
    // Binary lives at <games_root>/tools/chromedriver/bin/chromedriver_cli
    std::filesystem::path toolsDir = exePath.parent_path().parent_path().parent_path();
    return toolsDir / "screenshots";
  }
  return std::filesystem::path("tools/screenshots");
}

CommandLineArguments parseCommandLineArguments(int argc, char* argv[]) {
  CommandLineArguments args;

  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--help" || arg == "-h") {
      args.showHelp = true;
      return args;
    } else if (arg == "--list") {
      args.listOnly = true;
    } else if (arg == "--port" && i + 1 < argc) {
      args.port = std::stoi(argv[++i]);
    } else if (arg == "--host" && i + 1 < argc) {
      args.host = argv[++i];
    } else if (arg == "--screenshot" && i + 1 < argc) {
      args.screenshotPath = argv[++i];
    } else if ((arg == "--filename" || arg == "-f" || arg == "--file") && i + 1 < argc) {
      args.screenshotFilename = argv[++i];
    } else if (arg == "--eval" && i + 1 < argc) {
      args.evalExpression = argv[++i];
    } else if (arg == "--async") {
      args.awaitPromise = true;
    } else if (arg == "--navigate" && i + 1 < argc) {
      args.navigateUrl = argv[++i];
    } else if (arg == "--new-tab" && i + 1 < argc) {
      args.newTabUrl = argv[++i];
    } else if (arg == "--close-tab") {
      if (i + 1 < argc && argv[i + 1][0] != '-') {
        args.closeTabId = argv[++i];
      } else {
        args.closeCreatedTab = true;
      }
    } else if (arg == "--foreground") {
      args.newTabBackground = false;
    } else if (arg == "--click" && i + 1 < argc) {
      args.clickSelector = argv[++i];
    } else if ((arg == "--double-click" || arg == "--dblclick") && i + 1 < argc) {
      args.doubleClickSelector = argv[++i];
    } else if (arg == "--drag" && i + 2 < argc) {
      args.dragSourceSelector = argv[++i];
      args.dragTargetSelector = argv[++i];
    } else if (arg == "--tab" && i + 1 < argc) {
      args.tabIndex = std::stoi(argv[++i]);
    } else if (arg == "--tab-id" && i + 1 < argc) {
      args.tabId = argv[++i];
    } else if (arg == "--console" || arg == "--logs") {
      args.showConsole = true;
    } else if (arg[0] != '-' && args.screenshotPath.empty() && args.screenshotFilename.empty()) {
      // Positional argument shorthand for screenshot path
      args.screenshotPath = arg;
      if (args.screenshotPath.length() < 4 ||
          args.screenshotPath.substr(args.screenshotPath.length() - 4) != ".png") {
        args.screenshotPath += ".png";
      }
    }
  }

  if (args.screenshotPath.empty() && !args.screenshotFilename.empty()) {
    std::string filename = args.screenshotFilename;
    if (filename.length() < 4 || filename.substr(filename.length() - 4) != ".png") {
      filename += ".png";
    }
    args.screenshotPath = (resolveScreenshotsDir(argv[0]) / filename).string();
  }

  return args;
}


int main(int argc, char* argv[]) {
  CommandLineArguments args = parseCommandLineArguments(argc, argv);
  if (args.showHelp) {
    printUsage(argv[0]);
    return 0;
  }
  CommandLineRunner runner(args);
  return runner.run();
}
