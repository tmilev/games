#include "command_line_runner.h"

#include <chrono>
#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <fstream>
#include <thread>

namespace {

void printAvailableTargets(const std::vector<cdp::TargetPage>& pages) {
  std::cout << "Available targets (" << pages.size() << "):\n";
  for (size_t i = 0; i < pages.size(); ++i) {
    std::cout << "  [" << i << "] " << pages[i].title << " - " << pages[i].url << "\n";
  }
}

std::string selectGameTabWebSocketUrl(const std::vector<cdp::TargetPage>& pages) {
  for (size_t i = 0; i < pages.size(); ++i) {
    if (pages[i].url.find("localhost") != std::string::npos ||
        pages[i].url.find("127.0.0.1") != std::string::npos) {
      std::cout << "[+] Selected tab ID: " << pages[i].id << "\n";
      return pages[i].webSocketDebuggerUrl;
    }
  }
  std::cout << "[+] Selected tab ID: " << pages[0].id << "\n";
  return pages[0].webSocketDebuggerUrl;
}

bool executeNavigation(cdp::ChromeDriver& driver, const std::string& url) {
  std::cout << "[+] Navigating to " << url << "...\n";
  if (driver.navigate(url)) {
    std::cout << "[+] Navigation succeeded!\n";
    return true;
  }
  std::cerr << "[-] Navigation failed\n";
  return false;
}

bool executeClick(cdp::ChromeDriver& driver, const std::string& selector) {
  std::cout << "[+] Clicking element matching: " << selector << "...\n";
  if (driver.clickElement(selector)) {
    std::cout << "[+] Element clicked successfully!\n";
    return true;
  }
  std::cerr << "[-] Failed to click element matching: " << selector << "\n";
  return false;
}

bool executeDoubleClick(cdp::ChromeDriver& driver, const std::string& selector) {
  std::cout << "[+] Double-clicking element matching: " << selector << "...\n";
  if (driver.doubleClickElement(selector)) {
    std::cout << "[+] Element double-clicked successfully!\n";
    return true;
  }
  std::cerr << "[-] Failed to double-click element matching: " << selector << "\n";
  return false;
}

bool executeDrag(
  cdp::ChromeDriver& driver,
  const std::string& sourceSelector,
  const std::string& targetSelector
) {
  std::cout << "[+] Dragging element from " << sourceSelector << " to " << targetSelector << "...\n";
  if (driver.dragElement(sourceSelector, targetSelector)) {
    std::cout << "[+] Element dragged successfully!\n";
    return true;
  }
  std::cerr << "[-] Failed to drag element from " << sourceSelector << " to " << targetSelector << "\n";
  return false;
}

void executeJavaScriptEvaluation(
  cdp::ChromeDriver& driver,
  const std::string& expression,
  bool awaitPromise
) {
  std::string result = driver.evaluate(expression, awaitPromise);
  std::cout << "[+] Eval Result: " << result << "\n";
}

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

}  // namespace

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

bool captureAndSaveVisualState(cdp::ChromeDriver& driver, const std::string& outputPath) {
  std::cout << "[+] Capturing screenshot to " << outputPath << "...\n";
  if (!driver.captureScreenshot(outputPath)) {
    std::cerr << "[-] Failed to capture screenshot\n";
    return false;
  }
  std::string timestampedPath = computeTimestampedPath(outputPath);
  std::error_code ec;
  std::filesystem::create_directories(std::filesystem::path(timestampedPath).parent_path(), ec);
  std::filesystem::copy_file(outputPath, timestampedPath, std::filesystem::copy_options::overwrite_existing, ec);
  if (ec) {
    std::cerr << "[-] Warning: failed to copy timestamped screenshot to " << timestampedPath << ": " << ec.message() << "\n";
  } else {
    std::cout << "[+] Timestamped copy saved to " << timestampedPath << "\n";
  }

  std::string pageHtml = driver.getPageHtml();
  if (!pageHtml.empty()) {
    std::filesystem::path primaryHtmlPath = std::filesystem::path(outputPath).replace_extension(".html");
    std::filesystem::path timestampedHtmlPath = std::filesystem::path(timestampedPath).replace_extension(".html");
    std::ofstream htmlOut(primaryHtmlPath);
    if (htmlOut.is_open()) {
      htmlOut << pageHtml;
      htmlOut.close();
    }
    std::ofstream tsHtmlOut(timestampedHtmlPath);
    if (tsHtmlOut.is_open()) {
      tsHtmlOut << pageHtml;
      tsHtmlOut.close();
    }
  }
  std::cout << "[+] Screenshot saved successfully!\n";
  return true;
}

