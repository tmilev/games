#ifndef CHROMEDRIVER_CLI_RUNNER_H
#define CHROMEDRIVER_CLI_RUNNER_H

#include "chromedriver.h"

#include <string>
#include <vector>

struct CommandLineArguments {
  std::string host = "127.0.0.1";
  int port = 9222;
  std::string screenshotPath;
  std::string screenshotFilename;
  std::string evalExpression;
  std::string navigateUrl;
  std::string clickSelector;
  std::string doubleClickSelector;
  std::string dragSourceSelector;
  std::string dragTargetSelector;
  int tabIndex = -1;
  std::string tabId;
  std::string tabUrl;
  std::string tabUrlContains;
  bool listOnly = false;
  std::string newTabUrl;
  std::string closeTabId;
  bool closeCreatedTab = false;
  bool newTabBackground = true;
  bool showConsole = false;
  bool awaitPromise = false;
  bool showHelp = false;
  int viewportWidth = 0;
  int viewportHeight = 0;
};

CommandLineArguments parseCommandLineArguments(int argc, char* argv[]);

class CommandLineRunner {
 public:
  explicit CommandLineRunner(const CommandLineArguments& args);
  int run();
  std::string resolveTargetWebSocket(const std::vector<cdp::TargetPage>& pages) const;

 private:
  std::string resolveTargetById(const std::vector<cdp::TargetPage>& pages) const;
  std::string resolveTargetByUrl(const std::vector<cdp::TargetPage>& pages) const;
  std::string resolveTargetByUrlContains(const std::vector<cdp::TargetPage>& pages) const;
  std::string resolveTargetByIndex(const std::vector<cdp::TargetPage>& pages) const;
  bool validateWorkingDirectory() const;
  bool openAndConnectNewTab();
  bool runActions();
  void collectConsoleLogs();

  CommandLineArguments args_;
  cdp::ChromeDriver driver_;
  std::string createdTabId_;
};

std::string computeTimestampedPath(const std::string& primaryPath);

#endif  // CHROMEDRIVER_CLI_RUNNER_H
