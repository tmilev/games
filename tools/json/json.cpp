#include "json.h"

#include <cmath>
#include <sstream>
#include <iomanip>
#include <stdexcept>
#include <array>
#include <cctype>

namespace json {

const JsonElement JsonElement::nullElement_{nullptr};

JsonElement::JsonElement() : data_(nullptr) {}
JsonElement::JsonElement(std::nullptr_t) : data_(nullptr) {}
JsonElement::JsonElement(bool b) : data_(b) {}
JsonElement::JsonElement(int v) : data_(static_cast<int64_t>(v)) {}
JsonElement::JsonElement(int64_t v) : data_(v) {}
JsonElement::JsonElement(double d) : data_(d) {}
JsonElement::JsonElement(const std::string& s) : data_(s) {}
JsonElement::JsonElement(std::string&& s) : data_(std::move(s)) {}
JsonElement::JsonElement(const char* s) : data_(std::string(s)) {}
JsonElement::JsonElement(const JsonArray& arr) : data_(arr) {}
JsonElement::JsonElement(JsonArray&& arr) : data_(std::move(arr)) {}
JsonElement::JsonElement(const JsonObject& obj) : data_(obj) {}
JsonElement::JsonElement(JsonObject&& obj) : data_(std::move(obj)) {}

Type JsonElement::type() const {
  switch (data_.index()) {
    case 0: return Type::Null;
    case 1: return Type::Bool;
    case 2: return Type::Int64;
    case 3: return Type::Double;
    case 4: return Type::String;
    case 5: return Type::Array;
    case 6: return Type::Object;
    default: return Type::Null;
  }
}

bool JsonElement::isNull() const { return std::holds_alternative<std::nullptr_t>(data_); }
bool JsonElement::isBool() const { return std::holds_alternative<bool>(data_); }
bool JsonElement::isInt() const { return std::holds_alternative<int64_t>(data_); }
bool JsonElement::isDouble() const { return std::holds_alternative<double>(data_); }
bool JsonElement::isNumber() const { return isInt() || isDouble(); }
bool JsonElement::isString() const { return std::holds_alternative<std::string>(data_); }
bool JsonElement::isArray() const { return std::holds_alternative<JsonArray>(data_); }
bool JsonElement::isObject() const { return std::holds_alternative<JsonObject>(data_); }

bool JsonElement::asBool() const {
  return std::get<bool>(data_);
}

int64_t JsonElement::asInt() const {
  if (isInt()) {
    return std::get<int64_t>(data_);
  }
  if (isDouble()) {
    return static_cast<int64_t>(std::get<double>(data_));
  }
  return 0;
}

double JsonElement::asDouble() const {
  if (isDouble()) {
    return std::get<double>(data_);
  }
  if (isInt()) {
    return static_cast<double>(std::get<int64_t>(data_));
  }
  return 0.0;
}

const std::string& JsonElement::asString() const {
  return std::get<std::string>(data_);
}

const JsonArray& JsonElement::asArray() const {
  return std::get<JsonArray>(data_);
}

JsonArray& JsonElement::asArray() {
  if (!isArray()) {
    data_ = JsonArray{};
  }
  return std::get<JsonArray>(data_);
}

const JsonObject& JsonElement::asObject() const {
  return std::get<JsonObject>(data_);
}

JsonObject& JsonElement::asObject() {
  if (!isObject()) {
    data_ = JsonObject{};
  }
  return std::get<JsonObject>(data_);
}

bool JsonElement::contains(const std::string& key) const {
  if (!isObject()) {
    return false;
  }
  const auto& obj = std::get<JsonObject>(data_);
  return obj.find(key) != obj.end();
}

size_t JsonElement::size() const {
  if (isArray()) {
    return std::get<JsonArray>(data_).size();
  }
  if (isObject()) {
    return std::get<JsonObject>(data_).size();
  }
  return 0;
}

const JsonElement& JsonElement::operator[](const std::string& key) const {
  if (isObject()) {
    const auto& obj = std::get<JsonObject>(data_);
    auto it = obj.find(key);
    if (it != obj.end()) {
      return it->second;
    }
  }
  return nullElement_;
}

JsonElement& JsonElement::operator[](const std::string& key) {
  return asObject()[key];
}

const JsonElement& JsonElement::operator[](size_t index) const {
  if (isArray()) {
    const auto& arr = std::get<JsonArray>(data_);
    if (index < arr.size()) {
      return arr[index];
    }
  }
  return nullElement_;
}

JsonElement& JsonElement::operator[](size_t index) {
  auto& arr = asArray();
  if (index >= arr.size()) {
    arr.resize(index + 1);
  }
  return arr[index];
}

// Serialization (iterative stack to support arbitrarily deep nesting without stack overflow)
std::string JsonElement::serialize(bool pretty) const {
  std::string out;

  struct SerializeFrame {
    const JsonElement* el;
    bool isObject;
    bool isArray;
    size_t arrayIdx;
    JsonObject::const_iterator objIt;
    JsonObject::const_iterator objEnd;
    int indent;
  };

  std::vector<SerializeFrame> stack;
  stack.reserve(64);

  auto indent = [&](int lvl) {
    if (pretty) {
      out += '\n';
      out.append(lvl * 2, ' ');
    }
  };

  auto serializePrimitive = [&](const JsonElement& el) {
    switch (el.type()) {
      case Type::Null:
        out += "null";
        break;
      case Type::Bool:
        out += el.asBool() ? "true" : "false";
        break;
      case Type::Int64:
        out += std::to_string(el.asInt());
        break;
      case Type::Double: {
        std::ostringstream ss;
        ss << std::setprecision(15) << el.asDouble();
        out += ss.str();
        break;
      }
      case Type::String: {
        out += '"';
        for (char c : el.asString()) {
          switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
              if (static_cast<unsigned char>(c) < 0x20) {
                char hexBuf[8];
                snprintf(hexBuf, sizeof(hexBuf), "\\u%04x", static_cast<unsigned char>(c));
                out += hexBuf;
              } else {
                out += c;
              }
              break;
          }
        }
        out += '"';
        break;
      }
      default:
        break;
    }
  };

