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

  // Match by exact tabUrl.
  CommandLineArguments byExactUrl;
  byExactUrl.tabUrl = "https://example.com";
  assert(CommandLineRunner(byExactUrl).resolveTargetWebSocket(pages) ==
         "ws://127.0.0.1:9222/devtools/page/id-0");

  // Missing exact tabUrl returns empty.
  CommandLineArguments missingExactUrl;
  missingExactUrl.tabUrl = "https://example.com/other";
  assert(CommandLineRunner(missingExactUrl).resolveTargetWebSocket(pages).empty());

  // Match by tabUrlContains (shortest match wins when one URL is a prefix of another).
  cdp::TargetPage pLong = p1;
  pLong.id = "id-long";
  pLong.url = "http://127.0.0.1:8080/games?join=ABC";
  pLong.webSocketDebuggerUrl = "ws://127.0.0.1:9222/devtools/page/id-long";
  std::vector<cdp::TargetPage> prefixPages = {pLong, p1};
  CommandLineArguments byUrl;
  byUrl.tabUrlContains = "/games";
  assert(CommandLineRunner(byUrl).resolveTargetWebSocket(prefixPages) ==
         "ws://127.0.0.1:9222/devtools/page/id-1");

  // Missing tabUrlContains returns empty.
  CommandLineArguments missingUrl;
  missingUrl.tabUrlContains = "/nonexistent";
  assert(CommandLineRunner(missingUrl).resolveTargetWebSocket(pages).empty());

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
  const char* argv[] = {"chromedriver_cli", "--tab-url", "https://example.com", "--tab-url-contains", "join="};
  CommandLineArguments urlArgs = parseCommandLineArguments(5, const_cast<char**>(argv));
  assert(urlArgs.tabUrl == "https://example.com");
  assert(urlArgs.tabUrlContains == "join=");
  testParseRejectsAbsoluteScreenshotPath();
}

void testComputeTimestampedPath() {
  std::string tsPath = computeTimestampedPath("/home/todor/math/games/tools/screenshots/drpg_test.png");
  assert(tsPath.find("/home/todor/math/games/tools/screenshots/timestamped/drpg_test-") == 0);
  assert(tsPath.size() > std::string("/home/todor/math/games/tools/screenshots/timestamped/drpg_test-.png").size());
  assert(tsPath.substr(tsPath.size() - 4) == ".png");
}

void testComputeTimestampedPathFromFilename() {
  const char* argv[] = {"chromedriver_cli", "--filename", "shot"};
  CommandLineArguments args = parseCommandLineArguments(3, const_cast<char**>(argv));
  assert(args.screenshotFilename == "shot");
  std::string tsFromFilename = computeTimestampedPath(args.screenshotFilename);
  assert(tsFromFilename.find("timestamped/shot-") == 0);
  assert(tsFromFilename.substr(tsFromFilename.size() - 4) == ".png");
}

void testComputeHtmlSnapshotPath() {
  std::string tsHtml = computeTimestampedPath("/home/todor/math/games/tools/screenshots/drpg_test.html");
  assert(tsHtml.find("/home/todor/math/games/tools/screenshots/timestamped/drpg_test-") == 0);
  assert(tsHtml.substr(tsHtml.size() - 5) == ".html");
}

}  // namespace

int main() {
  testResolveTargetWebSocket();
  testParseCommandLineArguments();
  testComputeTimestampedPath();
  testComputeTimestampedPathFromFilename();
  testComputeHtmlSnapshotPath();
  std::cout << "All command_line_runner tests passed!\n";
  return 0;
}
