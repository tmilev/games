#include "base64.h"
#include "chromedriver.h"
#include "command_line_runner.h"
#include "configuration.h"
#include "http_server.h"
#include "png.h"
#include "png_diffing.h"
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
  std::string waitForExpression;
  std::string passToken;
  std::string rootDirectory = "games";
  std::string viewport;
  std::string screenshotPath;
  std::string goldenPath;
  int channelTolerance = 5;
  double maxDiffPercent = 1.0;
  int port = 18779;
  bool foreground = false;
  bool autoUpdateGoldens = false;
  bool showHelp = false;
};

struct ProcessGuard {
  pid_t pid = -1;
  ~ProcessGuard() {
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
    } else if (argument == "--wait-for" && i + 1 < argc) {
      arguments.waitForExpression = argv[++i];
    } else if (argument == "--wait-for-selector" && i + 1 < argc) {
      std::string selector = argv[++i];
      std::string escaped;
      escaped.reserve(selector.size());
      for (char ch : selector) {
        if (ch == '\\' || ch == '\'') {
          escaped.push_back('\\');
        }
        escaped.push_back(ch);
      }
      arguments.waitForExpression = "document.querySelector('" + escaped + "') !== null";
    } else if (argument == "--pass-token" && i + 1 < argc) {
      arguments.passToken = argv[++i];
    } else if (argument == "--root" && i + 1 < argc) {
      arguments.rootDirectory = argv[++i];
    } else if (argument == "--viewport" && i + 1 < argc) {
      arguments.viewport = argv[++i];
    } else if (argument == "--screenshot" && i + 1 < argc) {
      arguments.screenshotPath = argv[++i];
    } else if (argument == "--golden" && i + 1 < argc) {
      arguments.goldenPath = argv[++i];
    } else if (argument == "--channel-tolerance" && i + 1 < argc) {
      arguments.channelTolerance = std::atoi(argv[++i]);
    } else if (argument == "--max-diff-percent" && i + 1 < argc) {
      arguments.maxDiffPercent = std::atof(argv[++i]);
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

bool verifyFullScreenshot(const TestRunnerArguments& arguments,
                          const std::filesystem::path& callerDirectory) {
  std::filesystem::path actualAbs = callerDirectory / arguments.screenshotPath;
  std::filesystem::path goldenAbs;
  if (!arguments.goldenPath.empty()) {
    goldenAbs = callerDirectory / arguments.goldenPath;
  } else {
    std::string refRelative = arguments.screenshotPath;
    size_t actualPos = refRelative.find("/actual/");
    if (actualPos == std::string::npos) {
      std::cerr << "[-] Cannot infer golden path from " << arguments.screenshotPath
                << "; pass --golden <path>\n";
      return false;
    }
    refRelative.replace(actualPos, 8, "/reference/");
    goldenAbs = callerDirectory / refRelative;
  }

  if (arguments.autoUpdateGoldens) {
    std::filesystem::create_directories(goldenAbs.parent_path());
    std::filesystem::copy_file(actualAbs, goldenAbs, std::filesystem::copy_options::overwrite_existing);
    std::cout << "[+] Updated golden screenshot: " << goldenAbs.string() << "\n";
    return true;
  }

  png::Image actualImg;
  png::Image goldenImg;
  std::string err;
  if (!png::decodeFile(actualAbs.string(), actualImg, &err)) {
    std::cerr << "[-] Failed to decode actual screenshot: " << err << "\n";
    return false;
  }
  if (!png::decodeFile(goldenAbs.string(), goldenImg, &err)) {
    std::cerr << "[-] Failed to decode golden screenshot (" << goldenAbs.string() << "): " << err << "\n";
    writeDiffHtml(callerDirectory, {{arguments.screenshotPath, ""}});
    return false;
  }

  uint8_t tolerance = static_cast<uint8_t>(std::max(0, std::min(255, arguments.channelTolerance)));
  png::DiffResult diff = png::compareImages(actualImg, goldenImg, tolerance);
  double diffPct = diff.totalPixels > 0
      ? (100.0 * static_cast<double>(diff.diffPixels) / static_cast<double>(diff.totalPixels))
      : 0.0;
  if (diff.sizeMismatch || diffPct > arguments.maxDiffPercent) {
    if (diff.sizeMismatch) {
      std::cerr << "[-] Screenshot size mismatch: actual " << diff.widthA << "x" << diff.heightA
                << " vs golden " << diff.widthB << "x" << diff.heightB << "\n";
    } else {
      std::cerr << "[-] Screenshot mismatch: " << diff.diffPixels << "/" << diff.totalPixels
                << " pixels differed (" << diffPct << "% > " << arguments.maxDiffPercent
                << "%), maxChannelDiff=" << static_cast<int>(diff.maxChannelDiff) << "\n";
    }
    writeDiffHtml(callerDirectory, {{arguments.screenshotPath, ""}});
    return false;
  }

  std::cout << "[+] Screenshot matched golden: " << diff.diffPixels << "/" << diff.totalPixels
            << " pixels differed (" << diffPct << "% <= " << arguments.maxDiffPercent
            << "%), maxChannelDiff=" << static_cast<int>(diff.maxChannelDiff) << "\n";
  return true;
}

}  // namespace

int main(int argc, char** argv) {
  TestRunnerArguments arguments = parseArguments(argc, argv);
  const bool hasEval = !arguments.evalExpression.empty() && !arguments.passToken.empty();
  const bool hasScreenshot = !arguments.screenshotPath.empty();
  if (arguments.showHelp || arguments.url.empty() || (!hasEval && !hasScreenshot)) {
    std::cout << "Usage: test_runner --url <url> [--eval <js> --pass-token <token>] "
                 "[--wait-for <js>] [--wait-for-selector <css>] "
                 "[--root <directory>] [--port <port>] [--viewport <WxH>] "
                 "[--screenshot <actual.png>] [--golden <ref.png>] "
                 "[--channel-tolerance <0..255>] [--max-diff-percent <pct>] "
                 "[--foreground] [--auto-update-goldens]\n";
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

  ProcessGuard chrome;
  int chromePort = 9223 + (arguments.port % 100);
  std::string chromePortStr = std::to_string(chromePort);
  std::string portArg = "--remote-debugging-port=" + chromePortStr;
  std::string profileArgument = "--user-data-dir=" + (repoRoot / ".agents" / "chrome_profile_headless").string();
  cdp::ChromeDriver driver("127.0.0.1", chromePort);
  chrome.pid = fork();
  if (chrome.pid == 0) {
    execlp("google-chrome", "google-chrome",
           "--headless=new",
           "--force-color-profile=srgb",
           "--window-size=1224,968",
           portArg.c_str(),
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
      break;
    }
  }


  std::filesystem::path screenshotsDir = repoRoot / "tools" / "screenshots";
  std::filesystem::current_path(screenshotsDir.string());
  std::vector<const char*> cdArgv = {
      "chromedriver_cli",
      "--port", chromePortStr.c_str(),
      "--new-tab", arguments.url.c_str(),
      "--close-tab"
  };
  if (arguments.foreground) {
    cdArgv.push_back("--foreground");
  }
  if (!arguments.viewport.empty()) {
    cdArgv.push_back("--viewport");
    cdArgv.push_back(arguments.viewport.c_str());
  }
  std::string screenshotRelStr;
  if (!arguments.screenshotPath.empty()) {
    std::filesystem::path actualAbs = callerDirectory / arguments.screenshotPath;
    std::filesystem::create_directories(actualAbs.parent_path());
    screenshotRelStr = std::filesystem::relative(actualAbs, screenshotsDir).string();
    cdArgv.push_back("--screenshot");
    cdArgv.push_back(screenshotRelStr.c_str());
  }
  std::string wrappedEval;
  cdArgv.push_back("--console");
  if (!arguments.evalExpression.empty() || !arguments.waitForExpression.empty()) {
    std::string evalBody = arguments.evalExpression.empty() ? "true" : arguments.evalExpression;
    std::string waitCondition = arguments.waitForExpression.empty()
        ? "document.readyState === 'complete' && location.href !== 'about:blank'"
        : "document.readyState === 'complete' && location.href !== 'about:blank' && (" + arguments.waitForExpression + ")";
    wrappedEval =
        "(async () => {"
        "  const deadline = Date.now() + 10000;"
        "  while (Date.now() < deadline) {"
        "    if (" + waitCondition + ") {"
        "      break;"
        "    }"
        "    await new Promise((resolve) => setTimeout(resolve, 25));"
        "  }"
        "  return await (" + evalBody + ");"
        "})()";
    cdArgv.push_back("--async");
    cdArgv.push_back("--eval");
    cdArgv.push_back(wrappedEval.c_str());
  }
  CommandLineArguments runnerArguments = parseCommandLineArguments(
      static_cast<int>(cdArgv.size()), const_cast<char**>(cdArgv.data()));

  std::ostringstream capturedOutput;
  std::streambuf* originalCout = std::cout.rdbuf(capturedOutput.rdbuf());
  CommandLineRunner runner(runnerArguments);
  int exitCode = runner.run();
  std::cout.rdbuf(originalCout);
  std::string output = capturedOutput.str();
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
  if (!arguments.passToken.empty() && output.find(arguments.passToken) == std::string::npos) {
    return 1;
  }
  if (!arguments.screenshotPath.empty() && !verifyFullScreenshot(arguments, callerDirectory)) {
    return 1;
  }
  return 0;
}
