#include "chromedriver.h"
#include "base64.h"
#include "js_snippets.h"
#include "json.h"

#include <iostream>
#include <sstream>
#include <fstream>
#include <chrono>
#include <cstring>
#include <cstdlib>
#include <unistd.h>
#include <poll.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <netdb.h>

namespace cdp {

using time_point = std::chrono::steady_clock::time_point;

namespace {

} // namespace

ChromeDriver::ChromeDriver(const std::string& host, int port)
  : host_(host), port_(port), socketFd_(-1), nextCommandId_(1) {
}

ChromeDriver::~ChromeDriver() {
  close();
}

void ChromeDriver::close() {
  if (socketFd_ >= 0) {
    ::close(socketFd_);
    socketFd_ = -1;
  }
}

bool ChromeDriver::isConnected() const {
  return socketFd_ >= 0;
}

int ChromeDriver::connectTcpSocket(int timeoutSeconds) const {
  int fd = socket(AF_INET, SOCK_STREAM, 0);
  if (fd < 0) {
    return -1;
  }
  if (timeoutSeconds > 0) {
    struct timeval tv;
    tv.tv_sec = timeoutSeconds;
    tv.tv_usec = 0;
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tv, sizeof(tv));
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, (const char*)&tv, sizeof(tv));
  }
  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(this->port_);
  inet_pton(AF_INET, this->host_.c_str(), &addr.sin_addr);
  if (::connect(fd, (struct sockaddr*)&addr, sizeof(addr)) < 0) {
    std::cerr << "[-] connect() failed: " << strerror(errno) << "\n";
    ::close(fd);
    return -1;
  }
  return fd;
}

std::string ChromeDriver::httpGet(const std::string& path) {
  int fd = this->connectTcpSocket(5);
  if (fd < 0) {
    return "";
  }

  std::ostringstream req;
  req << "GET " << path << " HTTP/1.1\r\n"
      << "Host: " << host_ << ":" << port_ << "\r\n"
      << "User-Agent: curl/8.5.0\r\n"
      << "Accept: */*\r\n"
      << "Connection: close\r\n\r\n";
  std::string reqStr = req.str();
  send(fd, reqStr.c_str(), reqStr.length(), 0);

  std::string response;
  char buf[4096];
  ssize_t n;
  while ((n = recv(fd, buf, sizeof(buf), 0)) > 0) {
    response.append(buf, n);
  }
  ::close(fd);

  size_t bodyPos = response.find("\r\n\r\n");
  if (bodyPos != std::string::npos) {
    return response.substr(bodyPos + 4);
  }
  return response;
}

std::vector<TargetPage> ChromeDriver::getPages() {
  std::vector<TargetPage> pages;
  std::string jsonStr = this->httpGet("/json/list");
  if (jsonStr.empty()) {
    std::cerr << "[-] httpGet(\"/json/list\") returned empty string\n";
    return pages;
  }

  json::JsonElement root;
  std::string err;
  if (!json::JsonElement::parse(jsonStr, root, &err) || !root.isArray()) {
    std::cerr << "[-] Failed to parse /json/list response: " << err << "\n";
    return pages;
  }

  const json::JsonArray& arr = root.asArray();
  for (const std::unique_ptr<json::JsonElement>& itemPtr : arr) {
    if (!itemPtr || !itemPtr->isObject()) {
      continue;
    }
    const json::JsonElement& item = *itemPtr;
    TargetPage p;
    p.id = item["id"].asString();
    p.title = item["title"].asString();
    p.url = item["url"].asString();
    p.webSocketDebuggerUrl = item["webSocketDebuggerUrl"].asString();
    p.type = item["type"].asString();

    if (!p.id.empty()) {
      pages.push_back(p);
    }
  }
  return pages;
}

