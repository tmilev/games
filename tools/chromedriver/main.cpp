#include "chromedriver.h"

#include <iostream>
#include <string>
#include <vector>

void printUsage(const char* progName) {
  std::cout << "Usage: " << progName << " [OPTIONS]\n\n"
            << "Options:\n"
            << "  --screenshot <path>     Capture a PNG screenshot of the active page\n"
            << "  --eval <expression>     Evaluate a JavaScript expression on the page and print result\n"
            << "  --navigate <url>        Navigate the active tab to a new URL\n"
            << "  --port <port>           DevTools debugging port (default: 9222)\n"
            << "  --host <host>           DevTools debugging host (default: 127.0.0.1)\n"
            << "  --list                  List open tabs/targets and exit\n"
            << "  --help                  Show this help message\n\n"
            << "Examples:\n"
            << "  " << progName << " --screenshot bin/game.png\n"
            << "  " << progName << " --eval \"document.title\"\n"
            << "  " << progName << " --eval \"window.spiderGame ? window.spiderGame.moves : 'no game'\"\n"
            << "  " << progName << " --navigate \"https://localhost:8166/public_html/games/spider/index.html\"\n";
}

int main(int argc, char* argv[]) {
  std::string host = "127.0.0.1";
  int port = 9222;
  std::string screenshotPath = "";
  std::string evalExpression = "";
  std::string navigateUrl = "";
  bool listOnly = false;

  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--help" || arg == "-h") {
      printUsage(argv[0]);
      return 0;
    } else if (arg == "--list") {
      listOnly = true;
    } else if (arg == "--port" && i + 1 < argc) {
      port = std::stoi(argv[++i]);
    } else if (arg == "--host" && i + 1 < argc) {
      host = argv[++i];
    } else if (arg == "--screenshot" && i + 1 < argc) {
      screenshotPath = argv[++i];
    } else if (arg == "--eval" && i + 1 < argc) {
      evalExpression = argv[++i];
    } else if (arg == "--navigate" && i + 1 < argc) {
      navigateUrl = argv[++i];
    } else if (arg[0] != '-' && screenshotPath.empty()) {
      // Positional argument shorthand for screenshot path
      screenshotPath = arg;
    }
  }

  cdp::ChromeDriver driver(host, port);
  auto pages = driver.getPages();
  if (pages.empty()) {
    std::cerr << "[-] No open tabs found. Make sure Chrome is running with --remote-debugging-port=" << port << "\n"
              << "    You can start it with: ./.agents/scripts/launch_chrome.sh\n";
    return 1;
  }

  if (listOnly) {
    std::cout << "[+] Found " << pages.size() << " target(s):\n";
    for (size_t i = 0; i < pages.size(); ++i) {
      std::cout << "  [" << i << "] (" << pages[i].type << ") " << pages[i].title << " -> " << pages[i].url << "\n";
    }
    return 0;
  }

  // Look for our games tab or pick the first regular web page
  std::string targetWs = "";
  for (const auto& p : pages) {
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

  if (!navigateUrl.empty()) {
    std::cout << "[+] Navigating to: " << navigateUrl << "...\n";
    if (driver.navigate(navigateUrl)) {
      std::cout << "[+] Navigation initiated successfully.\n";
    } else {
      std::cerr << "[-] Navigation command failed.\n";
    }
  }

  if (!evalExpression.empty()) {
    std::string res = driver.evaluate(evalExpression);
    std::cout << "[+] Eval Result: " << res << "\n";
  }

  if (!screenshotPath.empty()) {
    std::cout << "[+] Capturing screenshot -> " << screenshotPath << "...\n";
    if (driver.captureScreenshot(screenshotPath)) {
      std::cout << "[+] Screenshot saved successfully to " << screenshotPath << "!\n";
    } else {
      std::cerr << "[-] Screenshot capture failed.\n";
      driver.close();
      return 1;
    }
  }

  driver.close();
  return 0;
}
