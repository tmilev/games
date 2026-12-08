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

}  // namespace

int main() {
  testResolveTargetWebSocket();
  std::cout << "All chromedriver tests passed!\n";
  return 0;
}