bool ChromeDriver::performHandshake(const std::string& path) {
  std::ostringstream req;
  req << "GET " << path << " HTTP/1.1\r\n"
      << "Host: " << host_ << ":" << port_ << "\r\n"
      << "Upgrade: websocket\r\n"
      << "Connection: Upgrade\r\n"
      << "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n"
      << "Sec-WebSocket-Version: 13\r\n\r\n";

  std::string reqStr = req.str();
  if (send(socketFd_, reqStr.c_str(), reqStr.length(), 0) < 0) {
    return false;
  }

  std::string response;
  char buf[1024];
  while (response.find("\r\n\r\n") == std::string::npos) {
    ssize_t n = recv(socketFd_, buf, sizeof(buf) - 1, 0);
    if (n <= 0) {
      break;
    }
    buf[n] = '\0';
    response.append(buf, n);
  }

  if (response.find("101") == std::string::npos) {
    std::cerr << "[-] Handshake response was:\n" << response << "\n";
    return false;
  }

  return true;
}

bool ChromeDriver::connect(const std::string& wsUrlOrPath) {
  close();

  std::string path = wsUrlOrPath;
  if (path.empty()) {
    std::vector<TargetPage> pages = getPages();
    for (const TargetPage& p : pages) {
      if (p.type == "page" && p.url.rfind("devtools://", 0) != 0) {
        path = p.webSocketDebuggerUrl;
        break;
      }
    }
  }

  if (path.find("ws://") == 0) {
    // Extract path component from ws://host:port/path
    size_t thirdSlash = path.find('/', 5);
    if (thirdSlash != std::string::npos) {
      path = path.substr(thirdSlash);
    }
  }

  if (path.empty()) {
    std::cerr << "[-] No page target found to attach.\n";
    return false;
  }

  this->socketFd_ = this->connectTcpSocket(0);
  if (this->socketFd_ < 0) {
    return false;
  }

  if (!performHandshake(path)) {
    std::cerr << "[-] WebSocket handshake failed on path: " << path << "\n";
    close();
    return false;
  }

  return true;
}

bool ChromeDriver::sendWebSocketFrame(const std::string& payload) {
  if (socketFd_ < 0) {
    return false;
  }

  size_t len = payload.length();
  std::vector<uint8_t> frame;

  // Byte 0: FIN (0x80) | Text Opcode (0x01) = 0x81
  frame.push_back(0x81);

  // Byte 1: Mask bit (0x80) | length
  if (len < 126) {
    frame.push_back(static_cast<uint8_t>(0x80 | len));
  } else if (len < 65536) {
    frame.push_back(static_cast<uint8_t>(0x80 | 126));
    frame.push_back(static_cast<uint8_t>((len >> 8) & 0xFF));
    frame.push_back(static_cast<uint8_t>(len & 0xFF));
  } else {
    frame.push_back(static_cast<uint8_t>(0x80 | 127));
    for (int i = 7; i >= 0; --i) {
      frame.push_back(static_cast<uint8_t>((len >> (i * 8)) & 0xFF));
    }
  }

  // 4-byte client masking key (RFC 6455 requirement for client-to-server frames)
  uint8_t mask[4] = {0x12, 0x34, 0x56, 0x78};
  for (int i = 0; i < 4; ++i) {
    frame.push_back(mask[i]);
  }

  // Masked payload
  for (size_t i = 0; i < len; ++i) {
    frame.push_back(static_cast<uint8_t>(payload[i] ^ mask[i % 4]));
  }

  ssize_t sent = send(socketFd_, frame.data(), frame.size(), 0);
  return sent == static_cast<ssize_t>(frame.size());
}