CommandLineRunner::CommandLineRunner(const CommandLineArguments& args)
    : args_(args), driver_(args.host, args.port) {}

bool CommandLineRunner::validateWorkingDirectory() const {
  std::filesystem::path cwd = std::filesystem::current_path();
  if (cwd.filename() == "screenshots" && cwd.parent_path().filename() == "tools") {
    return true;
  }
  const std::filesystem::path candidates[] = {
    cwd / "screenshots",
    cwd / "tools" / "screenshots",
    cwd / "games" / "tools" / "screenshots"
  };
  for (const auto& candidate : candidates) {
    if (candidate.filename() == "screenshots" &&
        candidate.parent_path().filename() == "tools" &&
        std::filesystem::is_directory(candidate)) {
      std::filesystem::current_path(candidate);
      return true;
    }
  }
  std::cerr << "[-] Error: chromedriver_cli must be run from tools/screenshots or a parent directory\n"
            << "    Current directory: " << cwd.string() << "\n"
            << "    Please run: cd tools/screenshots && ../chromedriver/bin/chromedriver_cli ...\n";
  return false;
}

std::string CommandLineRunner::resolveTargetById(const std::vector<cdp::TargetPage>& pages) const {
  for (size_t i = 0; i < pages.size(); ++i) {
    if (pages[i].id == this->args_.tabId) {
      std::cout << "[+] Selected tab ID: " << pages[i].id << "\n";
      return pages[i].webSocketDebuggerUrl;
    }
  }
  std::cerr << "[-] Tab ID not found: " << this->args_.tabId << "\n";
  return "";
}

std::string CommandLineRunner::resolveTargetByUrl(const std::vector<cdp::TargetPage>& pages) const {
  for (size_t i = 0; i < pages.size(); ++i) {
    if (pages[i].url == this->args_.tabUrl) {
      std::cout << "[+] Selected tab ID: " << pages[i].id << "\n";
      return pages[i].webSocketDebuggerUrl;
    }
  }
  std::cerr << "[-] Tab URL not found: " << this->args_.tabUrl << "\n";
  return "";
}

std::string CommandLineRunner::resolveTargetByUrlContains(const std::vector<cdp::TargetPage>& pages) const {
  const cdp::TargetPage* bestMatch = nullptr;
  for (size_t i = 0; i < pages.size(); ++i) {
    if (pages[i].url.find(this->args_.tabUrlContains) != std::string::npos) {
      if (bestMatch == nullptr || pages[i].url.size() < bestMatch->url.size()) {
        bestMatch = &pages[i];
      }
    }
  }
  if (bestMatch != nullptr) {
    std::cout << "[+] Selected tab ID: " << bestMatch->id << "\n";
    return bestMatch->webSocketDebuggerUrl;
  }
  std::cerr << "[-] No tab URL contains: " << this->args_.tabUrlContains << "\n";
  return "";
}

std::string CommandLineRunner::resolveTargetByIndex(const std::vector<cdp::TargetPage>& pages) const {
  std::cout << "[+] Selected tab ID: " << pages[this->args_.tabIndex].id << "\n";
  return pages[this->args_.tabIndex].webSocketDebuggerUrl;
}

