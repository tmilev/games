#include "websocket.h"

#include "../base64/base64.h"

#include <openssl/sha.h>
#include <sys/socket.h>

namespace websocket {

std::vector<uint8_t> encodeFrame(const std::string& payload, Opcode opcode, bool masked) {
  size_t len = payload.length();
  std::vector<uint8_t> frame;
  frame.reserve(len + 14);

  // Byte 0: FIN (0x80) | Opcode
  frame.push_back(static_cast<uint8_t>(0x80 | static_cast<uint8_t>(opcode)));

  // Byte 1: Mask bit (if masked) | length
  uint8_t maskBit = masked ? 0x80 : 0x00;
  if (len < 126) {
    frame.push_back(static_cast<uint8_t>(maskBit | len));
  } else if (len < 65536) {
    frame.push_back(static_cast<uint8_t>(maskBit | 126));
    frame.push_back(static_cast<uint8_t>((len >> 8) & 0xFF));
    frame.push_back(static_cast<uint8_t>(len & 0xFF));
  } else {
    frame.push_back(static_cast<uint8_t>(maskBit | 127));
    for (int i = 7; i >= 0; --i) {
      frame.push_back(static_cast<uint8_t>((len >> (i * 8)) & 0xFF));
    }
  }

  if (masked) {
    uint8_t mask[4] = {0x12, 0x34, 0x56, 0x78};
    for (int i = 0; i < 4; ++i) {
      frame.push_back(mask[i]);
    }
    for (size_t i = 0; i < len; ++i) {
      frame.push_back(static_cast<uint8_t>(payload[i] ^ mask[i % 4]));
    }
  } else {
    frame.insert(frame.end(), payload.begin(), payload.end());
  }

  return frame;
}

namespace {

bool readExact(FrameReader& reader, uint8_t* dst, size_t len) {
  size_t total = 0;
  while (total < len) {
    ssize_t r = reader.readBytes(dst + total, len - total);
    if (r <= 0) {
      return false;
    }
    total += static_cast<size_t>(r);
  }
  return true;
}

class SocketFrameReader : public FrameReader {
 public:
  explicit SocketFrameReader(int socketFd) : socketFd_(socketFd) {}

  ssize_t readBytes(void* buffer, size_t length) override {
    return recv(this->socketFd_, buffer, length, 0);
  }

 private:
  int socketFd_;
};

}  // namespace

Frame readFrame(FrameReader& reader) {
  Frame result;

  uint8_t header[2];
  if (!readExact(reader, header, 2)) {
    return result;
  }

  result.finalFragment = (header[0] & 0x80) != 0;
  result.opcode = static_cast<Opcode>(header[0] & 0x0F);

  bool masked = (header[1] & 0x80) != 0;
  uint64_t payloadLen = header[1] & 0x7F;

  if (payloadLen == 126) {
    uint8_t ext[2];
    if (!readExact(reader, ext, 2)) {
      return result;
    }
    payloadLen = (static_cast<uint64_t>(ext[0]) << 8) | ext[1];
  } else if (payloadLen == 127) {
    uint8_t ext[8];
    if (!readExact(reader, ext, 8)) {
      return result;
    }
    payloadLen = 0;
    for (int i = 0; i < 8; ++i) {
      payloadLen = (payloadLen << 8) | ext[i];
    }
  }

  uint8_t maskKey[4] = {0};
  if (masked) {
    if (!readExact(reader, maskKey, 4)) {
      return result;
    }
  }

  std::string data(payloadLen, '\0');
  if (payloadLen > 0 && !readExact(reader, reinterpret_cast<uint8_t*>(&data[0]), payloadLen)) {
    return result;
  }

  if (masked) {
    for (size_t i = 0; i < payloadLen; ++i) {
      data[i] ^= maskKey[i % 4];
    }
  }

  result.payload = std::move(data);
  result.ok = true;
  return result;
}

Frame readFrame(int socketFd) {
  if (socketFd < 0) {
    return Frame{};
  }
  SocketFrameReader reader(socketFd);
  return readFrame(reader);
}

std::string computeAcceptKey(const std::string& secWebSocketKey) {
  static const char* kWebSocketGuid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
  std::string combined = secWebSocketKey + kWebSocketGuid;
  unsigned char sha1Digest[SHA_DIGEST_LENGTH];
  SHA1(reinterpret_cast<const unsigned char*>(combined.data()), combined.size(), sha1Digest);
  return base64::encode(std::vector<unsigned char>(sha1Digest, sha1Digest + SHA_DIGEST_LENGTH));
}

}  // namespace websocket
