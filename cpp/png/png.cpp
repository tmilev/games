#include "png.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <fstream>

namespace png {
namespace {

bool setError(std::string* outError, const std::string& message) {
  if (outError != nullptr) {
    *outError = message;
  }
  return false;
}

uint32_t readUint32BE(const uint8_t* ptr) {
  return (static_cast<uint32_t>(ptr[0]) << 24) |
         (static_cast<uint32_t>(ptr[1]) << 16) |
         (static_cast<uint32_t>(ptr[2]) << 8) |
         static_cast<uint32_t>(ptr[3]);
}

uint16_t readUint16BE(const uint8_t* ptr) {
  return static_cast<uint16_t>((static_cast<uint16_t>(ptr[0]) << 8) | ptr[1]);
}

uint32_t computeAdler32(const std::vector<uint8_t>& data) {
  uint32_t a = 1;
  uint32_t b = 0;
  constexpr uint32_t kModAdler = 65521;
  for (uint8_t byte : data) {
    a = (a + byte) % kModAdler;
    b = (b + a) % kModAdler;
  }
  return (b << 16) | a;
}

class BitReader {
 public:
  BitReader(const uint8_t* data, size_t size)
      : data_(data), size_(size), bytePos_(0), bitBuffer_(0), bitCount_(0) {}

  bool ensureBits(int count) {
    while (this->bitCount_ < count) {
      if (this->bytePos_ >= this->size_) {
        return false;
      }
      this->bitBuffer_ |= static_cast<uint32_t>(this->data_[this->bytePos_++]) << this->bitCount_;
      this->bitCount_ += 8;
    }
    return true;
  }

  bool readBits(int count, uint32_t& outValue) {
    if (count == 0) {
      outValue = 0;
      return true;
    }
    if (!this->ensureBits(count)) {
      return false;
    }
    outValue = this->bitBuffer_ & ((1u << count) - 1u);
    this->bitBuffer_ >>= count;
    this->bitCount_ -= count;
    return true;
  }

  void alignToByte() {
    int discard = this->bitCount_ & 7;
    this->bitBuffer_ >>= discard;
    this->bitCount_ -= discard;
  }

  bool readAlignedBytes(uint8_t* dest, size_t count) {
    this->alignToByte();
    // Drain any whole bytes sitting in bitBuffer_ first.
    size_t written = 0;
    while (written < count && this->bitCount_ >= 8) {
      dest[written++] = static_cast<uint8_t>(this->bitBuffer_ & 0xFFu);
      this->bitBuffer_ >>= 8;
      this->bitCount_ -= 8;
    }
    if (this->bytePos_ + (count - written) > this->size_) {
      return false;
    }
    if (count > written) {
      std::memcpy(dest + written, this->data_ + this->bytePos_, count - written);
      this->bytePos_ += (count - written);
    }
    return true;
  }

 private:
  const uint8_t* data_;
  size_t size_;
  size_t bytePos_;
  uint32_t bitBuffer_;
  int bitCount_;
};

class HuffmanTree {
 public:
  static constexpr int kMaxBits = 15;

  bool build(const std::vector<int>& codeLengths) {
    std::array<int, kMaxBits + 1> blCount{};
    for (int len : codeLengths) {
      if (len < 0 || len > kMaxBits) {
        return false;
      }
      if (len > 0) {
        blCount[len]++;
      }
    }

    std::array<int, kMaxBits + 1> nextCode{};
    int code = 0;
    for (int bits = 1; bits <= kMaxBits; ++bits) {
      code = (code + blCount[bits - 1]) << 1;
      nextCode[bits] = code;
    }

    this->entries_.clear();
    for (size_t sym = 0; sym < codeLengths.size(); ++sym) {
      int len = codeLengths[sym];
      if (len > 0) {
        this->entries_.push_back({nextCode[len]++, len, static_cast<uint16_t>(sym)});
      }
    }
    // Sort by (length, code) so binary/linear lookup or level-by-level matching is deterministic.
    std::sort(this->entries_.begin(), this->entries_.end(), [](const Entry& a, const Entry& b) {
      if (a.length != b.length) {
        return a.length < b.length;
      }
      return a.code < b.code;
    });

    this->levelStart_.fill(0);
    this->levelEnd_.fill(0);
    int idx = 0;
    for (int len = 1; len <= kMaxBits; ++len) {
      this->levelStart_[len] = idx;
      while (idx < static_cast<int>(this->entries_.size()) && this->entries_[idx].length == len) {
        idx++;
      }
      this->levelEnd_[len] = idx;
    }
    return true;
  }

