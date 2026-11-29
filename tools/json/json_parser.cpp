#include "json.h"

#include <cmath>
#include <sstream>
#include <iomanip>
#include <stdexcept>
#include <array>
#include <cctype>

namespace json {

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

inline bool scanUnicodeEscape(std::string_view input, size_t& pos, std::string& outStr, std::string* outError) {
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
  return true;
}

inline bool scanEscapeSequence(std::string_view input, size_t& pos, std::string& outStr, std::string* outError) {
  if (pos >= input.size()) {
    if (outError) {
      *outError = "Unexpected end of input inside escape sequence";
    }
    return false;
  }
  char esc = input[pos++];
  switch (esc) {
    case '"': outStr += '"'; return true;
    case '\\': outStr += '\\'; return true;
    case '/': outStr += '/'; return true;
    case 'b': outStr += '\b'; return true;
    case 'f': outStr += '\f'; return true;
    case 'n': outStr += '\n'; return true;
    case 'r': outStr += '\r'; return true;
    case 't': outStr += '\t'; return true;
    case 'u': return scanUnicodeEscape(input, pos, outStr, outError);
    default: outStr += esc; return true;
  }
}

bool scanString(std::string_view input, size_t& pos, std::string& outStr, std::string* outError) {
  ++pos;
  outStr.clear();
  while (pos < input.size()) {
    char c = input[pos++];
    if (c == '"') {
      return true;
    }
    if (c == '\\') {
      if (!scanEscapeSequence(input, pos, outStr, outError)) {
        return false;
      }
      continue;
    }
    outStr += c;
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

// ============================================================================
// Single-Pass LR Shift-Reduce Parser Class
// ============================================================================

class Parser {
public:
  explicit Parser(std::string_view input, std::string* outError)
    : input_(input), len_(input.size()), outError_(outError) {}

  bool parse(JsonElement& outResult) {
    while (this->pos_ < this->len_) {
      if (!this->step()) {
        return false;
      }
    }

    // Final reduction pass
    if (!this->reduce()) {
      return false;
    }

    if (this->stack_.size() != 1 || stack_[0].symbol != StackItem::Symbol::ValueNode) {
      if (this->outError_) {
        *this->outError_ = "Parsing incomplete: stack size = " + std::to_string(this->stack_.size());
      }
      return false;
    }

    outResult = std::move(stack_[0].element);
    return true;
  }

private:
  inline bool step() {
    uint8_t c = static_cast<uint8_t>(this->input_[this->pos_]);
    CharAction action = kCharTable[c];

    switch (action) {
      case CharAction::Whitespace:
        ++this->pos_;
        break;

      case CharAction::LeftBrace: {
        ++this->pos_;
        this->stack_.push_back({StackItem::Symbol::OpenBrace, JsonElement(JsonObject{})});
        break;
      }

      case CharAction::RightBrace: {
        ++this->pos_;
        this->stack_.push_back({StackItem::Symbol::CloseBrace, JsonElement()});
        if (!this->reduce()) {
          return false;
        }
        break;
      }

      case CharAction::LeftBracket: {
        ++this->pos_;
        this->stack_.push_back({StackItem::Symbol::OpenBracket, JsonElement(JsonArray{})});
        break;
      }

      case CharAction::RightBracket: {
        ++this->pos_;
        this->stack_.push_back({StackItem::Symbol::CloseBracket, JsonElement()});
        if (!this->reduce()) {
          return false;
        }
        break;
      }

      case CharAction::Colon: {
        ++this->pos_;
        this->stack_.push_back({StackItem::Symbol::Colon, JsonElement()});
        break;
      }

      case CharAction::Comma: {
        ++this->pos_;
        this->stack_.push_back({StackItem::Symbol::Comma, JsonElement()});
        if (!this->reduce()) {
          return false;
        }
        break;
      }

      case CharAction::Quote: {
        std::string s;
        if (!scanString(this->input_, this->pos_, s, this->outError_)) {
          return false;
        }
        this->stack_.push_back({StackItem::Symbol::ValueNode, JsonElement(std::move(s))});
        if (!this->reduce()) {
          return false;
        }
        break;
      }

      case CharAction::NumberLead: {
        JsonElement numVal;
        if (!scanNumber(this->input_, this->pos_, numVal, this->outError_)) {
          return false;
        }
        this->stack_.push_back({StackItem::Symbol::ValueNode, std::move(numVal)});
        if (!this->reduce()) {
          return false;
        }
        break;
      }

      case CharAction::TrueLead: {
        if (input_.substr(pos_, 4) == "true") {
          this->pos_ += 4;
          this->stack_.push_back({StackItem::Symbol::ValueNode, JsonElement(true)});
          if (!this->reduce()) {
            return false;
          }
        } else {
          if (this->outError_) {
            *this->outError_ = "Unexpected character token starting with 't'";
          }
          return false;
        }
        break;
      }

      case CharAction::FalseLead: {
        if (input_.substr(pos_, 5) == "false") {
          this->pos_ += 5;
          this->stack_.push_back({StackItem::Symbol::ValueNode, JsonElement(false)});
          if (!this->reduce()) {
            return false;
          }
        } else {
          if (this->outError_) {
            *this->outError_ = "Unexpected character token starting with 'f'";
          }
          return false;
        }
        break;
      }

      case CharAction::NullLead: {
        if (input_.substr(pos_, 4) == "null") {
          this->pos_ += 4;
          this->stack_.push_back({StackItem::Symbol::ValueNode, JsonElement(nullptr)});
          if (!this->reduce()) {
            return false;
          }
        } else {
          if (this->outError_) {
            *this->outError_ = "Unexpected character token starting with 'n'";
          }
          return false;
        }
        break;
      }

      case CharAction::Invalid:
      default:
        if (this->outError_) {
          *this->outError_ = "Invalid character in input: '";
          *this->outError_ += static_cast<char>(c);
          *this->outError_ += "' at position " + std::to_string(this->pos_);
        }
        return false;
    }
    return true;
  }

private:
  bool reduce() {
    while (true) {
      const size_t sz = this->stack_.size();

      // Rule 1: [ ... , ] -> pop comma
      if (sz >= 2 && this->stack_.back().symbol == StackItem::Symbol::Comma) {
        this->stack_.pop_back();
        continue;
      }

      // Rule 2: Object Key-Value Pair reduction
      // Stack has: [..., OpenBrace (holding JsonObject), Key(String), Colon, Element]
      if (sz >= 4 &&
          stack_[sz - 4].symbol == StackItem::Symbol::OpenBrace &&
          stack_[sz - 4].element.isObject() &&
          stack_[sz - 3].symbol == StackItem::Symbol::ValueNode &&
          stack_[sz - 3].element.isString() &&
          stack_[sz - 2].symbol == StackItem::Symbol::Colon &&
          stack_[sz - 1].symbol == StackItem::Symbol::ValueNode) {
        
        std::string key = stack_[sz - 3].element.asString();
        JsonElement val = std::move(stack_[sz - 1].element);
        stack_[sz - 4].element.asObject().emplace(std::move(key), std::make_unique<JsonElement>(std::move(val)));
        this->stack_.resize(sz - 3);
        continue;
      }

      // Rule 3: Array element reduction
      // Stack has: [..., OpenBracket (holding JsonArray), Element]
      if (sz >= 2 &&
          stack_[sz - 2].symbol == StackItem::Symbol::OpenBracket &&
          stack_[sz - 2].element.isArray() &&
          stack_[sz - 1].symbol == StackItem::Symbol::ValueNode) {
        
        stack_[sz - 2].element.asArray().push_back(std::make_unique<JsonElement>(std::move(stack_[sz - 1].element)));
        this->stack_.pop_back();
        continue;
      }

      // Rule 4: Close Object: [..., OpenBrace (holding JsonObject), CloseBrace] -> ValueNode(JsonObject)
      if (sz >= 2 &&
          stack_[sz - 2].symbol == StackItem::Symbol::OpenBrace &&
          stack_[sz - 1].symbol == StackItem::Symbol::CloseBrace) {
        
        JsonElement completedObj = std::move(stack_[sz - 2].element);
        this->stack_.resize(sz - 2);
        this->stack_.push_back({StackItem::Symbol::ValueNode, std::move(completedObj)});
        continue;
      }

      // Rule 5: Close Array: [..., OpenBracket (holding JsonArray), CloseBracket] -> ValueNode(JsonArray)
      if (sz >= 2 &&
          stack_[sz - 2].symbol == StackItem::Symbol::OpenBracket &&
          stack_[sz - 1].symbol == StackItem::Symbol::CloseBracket) {
        
        JsonElement completedArr = std::move(stack_[sz - 2].element);
        this->stack_.resize(sz - 2);
        this->stack_.push_back({StackItem::Symbol::ValueNode, std::move(completedArr)});
        continue;
      }

      break;
    }
    return true;
  }

  std::string_view input_;
  size_t len_;
  size_t pos_ = 0;
  std::string* outError_ = nullptr;
  std::vector<StackItem> stack_;
};

} // namespace

// ============================================================================
// Single-Pass LR Shift-Reduce Core
// ============================================================================

bool JsonElement::parse(std::string_view input, JsonElement& outResult, std::string* outError) {
  Parser parser(input, outError);
  return parser.parse(outResult);
}

} // namespace json