std::string ChromeDriver::readWebSocketFrame() {
  if (socketFd_ < 0) {
    return "";
  }

  uint8_t header[2];
  ssize_t n = recv(socketFd_, header, 2, MSG_WAITALL);
  if (n < 2) {
    return "";
  }

  bool masked = (header[1] & 0x80) != 0;
  uint64_t payloadLen = header[1] & 0x7F;

  if (payloadLen == 126) {
    uint8_t ext[2];
    recv(socketFd_, ext, 2, MSG_WAITALL);
    payloadLen = (ext[0] << 8) | ext[1];
  } else if (payloadLen == 127) {
    uint8_t ext[8];
    recv(socketFd_, ext, 8, MSG_WAITALL);
    payloadLen = 0;
    for (int i = 0; i < 8; ++i) {
      payloadLen = (payloadLen << 8) | ext[i];
    }
  }

  uint8_t maskKey[4] = {0};
  if (masked) {
    recv(socketFd_, maskKey, 4, MSG_WAITALL);
  }

  std::vector<char> data(payloadLen);
  size_t totalReceived = 0;
  while (totalReceived < payloadLen) {
    ssize_t r = recv(socketFd_, data.data() + totalReceived, payloadLen - totalReceived, 0);
    if (r <= 0) {
      break;
    }
    totalReceived += r;
  }

  if (masked) {
    for (size_t i = 0; i < payloadLen; ++i) {
      data[i] ^= maskKey[i % 4];
    }
  }

  return std::string(data.data(), payloadLen);
}

std::string ChromeDriver::waitForCommandResponse(int commandId) {
  while (true) {
    std::string frame = this->readWebSocketFrame();
    if (frame.empty()) {
      return "";
    }
    json::JsonElement res;
    if (!json::JsonElement::parse(frame, res) || !res.isObject()) {
      continue;
    }
    if (res.contains("method")) {
      this->appendConsoleEvent(res, this->pendingConsoleMessages_);
    }
    if (res["id"].asInt() == commandId) {
      return frame;
    }
  }
}

std::string ChromeDriver::sendCommand(const std::string& method, const std::string& paramsJson) {
  int commandId = this->nextCommandId_++;
  json::JsonElement parameters(json::JsonObject{});
  if (!paramsJson.empty()) {
    json::JsonElement::parse(paramsJson, parameters);
  }
  json::JsonElement message(json::JsonObject{});
  message["id"] = json::JsonElement(commandId);
  message["method"] = json::JsonElement(method);
  message["params"] = std::move(parameters);

  if (!this->sendWebSocketFrame(message.serialize(false))) {
    return "";
  }

  return this->waitForCommandResponse(commandId);
}

bool ChromeDriver::createTab(const std::string& url, std::string& outTargetId, bool background) {
  json::JsonElement params(json::JsonObject{});
  params["url"] = json::JsonElement(url);
  params["background"] = json::JsonElement(background);
  std::string resp = this->sendCommand("Target.createTarget", params.serialize(false));
  json::JsonElement root;
  std::string err;
  if (!json::JsonElement::parse(resp, root, &err) || !root.isObject() ||
      !root.contains("result") || !root["result"].contains("targetId")) {
    return false;
  }
  outTargetId = root["result"]["targetId"].asString();
  if (!background && !outTargetId.empty()) {
    json::JsonElement activateParams(json::JsonObject{});
    activateParams["targetId"] = json::JsonElement(outTargetId);
    this->sendCommand("Target.activateTarget", activateParams.serialize(false));
  }
  return !outTargetId.empty();
}

bool ChromeDriver::closeTab(const std::string& targetId) {
  json::JsonElement params(json::JsonObject{});
  params["targetId"] = json::JsonElement(targetId);
  std::string resp = this->sendCommand("Target.closeTarget", params.serialize(false));
  return resp.find("\"error\"") == std::string::npos;
}

bool ChromeDriver::navigate(const std::string& url) {
  json::JsonElement params(json::JsonObject{});
  params["url"] = url;
  std::string res = this->sendCommand("Page.navigate", params.serialize(false));
  if (res.empty()) {
    return false;
  }
  json::JsonElement resElem;
  if (!json::JsonElement::parse(res, resElem)) {
    return false;
  }
  return !resElem.contains("error");
}

std::string ChromeDriver::evaluate(const std::string& expression, bool awaitPromise) {
  json::JsonElement params(json::JsonObject{});
  params["expression"] = expression;
  params["returnByValue"] = true;
  if (awaitPromise) {
    params["awaitPromise"] = true;
  }
  return this->sendCommand("Runtime.evaluate", params.serialize(false));
}

