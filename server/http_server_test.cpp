#include "configuration.h"
#include "http_server.h"
#include "session_manager.h"
#include "websocket/websocket.h"

#include <arpa/inet.h>
#include <atomic>
#include <cassert>
#include <cctype>
#include <cstring>
#include <iostream>
#include <netinet/in.h>
#include <sstream>
#include <string>
#include <sys/socket.h>
#include <thread>
#include <unistd.h>

namespace {

std::string sendHttpRequest(uint16_t port, const std::string& rawRequest) {
  int fd = ::socket(AF_INET, SOCK_STREAM, 0);
  assert(fd >= 0);

  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(port);
  assert(::inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr) == 1);
  assert(::connect(fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) == 0);

  size_t sent = 0;
  while (sent < rawRequest.size()) {
    ssize_t n = ::send(fd, rawRequest.data() + sent, rawRequest.size() - sent, 0);
    assert(n > 0);
    sent += static_cast<size_t>(n);
  }

  std::string response;
  char buf[4096];
  while (true) {
    ssize_t n = ::recv(fd, buf, sizeof(buf), 0);
    if (n <= 0) {
      break;
    }
    response.append(buf, static_cast<size_t>(n));
  }
  ::close(fd);
  return response;
}

int parseStatusCode(const std::string& response) {
  size_t sp1 = response.find(' ');
  assert(sp1 != std::string::npos);
  return std::atoi(response.c_str() + sp1 + 1);
}

std::string findHeader(const std::string& response, const std::string& headerNameLower) {
  size_t headerEnd = response.find("\r\n\r\n");
  std::string headers = (headerEnd == std::string::npos) ? response : response.substr(0, headerEnd);
  std::istringstream stream(headers);
  std::string line;
  while (std::getline(stream, line)) {
    if (!line.empty() && line.back() == '\r') {
      line.pop_back();
    }
    size_t colon = line.find(':');
    if (colon == std::string::npos) {
      continue;
    }
    std::string key = line.substr(0, colon);
    for (size_t i = 0; i < key.size(); ++i) {
      key[i] = static_cast<char>(std::tolower(static_cast<unsigned char>(key[i])));
    }
    if (key == headerNameLower) {
      size_t valStart = colon + 1;
      while (valStart < line.size() && line[valStart] == ' ') {
        ++valStart;
      }
      return line.substr(valStart);
    }
  }
  return "";
}