  // If root is a primitive scalar
  if (!isArray() && !isObject()) {
    serializePrimitive(*this);
    return out;
  }

  // Push root container
  if (isArray()) {
    out += '[';
    stack.push_back({this, false, true, 0, {}, {}, 0});
  } else {
    out += '{';
    stack.push_back({this, true, false, 0, asObject().begin(), asObject().end(), 0});
  }

  while (!stack.empty()) {
    SerializeFrame& frame = stack.back();

    if (frame.isArray) {
      const auto& arr = frame.el->asArray();
      if (frame.arrayIdx < arr.size()) {
        if (frame.arrayIdx > 0) {
          out += ',';
        }
        indent(frame.indent + 1);
        const JsonElement& child = arr[frame.arrayIdx++];
        if (child.isArray()) {
          out += '[';
          stack.push_back({&child, false, true, 0, {}, {}, frame.indent + 1});
        } else if (child.isObject()) {
          out += '{';
          stack.push_back({&child, true, false, 0, child.asObject().begin(), child.asObject().end(), frame.indent + 1});
        } else {
          serializePrimitive(child);
        }
      } else {
        if (!arr.empty()) {
          indent(frame.indent);
        }
        out += ']';
        stack.pop_back();
      }
    } else if (frame.isObject) {
      if (frame.objIt != frame.objEnd) {
        if (frame.objIt != frame.el->asObject().begin()) {
          out += ',';
        }
        indent(frame.indent + 1);
        out += '"';
        out += frame.objIt->first;
        out += pretty ? "\": " : "\":";
        const JsonElement& child = frame.objIt->second;
        ++frame.objIt;

        if (child.isArray()) {
          out += '[';
          stack.push_back({&child, false, true, 0, {}, {}, frame.indent + 1});
        } else if (child.isObject()) {
          out += '{';
          stack.push_back({&child, true, false, 0, child.asObject().begin(), child.asObject().end(), frame.indent + 1});
        } else {
          serializePrimitive(child);
        }
      } else {
        if (!frame.el->asObject().empty()) {
          indent(frame.indent);
        }
        out += '}';
        stack.pop_back();
      }
    }
  }

