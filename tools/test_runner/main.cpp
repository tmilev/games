#include "base64.h"
#include "chromedriver.h"
#include "command_line_runner.h"
#include "configuration.h"
#include "http_server.h"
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

struct ProcessGuard {
  pid_t pid = -1;
  ~ProcessGuard() {
    if (pid > 0) {
      auto t0 = std::chrono::steady_clock::now(); // DO_NOT_SUBMIT
      kill(pid, SIGTERM);
      int status = 0;
      waitpid(pid, &status, 0);
      std::cout << "[timing] ProcessGuard waitpid(" << pid << ") took " << std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count() << " ms\n"; // DO_NOT_SUBMIT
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

void writeDiffHtml(const std::filesystem::path& callerDirectory,
                   const std::vector<ActualPngOutput>& actualPngs) {
  if (actualPngs.empty()) {
    return;
  }
  std::filesystem::path firstOutput = callerDirectory / actualPngs[0].relativePath;
  std::filesystem::path diffHtmlPath = firstOutput.parent_path() / "diff.html";
  std::ofstream html(diffHtmlPath);
  if (!html.is_open()) {
    return;
  }
  html << "<!DOCTYPE html>\n<html>\n<head>\n<meta charset=\"utf-8\">\n"
       << "<title>Golden Image Diff</title>\n"
       << "<style>\n"
       << "body { font-family: sans-serif; background: #1e1e1e; color: #ddd; margin: 20px; }\n"
       << "h2 { margin-top: 32px; font-size: 16px; }\n"
       << ".pair { display: flex; gap: 16px; flex-wrap: wrap; }\n"
       << ".pane { background: #2a2a2a; padding: 10px; border-radius: 6px; }\n"
       << ".pane h3 { margin: 0 0 8px 0; font-size: 13px; color: #aaa; }\n"
       << "img { display: block; border: 1px solid #444; image-rendering: pixelated; }\n"
       << "</style>\n</head>\n<body>\n<h1>Golden Image Diff</h1>\n";
  for (size_t i = 0; i < actualPngs.size(); ++i) {
    std::filesystem::path actualPath(actualPngs[i].relativePath);
    std::string filename = actualPath.filename().string();
    std::string refRelative = "../reference/" + filename;
    html << "<h2>" << filename << "</h2>\n"
         << "<div class=\"pair\">\n"
         << "  <div class=\"pane\"><h3>Actual</h3><img src=\"" << filename << "\"></div>\n"
         << "  <div class=\"pane\"><h3>Reference</h3><img src=\"" << refRelative << "\"></div>\n"
         << "</div>\n";
  }
  html << "</body>\n</html>\n";
  html.close();
  std::cout << "[+] Wrote diff report to " << diffHtmlPath.string() << "\n";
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

  std::filesystem::path callerDirectory = std::filesystem::current_path();
  std::string rootAbsolutePath = std::filesystem::weakly_canonical(arguments.rootDirectory).string();

  ServerConfiguration serverConfig;
  serverConfig.host = "127.0.0.1";
  serverConfig.httpPort = arguments.port;
  serverConfig.httpsPort = 0;
  serverConfig.rootDir = rootAbsolutePath;
  HttpServer server(serverConfig);
  if (!server.start()) {
    std::cerr << "[-] Failed to start HttpServer on port " << arguments.port << "\n";
    return 1;
  }
  std::thread serverThread([&]() { server.run(); });

  auto chromeStart = std::chrono::steady_clock::now();
  ProcessGuard chrome;
  cdp::ChromeDriver driver;
  auto listStart = std::chrono::steady_clock::now(); // DO_NOT_SUBMIT
  bool chromeUp = !driver.getPages().empty(); // DO_NOT_SUBMIT
  std::cout << "[timing] initial listPages ok=" << chromeUp << " in " << std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - listStart).count() << " ms\n"; // DO_NOT_SUBMIT
  if (!chromeUp) {
    std::string profileArgument = "--user-data-dir=" + (repoRoot / ".agents" / "chrome_profile").string();
    chrome.pid = fork();
    if (chrome.pid == 0) {
      execlp("google-chrome", "google-chrome",
             "--headless=new",
             "--window-size=1224,968",
             "--remote-debugging-port=9222",
             profileArgument.c_str(),
             "--no-first-run",
             "--no-default-browser-check",
             "about:blank",
             static_cast<char*>(nullptr));
      _exit(127);
    }
    for (int attempt = 0; attempt < 25; ++attempt) {
      std::this_thread::sleep_for(std::chrono::milliseconds(200));
      if (!driver.getPages().empty()) {
        std::cout << "[timing] listPages succeeded on attempt " << attempt << "\n"; // DO_NOT_SUBMIT
        break;
      }
    }
  }

  auto chromeMs = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - chromeStart).count();
  std::cout << "[timing] Chrome ready in " << chromeMs << " ms\n";

  std::filesystem::current_path((repoRoot / "tools" / "screenshots").string());
  std::vector<const char*> cdArgv = {
      "chromedriver_cli",
      "--new-tab", arguments.url.c_str(),
      "--close-tab"
  };
  if (arguments.foreground) {
    cdArgv.push_back("--foreground");
  }
  cdArgv.push_back("--console");
  cdArgv.push_back("--async");
  cdArgv.push_back("--eval");
  cdArgv.push_back(arguments.evalExpression.c_str());
  CommandLineArguments runnerArguments = parseCommandLineArguments(
      static_cast<int>(cdArgv.size()), const_cast<char**>(cdArgv.data()));

  auto evalStart = std::chrono::steady_clock::now();
  std::ostringstream capturedOutput;
  std::streambuf* originalCout = std::cout.rdbuf(capturedOutput.rdbuf());
  CommandLineRunner runner(runnerArguments);
  int exitCode = runner.run();
  std::cout.rdbuf(originalCout);
  std::string output = capturedOutput.str();
  auto evalMs = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - evalStart).count();
  std::cout << "[timing] CommandLineRunner finished in " << evalMs << " ms\n"; // DO_NOT_SUBMIT
  std::cout << output;
  server.stop();
  serverThread.join();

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
  if (!actualPngs.empty() && !arguments.autoUpdateGoldens) {
    writeDiffHtml(callerDirectory, actualPngs);
  }

  if (exitCode != 0) {
    return 1;
  }
  return (output.find(arguments.passToken) != std::string::npos) ? 0 : 1;
}
