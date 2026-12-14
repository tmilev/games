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

void testParseUrlAndConsole() {
  const char* argv[] = {"chromedriver_cli", "--url", "https://milevi.org", "--console"};
  CommandLineArguments args = parseCommandLineArguments(4, const_cast<char**>(argv));
  assert(args.navigateUrl == "https://milevi.org");
  assert(args.showConsole);
}

void testParseNavigateAndFilename() {
  const char* argv[] = {"chromedriver_cli", "--navigate", "https://example.org", "-f", "shot"};
  CommandLineArguments args = parseCommandLineArguments(5, const_cast<char**>(argv));
  assert(args.navigateUrl == "https://example.org");
  assert(args.screenshotFilename == "shot");
}

void testParseUnknownFlag() {
  const char* argv[] = {"chromedriver_cli", "--unknown-flag"};
  CommandLineArguments args = parseCommandLineArguments(2, const_cast<char**>(argv));
  assert(args.showHelp);
}

void testParseCloseCreatedTab() {
  const char* argv[] = {"chromedriver_cli", "--new-tab", "http://127.0.0.1", "--close-tab", "--console"};
  CommandLineArguments args = parseCommandLineArguments(5, const_cast<char**>(argv));
  assert(args.newTabUrl == "http://127.0.0.1");
  assert(args.closeCreatedTab);
  assert(args.closeTabId.empty());
  assert(args.showConsole);
}

void testParseCloseTabById() {
  const char* argv[] = {"chromedriver_cli", "--close-tab", "ABC123"};
  CommandLineArguments args = parseCommandLineArguments(3, const_cast<char**>(argv));
  assert(args.closeTabId == "ABC123");
  assert(!args.closeCreatedTab);
}

void testParseRejectsAbsoluteScreenshotPath() {
  const char* argv1[] = {"chromedriver_cli", "--screenshot", "/tmp/bad.png"};
  CommandLineArguments args1 = parseCommandLineArguments(3, const_cast<char**>(argv1));
  assert(args1.showHelp);

  const char* argv2[] = {"chromedriver_cli", "-f", "/tmp/bad.png"};
  CommandLineArguments args2 = parseCommandLineArguments(3, const_cast<char**>(argv2));
  assert(args2.showHelp);
}

void testParseCommandLineArguments() {
  testParseUrlAndConsole();
  testParseNavigateAndFilename();
  testParseUnknownFlag();
  testParseCloseCreatedTab();
  testParseCloseTabById();
  testParseRejectsAbsoluteScreenshotPath();
}

}  // namespace

int main() {
  testResolveTargetWebSocket();
  testParseCommandLineArguments();
  std::cout << "All chromedriver tests passed!\n";
  return 0;
}