  return out;
}

// ============================================================================
// Direct Single-Pass LR Shift-Reduce Parser with 256-entry Dispatch Table
// ============================================================================

namespace {

enum class CharAction : uint8_t {
  Whitespace,
  LeftBrace,      // {
  RightBrace,     // }
  LeftBracket,    // [
  RightBracket,   // ]
  Colon,          // :
  Comma,          // ,
  Quote,          // "
  NumberLead,     // -, 0-9
  TrueLead,       // t
  FalseLead,      // f
  NullLead,       // n
  Invalid
};

constexpr std::array<CharAction, 256> buildCharActionTable() {
  std::array<CharAction, 256> table{};
  for (size_t i = 0; i < 256; ++i) {
    table[i] = CharAction::Invalid;
  }
  table[' '] = CharAction::Whitespace;
  table['\t'] = CharAction::Whitespace;
  table['\n'] = CharAction::Whitespace;
  table['\r'] = CharAction::Whitespace;

  table['{'] = CharAction::LeftBrace;
  table['}'] = CharAction::RightBrace;
  table['['] = CharAction::LeftBracket;
  table[']'] = CharAction::RightBracket;
  table[':'] = CharAction::Colon;
  table[','] = CharAction::Comma;
  table['"'] = CharAction::Quote;

  table['-'] = CharAction::NumberLead;
  for (char c = '0'; c <= '9'; ++c) {
    table[static_cast<uint8_t>(c)] = CharAction::NumberLead;
  }

  table['t'] = CharAction::TrueLead;
  table['f'] = CharAction::FalseLead;
  table['n'] = CharAction::NullLead;

  return table;
}

constexpr auto kCharTable = buildCharActionTable();

struct StackItem {
  enum class Symbol {
    OpenBrace,      // {
    OpenBracket,    // [
    Colon,          // :
    Comma,          // ,
    CloseBrace,     // }
    CloseBracket,   // ]
    ValueNode       // Complete evaluated JsonElement node
  };

  Symbol symbol;
  JsonElement element;
};

bool scanString(std::string_view input, size_t& pos, std::string& outStr, std::string* outError) {
  ++pos;
  outStr.clear();
  while (pos < input.size()) {
    char c = input[pos++];
    if (c == '"') {
      return true;
    }
    if (c == '\\') {
      if (pos >= input.size()) {
        if (outError) {
          *outError = "Unexpected end of input inside escape sequence";
        }
        return false;
      }
      char esc = input[pos++];
      switch (esc) {
        case '"': outStr += '"'; break;
        case '\\': outStr += '\\'; break;
        case '/': outStr += '/'; break;
        case 'b': outStr += '\b'; break;
        case 'f': outStr += '\f'; break;
        case 'n': outStr += '\n'; break;
        case 'r': outStr += '\r'; break;
        case 't': outStr += '\t'; break;
        case 'u': {
          if (pos + 4 > input.size()) {
            if (outError) {
              *outError = "Incomplete unicode \\u escape sequence";
            }
            return false;
          }
          uint32_t codepoint = 0;
          for (int i = 0; i < 4; ++i) {
            char h = input[pos++];
            codepoint <<= 4;
            if (h >= '0' && h <= '9') {
              codepoint |= (h - '0');
            } else if (h >= 'a' && h <= 'f') {
              codepoint |= (h - 'a' + 10);
            } else if (h >= 'A' && h <= 'F') {
              codepoint |= (h - 'A' + 10);
            } else {
              if (outError) {
                *outError = "Invalid hex digit in \\u escape sequence";
              }
              return false;
            }
          }
          if (codepoint <= 0x7F) {
            outStr += static_cast<char>(codepoint);
          } else if (codepoint <= 0x7FF) {
            outStr += static_cast<char>(0xC0 | ((codepoint >> 6) & 0x1F));
            outStr += static_cast<char>(0x80 | (codepoint & 0x3F));
          } else {
            outStr += static_cast<char>(0xE0 | ((codepoint >> 12) & 0x0F));
            outStr += static_cast<char>(0x80 | ((codepoint >> 6) & 0x3F));
            outStr += static_cast<char>(0x80 | (codepoint & 0x3F));
          }
          break;
        }
        default:
          outStr += esc;
          break;
      }
    } else {
      outStr += c;
    }
  }
  if (outError) {
    *outError = "Unterminated string literal";
  }
  return false;
}

bool scanNumber(std::string_view input, size_t& pos, JsonElement& outVal, std::string* outError) {
  size_t start = pos;
  bool isFloating = false;

  if (input[pos] == '-') {
    ++pos;
  }
  while (pos < input.size() && (isdigit(static_cast<unsigned char>(input[pos])))) {
    ++pos;
  }
  if (pos < input.size() && input[pos] == '.') {
    isFloating = true;
    ++pos;
    while (pos < input.size() && (isdigit(static_cast<unsigned char>(input[pos])))) {
      ++pos;
    }
  }
  if (pos < input.size() && (input[pos] == 'e' || input[pos] == 'E')) {
    isFloating = true;
    ++pos;
    if (pos < input.size() && (input[pos] == '+' || input[pos] == '-')) {
      ++pos;
    }
    while (pos < input.size() && (isdigit(static_cast<unsigned char>(input[pos])))) {
      ++pos;
    }
  }

  std::string_view numSpan = input.substr(start, pos - start);
  try {
    if (isFloating) {
      double d = std::stod(std::string(numSpan));
      outVal = JsonElement(d);
    } else {
      int64_t n = std::stoll(std::string(numSpan));
      outVal = JsonElement(n);
    }
    return true;
  } catch (...) {
    if (outError) {
      *outError = "Invalid number format: " + std::string(numSpan);
    }
    return false;
  }
}

} // namespace

