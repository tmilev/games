#include "chromedriver.h"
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

namespace {

// Base64 decode helper for PNG screenshots
std::vector<uint8_t> base64Decode(const std::string& input) {
  const std::string b64Chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::vector<int> T(256, -1);
  for (int i = 0; i < 64; ++i) {
    T[static_cast<unsigned char>(b64Chars[i])] = i;
  }

  std::vector<uint8_t> out;
  int val = 0;
  int valb = -8;
  for (unsigned char c : input) {
    if (T[c] == -1) {
      continue;
    }
    val = (val << 6) + T[c];
    valb += 6;
    if (valb >= 0) {
      out.push_back(static_cast<uint8_t>((val >> valb) & 0xFF));
      valb -= 8;
    }
  }
  return out;
}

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

std::string ChromeDriver::httpGet(const std::string& path) {
  int fd = socket(AF_INET, SOCK_STREAM, 0);
  if (fd < 0) {
    return "";
  }

  // Set 5 second timeout on the socket
  struct timeval tv;
  tv.tv_sec = 5;
  tv.tv_usec = 0;
  setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tv, sizeof tv);
  setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, (const char*)&tv, sizeof tv);

  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(port_);
  inet_pton(AF_INET, host_.c_str(), &addr.sin_addr);

  if (::connect(fd, (struct sockaddr*)&addr, sizeof(addr)) < 0) {
    std::cerr << "[-] connect() failed: " << strerror(errno) << "\n";
    ::close(fd);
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
    auto pages = getPages();
    for (const auto& p : pages) {
      if (p.type == "page") {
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

  socketFd_ = socket(AF_INET, SOCK_STREAM, 0);
  if (socketFd_ < 0) {
    return false;
  }

  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(port_);
  inet_pton(AF_INET, host_.c_str(), &addr.sin_addr);

  if (::connect(socketFd_, (struct sockaddr*)&addr, sizeof(addr)) < 0) {
    close();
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

std::string ChromeDriver::sendCommand(const std::string& method, const std::string& paramsJson) {
  int cmdId = this->nextCommandId_++;
  std::ostringstream msg;
  msg << "{\"id\":" << cmdId << ",\"method\":\"" << method << "\",\"params\":" << paramsJson << "}";

  if (!this->sendWebSocketFrame(msg.str())) {
    return "";
  }

  // Wait for the response frame matching this command ID
  while (true) {
    std::string frame = this->readWebSocketFrame();
    if (frame.empty()) {
      return "";
    }
    json::JsonElement res;
    if (json::JsonElement::parse(frame, res) && res.isObject()) {
      if (res["id"].asInt() == cmdId) {
        return frame;
      }
    }
  }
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

  return base64Decode(base64Data);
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
  if (this->socketFd_ < 0) {
    return messages;
  }

  auto start = std::chrono::steady_clock::now();
  while (true) {
    auto now = std::chrono::steady_clock::now();
    int elapsedMs = static_cast<int>(
        std::chrono::duration_cast<std::chrono::milliseconds>(now - start).count());
    if (elapsedMs >= waitMs) {
      break;
    }

    struct pollfd pfd{};
    pfd.fd = this->socketFd_;
    pfd.events = POLLIN;
    int remaining = waitMs - elapsedMs;
    int pollRes = poll(&pfd, 1, remaining > 100 ? 100 : remaining);
    if (pollRes <= 0 || !(pfd.revents & POLLIN)) {
      continue;
    }

    std::string frame = this->readWebSocketFrame();
    if (frame.empty()) {
      break;
    }

    json::JsonElement evt;
    if (!json::JsonElement::parse(frame, evt) || !evt.contains("method")) {
      continue;
    }

    std::string method = evt["method"].asString();
    if (method == "Runtime.consoleAPICalled" && evt.contains("params")) {
      std::string type = evt["params"].contains("type") ? evt["params"]["type"].asString() : "log";
      std::string line = "[console." + type + "] ";
      if (evt["params"].contains("args") && evt["params"]["args"].isArray()) {
        for (size_t i = 0; i < evt["params"]["args"].size(); ++i) {
          const json::JsonElement& arg = evt["params"]["args"][i];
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
      }
      messages.push_back(line);
    } else if (method == "Runtime.exceptionThrown" && evt.contains("params")) {
      std::string desc = "Uncaught exception";
      if (evt["params"].contains("exceptionDetails")) {
        const json::JsonElement& det = evt["params"]["exceptionDetails"];
        if (det.contains("exception") && det["exception"].contains("description")) {
          desc = det["exception"]["description"].asString();
        } else if (det.contains("text")) {
          desc = det["text"].asString();
        }
      }
      messages.push_back("[exception] " + desc);
    } else if (method == "Log.entryAdded" && evt.contains("params") && evt["params"].contains("entry")) {
      const json::JsonElement& entry = evt["params"]["entry"];
      std::string level = entry.contains("level") ? entry["level"].asString() : "info";
      std::string text = entry.contains("text") ? entry["text"].asString() : "";
      messages.push_back("[log." + level + "] " + text);
    }
  }
  return messages;
}

} // namespace cdp
