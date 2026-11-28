#include "chromedriver.h"

#include <chrono>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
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
  std::cout << "Usage: " << progName << " [OPTIONS]\n\n"
            << "Options:\n"
            << "  --screenshot <path>     Capture a PNG screenshot of the active page to explicit path\n"
            << "  --filename <name>       Save screenshot into tools/screenshots/<name> (adds .png if omitted)\n"
            << "  --eval <expression>     Evaluate a JavaScript expression on the page and print result\n"
            << "  --navigate <url>        Navigate the active tab to a new URL\n"
            << "  --port <port>           DevTools debugging port (default: 9222)\n"
            << "  --host <host>           DevTools debugging host (default: 127.0.0.1)\n"
            << "  --list                  List open tabs/targets and exit\n"
            << "  --help                  Show this help message\n\n"
            << "Examples:\n"
            << "  " << progName << " --filename game.png\n"
            << "  " << progName << " --screenshot tools/screenshots/game.png\n"
            << "  " << progName << " --eval \"document.title\"\n"
            << "  " << progName << " --eval \"window.spiderGame ? window.spiderGame.moves : 'no game'\"\n"
            << "  " << progName << " --navigate \"https://localhost:8166/public_html/games/spider/index.html\"\n";
}

struct CommandLineArguments {
  std::string host = "127.0.0.1";
  int port = 9222;
  std::string screenshotPath = "";
  std::string screenshotFilename = "";
  std::string evalExpression = "";
  std::string navigateUrl = "";
  bool listOnly = false;
  bool showHelp = false;
};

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
    } else if (arg == "--navigate" && i + 1 < argc) {
      args.navigateUrl = argv[++i];
    } else if (arg[0] != '-' && args.screenshotPath.empty() && args.screenshotFilename.empty()) {
      // Positional argument shorthand for screenshot path
      args.screenshotPath = arg;
    }
  }

  if (args.screenshotPath.empty() && !args.screenshotFilename.empty()) {
    std::string filename = args.screenshotFilename;
    if (filename.length() < 4 || filename.substr(filename.length() - 4) != ".png") {
      filename += ".png";
    }
    args.screenshotPath = "tools/screenshots/" + filename;
  }

  return args;
}

int main(int argc, char* argv[]) {
  CommandLineArguments args = parseCommandLineArguments(argc, argv);

  if (args.showHelp) {
    printUsage(argv[0]);
    return 0;
  }

  cdp::ChromeDriver driver(args.host, args.port);
  std::vector<cdp::TargetPage> pages = driver.getPages();
  if (pages.empty()) {
    std::cerr << "[-] No open tabs found. Make sure Chrome is running with --remote-debugging-port=" << args.port << "\n"
              << "    You can start it with: ./.agents/scripts/launch_chrome.sh\n";
    return 1;
  }

  if (args.listOnly) {
    std::cout << "[+] Found " << pages.size() << " target(s):\n";
    for (size_t i = 0; i < pages.size(); ++i) {
      std::cout << "  [" << i << "] (" << pages[i].type << ") " << pages[i].title << " -> " << pages[i].url << "\n";
    }
    return 0;
  }

  // Look for our games tab or pick the first regular web page
  std::string targetWs = "";
  for (const cdp::TargetPage& p : pages) {
    if (p.type == "page") {
      if (p.url.find("games") != std::string::npos || targetWs.empty()) {
        targetWs = p.webSocketDebuggerUrl;
      }
    }
  }

  if (targetWs.empty()) {
    std::cerr << "[-] No viable page tab found to connect to.\n";
    return 1;
  }

  if (!driver.connect(targetWs)) {
    std::cerr << "[-] Failed to connect to page WebSocket at " << targetWs << "\n";
    return 1;
  }

  if (!args.navigateUrl.empty()) {
    std::cout << "[+] Navigating to: " << args.navigateUrl << "...\n";
    if (driver.navigate(args.navigateUrl)) {
      std::cout << "[+] Navigation initiated successfully.\n";
    } else {
      std::cerr << "[-] Navigation command failed.\n";
    }
  }

  if (!args.evalExpression.empty()) {
    std::string res = driver.evaluate(args.evalExpression);
    std::cout << "[+] Eval Result: " << res << "\n";
  }

  if (!args.screenshotPath.empty()) {
    std::string timestampedPath = computeTimestampedPath(args.screenshotPath);

    // Ensure the destination folder for the primary screenshot exists
    std::filesystem::path primaryPathObj(args.screenshotPath);
    std::filesystem::path primaryDir = primaryPathObj.parent_path();
    if (!primaryDir.empty() && !std::filesystem::exists(primaryDir)) {
      std::error_code ec;
      std::filesystem::create_directories(primaryDir, ec);
    }

    // Ensure the timestamped/ destination folder exists
    std::filesystem::path tsPathObj(timestampedPath);
    std::filesystem::path tsDir = tsPathObj.parent_path();
    if (!tsDir.empty() && !std::filesystem::exists(tsDir)) {
      std::error_code ec;
      std::filesystem::create_directories(tsDir, ec);
    }

    std::cout << "[+] Capturing screenshot -> " << args.screenshotPath << "...\n";
    if (driver.captureScreenshot(args.screenshotPath)) {
      std::cout << "[+] Screenshot saved successfully to " << args.screenshotPath << "!\n";

      std::error_code copyEc;
      std::filesystem::copy_file(
          args.screenshotPath,
          timestampedPath,
          std::filesystem::copy_options::overwrite_existing,
          copyEc);
      if (!copyEc) {
        std::cout << "[+] Timestamped copy saved to " << timestampedPath << "!\n";
      } else {
        std::cerr << "[-] Failed to save timestamped copy to " << timestampedPath
                  << ": " << copyEc.message() << "\n";
      }

      // Snapshot DOM HTML alongside screenshot (stem + .html)
      std::string htmlContent = driver.getPageHtml();
      if (!htmlContent.empty()) {
        std::filesystem::path htmlPath = primaryPathObj;
        htmlPath.replace_extension(".html");

        std::ofstream htmlFile(htmlPath);
        if (htmlFile.is_open()) {
          htmlFile << htmlContent;
          htmlFile.close();
          std::cout << "[+] DOM snapshot saved to " << htmlPath.string() << "!\n";

          std::filesystem::path tsHtmlPath = tsPathObj;
          tsHtmlPath.replace_extension(".html");
          std::error_code htmlCopyEc;
          std::filesystem::copy_file(
              htmlPath,
              tsHtmlPath,
              std::filesystem::copy_options::overwrite_existing,
              htmlCopyEc);
          if (!htmlCopyEc) {
            std::cout << "[+] Timestamped DOM snapshot saved to " << tsHtmlPath.string() << "!\n";
          }
        } else {
          std::cerr << "[-] Could not open output file for HTML snapshot: " << htmlPath.string() << "\n";
        }
      }
    } else {
      std::cerr << "[-] Screenshot capture failed.\n";
      driver.close();
      return 1;
    }
  }

  driver.close();
  return 0;
}
