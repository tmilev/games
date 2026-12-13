#include "command_line_runner.h"

#include <cassert>
#include <iostream>
#include <vector>

namespace {

void testResolveTargetWebSocket() {
  cdp::TargetPage p0;
  p0.id = "id-0";
  p0.type = "page";
  p0.title = "Example";
  p0.url = "https://example.com";
  p0.webSocketDebuggerUrl = "ws://127.0.0.1:9222/devtools/page/id-0";

  cdp::TargetPage p1;
  p1.id = "id-1";
  p1.type = "page";
  p1.title = "Games";
  p1.url = "http://127.0.0.1:8080/games";
  p1.webSocketDebuggerUrl = "ws://127.0.0.1:9222/devtools/page/id-1";

  std::vector<cdp::TargetPage> pages = {p0, p1};

  // Match by tabId.
  CommandLineArguments byId;
  byId.tabId = "id-0";
  assert(CommandLineRunner(byId).resolveTargetWebSocket(pages) ==
         "ws://127.0.0.1:9222/devtools/page/id-0");

  // Missing tabId returns empty.
  CommandLineArguments missingId;
  missingId.tabId = "nonexistent";
  assert(CommandLineRunner(missingId).resolveTargetWebSocket(pages).empty());

  // Match by tabIndex.
  CommandLineArguments byIndex;
  byIndex.tabIndex = 0;
  assert(CommandLineRunner(byIndex).resolveTargetWebSocket(pages) ==
         "ws://127.0.0.1:9222/devtools/page/id-0");

  // Default selects localhost/127.0.0.1 tab.
  CommandLineArguments defaultArgs;
  assert(CommandLineRunner(defaultArgs).resolveTargetWebSocket(pages) ==
         "ws://127.0.0.1:9222/devtools/page/id-1");
}

void testParseCommandLineArguments() {
  const char* argv1[] = {"chromedriver_cli", "--url", "https://milevi.org", "--console"};
  CommandLineArguments args1 = parseCommandLineArguments(4, const_cast<char**>(argv1));
  assert(args1.navigateUrl == "https://milevi.org");
  assert(args1.showConsole);

  const char* argv2[] = {"chromedriver_cli", "--navigate", "https://example.org", "-f", "shot"};
  CommandLineArguments args2 = parseCommandLineArguments(5, const_cast<char**>(argv2));
  assert(args2.navigateUrl == "https://example.org");
  assert(args2.screenshotFilename == "shot");

  const char* argv3[] = {"chromedriver_cli", "--unknown-flag"};
  CommandLineArguments args3 = parseCommandLineArguments(2, const_cast<char**>(argv3));
  assert(args3.showHelp);
}

}  // namespace

int main() {
  testResolveTargetWebSocket();
  testParseCommandLineArguments();
  std::cout << "All chromedriver tests passed!\n";
  return 0;
}
