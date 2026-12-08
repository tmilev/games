#pragma once

#include "json.h"

#include <string>
#include <vector>
#include <cstdint>
#include <functional>

namespace cdp {

struct TargetPage {
  std::string id;
  std::string title;
  std::string url;
  std::string webSocketDebuggerUrl;
  std::string type;
};

class ChromeDriver {
public:
  ChromeDriver(const std::string& host = "127.0.0.1", int port = 9222);
  ~ChromeDriver();

  // Query DevTools HTTP endpoint /json/list to find open pages/tabs
  std::vector<TargetPage> getPages();

  // Connect WebSocket to a specific page or the first available page
  bool connect(const std::string& wsUrlOrPath = "");
  void close();
  bool isConnected() const;

  // Send a raw CDP method and get the JSON response
  std::string sendCommand(const std::string& method, const std::string& paramsJson = "{}");

  // High-level browser actions
  bool createTab(const std::string& url, std::string& outTargetId, bool background = true);
  bool closeTab(const std::string& targetId);
  bool navigate(const std::string& url);
  bool captureScreenshot(const std::string& outputPath);
  std::vector<uint8_t> captureScreenshotBytes();
  std::string evaluate(const std::string& expression, bool awaitPromise = false);
  std::string evaluateSnippet(const std::string& staticJsFunctionBody, const json::JsonElement& inputArgs, bool awaitPromise = false);
  std::string getPageHtml();
  bool clickElement(const std::string& selector);
  bool doubleClickElement(const std::string& selector);
  bool dragElement(const std::string& sourceSelector, const std::string& targetSelector);
  bool enableConsole();
  std::vector<std::string> collectConsoleMessages(int waitMs = 1000);

private:
  std::string host_;
  int port_;
  int socketFd_;
  int nextCommandId_;

  bool performHandshake(const std::string& path);
  bool sendWebSocketFrame(const std::string& payload);
  std::string readWebSocketFrame();
  std::string waitForCommandResponse(int commandId);
  std::string httpGet(const std::string& path);
  int connectTcpSocket(int timeoutSeconds = 0) const;
  std::vector<std::string> pendingConsoleMessages_;
  void appendConsoleEvent(const json::JsonElement& evt, std::vector<std::string>& out);
  std::string formatConsoleApiCall(const json::JsonElement& params) const;
  std::string formatExceptionThrown(const json::JsonElement& params) const;
  std::string formatLogEntryAdded(const json::JsonElement& params) const;
  bool pollAndAppendConsoleMessage(int remainingMs, std::vector<std::string>& out);
};

} // namespace cdp
