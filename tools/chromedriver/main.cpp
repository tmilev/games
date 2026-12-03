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

struct CommandLineArguments {
  std::string host = "127.0.0.1";
  int port = 9222;
  std::string screenshotPath = "";
  std::string screenshotFilename = "";
  std::string evalExpression = "";
  std::string navigateUrl = "";
  std::string clickSelector = "";
  std::string doubleClickSelector = "";
  std::string dragSourceSelector = "";
  std::string dragTargetSelector = "";
  int tabIndex = -1;
  bool listOnly = false;
  bool showConsole = false;
  bool awaitPromise = false;
  bool showHelp = false;
};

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
    } else if (arg == "--click" && i + 1 < argc) {
      args.clickSelector = argv[++i];
    } else if ((arg == "--double-click" || arg == "--dblclick") && i + 1 < argc) {
      args.doubleClickSelector = argv[++i];
    } else if (arg == "--drag" && i + 2 < argc) {
      args.dragSourceSelector = argv[++i];
      args.dragTargetSelector = argv[++i];
    } else if (arg == "--tab" && i + 1 < argc) {
      args.tabIndex = std::stoi(argv[++i]);
    } else if (arg == "--console" || arg == "--logs") {
      args.showConsole = true;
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
    args.screenshotPath = (resolveScreenshotsDir(argv[0]) / filename).string();
  }

  return args;
}

void printAvailableTargets(const std::vector<cdp::TargetPage>& pages) {
  std::cout << "[+] Found " << pages.size() << " target(s):\n";
  for (size_t i = 0; i < pages.size(); ++i) {
    std::cout << "  [" << i << "] (" << pages[i].type << ") " << pages[i].title << " -> " << pages[i].url << "\n";
  }
}

std::string selectGameTabWebSocketUrl(const std::vector<cdp::TargetPage>& pages) {
  std::string targetWs = "";
  for (const cdp::TargetPage& p : pages) {
    if (p.type == "page" && p.url.rfind("devtools://", 0) != 0) {
      if (p.url.find("games") != std::string::npos || targetWs.empty()) {
        targetWs = p.webSocketDebuggerUrl;
      }
    }
  }
  return targetWs;
}

bool executeNavigation(cdp::ChromeDriver& driver, const std::string& url) {
  std::cout << "[+] Navigating to: " << url << "...\n";
  if (driver.navigate(url)) {
    std::cout << "[+] Navigation initiated successfully.\n";
    return true;
  }
  std::cerr << "[-] Navigation command failed.\n";
  return false;
}

void executeJavaScriptEvaluation(cdp::ChromeDriver& driver, const std::string& expression, bool awaitPromise) {
  std::string res = driver.evaluate(expression, awaitPromise);
  std::cout << "[+] Eval Result: " << res << "\n";
}

struct BrowserSnapshot {
  std::vector<uint8_t> imagePngBytes;
  std::string domHtml;
  bool isValid = false;
};

BrowserSnapshot captureBrowserSnapshot(cdp::ChromeDriver& driver) {
  BrowserSnapshot snapshot;
  std::cout << "[+] Capturing browser screenshot from DevTools...\n";
  snapshot.imagePngBytes = driver.captureScreenshotBytes();
  if (snapshot.imagePngBytes.empty()) {
    std::cerr << "[-] Failed to retrieve screenshot PNG data.\n";
    snapshot.isValid = false;
    return snapshot;
  }

  std::cout << "[+] Retrieving live DOM HTML snapshot...\n";
  snapshot.domHtml = driver.getPageHtml();
  snapshot.isValid = true;
  return snapshot;
}

void ensureParentDirectoryExists(const std::filesystem::path& filePath) {
  std::filesystem::path parentDir = filePath.parent_path();
  if (!parentDir.empty() && !std::filesystem::exists(parentDir)) {
    std::error_code ec;
    std::filesystem::create_directories(parentDir, ec);
  }
}

bool writeBinaryFile(const std::filesystem::path& path, const std::vector<uint8_t>& bytes) {
  ensureParentDirectoryExists(path);
  std::ofstream file(path, std::ios::binary);
  if (!file.is_open()) {
    std::cerr << "[-] Could not open output file: " << path.string() << "\n";
    return false;
  }
  file.write(reinterpret_cast<const char*>(bytes.data()), bytes.size());
  std::cout << "[+] Saved binary file -> " << path.string() << "\n";
  return true;
}

bool writeTextFile(const std::filesystem::path& path, const std::string& text) {
  ensureParentDirectoryExists(path);
  std::ofstream file(path);
  if (!file.is_open()) {
    std::cerr << "[-] Could not open output file: " << path.string() << "\n";
    return false;
  }
  file << text;
  std::cout << "[+] Saved text file -> " << path.string() << "\n";
  return true;
}