std::string CommandLineRunner::resolveTargetWebSocket(const std::vector<cdp::TargetPage>& pages) const {
  if (!this->args_.tabId.empty()) {
    return this->resolveTargetById(pages);
  }
  if (!this->args_.tabUrl.empty()) {
    return this->resolveTargetByUrl(pages);
  }
  if (!this->args_.tabUrlContains.empty()) {
    return this->resolveTargetByUrlContains(pages);
  }
  if (this->args_.tabIndex >= 0 && static_cast<size_t>(this->args_.tabIndex) < pages.size()) {
    return this->resolveTargetByIndex(pages);
  }
  return selectGameTabWebSocketUrl(pages);
}

bool CommandLineRunner::openAndConnectNewTab() {
  const bool deferNavigationForViewport =
      this->args_.viewportWidth > 0 && this->args_.viewportHeight > 0 && this->args_.newTabUrl != "about:blank";
  const std::string initialUrl = deferNavigationForViewport ? "about:blank" : this->args_.newTabUrl;
  if (!this->driver_.createTab(initialUrl, this->createdTabId_, this->args_.newTabBackground)) {
    std::cerr << "[-] Failed to create tab for: " << this->args_.newTabUrl << "\n";
    return false;
  }
  if (this->args_.evalExpression.empty() && this->args_.screenshotPath.empty() &&
      this->args_.screenshotFilename.empty() && !this->args_.showConsole) {
    std::cout << this->createdTabId_ << "\n";
    return true;
  }
  std::vector<cdp::TargetPage> updatedPages = this->driver_.getPages();
  std::string newTabWs;
  for (size_t i = 0; i < updatedPages.size(); ++i) {
    if (updatedPages[i].id == this->createdTabId_) {
      newTabWs = updatedPages[i].webSocketDebuggerUrl;
      break;
    }
  }
  if (newTabWs.empty()) {
    std::cerr << "[-] Created tab not found: " << this->createdTabId_ << "\n";
    return false;
  }
  this->driver_.close();
  if (!this->driver_.connect(newTabWs)) {
    std::cerr << "[-] Failed to connect to created tab WebSocket\n";
    return false;
  }
  if (this->args_.showConsole) {
    this->driver_.enableConsole();
  }
  if (deferNavigationForViewport) {
    std::string params = "{\"width\":" + std::to_string(this->args_.viewportWidth) +
                         ",\"height\":" + std::to_string(this->args_.viewportHeight) +
                         ",\"deviceScaleFactor\":1,\"mobile\":false}";
    this->driver_.sendCommand("Emulation.setDeviceMetricsOverride", params);
    this->driver_.navigate(this->args_.newTabUrl);
  }
  std::string readyCheck = (this->args_.newTabUrl == "about:blank")
      ? "document.readyState === 'complete'"
      : "location.href !== 'about:blank' && document.readyState === 'complete'";
  for (int attempt = 0; attempt < 100; ++attempt) {
    std::string ready = this->driver_.evaluate(readyCheck);
    if (ready.find("true") != std::string::npos) {
      break;
    }
    std::this_thread::sleep_for(std::chrono::milliseconds(50));
  }
  return true;
}