// ============================================================================
// Single-Pass LR Shift-Reduce Core
// ============================================================================

bool JsonElement::parse(std::string_view input, JsonElement& outResult, std::string* outError) {
  std::vector<StackItem> stack;
  stack.reserve(64);

  size_t pos = 0;
  const size_t len = input.size();

  auto reduce = [&]() -> bool {
    while (true) {
      const size_t sz = stack.size();

      // Rule 1: [ ... , ] -> pop comma
      if (sz >= 2 && stack.back().symbol == StackItem::Symbol::Comma) {
        stack.pop_back();
        continue;
      }

      // Rule 2: Object Key-Value Pair reduction
      // Stack has: [..., OpenBrace (holding JsonObject), Key(String), Colon, Element]
      if (sz >= 4 &&
          stack[sz - 4].symbol == StackItem::Symbol::OpenBrace &&
          stack[sz - 4].element.isObject() &&
          stack[sz - 3].symbol == StackItem::Symbol::ValueNode &&
          stack[sz - 3].element.isString() &&
          stack[sz - 2].symbol == StackItem::Symbol::Colon &&
          stack[sz - 1].symbol == StackItem::Symbol::ValueNode) {
        
        std::string key = stack[sz - 3].element.asString();
        JsonElement val = std::move(stack[sz - 1].element);
        stack[sz - 4].element.asObject().emplace(std::move(key), std::move(val));
        stack.resize(sz - 3);
        continue;
      }

      // Rule 3: Array element reduction
      // Stack has: [..., OpenBracket (holding JsonArray), Element]
      if (sz >= 2 &&
          stack[sz - 2].symbol == StackItem::Symbol::OpenBracket &&
          stack[sz - 2].element.isArray() &&
          stack[sz - 1].symbol == StackItem::Symbol::ValueNode) {
        
        stack[sz - 2].element.asArray().push_back(std::move(stack[sz - 1].element));
        stack.pop_back();
        continue;
      }

      // Rule 4: Close Object: [..., OpenBrace (holding JsonObject), CloseBrace] -> ValueNode(JsonObject)
      if (sz >= 2 &&
          stack[sz - 2].symbol == StackItem::Symbol::OpenBrace &&
          stack[sz - 1].symbol == StackItem::Symbol::CloseBrace) {
        
        JsonElement completedObj = std::move(stack[sz - 2].element);
        stack.resize(sz - 2);
        stack.push_back({StackItem::Symbol::ValueNode, std::move(completedObj)});
        continue;
      }

      // Rule 5: Close Array: [..., OpenBracket (holding JsonArray), CloseBracket] -> ValueNode(JsonArray)
      if (sz >= 2 &&
          stack[sz - 2].symbol == StackItem::Symbol::OpenBracket &&
          stack[sz - 1].symbol == StackItem::Symbol::CloseBracket) {
        
        JsonElement completedArr = std::move(stack[sz - 2].element);
        stack.resize(sz - 2);
        stack.push_back({StackItem::Symbol::ValueNode, std::move(completedArr)});
        continue;
      }

      break;
    }
    return true;
  };

  while (pos < len) {
    uint8_t c = static_cast<uint8_t>(input[pos]);
    CharAction action = kCharTable[c];

    switch (action) {
      case CharAction::Whitespace:
        ++pos;
        break;

      case CharAction::LeftBrace: {
        ++pos;
        stack.push_back({StackItem::Symbol::OpenBrace, JsonElement(JsonObject{})});
        break;
      }

      case CharAction::RightBrace: {
        ++pos;
        stack.push_back({StackItem::Symbol::CloseBrace, JsonElement()});
        if (!reduce()) {
          return false;
        }
        break;
      }

      case CharAction::LeftBracket: {
        ++pos;
        stack.push_back({StackItem::Symbol::OpenBracket, JsonElement(JsonArray{})});
        break;
      }

      case CharAction::RightBracket: {
        ++pos;
        stack.push_back({StackItem::Symbol::CloseBracket, JsonElement()});
        if (!reduce()) {
          return false;
        }
        break;
      }

      case CharAction::Colon: {
        ++pos;
        stack.push_back({StackItem::Symbol::Colon, JsonElement()});
        break;
      }

      case CharAction::Comma: {
        ++pos;
        stack.push_back({StackItem::Symbol::Comma, JsonElement()});
        if (!reduce()) {
          return false;
        }
        break;
      }

      case CharAction::Quote: {
        std::string s;
        if (!scanString(input, pos, s, outError)) {
          return false;
        }
        stack.push_back({StackItem::Symbol::ValueNode, JsonElement(std::move(s))});
        if (!reduce()) {
          return false;
        }
        break;
      }

      case CharAction::NumberLead: {
        JsonElement numVal;
        if (!scanNumber(input, pos, numVal, outError)) {
          return false;
        }
        stack.push_back({StackItem::Symbol::ValueNode, std::move(numVal)});
        if (!reduce()) {
          return false;
        }
        break;
      }

      case CharAction::TrueLead: {
        if (input.substr(pos, 4) == "true") {
          pos += 4;
          stack.push_back({StackItem::Symbol::ValueNode, JsonElement(true)});
          if (!reduce()) {
            return false;
          }
        } else {
          if (outError) {
            *outError = "Unexpected character token starting with 't'";
          }
          return false;
        }
        break;
      }

      case CharAction::FalseLead: {
        if (input.substr(pos, 5) == "false") {
          pos += 5;
          stack.push_back({StackItem::Symbol::ValueNode, JsonElement(false)});
          if (!reduce()) {
            return false;
          }
        } else {
          if (outError) {
            *outError = "Unexpected character token starting with 'f'";
          }
          return false;
        }
        break;
      }

      case CharAction::NullLead: {
        if (input.substr(pos, 4) == "null") {
          pos += 4;
          stack.push_back({StackItem::Symbol::ValueNode, JsonElement(nullptr)});
          if (!reduce()) {
            return false;
          }
        } else {
          if (outError) {
            *outError = "Unexpected character token starting with 'n'";
          }
          return false;
        }
        break;
      }

      case CharAction::Invalid:
      default:
        if (outError) {
          *outError = "Invalid character in input: '";
          *outError += static_cast<char>(c);
          *outError += "' at position " + std::to_string(pos);
        }
        return false;
    }
  }

  // Final reduction pass
  if (!reduce()) {
    return false;
  }

  if (stack.size() != 1 || stack[0].symbol != StackItem::Symbol::ValueNode) {
    if (outError) {
      *outError = "Parsing incomplete: stack size = " + std::to_string(stack.size());
    }
    return false;
  }

  outResult = std::move(stack[0].element);
  return true;
}

} // namespace json