std::vector<uint8_t> ChromeDriver::captureScreenshotBytes() {
  json::JsonElement params(json::JsonObject{});
  params["format"] = "png";
  params["fromSurface"] = true;

  std::string res = this->sendCommand("Page.captureScreenshot", params.serialize(false));
  json::JsonElement resElem;
  if (!json::JsonElement::parse(res, resElem)) {
    std::cerr << "[-] Failed to parse captureScreenshot response.\n";
    return {};
  }

  std::string base64Data;
  if (resElem["result"].contains("data")) {
    base64Data = resElem["result"]["data"].asString();
  } else if (resElem.contains("data")) {
    base64Data = resElem["data"].asString();
  }

  if (base64Data.empty()) {
    std::cerr << "[-] Failed to extract screenshot data from response: " << res << "\n";
    return {};
  }

  return base64::decode(base64Data);
}

bool ChromeDriver::captureScreenshot(const std::string& outputPath) {
  std::vector<uint8_t> pngBytes = this->captureScreenshotBytes();
  if (pngBytes.empty()) {
    return false;
  }

  std::ofstream out(outputPath, std::ios::binary);
  if (!out.is_open()) {
    std::cerr << "[-] Could not open output file: " << outputPath << "\n";
    return false;
  }

  out.write(reinterpret_cast<const char*>(pngBytes.data()), pngBytes.size());
  out.close();
  return true;
}

std::string ChromeDriver::evaluateSnippet(const std::string& staticJsFunctionBody,
                                          const json::JsonElement& inputArgs,
                                          bool awaitPromise) {
  std::string invocation = "(" + staticJsFunctionBody + ")(" + inputArgs.serialize(false) + ")";
  return this->evaluate(invocation, awaitPromise);
}

std::string ChromeDriver::getPageHtml() {
  json::JsonElement emptyArgs(json::JsonObject{});
  std::string res = this->evaluateSnippet(js_snippets::kGetPageHtml, emptyArgs);
  if (res.empty()) {
    return "";
  }
  json::JsonElement resElem;
  if (!json::JsonElement::parse(res, resElem)) {
    return "";
  }
  if (resElem.contains("result") &&
      resElem["result"].contains("result") &&
      resElem["result"]["result"].contains("value")) {
    return resElem["result"]["result"]["value"].asString();
  }
  return "";
}

bool ChromeDriver::clickElement(const std::string& selector) {
  json::JsonElement args(json::JsonObject{});
  args["selector"] = selector;

  std::string res = this->evaluateSnippet(js_snippets::kClickElement, args);
  json::JsonElement resElem;
  if (json::JsonElement::parse(res, resElem)) {
    if (resElem.contains("result") &&
        resElem["result"].contains("result") &&
        resElem["result"]["result"].contains("value")) {
      return resElem["result"]["result"]["value"].asBool();
    }
  }
  return false;
}

bool ChromeDriver::doubleClickElement(const std::string& selector) {
  json::JsonElement args(json::JsonObject{});
  args["selector"] = selector;

  std::string res = this->evaluateSnippet(js_snippets::kDoubleClickElement, args);
  json::JsonElement resElem;
  if (json::JsonElement::parse(res, resElem)) {
    if (resElem.contains("result") &&
        resElem["result"].contains("result") &&
        resElem["result"]["result"].contains("value")) {
      return resElem["result"]["result"]["value"].asBool();
    }
  }
  return false;
}

bool ChromeDriver::dragElement(const std::string& sourceSelector, const std::string& targetSelector) {
  json::JsonElement args(json::JsonObject{});
  args["sourceSelector"] = sourceSelector;
  args["targetSelector"] = targetSelector;

  std::string res = this->evaluateSnippet(js_snippets::kDragElement, args, true);
  json::JsonElement resElem;
  if (json::JsonElement::parse(res, resElem)) {
    if (resElem.contains("result") &&
        resElem["result"].contains("result") &&
        resElem["result"]["result"].contains("value")) {
      return resElem["result"]["result"]["value"].asBool();
    }
  }
  return false;
}

