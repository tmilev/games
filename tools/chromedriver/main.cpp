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
