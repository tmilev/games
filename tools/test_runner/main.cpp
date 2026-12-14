#include "base64.h"
#include "process_utilities.h"

#include <chrono>
#include <csignal>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <sys/types.h>
#include <sys/wait.h>
#include <thread>
#include <unistd.h>
#include <vector>

namespace {

struct TestRunnerArguments {
  std::string url;
  std::string evalExpression;
  std::string passToken;
  std::string rootDirectory = "games";
  int port = 18779;
  bool foreground = false;
  bool autoUpdateGoldens = false;
  bool showHelp = false;
};

struct ServerGuard {
  pid_t pid = -1;
  ~ServerGuard() {
    if (pid > 0) {
      kill(pid, SIGTERM);
      int status = 0;
      waitpid(pid, &status, 0);
    }
  }
};

TestRunnerArguments parseArguments(int argc, char** argv) {
  TestRunnerArguments arguments;
  for (int i = 1; i < argc; i++) {
    std::string argument = argv[i];
    if (argument == "--help" || argument == "-h") {
      arguments.showHelp = true;
    } else if (argument == "--url" && i + 1 < argc) {
      arguments.url = argv[++i];
    } else if (argument == "--eval" && i + 1 < argc) {
      arguments.evalExpression = argv[++i];
    } else if (argument == "--pass-token" && i + 1 < argc) {
      arguments.passToken = argv[++i];
    } else if (argument == "--root" && i + 1 < argc) {
      arguments.rootDirectory = argv[++i];
    } else if (argument == "--port" && i + 1 < argc) {
      arguments.port = std::atoi(argv[++i]);
    } else if (argument == "--foreground") {
      arguments.foreground = true;
    } else if (argument == "--auto-update-goldens") {
      arguments.autoUpdateGoldens = true;
    } else {
      std::cerr << "[-] Unknown argument: " << argument << "\n";
      arguments.showHelp = true;
    }
  }
  return arguments;
}

struct ActualPngOutput {
  std::string relativePath;
  std::string base64Data;
};

std::vector<ActualPngOutput> extractAllActualPngs(const std::string& output) {
  std::vector<ActualPngOutput> results;
  const std::string marker = "ACTUAL_PNG:";
  size_t searchFrom = 0;
  while (searchFrom < output.size()) {
    size_t position = output.find(marker, searchFrom);
    if (position == std::string::npos) {
      break;
    }
    position += marker.size();
    size_t colon = output.find(':', position);
    if (colon == std::string::npos) {
      break;
    }
    ActualPngOutput item;
    item.relativePath = output.substr(position, colon - position);
    size_t base64Start = colon + 1;
    size_t end = base64Start;
    while (end < output.size()) {
      char character = output[end];
      if ((character >= 'A' && character <= 'Z') ||
          (character >= 'a' && character <= 'z') ||
          (character >= '0' && character <= '9') ||
          character == '+' || character == '/' || character == '=') {
        end++;
      } else {
        break;
      }
    }
    item.base64Data = output.substr(base64Start, end - base64Start);
    if (!item.relativePath.empty() && !item.base64Data.empty()) {
      results.push_back(item);
    }
    searchFrom = end;
  }
  return results;
}

}  // namespace

int main(int argc, char** argv) {
  TestRunnerArguments arguments = parseArguments(argc, argv);
  if (arguments.showHelp || arguments.url.empty() || arguments.evalExpression.empty() || arguments.passToken.empty()) {
    std::cout << "Usage: test_runner --url <url> --eval <js> --pass-token <token> "
                 "[--root <directory>] [--port <port>] [--foreground] [--auto-update-goldens]\n";
    return arguments.showHelp ? 0 : 1;
  }

  std::filesystem::path repoRoot = std::filesystem::current_path();
  while (!repoRoot.empty() && !std::filesystem::exists(repoRoot / "server" / "bin" / "webserver")) {
    repoRoot = repoRoot.parent_path();
  }
  if (repoRoot.empty()) {
    std::cerr << "[-] Could not locate repo root containing server/bin/webserver\n";
    return 1;
  }

  std::string serverBinary = (repoRoot / "server" / "bin" / "webserver").string();
  std::string chromedriverBinary = (repoRoot / "tools" / "chromedriver" / "bin" / "chromedriver_cli").string();
  std::string screenshotsDirectory = (repoRoot / "tools" / "screenshots").string();
  std::filesystem::path callerDirectory = std::filesystem::current_path();
  std::string rootAbsolutePath = std::filesystem::weakly_canonical(arguments.rootDirectory).string();
  std::string portString = std::to_string(arguments.port);

  ServerGuard server;
  server.pid = fork();
  if (server.pid == 0) {
    execl(serverBinary.c_str(), serverBinary.c_str(),
          "--host", "127.0.0.1",
          "--port", portString.c_str(),
          "--root", rootAbsolutePath.c_str(),
          static_cast<char*>(nullptr));
    _exit(127);
  }
  if (server.pid < 0) {
    std::cerr << "[-] Failed to fork webserver\n";
    return 1;
  }

  std::this_thread::sleep_for(std::chrono::milliseconds(300));

  std::filesystem::current_path(screenshotsDirectory);
  std::vector<std::string> chromedriverArguments = {
      chromedriverBinary,
      "--new-tab", arguments.url,
      "--close-tab"
  };
  if (arguments.foreground) {
    chromedriverArguments.push_back("--foreground");
  }
  chromedriverArguments.push_back("--console");
  chromedriverArguments.push_back("--async");
  chromedriverArguments.push_back("--eval");
  chromedriverArguments.push_back(arguments.evalExpression);

  std::string output;
  int exitCode = ProcessUtilities::runCommandCapture(chromedriverArguments, output);
  std::cout << output;

  std::vector<ActualPngOutput> actualPngs = extractAllActualPngs(output);
  for (size_t i = 0; i < actualPngs.size(); ++i) {
    std::filesystem::path outputPath = callerDirectory / actualPngs[i].relativePath;
    std::vector<uint8_t> bytes = base64::decode(actualPngs[i].base64Data);
    std::filesystem::create_directories(outputPath.parent_path());
    std::ofstream out(outputPath, std::ios::binary);
    if (out.is_open()) {
      out.write(reinterpret_cast<const char*>(bytes.data()), bytes.size());
      out.close();
      std::cout << "[+] Wrote actual frame to " << outputPath.string() << "\n";
      if (arguments.autoUpdateGoldens) {
        std::string referenceRelative = actualPngs[i].relativePath;
        size_t actualPos = referenceRelative.find("/actual/");
        if (actualPos != std::string::npos) {
          referenceRelative.replace(actualPos, 8, "/reference/");
          std::filesystem::path referencePath = callerDirectory / referenceRelative;
          std::filesystem::create_directories(referencePath.parent_path());
          std::filesystem::copy_file(outputPath, referencePath, std::filesystem::copy_options::overwrite_existing);
          std::cout << "[+] Updated golden reference: " << referencePath.string() << "\n";
        }
      }
    }
  }

  if (exitCode != 0) {
    return 1;
  }
  return (output.find(arguments.passToken) != std::string::npos) ? 0 : 1;
}
