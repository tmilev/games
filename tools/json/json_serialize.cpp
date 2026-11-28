#include "json.h"

#include <cmath>
#include <sstream>
#include <iomanip>
#include <vector>
#include <string>

namespace json {

namespace {

struct SerializeFrame {
  const JsonElement* element;
  bool isObject;
  bool isArray;
  size_t arrayIndex;
  JsonObject::const_iterator current;
  JsonObject::const_iterator end;
  int indent;
};

class Serializer {
public:
  explicit Serializer(const JsonElement& root, bool pretty)
    : root_(root), pretty_(pretty) {}

  std::string serialize() {
    if (!this->root_.isArray() && !this->root_.isObject()) {
      this->appendEscapedPrimitive(this->root_);
      return this->out_;
    }

    if (this->root_.isArray()) {
      this->out_ += '[';
      this->stack_.push_back({&this->root_, false, true, 0, {}, {}, 0});
    } else {
      this->out_ += '{';
      this->stack_.push_back({&this->root_, true, false, 0, this->root_.asObject().begin(), this->root_.asObject().end(), 0});
    }

    while (!this->stack_.empty()) {
      this->step();
    }

    return this->out_;
  }

private:
  inline void step() {
    SerializeFrame& frame = this->stack_.back();

    if (frame.isArray) {
      this->processArrayFrame(frame);
    } else if (frame.isObject) {
      this->processObjectFrame(frame);
    }
  }

  inline void processArrayFrame(SerializeFrame& frame) {
    const JsonArray& arr = frame.element->asArray();
    if (frame.arrayIndex < arr.size()) {
      this->serializeNextArrayElement(frame, arr);
    } else {
      this->closeArray(frame, arr);
    }
  }

  inline void serializeNextArrayElement(SerializeFrame& frame, const JsonArray& arr) {
    if (frame.arrayIndex > 0) {
      this->out_ += ',';
    }
    this->appendIndentation(frame.indent + 1);
    const std::unique_ptr<JsonElement>& itemPtr = arr[frame.arrayIndex++];
    const JsonElement& child = itemPtr ? *itemPtr : nullElement_;
    if (child.isArray()) {
      this->out_ += '[';
      this->stack_.push_back({&child, false, true, 0, {}, {}, frame.indent + 1});
    } else if (child.isObject()) {
      this->out_ += '{';
      this->stack_.push_back({&child, true, false, 0, child.asObject().begin(), child.asObject().end(), frame.indent + 1});
    } else {
      this->appendEscapedPrimitive(child);
    }
  }

  inline void closeArray(const SerializeFrame& frame, const JsonArray& arr) {
    if (!arr.empty()) {
      this->appendIndentation(frame.indent);
    }
    this->out_ += ']';
    this->stack_.pop_back();
  }

  inline void processObjectFrame(SerializeFrame& frame) {
    if (frame.current != frame.end) {
      this->serializeNextObjectEntry(frame);
    } else {
      this->closeObject(frame);
    }
  }

  inline void serializeNextObjectEntry(SerializeFrame& frame) {
    if (frame.current != frame.element->asObject().begin()) {
      this->out_ += ',';
    }
    this->appendIndentation(frame.indent + 1);
    this->out_ += '"';
    this->out_ += frame.current->first;
    this->out_ += this->pretty_ ? "\": " : "\":";
    const std::unique_ptr<JsonElement>& itemPtr = frame.current->second;
    const JsonElement& child = itemPtr ? *itemPtr : nullElement_;
    ++frame.current;

    if (child.isArray()) {
      this->out_ += '[';
      this->stack_.push_back({&child, false, true, 0, {}, {}, frame.indent + 1});
    } else if (child.isObject()) {
      this->out_ += '{';
      this->stack_.push_back({&child, true, false, 0, child.asObject().begin(), child.asObject().end(), frame.indent + 1});
    } else {
      this->appendEscapedPrimitive(child);
    }
  }

  inline void closeObject(const SerializeFrame& frame) {
    if (!frame.element->asObject().empty()) {
      this->appendIndentation(frame.indent);
    }
    this->out_ += '}';
    this->stack_.pop_back();
  }

  inline void appendIndentation(int level) {
    if (this->pretty_) {
      this->out_ += '\n';
      this->out_.append(level * 2, ' ');
    }
  }

  void appendEscapedString(const std::string& str) {
    this->out_ += '"';
    for (char c : str) {
      switch (c) {
        case '"': this->out_ += "\\\""; break;
        case '\\': this->out_ += "\\\\"; break;
        case '\b': this->out_ += "\\b"; break;
        case '\f': this->out_ += "\\f"; break;
        case '\n': this->out_ += "\\n"; break;
        case '\r': this->out_ += "\\r"; break;
        case '\t': this->out_ += "\\t"; break;
        default:
          if (static_cast<unsigned char>(c) < 0x20) {
            char hexBuf[8];
            snprintf(hexBuf, sizeof(hexBuf), "\\u%04x", static_cast<unsigned char>(c));
            this->out_ += hexBuf;
          } else {
            this->out_ += c;
          }
          break;
      }
    }
    this->out_ += '"';
  }

  void appendEscapedPrimitive(const JsonElement& el) {
    switch (el.type()) {
      case Type::Null:
        this->out_ += "null";
        break;
      case Type::Bool:
        this->out_ += el.asBool() ? "true" : "false";
        break;
      case Type::Int64:
        this->out_ += std::to_string(el.asInt());
        break;
      case Type::Double: {
        std::ostringstream ss;
        ss << std::setprecision(15) << el.asDouble();
        this->out_ += ss.str();
        break;
      }
      case Type::String:
        this->appendEscapedString(el.asString());
        break;
      default:
        break;
    }
  }

  const JsonElement& root_;
  bool pretty_;
  std::string out_;
  std::vector<SerializeFrame> stack_;
  static const JsonElement nullElement_;
};

const JsonElement Serializer::nullElement_{nullptr};

} // namespace

// Serialization entry point delegating to Serializer class
std::string JsonElement::serialize(bool pretty) const {
  Serializer serializer(*this, pretty);
  return serializer.serialize();
}

} // namespace json