bool CommandLineRunner::runActions() {
  if (this->args_.viewportWidth > 0 && this->args_.viewportHeight > 0) {
    std::string params = "{\"width\":" + std::to_string(this->args_.viewportWidth) +
                         ",\"height\":" + std::to_string(this->args_.viewportHeight) +
                         ",\"deviceScaleFactor\":1,\"mobile\":false}";
    this->driver_.sendCommand("Emulation.setDeviceMetricsOverride", params);
  }
  if (!this->args_.navigateUrl.empty()) {
    executeNavigation(this->driver_, this->args_.navigateUrl);
  }
  if (!this->args_.clickSelector.empty()) {
    executeClick(this->driver_, this->args_.clickSelector);
  }
  if (!this->args_.doubleClickSelector.empty()) {
    executeDoubleClick(this->driver_, this->args_.doubleClickSelector);
  }
  if (!this->args_.dragSourceSelector.empty() && !this->args_.dragTargetSelector.empty()) {
    executeDrag(this->driver_, this->args_.dragSourceSelector, this->args_.dragTargetSelector);
  }
  if (!this->args_.evalExpression.empty()) {
    executeJavaScriptEvaluation(this->driver_, this->args_.evalExpression, this->args_.awaitPromise);
  }
  if (!this->args_.screenshotPath.empty()) {
    if (!captureAndSaveVisualState(this->driver_, this->args_.screenshotPath)) {
      return false;
    }
  }
  return true;
}

void CommandLineRunner::collectConsoleLogs() {
  if (!this->args_.showConsole) {
    return;
  }
  std::cout << "[+] Collecting console logs...\n";
  std::vector<std::string> logs = this->driver_.collectConsoleMessages(1000);
  if (logs.empty()) {
    std::cout << "[+] No console messages.\n";
    return;
  }
  for (size_t i = 0; i < logs.size(); ++i) {
    std::cout << "  " << logs[i] << "\n";
  }
}

int CommandLineRunner::run() {
  if (!this->validateWorkingDirectory()) {
    return 1;
  }
  std::vector<cdp::TargetPage> pages = this->driver_.getPages();
  if (pages.empty()) {
    std::cerr << "[-] No open tabs found. Make sure Chrome is running with --remote-debugging-port=" << this->args_.port << "\n"
              << "    You can start it with: ./.agents/scripts/launch_chrome.sh\n";
    return 1;
  }
  if (this->args_.listOnly) {
    printAvailableTargets(pages);
    return 0;
  }
  std::string targetWs = this->resolveTargetWebSocket(pages);
  if (targetWs.empty()) {
    if (this->args_.tabId.empty()) {
      std::cerr << "[-] No viable page tab found to connect to.\n";
    }
    return 1;
  }
  if (!this->driver_.connect(targetWs)) {
    std::cerr << "[-] Failed to connect to page WebSocket at " << targetWs << "\n";
    return 1;
  }
  if (this->args_.showConsole) {
    this->driver_.enableConsole();
  }
  if (!this->args_.newTabUrl.empty()) {
    if (!this->openAndConnectNewTab()) {
      return 1;
    }
    if (this->args_.evalExpression.empty() && this->args_.screenshotPath.empty() &&
        this->args_.screenshotFilename.empty() && !this->args_.showConsole) {
      return 0;
    }
  }
  if (!this->args_.closeTabId.empty()) {
    if (!this->driver_.closeTab(this->args_.closeTabId)) {
      std::cerr << "[-] Failed to close tab: " << this->args_.closeTabId << "\n";
      return 1;
    }
    return 0;
  }
  const bool actionsOk = this->runActions();
  if (actionsOk) {
    this->collectConsoleLogs();
  }
  if (this->args_.closeCreatedTab && !this->createdTabId_.empty()) {
    this->driver_.closeTab(this->createdTabId_);
  }
  this->driver_.close();
  return actionsOk ? 0 : 1;
}

