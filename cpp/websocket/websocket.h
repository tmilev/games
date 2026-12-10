#ifndef CPP_WEBSOCKET_WEBSOCKET_H
#define CPP_WEBSOCKET_WEBSOCKET_H

#include <cstdint>
#include <string>
#include <vector>

namespace websocket {

enum class Opcode : uint8_t {
  Continuation = 0x0,
  Text = 0x1,
  Binary = 0x2,
  Close = 0x8,
  Ping = 0x9,
  Pong = 0xA,
};

struct Frame {
  bool ok = false;
  bool finalFragment = true;
  Opcode opcode = Opcode::Text;
  std::string payload;
};

// Encodes a single RFC 6455 WebSocket frame.
// Client-to-server frames must set masked = true; server-to-client frames must set masked = false.
std::vector<uint8_t> encodeFrame(
  const std::string& payload,
  Opcode opcode = Opcode::Text,
  bool masked = false
);

// Reads and unmasks (if masked) a single RFC 6455 WebSocket frame from a plain socket fd.
Frame readFrame(int socketFd);

// Computes the Sec-WebSocket-Accept header value for a given Sec-WebSocket-Key.
std::string computeAcceptKey(const std::string& secWebSocketKey);

}  // namespace websocket

#endif  // CPP_WEBSOCKET_WEBSOCKET_H