void testStaticServingAndSecurity(uint16_t port) {
  std::string rootResp = sendHttpRequest(port, "GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(rootResp) == 200);

  std::string jsResp = sendHttpRequest(port, "HEAD /drpg/src/game.js HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(jsResp) == 200);
  assert(findHeader(jsResp, "content-type").find("application/javascript") == 0);

  std::string notFoundResp = sendHttpRequest(port, "GET /does_not_exist_12345 HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(notFoundResp) == 404);

  std::string traversalResp = sendHttpRequest(port, "GET /../../../../../../../../etc/passwd HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(traversalResp) == 403);
}

void testEtagAndRange(uint16_t port) {
  std::string headResp = sendHttpRequest(port, "HEAD /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
  assert(parseStatusCode(headResp) == 200);
  std::string etag = findHeader(headResp, "etag");
  assert(!etag.empty());

  std::string notModResp = sendHttpRequest(
    port,
    "GET /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nIf-None-Match: " + etag + "\r\nConnection: close\r\n\r\n"
  );
  assert(parseStatusCode(notModResp) == 304);

  std::string rangeResp = sendHttpRequest(
    port,
    "GET /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nRange: bytes=0-15\r\nConnection: close\r\n\r\n"
  );
  assert(parseStatusCode(rangeResp) == 206);
}

int connectAndUpgradeWebSocket(uint16_t port, const std::string& path) {
  int fd = ::socket(AF_INET, SOCK_STREAM, 0);
  assert(fd >= 0);

  struct sockaddr_in addr {};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(port);
  assert(::inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr) == 1);
  assert(::connect(fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) == 0);

  std::string request =
    "GET " + path + " HTTP/1.1\r\n"
    "Host: 127.0.0.1\r\n"
    "Upgrade: websocket\r\n"
    "Connection: Upgrade\r\n"
    "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n"
    "Sec-WebSocket-Version: 13\r\n\r\n";
  assert(::send(fd, request.data(), request.size(), 0) == static_cast<ssize_t>(request.size()));

  std::string response;
  char ch = 0;
  while (response.find("\r\n\r\n") == std::string::npos) {
    ssize_t n = ::recv(fd, &ch, 1, 0);
    assert(n == 1);
    response.push_back(ch);
  }
  assert(response.find("101 Switching Protocols") != std::string::npos);
  return fd;
}

void sendMaskedTextFrame(int fd, const std::string& payload) {
  std::vector<uint8_t> frame = websocket::encodeFrame(payload, websocket::Opcode::Text, /*masked=*/true);
  assert(::send(fd, frame.data(), frame.size(), 0) == static_cast<ssize_t>(frame.size()));
}

void testWebSocketMultiplayerSession(uint16_t port) {
  int hostFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=test1&role=host");
  websocket::Frame hostWelcome = websocket::readFrame(hostFd);
  assert(hostWelcome.ok && hostWelcome.payload == "{\"type\":\"welcome\",\"connectionId\":0,\"isHost\":true}");

  int guestFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=test1&role=guest");
  websocket::Frame guestWelcome = websocket::readFrame(guestFd);
  assert(guestWelcome.ok && guestWelcome.payload == "{\"type\":\"welcome\",\"connectionId\":1,\"isHost\":false}");

  websocket::Frame joinedMsg = websocket::readFrame(hostFd);
  assert(joinedMsg.ok && joinedMsg.payload == "{\"type\":\"guest_connected\",\"connectionId\":1}");

  sendMaskedTextFrame(guestFd, "{\"x\":10,\"y\":20}");
  websocket::Frame fromGuest = websocket::readFrame(hostFd);
  assert(fromGuest.ok &&
         fromGuest.payload == "{\"type\":\"guest_message\",\"connectionId\":1,\"payload\":{\"x\":10,\"y\":20}}");

  sendMaskedTextFrame(hostFd, "{\"state\":\"ok\"}");
  websocket::Frame fromHost = websocket::readFrame(guestFd);
  assert(fromHost.ok && fromHost.payload == "{\"state\":\"ok\"}");

  // Explicit send_to_host envelope from guest.
  sendMaskedTextFrame(guestFd, "{\"type\":\"send_to_host\",\"payload\":{\"act\":\"jump\"}}");
  websocket::Frame fromGuestEnvelope = websocket::readFrame(hostFd);
  assert(fromGuestEnvelope.ok &&
         fromGuestEnvelope.payload == "{\"type\":\"guest_message\",\"connectionId\":1,\"payload\":{\"act\":\"jump\"}}");

  // Explicit broadcast_to_all envelope from host.
  sendMaskedTextFrame(hostFd, "{\"type\":\"broadcast_to_all\",\"payload\":{\"tick\":42}}");
  websocket::Frame fromHostBroadcast = websocket::readFrame(guestFd);
  assert(fromHostBroadcast.ok && fromHostBroadcast.payload == "{\"tick\":42}");

  // Targeted messages from host to a second guest only.
  int guest2Fd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=test1&role=guest");
  websocket::Frame guest2Welcome = websocket::readFrame(guest2Fd);
  assert(guest2Welcome.ok && guest2Welcome.payload == "{\"type\":\"welcome\",\"connectionId\":2,\"isHost\":false}");
  websocket::Frame guest2Joined = websocket::readFrame(hostFd);
  assert(guest2Joined.ok && guest2Joined.payload == "{\"type\":\"guest_connected\",\"connectionId\":2}");

  sendMaskedTextFrame(hostFd, "{\"type\":\"targeted_messages\",\"targets\":{\"1\":{\"for\":1},\"2\":{\"for\":2}}}");
  websocket::Frame g1Targeted = websocket::readFrame(guestFd);
  websocket::Frame g2Targeted = websocket::readFrame(guest2Fd);
  assert(g1Targeted.ok && g1Targeted.payload == "{\"for\":1}");
  assert(g2Targeted.ok && g2Targeted.payload == "{\"for\":2}");

  std::vector<uint8_t> close2Frame = websocket::encodeFrame("", websocket::Opcode::Close, /*masked=*/true);
  assert(::send(guest2Fd, close2Frame.data(), close2Frame.size(), 0) == static_cast<ssize_t>(close2Frame.size()));
  websocket::Frame guest2Close = websocket::readFrame(guest2Fd);
  assert(guest2Close.ok && guest2Close.opcode == websocket::Opcode::Close);
  ::close(guest2Fd);
  websocket::Frame left2Msg = websocket::readFrame(hostFd);
  assert(left2Msg.ok && left2Msg.payload == "{\"type\":\"guest_disconnected\",\"connectionId\":2}");

  std::vector<uint8_t> closeFrame = websocket::encodeFrame("", websocket::Opcode::Close, /*masked=*/true);
  assert(::send(guestFd, closeFrame.data(), closeFrame.size(), 0) == static_cast<ssize_t>(closeFrame.size()));
  websocket::Frame guestClose = websocket::readFrame(guestFd);
  assert(guestClose.ok && guestClose.opcode == websocket::Opcode::Close);
  ::close(guestFd);

  websocket::Frame leftMsg = websocket::readFrame(hostFd);
  assert(leftMsg.ok && leftMsg.payload == "{\"type\":\"guest_disconnected\",\"connectionId\":1}");

  assert(::send(hostFd, closeFrame.data(), closeFrame.size(), 0) == static_cast<ssize_t>(closeFrame.size()));
  websocket::Frame hostClose = websocket::readFrame(hostFd);
  assert(hostClose.ok && hostClose.opcode == websocket::Opcode::Close);
  ::close(hostFd);
}

void testWebSocketConcurrencyStress(uint16_t port) {
  auto startTime = std::chrono::steady_clock::now();
  constexpr int kNumGames = 2;
  constexpr int kGuestsPerGame = 200;
  constexpr int kMessagesPerGuest = 10;

  std::vector<int> hostFds(kNumGames, -1);
  std::vector<std::thread> hostReaderThreads;
  std::atomic<int> totalGuestMessagesReceived{0};

  for (int g = 0; g < kNumGames; ++g) {
    int hostFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=stress" + std::to_string(g) + "&role=host");
    websocket::Frame welcome = websocket::readFrame(hostFd);
    assert(welcome.ok);
    hostFds[g] = hostFd;

    hostReaderThreads.emplace_back([hostFd, &totalGuestMessagesReceived]() {
      while (true) {
        websocket::Frame frame = websocket::readFrame(hostFd);
        if (!frame.ok || frame.opcode == websocket::Opcode::Close) {
          break;
        }
        if (frame.payload.find("\"type\":\"guest_message\"") != std::string::npos) {
          totalGuestMessagesReceived.fetch_add(1);
        }
      }
    });
  }

  std::vector<std::thread> guestThreads;
  guestThreads.reserve(kNumGames * kGuestsPerGame);
  for (int g = 0; g < kNumGames; ++g) {
    for (int i = 0; i < kGuestsPerGame; ++i) {
      guestThreads.emplace_back([port, g, i]() {
        int guestFd = connectAndUpgradeWebSocket(
          port,
          "/ws/multiplayer?session=stress" + std::to_string(g) + "&role=guest"
        );
        websocket::Frame welcome = websocket::readFrame(guestFd);
        assert(welcome.ok);

        for (int m = 0; m < kMessagesPerGuest; ++m) {
          sendMaskedTextFrame(guestFd, "{\"g\":" + std::to_string(g) + ",\"i\":" + std::to_string(i) +
                                         ",\"m\":" + std::to_string(m) + "}");
        }

        std::vector<uint8_t> closeFrame = websocket::encodeFrame("", websocket::Opcode::Close, /*masked=*/true);
        ::send(guestFd, closeFrame.data(), closeFrame.size(), 0);
        websocket::readFrame(guestFd);
        ::close(guestFd);
      });
    }
  }

  for (std::thread& t : guestThreads) {
    t.join();
  }

  auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(10);
  while (totalGuestMessagesReceived.load() < kNumGames * kGuestsPerGame * kMessagesPerGuest &&
         std::chrono::steady_clock::now() < deadline) {
    std::this_thread::sleep_for(std::chrono::milliseconds(10));
  }
  assert(totalGuestMessagesReceived.load() == kNumGames * kGuestsPerGame * kMessagesPerGuest);

  std::vector<uint8_t> closeFrame = websocket::encodeFrame("", websocket::Opcode::Close, /*masked=*/true);
  for (int g = 0; g < kNumGames; ++g) {
    ::send(hostFds[g], closeFrame.data(), closeFrame.size(), 0);
    hostReaderThreads[g].join();
    ::close(hostFds[g]);
  }
  auto elapsedMs = std::chrono::duration_cast<std::chrono::milliseconds>(
                     std::chrono::steady_clock::now() - startTime
                   ).count();
  std::cout << "[stress] 2 games x 200 guests x 10 msgs (4000 relayed) took " << elapsedMs << " ms\n";
}

void testHttpConcurrencyBenchmark(uint16_t port) {
  auto startTime = std::chrono::steady_clock::now();
  constexpr int kTotalThreads = 500;
  constexpr int kBatchSize = 200;
  constexpr int kRequestsPerThread = 5;

  for (int base = 0; base < kTotalThreads; base += kBatchSize) {
    std::vector<std::thread> threads;
    threads.reserve(kBatchSize);
    for (int i = 0; i < kBatchSize; ++i) {
      threads.emplace_back([port]() {
        for (int r = 0; r < kRequestsPerThread; ++r) {
          std::string resp = sendHttpRequest(
            port,
            "HEAD /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"
          );
          assert(parseStatusCode(resp) == 200);
        }
      });
    }
    for (std::thread& t : threads) {
      t.join();
    }
  }

  auto elapsedMs = std::chrono::duration_cast<std::chrono::milliseconds>(
                     std::chrono::steady_clock::now() - startTime
                   ).count();
  int totalRequests = kTotalThreads * kRequestsPerThread;
  double requestsPerSecond = (elapsedMs > 0) ? (totalRequests * 1000.0 / elapsedMs) : 0.0;
  std::cout << "[bench] " << kTotalThreads << " threads x " << kRequestsPerThread
            << " HEAD /index.html (" << totalRequests << " requests) took " << elapsedMs
            << " ms (" << static_cast<long long>(requestsPerSecond) << " req/s)\n";
}

void testWebSocketLimits() {
  ServerConfiguration config;
  config.host = "127.0.0.1";
  config.httpPort = 18779;
  config.httpsPort = 0;
  config.rootDir = "../games";
  config.redirectHttpToHttps = false;
  config.httpThreadPoolSize = 4096;

  HttpServer server(config);
  server.registerWebSocketHandler(
    "/ws/multiplayer",
    std::make_unique<SessionManager>(/*maxSessions=*/1, /*maxGuestsPerSession=*/1)
  );
  assert(server.start());
  std::thread serverThread(&HttpServer::run, &server);
  uint16_t port = server.httpPort();

  // 1. Host joins session "s1".
  int hostFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=s1&role=host");
  websocket::Frame hostWelcome = websocket::readFrame(hostFd);
  assert(hostWelcome.ok && hostWelcome.payload.find("\"connectionId\":0") != std::string::npos);

  // 2. Second host on "s1" is rejected.
  int dupHostFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=s1&role=host");
  websocket::Frame dupHostErr = websocket::readFrame(dupHostFd);
  assert(dupHostErr.ok && dupHostErr.payload.find("Session already has an active host") != std::string::npos);
  ::close(dupHostFd);

  // 3. New session "s2" is rejected because maxSessions == 1.
  int extraHostFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=s2&role=host");
  websocket::Frame extraHostErr = websocket::readFrame(extraHostFd);
  assert(extraHostErr.ok && extraHostErr.payload.find("Maximum number of active sessions reached") != std::string::npos);
  ::close(extraHostFd);

  // 4. First guest joins "s1".
  int guestFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=s1&role=guest");
  websocket::Frame guestWelcome = websocket::readFrame(guestFd);
  assert(guestWelcome.ok && guestWelcome.payload.find("\"connectionId\":1") != std::string::npos);

  // 5. Second guest on "s1" is rejected because maxGuestsPerSession == 1.
  int extraGuestFd = connectAndUpgradeWebSocket(port, "/ws/multiplayer?session=s1&role=guest");
  websocket::Frame extraGuestErr = websocket::readFrame(extraGuestFd);
  assert(extraGuestErr.ok && extraGuestErr.payload.find("Session is full") != std::string::npos);
  ::close(extraGuestFd);

  ::close(guestFd);
  ::close(hostFd);
  server.stop();
  serverThread.join();
}

}  // namespace

int main() {
  ServerConfiguration config;
  config.host = "127.0.0.1";
  config.httpPort = 18778;
  config.httpsPort = 0;
  config.rootDir = "../games";
  config.redirectHttpToHttps = false;
  config.httpThreadPoolSize = 4096;

  HttpServer server(config);
  server.registerWebSocketHandler(
    "/ws/multiplayer",
    std::make_unique<SessionManager>(/*maxSessions=*/64, /*maxGuestsPerSession=*/200)
  );
  assert(server.start());
  std::thread serverThread(&HttpServer::run, &server);

  testStaticServingAndSecurity(server.httpPort());
  testEtagAndRange(server.httpPort());
  testWebSocketMultiplayerSession(server.httpPort());
  testWebSocketConcurrencyStress(server.httpPort());
  testHttpConcurrencyBenchmark(server.httpPort());

  server.stop();
  serverThread.join();
  testWebSocketLimits();
  std::cout << "All webserver tests passed!\n";
  return 0;
}