bool writeSnapshotFiles(const BrowserSnapshot& snapshot, const std::string& screenshotPath) {
  if (!snapshot.isValid || snapshot.imagePngBytes.empty()) {
    return false;
  }

  std::filesystem::path primaryImagePath(screenshotPath);
  std::filesystem::path timestampedImagePath(computeTimestampedPath(screenshotPath));

  // Write screenshot PNG (primary + timestamped copy)
  writeBinaryFile(primaryImagePath, snapshot.imagePngBytes);
  writeBinaryFile(timestampedImagePath, snapshot.imagePngBytes);

  // Write DOM HTML snapshot (primary + timestamped copy)
  if (!snapshot.domHtml.empty()) {
    std::filesystem::path primaryHtmlPath = primaryImagePath;
    primaryHtmlPath.replace_extension(".html");

    std::filesystem::path timestampedHtmlPath = timestampedImagePath;
    timestampedHtmlPath.replace_extension(".html");

    writeTextFile(primaryHtmlPath, snapshot.domHtml);
    writeTextFile(timestampedHtmlPath, snapshot.domHtml);
  }

  return true;
}

bool captureAndSaveVisualState(cdp::ChromeDriver& driver, const std::string& screenshotPath) {
  // Stage 1: Capture in-memory visual & DOM snapshot from DevTools
  BrowserSnapshot snapshot = captureBrowserSnapshot(driver);
  if (!snapshot.isValid) {
    return false;
  }

  // Stage 2: Persist all primary & timestamped files
  return writeSnapshotFiles(snapshot, screenshotPath);
}

bool executeClick(cdp::ChromeDriver& driver, const std::string& selector) {
  std::cout << "[+] Clicking element: " << selector << "...\n";
  if (driver.clickElement(selector)) {
    std::cout << "[+] Element clicked successfully!\n";
    return true;
  }
  std::cerr << "[-] Failed to find or click element: " << selector << "\n";
  return false;
}

bool executeDoubleClick(cdp::ChromeDriver& driver, const std::string& selector) {
  std::cout << "[+] Double-clicking element: " << selector << "...\n";
  if (driver.doubleClickElement(selector)) {
    std::cout << "[+] Element double-clicked successfully!\n";
    return true;
  }
  std::cerr << "[-] Failed to find or double-click element: " << selector << "\n";
  return false;
}

bool executeDrag(cdp::ChromeDriver& driver, const std::string& sourceSelector, const std::string& targetSelector) {
  std::cout << "[+] Dragging element from " << sourceSelector << " to " << targetSelector << "...\n";
  if (driver.dragElement(sourceSelector, targetSelector)) {
    std::cout << "[+] Element dragged successfully!\n";
    return true;
  }
  std::cerr << "[-] Failed to drag element from " << sourceSelector << " to " << targetSelector << "\n";
  return false;
}

int main(int argc, char* argv[]) {
  CommandLineArguments args = parseCommandLineArguments(argc, argv);

  if (args.showHelp) {
    printUsage(argv[0]);
    return 0;
  }

  std::filesystem::path cwd = std::filesystem::current_path();
  if (cwd.filename() != "screenshots" || cwd.parent_path().filename() != "tools") {
    std::cerr << "[-] Error: chromedriver_cli must be run from the tools/screenshots directory\n"
              << "    Current directory: " << cwd.string() << "\n"
              << "    Please run: cd tools/screenshots && ../chromedriver/bin/chromedriver_cli ...\n";
    return 1;
  }

  cdp::ChromeDriver driver(args.host, args.port);
  std::vector<cdp::TargetPage> pages = driver.getPages();
  if (pages.empty()) {
    std::cerr << "[-] No open tabs found. Make sure Chrome is running with --remote-debugging-port=" << args.port << "\n"
              << "    You can start it with: ./.agents/scripts/launch_chrome.sh\n";
    return 1;
  }

  if (args.listOnly) {
    printAvailableTargets(pages);
    return 0;
  }

  std::string targetWs = "";
  if (args.tabIndex >= 0 && static_cast<size_t>(args.tabIndex) < pages.size()) {
    targetWs = pages[args.tabIndex].webSocketDebuggerUrl;
  } else {
    targetWs = selectGameTabWebSocketUrl(pages);
  }
  if (targetWs.empty()) {
    std::cerr << "[-] No viable page tab found to connect to.\n";
    return 1;
  }

  if (!driver.connect(targetWs)) {
    std::cerr << "[-] Failed to connect to page WebSocket at " << targetWs << "\n";
    return 1;
  }

  if (args.showConsole) {
    driver.enableConsole();
  }

  if (!args.navigateUrl.empty()) {
    executeNavigation(driver, args.navigateUrl);
  }

  if (!args.clickSelector.empty()) {
    executeClick(driver, args.clickSelector);
  }

  if (!args.doubleClickSelector.empty()) {
    executeDoubleClick(driver, args.doubleClickSelector);
  }

  if (!args.dragSourceSelector.empty() && !args.dragTargetSelector.empty()) {
    executeDrag(driver, args.dragSourceSelector, args.dragTargetSelector);
  }

  if (!args.evalExpression.empty()) {
    executeJavaScriptEvaluation(driver, args.evalExpression, args.awaitPromise);
  }

  if (!args.screenshotPath.empty()) {
    if (!captureAndSaveVisualState(driver, args.screenshotPath)) {
      driver.close();
      return 1;
    }
  }

  if (args.showConsole) {
    std::cout << "[+] Collecting console logs...\n";
    std::vector<std::string> logs = driver.collectConsoleMessages(1000);
    if (logs.empty()) {
      std::cout << "[+] No console messages.\n";
    } else {
      for (size_t i = 0; i < logs.size(); ++i) {
        std::cout << "  " << logs[i] << "\n";
      }
    }
  }

  driver.close();
  return 0;
}