  bool decode(BitReader& reader, uint16_t& outSymbol) const {
    int code = 0;
    for (int len = 1; len <= kMaxBits; ++len) {
      uint32_t bit = 0;
      if (!reader.readBits(1, bit)) {
        return false;
      }
      code = (code << 1) | static_cast<int>(bit);
      int start = this->levelStart_[len];
      int end = this->levelEnd_[len];
      if (start < end) {
        int firstCode = this->entries_[start].code;
        int offset = code - firstCode;
        if (offset >= 0 && start + offset < end) {
          outSymbol = this->entries_[start + offset].symbol;
          return true;
        }
      }
    }
    return false;
  }

 private:
  struct Entry {
    int code;
    int length;
    uint16_t symbol;
  };
  std::vector<Entry> entries_;
  std::array<int, kMaxBits + 1> levelStart_{};
  std::array<int, kMaxBits + 1> levelEnd_{};
};

void buildFixedTrees(HuffmanTree& litLenTree, HuffmanTree& distTree) {
  std::vector<int> litLengths(288);
  for (int i = 0; i <= 143; ++i) {
    litLengths[i] = 8;
  }
  for (int i = 144; i <= 255; ++i) {
    litLengths[i] = 9;
  }
  for (int i = 256; i <= 279; ++i) {
    litLengths[i] = 7;
  }
  for (int i = 280; i <= 287; ++i) {
    litLengths[i] = 8;
  }
  litLenTree.build(litLengths);

  std::vector<int> distLengths(32, 5);
  distTree.build(distLengths);
}

bool buildDynamicTrees(BitReader& reader, HuffmanTree& litLenTree, HuffmanTree& distTree) {
  uint32_t hlitRaw = 0;
  uint32_t hdistRaw = 0;
  uint32_t hclenRaw = 0;
  if (!reader.readBits(5, hlitRaw) || !reader.readBits(5, hdistRaw) || !reader.readBits(4, hclenRaw)) {
    return false;
  }
  const int hlit = static_cast<int>(hlitRaw) + 257;
  const int hdist = static_cast<int>(hdistRaw) + 1;
  const int hclen = static_cast<int>(hclenRaw) + 4;

  static constexpr std::array<int, 19> kCodeLenOrder = {
      16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15};

  std::vector<int> codeLenLengths(19, 0);
  for (int i = 0; i < hclen; ++i) {
    uint32_t val = 0;
    if (!reader.readBits(3, val)) {
      return false;
    }
    codeLenLengths[kCodeLenOrder[i]] = static_cast<int>(val);
  }

  HuffmanTree codeLenTree;
  if (!codeLenTree.build(codeLenLengths)) {
    return false;
  }

  std::vector<int> allLengths(hlit + hdist, 0);
  int idx = 0;
  while (idx < hlit + hdist) {
    uint16_t sym = 0;
    if (!codeLenTree.decode(reader, sym)) {
      return false;
    }
    if (sym < 16) {
      allLengths[idx++] = static_cast<int>(sym);
    } else if (sym == 16) {
      if (idx == 0) {
        return false;
      }
      uint32_t extra = 0;
      if (!reader.readBits(2, extra)) {
        return false;
      }
      int repeat = 3 + static_cast<int>(extra);
      int prev = allLengths[idx - 1];
      if (idx + repeat > hlit + hdist) {
        return false;
      }
      for (int r = 0; r < repeat; ++r) {
        allLengths[idx++] = prev;
      }
    } else if (sym == 17) {
      uint32_t extra = 0;
      if (!reader.readBits(3, extra)) {
        return false;
      }
      int repeat = 3 + static_cast<int>(extra);
      if (idx + repeat > hlit + hdist) {
        return false;
      }
      for (int r = 0; r < repeat; ++r) {
        allLengths[idx++] = 0;
      }
    } else if (sym == 18) {
      uint32_t extra = 0;
      if (!reader.readBits(7, extra)) {
        return false;
      }
      int repeat = 11 + static_cast<int>(extra);
      if (idx + repeat > hlit + hdist) {
        return false;
      }
      for (int r = 0; r < repeat; ++r) {
        allLengths[idx++] = 0;
      }
    } else {
      return false;
    }
  }

  std::vector<int> litLengths(allLengths.begin(), allLengths.begin() + hlit);
  std::vector<int> distLengths(allLengths.begin() + hlit, allLengths.end());
  return litLenTree.build(litLengths) && distTree.build(distLengths);
}

bool decodeHuffmanBlock(BitReader& reader, const HuffmanTree& litLenTree,
                        const HuffmanTree& distTree, std::vector<uint8_t>& out) {
  static constexpr std::array<int, 29> kLenBase = {
      3,  4,  5,  6,  7,  8,  9,  10, 11, 13, 15, 17, 19, 23, 27,
      31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258};
  static constexpr std::array<int, 29> kLenExtra = {
      0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2,
      2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0};
  static constexpr std::array<int, 30> kDistBase = {
      1,    2,    3,    4,    5,    7,    9,    13,   17,   25,
      33,   49,   65,   97,   129,  193,  257,  385,  513,  769,
      1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577};
  static constexpr std::array<int, 30> kDistExtra = {
      0, 0, 0, 0, 1, 1, 2, 2,  3,  3,  4,  4,  5,  5,  6,
      6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13};

  while (true) {
    uint16_t sym = 0;
    if (!litLenTree.decode(reader, sym)) {
      return false;
    }
    if (sym < 256) {
      out.push_back(static_cast<uint8_t>(sym));
    } else if (sym == 256) {
      return true;
    } else {
      int lenIdx = static_cast<int>(sym) - 257;
      if (lenIdx < 0 || lenIdx >= 29) {
        return false;
      }
      uint32_t extraLen = 0;
      if (!reader.readBits(kLenExtra[lenIdx], extraLen)) {
        return false;
      }
      size_t length = static_cast<size_t>(kLenBase[lenIdx] + extraLen);

      uint16_t distSym = 0;
      if (!distTree.decode(reader, distSym)) {
        return false;
      }
      if (distSym >= 30) {
        return false;
      }
      uint32_t extraDist = 0;
      if (!reader.readBits(kDistExtra[distSym], extraDist)) {
        return false;
      }
      size_t distance = static_cast<size_t>(kDistBase[distSym] + extraDist);
      if (distance == 0 || distance > out.size()) {
        return false;
      }
      for (size_t i = 0; i < length; ++i) {
        out.push_back(out[out.size() - distance]);
      }
    }
  }
}

bool decompressZlib(const std::vector<uint8_t>& compressed,
                    std::vector<uint8_t>& outDecompressed,
                    std::string* outError) {
  if (compressed.size() < 6) {
    return setError(outError, "Zlib stream too short");
  }
  uint8_t cmf = compressed[0];
  uint8_t flg = compressed[1];
  if ((cmf & 0x0F) != 8) {
    return setError(outError, "Unsupported zlib compression method");
  }
  if (((static_cast<uint16_t>(cmf) << 8) | flg) % 31 != 0) {
    return setError(outError, "Invalid zlib header checksum");
  }
  if ((flg & 0x20) != 0) {
    return setError(outError, "Preset zlib dictionary not supported");
  }

  BitReader reader(compressed.data() + 2, compressed.size() - 6);
  outDecompressed.clear();

  bool isFinal = false;
  while (!isFinal) {
    uint32_t bfinal = 0;
    uint32_t btype = 0;
    if (!reader.readBits(1, bfinal) || !reader.readBits(2, btype)) {
      return setError(outError, "Unexpected end of deflate stream");
    }
    isFinal = (bfinal != 0);

    if (btype == 0) {
      uint8_t header[4];
      if (!reader.readAlignedBytes(header, 4)) {
        return setError(outError, "Truncated uncompressed deflate block");
      }
      uint16_t len = static_cast<uint16_t>(header[0] | (header[1] << 8));
      uint16_t nlen = static_cast<uint16_t>(header[2] | (header[3] << 8));
      if (static_cast<uint16_t>(len ^ 0xFFFFu) != nlen) {
        return setError(outError, "Corrupt uncompressed deflate block length");
      }
      size_t prevSize = outDecompressed.size();
      outDecompressed.resize(prevSize + len);
      if (len > 0 && !reader.readAlignedBytes(outDecompressed.data() + prevSize, len)) {
        return setError(outError, "Truncated uncompressed deflate payload");
      }
    } else if (btype == 1) {
      HuffmanTree litLenTree;
      HuffmanTree distTree;
      buildFixedTrees(litLenTree, distTree);
      if (!decodeHuffmanBlock(reader, litLenTree, distTree, outDecompressed)) {
        return setError(outError, "Failed to decode fixed Huffman block");
      }
    } else if (btype == 2) {
      HuffmanTree litLenTree;
      HuffmanTree distTree;
      if (!buildDynamicTrees(reader, litLenTree, distTree)) {
        return setError(outError, "Failed to build dynamic Huffman trees");
      }
      if (!decodeHuffmanBlock(reader, litLenTree, distTree, outDecompressed)) {
        return setError(outError, "Failed to decode dynamic Huffman block");
      }
    } else {
      return setError(outError, "Invalid deflate block type");
    }
  }

  uint32_t expectedAdler = readUint32BE(compressed.data() + compressed.size() - 4);
  uint32_t actualAdler = computeAdler32(outDecompressed);
  if (expectedAdler != actualAdler) {
    return setError(outError, "Zlib Adler-32 checksum mismatch");
  }
  return true;
}

uint8_t paethPredictor(uint8_t a, uint8_t b, uint8_t c) {
  int p = static_cast<int>(a) + static_cast<int>(b) - static_cast<int>(c);
  int pa = std::abs(p - static_cast<int>(a));
  int pb = std::abs(p - static_cast<int>(b));
  int pc = std::abs(p - static_cast<int>(c));
  if (pa <= pb && pa <= pc) {
    return a;
  }
  if (pb <= pc) {
    return b;
  }
  return c;
}

int getChannelCount(uint8_t colorType) {
  switch (colorType) {
    case 0: return 1;  // Grayscale
    case 2: return 3;  // RGB
    case 3: return 1;  // Indexed
    case 4: return 2;  // Grayscale + Alpha
    case 6: return 4;  // RGBA
    default: return 0;
  }
}

bool isValidBitDepth(uint8_t colorType, uint8_t bitDepth) {
  switch (colorType) {
    case 0: return bitDepth == 1 || bitDepth == 2 || bitDepth == 4 || bitDepth == 8 || bitDepth == 16;
    case 2: return bitDepth == 8 || bitDepth == 16;
    case 3: return bitDepth == 1 || bitDepth == 2 || bitDepth == 4 || bitDepth == 8;
    case 4: return bitDepth == 8 || bitDepth == 16;
    case 6: return bitDepth == 8 || bitDepth == 16;
    default: return false;
  }
}

bool unfilterPass(const uint8_t* src, size_t passWidth, size_t passHeight,
                  size_t bytesPerPixel, size_t stride,
                  std::vector<uint8_t>& outUnfiltered) {
  outUnfiltered.assign(passHeight * stride, 0);
  for (size_t y = 0; y < passHeight; ++y) {
    const uint8_t filterType = src[y * (stride + 1)];
    const uint8_t* rawRow = src + y * (stride + 1) + 1;
    uint8_t* dstRow = outUnfiltered.data() + y * stride;
    const uint8_t* prevRow = (y > 0) ? (outUnfiltered.data() + (y - 1) * stride) : nullptr;
    (void)passWidth;

    for (size_t i = 0; i < stride; ++i) {
      uint8_t left = (i >= bytesPerPixel) ? dstRow[i - bytesPerPixel] : 0;
      uint8_t up = (prevRow != nullptr) ? prevRow[i] : 0;
      uint8_t upLeft = (prevRow != nullptr && i >= bytesPerPixel) ? prevRow[i - bytesPerPixel] : 0;
      uint8_t recon = rawRow[i];

      switch (filterType) {
        case 0:
          break;
        case 1:
          recon = static_cast<uint8_t>(rawRow[i] + left);
          break;
        case 2:
          recon = static_cast<uint8_t>(rawRow[i] + up);
          break;
        case 3:
          recon = static_cast<uint8_t>(rawRow[i] + ((static_cast<int>(left) + static_cast<int>(up)) >> 1));
          break;
        case 4:
          recon = static_cast<uint8_t>(rawRow[i] + paethPredictor(left, up, upLeft));
          break;
        default:
          return false;
      }
      dstRow[i] = recon;
    }
  }
  return true;
}

uint8_t extractSample8(const uint8_t* row, size_t sampleIndex, uint8_t bitDepth) {
  if (bitDepth == 8) {
    return row[sampleIndex];
  }
  if (bitDepth == 16) {
    return row[sampleIndex * 2];
  }
  int samplesPerByte = 8 / bitDepth;
  uint8_t byteVal = row[sampleIndex / samplesPerByte];
  int shift = 8 - bitDepth - static_cast<int>(sampleIndex % samplesPerByte) * bitDepth;
  uint8_t mask = static_cast<uint8_t>((1u << bitDepth) - 1u);
  return static_cast<uint8_t>((byteVal >> shift) & mask);
}

uint8_t scaleGrayTo8(uint8_t sample, uint8_t bitDepth) {
  if (bitDepth >= 8) {
    return sample;
  }
  uint8_t maxVal = static_cast<uint8_t>((1u << bitDepth) - 1u);
  return static_cast<uint8_t>((static_cast<uint16_t>(sample) * 255u) / maxVal);
}

struct PngMetadata {
  uint32_t width = 0;
  uint32_t height = 0;
  uint8_t bitDepth = 0;
  uint8_t colorType = 0;
  uint8_t interlace = 0;
  std::vector<uint8_t> palette;
  std::vector<uint8_t> trns;
};

void decodeScanlinePixels(const PngMetadata& meta, const std::vector<uint8_t>& unfiltered,
                          size_t passWidth, size_t passHeight, size_t stride,
                          size_t x0, size_t dx, size_t y0, size_t dy,
                          std::vector<uint8_t>& rgbaOut) {
  for (size_t py = 0; py < passHeight; ++py) {
    const uint8_t* row = unfiltered.data() + py * stride;
    size_t imgY = y0 + py * dy;
    for (size_t px = 0; px < passWidth; ++px) {
      size_t imgX = x0 + px * dx;
      size_t outIdx = (imgY * meta.width + imgX) * 4;
      uint8_t r = 0;
      uint8_t g = 0;
      uint8_t b = 0;
      uint8_t a = 255;

      if (meta.colorType == 0) {
        uint8_t rawSample = extractSample8(row, px, meta.bitDepth);
        uint8_t gray = scaleGrayTo8(rawSample, meta.bitDepth);
        r = gray;
        g = gray;
        b = gray;
        if (meta.trns.size() >= 2) {
          uint16_t transGray = readUint16BE(meta.trns.data());
          uint16_t sample16 = (meta.bitDepth == 16) ? readUint16BE(row + px * 2) : rawSample;
          if (sample16 == transGray) {
            a = 0;
          }
        }
      } else if (meta.colorType == 2) {
        if (meta.bitDepth == 16) {
          r = row[px * 6];
          g = row[px * 6 + 2];
          b = row[px * 6 + 4];
          if (meta.trns.size() >= 6 &&
              readUint16BE(row + px * 6) == readUint16BE(meta.trns.data()) &&
              readUint16BE(row + px * 6 + 2) == readUint16BE(meta.trns.data() + 2) &&
              readUint16BE(row + px * 6 + 4) == readUint16BE(meta.trns.data() + 4)) {
            a = 0;
          }
        } else {
          r = row[px * 3];
          g = row[px * 3 + 1];
          b = row[px * 3 + 2];
          if (meta.trns.size() >= 6 &&
              r == meta.trns[1] && g == meta.trns[3] && b == meta.trns[5]) {
            a = 0;
          }
        }
      } else if (meta.colorType == 3) {
        uint8_t idx = extractSample8(row, px, meta.bitDepth);
        if (static_cast<size_t>(idx) * 3 + 2 < meta.palette.size()) {
          r = meta.palette[idx * 3];
          g = meta.palette[idx * 3 + 1];
          b = meta.palette[idx * 3 + 2];
        }
        if (idx < meta.trns.size()) {
          a = meta.trns[idx];
        }
      } else if (meta.colorType == 4) {
        if (meta.bitDepth == 16) {
          uint8_t gray = row[px * 4];
          r = gray;
          g = gray;
          b = gray;
          a = row[px * 4 + 2];
        } else {
          uint8_t gray = row[px * 2];
          r = gray;
          g = gray;
          b = gray;
          a = row[px * 2 + 1];
        }
      } else if (meta.colorType == 6) {
        if (meta.bitDepth == 16) {
          r = row[px * 8];
          g = row[px * 8 + 2];
          b = row[px * 8 + 4];
          a = row[px * 8 + 6];
        } else {
          r = row[px * 4];
          g = row[px * 4 + 1];
          b = row[px * 4 + 2];
          a = row[px * 4 + 3];
        }
      }

      rgbaOut[outIdx] = r;
      rgbaOut[outIdx + 1] = g;
      rgbaOut[outIdx + 2] = b;
      rgbaOut[outIdx + 3] = a;
    }
  }
}

}  // namespace

bool decode(const std::vector<uint8_t>& pngBytes, Image& outImage, std::string* outError) {
  static constexpr std::array<uint8_t, 8> kPngSignature = {137, 80, 78, 71, 13, 10, 26, 10};
  if (pngBytes.size() < 8 ||
      !std::equal(kPngSignature.begin(), kPngSignature.end(), pngBytes.begin())) {
    return setError(outError, "Invalid PNG signature");
  }

  PngMetadata meta;
  bool seenIhdr = false;
  bool seenIend = false;
  std::vector<uint8_t> idatData;

  size_t pos = 8;
  while (pos + 12 <= pngBytes.size()) {
    uint32_t length = readUint32BE(pngBytes.data() + pos);
    const char* type = reinterpret_cast<const char*>(pngBytes.data() + pos + 4);
    if (pos + 12 + static_cast<size_t>(length) > pngBytes.size()) {
      return setError(outError, "Truncated PNG chunk");
    }
    const uint8_t* chunkData = pngBytes.data() + pos + 8;

    if (std::memcmp(type, "IHDR", 4) == 0) {
      if (length < 13) {
        return setError(outError, "Invalid IHDR chunk length");
      }
      meta.width = readUint32BE(chunkData);
      meta.height = readUint32BE(chunkData + 4);
      meta.bitDepth = chunkData[8];
      meta.colorType = chunkData[9];
      uint8_t compression = chunkData[10];
      uint8_t filter = chunkData[11];
      meta.interlace = chunkData[12];
      if (meta.width == 0 || meta.height == 0) {
        return setError(outError, "Invalid PNG dimensions");
      }
      if (!isValidBitDepth(meta.colorType, meta.bitDepth)) {
        return setError(outError, "Unsupported PNG color type / bit depth");
      }
      if (compression != 0 || filter != 0 || (meta.interlace != 0 && meta.interlace != 1)) {
        return setError(outError, "Unsupported PNG compression, filter, or interlace method");
      }
      seenIhdr = true;
    } else if (std::memcmp(type, "PLTE", 4) == 0) {
      meta.palette.assign(chunkData, chunkData + length);
    } else if (std::memcmp(type, "tRNS", 4) == 0) {
      meta.trns.assign(chunkData, chunkData + length);
    } else if (std::memcmp(type, "IDAT", 4) == 0) {
      idatData.insert(idatData.end(), chunkData, chunkData + length);
    } else if (std::memcmp(type, "IEND", 4) == 0) {
      seenIend = true;
      break;
    }

    pos += 12 + static_cast<size_t>(length);
  }

  if (!seenIhdr || !seenIend || idatData.empty()) {
    return setError(outError, "Missing required PNG chunks (IHDR, IDAT, or IEND)");
  }

  std::vector<uint8_t> rawScanlines;
  if (!decompressZlib(idatData, rawScanlines, outError)) {
    return false;
  }

  int channels = getChannelCount(meta.colorType);
  size_t bytesPerPixel = std::max<size_t>(1, (static_cast<size_t>(channels) * meta.bitDepth + 7) / 8);

  outImage.width = meta.width;
  outImage.height = meta.height;
  outImage.rgba.assign(static_cast<size_t>(meta.width) * meta.height * 4, 0);

  if (meta.interlace == 0) {
    size_t stride = (static_cast<size_t>(meta.width) * channels * meta.bitDepth + 7) / 8;
    size_t expectedSize = static_cast<size_t>(meta.height) * (stride + 1);
    if (rawScanlines.size() < expectedSize) {
      return setError(outError, "Decompressed PNG scanline buffer too small");
    }
    std::vector<uint8_t> unfiltered;
    if (!unfilterPass(rawScanlines.data(), meta.width, meta.height, bytesPerPixel, stride, unfiltered)) {
      return setError(outError, "Invalid PNG scanline filter type");
    }
    decodeScanlinePixels(meta, unfiltered, meta.width, meta.height, stride, 0, 1, 0, 1, outImage.rgba);
  } else {
    static constexpr std::array<size_t, 7> kX0 = {0, 4, 0, 2, 0, 1, 0};
    static constexpr std::array<size_t, 7> kDx = {8, 8, 4, 4, 2, 2, 1};
    static constexpr std::array<size_t, 7> kY0 = {0, 0, 4, 0, 2, 0, 1};
    static constexpr std::array<size_t, 7> kDy = {8, 8, 8, 4, 4, 2, 2};

    size_t offset = 0;
    for (int pass = 0; pass < 7; ++pass) {
      if (meta.width <= kX0[pass] || meta.height <= kY0[pass]) {
        continue;
      }
      size_t passW = (meta.width - kX0[pass] + kDx[pass] - 1) / kDx[pass];
      size_t passH = (meta.height - kY0[pass] + kDy[pass] - 1) / kDy[pass];
      size_t stride = (passW * channels * meta.bitDepth + 7) / 8;
      size_t passBytes = passH * (stride + 1);
      if (offset + passBytes > rawScanlines.size()) {
        return setError(outError, "Decompressed Adam7 PNG buffer too small");
      }
      std::vector<uint8_t> unfiltered;
      if (!unfilterPass(rawScanlines.data() + offset, passW, passH, bytesPerPixel, stride, unfiltered)) {
        return setError(outError, "Invalid Adam7 PNG scanline filter type");
      }
      decodeScanlinePixels(meta, unfiltered, passW, passH, stride,
                           kX0[pass], kDx[pass], kY0[pass], kDy[pass], outImage.rgba);
      offset += passBytes;
    }
  }

  return true;
}

bool decodeFile(const std::string& path, Image& outImage, std::string* outError) {
  std::ifstream file(path, std::ios::binary | std::ios::ate);
  if (!file.is_open()) {
    return setError(outError, "Failed to open PNG file: " + path);
  }
  std::streamsize size = file.tellg();
  if (size < 0) {
    return setError(outError, "Failed to determine PNG file size: " + path);
  }
  file.seekg(0, std::ios::beg);
  std::vector<uint8_t> buffer(static_cast<size_t>(size));
  if (size > 0 && !file.read(reinterpret_cast<char*>(buffer.data()), size)) {
    return setError(outError, "Failed to read PNG file: " + path);
  }
  return decode(buffer, outImage, outError);
}

DiffResult compareImages(const Image& a, const Image& b, uint8_t channelTolerance) {
  DiffResult result;
  result.widthA = a.width;
  result.heightA = a.height;
  result.widthB = b.width;
  result.heightB = b.height;

  if (a.width != b.width || a.height != b.height ||
      a.rgba.size() != b.rgba.size() ||
      a.rgba.size() != static_cast<size_t>(a.width) * a.height * 4) {
    result.sizeMismatch = true;
    return result;
  }

  result.totalPixels = static_cast<uint64_t>(a.width) * a.height;
  for (size_t i = 0; i < a.rgba.size(); i += 4) {
    uint8_t pixelMaxDiff = 0;
    for (int c = 0; c < 4; ++c) {
      uint8_t diff = static_cast<uint8_t>(std::abs(static_cast<int>(a.rgba[i + c]) - static_cast<int>(b.rgba[i + c])));
      if (diff > pixelMaxDiff) {
        pixelMaxDiff = diff;
      }
    }
    if (pixelMaxDiff > result.maxChannelDiff) {
      result.maxChannelDiff = pixelMaxDiff;
    }
    if (pixelMaxDiff > channelTolerance) {
      result.diffPixels++;
    }
  }
  return result;
}

}  // namespace png