namespace {

std::filesystem::path resolveScreenshotsDir(const char* argv0) {
  std::filesystem::path cwd = std::filesystem::current_path();
  if (cwd.filename() == "screenshots" && cwd.parent_path().filename() == "tools") {
    return std::filesystem::path(".");
  }
  if (std::filesystem::exists("tools/chromedriver")) {
    return std::filesystem::absolute("tools/screenshots");
  }
  if (std::filesystem::exists("games/tools/chromedriver")) {
    return std::filesystem::absolute("games/tools/screenshots");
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

}  // namespace

CommandLineArguments parseCommandLineArguments(int argc, char* argv[]) {
  CommandLineArguments args;

  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--help" || arg == "-h") {
      args.showHelp = true;
      return args;
    } else if (arg == "--list") {
      args.listOnly = true;
    } else if (arg == "--host" && i + 1 < argc) {
      args.host = argv[++i];
    } else if (arg == "--port" && i + 1 < argc) {
      args.port = std::atoi(argv[++i]);
    } else if (arg == "--screenshot" && i + 1 < argc) {
      std::string value = argv[++i];
      if (!value.empty() && value[0] == '/') {
        std::cerr << "[-] Error: Screenshot filename must not start with '/': " << value << "\n";
        args.showHelp = true;
        return args;
      }
      args.screenshotPath = value;
    } else if ((arg == "--filename" || arg == "-f" || arg == "--file") && i + 1 < argc) {
      std::string value = argv[++i];
      if (!value.empty() && value[0] == '/') {
        std::cerr << "[-] Error: Screenshot filename must not start with '/': " << value << "\n";
        args.showHelp = true;
        return args;
      }
      args.screenshotFilename = value;
    } else if (arg == "--eval" && i + 1 < argc) {
      args.evalExpression = argv[++i];
    } else if (arg == "--await" || arg == "--await-promise" || arg == "--async") {
      args.awaitPromise = true;
    } else if ((arg == "--navigate" || arg == "--url") && i + 1 < argc) {
      args.navigateUrl = argv[++i];
    } else if (arg == "--new-tab") {
      if (i + 1 < argc && argv[i + 1][0] != '-') {
        args.newTabUrl = argv[++i];
      } else {
        args.newTabUrl = "about:blank";
      }
    } else if (arg == "--close-tab") {
      if (i + 1 < argc && argv[i + 1][0] != '-') {
        args.closeTabId = argv[++i];
      } else {
        args.closeCreatedTab = true;
      }
    } else if (arg == "--close-created-tab") {
      args.closeCreatedTab = true;
    } else if (arg == "--foreground") {
      args.newTabBackground = false;
    } else if (arg == "--click" && i + 1 < argc) {
      args.clickSelector = argv[++i];
    } else if (arg == "--dblclick" && i + 1 < argc) {
      args.doubleClickSelector = argv[++i];
    } else if (arg == "--drag" && i + 2 < argc) {
      args.dragSourceSelector = argv[++i];
      args.dragTargetSelector = argv[++i];
    } else if (arg == "--tab" && i + 1 < argc) {
      args.tabIndex = std::atoi(argv[++i]);
    } else if (arg == "--tab-id" && i + 1 < argc) {
      args.tabId = argv[++i];
    } else if (arg == "--tab-url" && i + 1 < argc) {
      args.tabUrl = argv[++i];
    } else if (arg == "--tab-url-contains" && i + 1 < argc) {
      args.tabUrlContains = argv[++i];
    } else if (arg == "--console" || arg == "--logs" || arg == "--console-logs") {
      args.showConsole = true;
    } else if (arg == "--viewport" && i + 1 < argc) {
      std::string value = argv[++i];
      size_t xPos = value.find('x');
      if (xPos == std::string::npos) {
        xPos = value.find('X');
      }
      if (xPos == std::string::npos || xPos == 0 || xPos + 1 >= value.size()) {
        std::cerr << "[-] Error: Invalid --viewport format (expected WxH): " << value << "\n";
        args.showHelp = true;
        return args;
      }
      args.viewportWidth = std::atoi(value.substr(0, xPos).c_str());
      args.viewportHeight = std::atoi(value.substr(xPos + 1).c_str());
      if (args.viewportWidth <= 0 || args.viewportHeight <= 0) {
        std::cerr << "[-] Error: Invalid --viewport dimensions: " << value << "\n";
        args.showHelp = true;
        return args;
      }
    } else {
      std::cerr << "[-] Error: Unrecognized argument: " << arg << "\n";
      args.showHelp = true;
      return args;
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