bool ChromeDriver::enableConsole() {
  this->sendCommand("Runtime.enable", "{}");
  this->sendCommand("Log.enable", "{}");
  return true;
}

std::vector<std::string> ChromeDriver::collectConsoleMessages(int waitMs) {
  std::vector<std::string> messages;
  messages.swap(this->pendingConsoleMessages_);
  if (this->socketFd_ < 0) {
    return messages;
  }

  time_point start = std::chrono::steady_clock::now();
  while (true) {
    time_point now = std::chrono::steady_clock::now();
    int elapsedMs = static_cast<int>(
        std::chrono::duration_cast<std::chrono::milliseconds>(now - start).count());
    if (elapsedMs >= waitMs) {
      break;
    }

    int remaining = waitMs - elapsedMs;
    if (!this->pollAndAppendConsoleMessage(remaining, messages)) {
      break;
    }
  }
  return messages;
}

bool ChromeDriver::pollAndAppendConsoleMessage(int remainingMs, std::vector<std::string>& out) {
  struct pollfd pfd{};
  pfd.fd = this->socketFd_;
  pfd.events = POLLIN;
  int pollRes = poll(&pfd, 1, remainingMs > 100 ? 100 : remainingMs);
  if (pollRes <= 0 || !(pfd.revents & POLLIN)) {
    return true;
  }

  std::string frame = this->readWebSocketFrame();
  if (frame.empty()) {
    return false;
  }

  json::JsonElement evt;
  if (json::JsonElement::parse(frame, evt) && evt.contains("method")) {
    this->appendConsoleEvent(evt, out);
  }
  return true;
}

std::string ChromeDriver::formatConsoleApiCall(const json::JsonElement& params) const {
  std::string type = params.contains("type") ? params["type"].asString() : "log";
  std::string line = "[console." + type + "] ";
  if (!params.contains("args") || !params["args"].isArray()) {
    return line;
  }
  for (size_t i = 0; i < params["args"].size(); ++i) {
    const json::JsonElement& arg = params["args"][i];
    if (i > 0) {
      line += " ";
    }
    if (arg.contains("value")) {
      line += arg["value"].serialize(false);
    } else if (arg.contains("description")) {
      line += arg["description"].asString();
    } else if (arg.contains("type")) {
      line += "[" + arg["type"].asString() + "]";
    }
  }
  return line;
}

std::string ChromeDriver::formatExceptionThrown(const json::JsonElement& params) const {
  std::string desc = "Uncaught exception";
  if (params.contains("exceptionDetails")) {
    const json::JsonElement& det = params["exceptionDetails"];
    if (det.contains("exception") && det["exception"].contains("description")) {
      desc = det["exception"]["description"].asString();
    } else if (det.contains("text")) {
      desc = det["text"].asString();
    }
  }
  return "[exception] " + desc;
}

std::string ChromeDriver::formatLogEntryAdded(const json::JsonElement& params) const {
  if (!params.contains("entry")) {
    return "";
  }
  const json::JsonElement& entry = params["entry"];
  std::string level = entry.contains("level") ? entry["level"].asString() : "info";
  std::string text = entry.contains("text") ? entry["text"].asString() : "";
  return "[log." + level + "] " + text;
}

void ChromeDriver::appendConsoleEvent(const json::JsonElement& evt, std::vector<std::string>& out) {
  if (!evt.contains("params")) {
    return;
  }
  std::string method = evt["method"].asString();
  const json::JsonElement& params = evt["params"];
  if (method == "Runtime.consoleAPICalled") {
    out.push_back(this->formatConsoleApiCall(params));
  } else if (method == "Runtime.exceptionThrown") {
    out.push_back(this->formatExceptionThrown(params));
  } else if (method == "Log.entryAdded") {
    std::string formatted = this->formatLogEntryAdded(params);
    if (!formatted.empty()) {
      out.push_back(formatted);
    }
  }
}

} // namespace cdp
