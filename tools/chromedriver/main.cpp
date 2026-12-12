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


int main(int argc, char* argv[]) {
  CommandLineArguments args = parseCommandLineArguments(argc, argv);
  if (args.showHelp) {
    printUsage(argv[0]);
    return 0;
  }
  CommandLineRunner runner(args);
  return runner.run();
}
