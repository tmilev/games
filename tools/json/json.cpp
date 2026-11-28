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
JsonElement::JsonElement(const JsonArray& arr) {
  JsonArray newArr;
  newArr.reserve(arr.size());
  for (const auto& item : arr) {
    if (item) {
      newArr.push_back(std::make_unique<JsonElement>(*item));
    } else {
      newArr.push_back(std::make_unique<JsonElement>());
    }
  }
  data_ = std::move(newArr);
}

JsonElement::JsonElement(JsonArray&& arr) : data_(std::move(arr)) {}

JsonElement::JsonElement(const JsonObject& obj) {
  JsonObject newObj;
  for (const auto& kv : obj) {
    if (kv.second) {
      newObj.emplace(kv.first, std::make_unique<JsonElement>(*kv.second));
    } else {
      newObj.emplace(kv.first, std::make_unique<JsonElement>());
    }
  }
  data_ = std::move(newObj);
}

JsonElement::JsonElement(JsonObject&& obj) : data_(std::move(obj)) {}

JsonElement::JsonElement(const JsonElement& other) {
  switch (other.type()) {
    case Type::Null: data_ = nullptr; break;
    case Type::Bool: data_ = other.asBool(); break;
    case Type::Int64: data_ = other.asInt(); break;
    case Type::Double: data_ = other.asDouble(); break;
    case Type::String: data_ = other.asString(); break;
    case Type::Array: {
      const auto& arr = other.asArray();
      JsonArray newArr;
      newArr.reserve(arr.size());
      for (const auto& item : arr) {
        if (item) {
          newArr.push_back(std::make_unique<JsonElement>(*item));
        } else {
          newArr.push_back(std::make_unique<JsonElement>());
        }
      }
      data_ = std::move(newArr);
      break;
    }
    case Type::Object: {
      const auto& obj = other.asObject();
      JsonObject newObj;
      for (const auto& kv : obj) {
        if (kv.second) {
          newObj.emplace(kv.first, std::make_unique<JsonElement>(*kv.second));
        } else {
          newObj.emplace(kv.first, std::make_unique<JsonElement>());
        }
      }
      data_ = std::move(newObj);
      break;
    }
  }
}

JsonElement& JsonElement::operator=(const JsonElement& other) {
  if (this != &other) {
    JsonElement tmp(other);
    std::swap(data_, tmp.data_);
  }
  return *this;
}

namespace {

void extractContainerChildren(JsonElement& elem, std::vector<std::unique_ptr<JsonElement>>& worklist) {
  if (elem.isArray()) {
    JsonArray& arr = elem.asArray();
    for (std::unique_ptr<JsonElement>& item : arr) {
      if (item && (item->isArray() || item->isObject())) {
        worklist.push_back(std::move(item));
      }
    }
    arr.clear();
  } else if (elem.isObject()) {
    JsonObject& obj = elem.asObject();
    for (std::pair<const std::string, std::unique_ptr<JsonElement>>& kv : obj) {
      if (kv.second && (kv.second->isArray() || kv.second->isObject())) {
        worklist.push_back(std::move(kv.second));
      }
    }
    obj.clear();
  }
}

} // namespace

void JsonElement::clear() {
  if (!this->isArray() && !this->isObject()) {
    this->data_ = nullptr;
    return;
  }

  // Worklist of elements whose child containers need flattening and disposal
  std::vector<std::unique_ptr<JsonElement>> worklist;
  worklist.reserve(64);

  extractContainerChildren(*this, worklist);
  this->data_ = nullptr;

  while (!worklist.empty()) {
    std::unique_ptr<JsonElement> currentElement = std::move(worklist.back());
    worklist.pop_back();
    if (currentElement) {
      extractContainerChildren(*currentElement, worklist);
      // currentElement is now stripped of nested container children; its destructor
      // will run in O(1) stack frames when currentElement goes out of scope here.
    }
  }
}

// ============================================================================
// Iterative Destructor Implementation
// ============================================================================
// RATIONALE:
// In standard C++, the compiler-generated default destructor for container
// structures (`std::vector<std::unique_ptr<JsonElement>>` and
// `std::map<std::string, std::unique_ptr<JsonElement>>`) destroys child elements
// recursively on the machine call-stack:
//
//   ~JsonElement()
//     -> ~std::variant()
//       -> ~JsonObject() / ~JsonArray()
//         -> ~std::unique_ptr<JsonElement>()
//           -> ~JsonElement()  [Child level 1]
//             -> ...
//               -> ~JsonElement() [Child level N]
//
// Each nested level requires several stack frames (~64-128 bytes per level).
// On standard operating systems (such as Linux with default `ulimit -s 8192` KB),
// a JSON structure with tens of thousands or millions of nested levels will
// exhaust the 8 MB thread call stack, leading to an unrecoverable SIGSEGV crash
// (core dumped) purely during destructor cleanup, even after parsing and serialization
// completed successfully in constant stack space!
//
// To guarantee safety for arbitrarily deep hierarchies:
// 1. Primitive scalars (Null, Bool, Int, Double, String) return immediately with
//    zero overhead (costing 0 heap allocations).
// 2. Containers (Array or Object) are dismantled iteratively using a heap-allocated
//    worklist stack. We take ownership of child `unique_ptr`s and extract their
//    sub-containers directly into the worklist before destroying them.
// ============================================================================
JsonElement::~JsonElement() {
  if (this->isArray() || this->isObject()) {
    this->clear();
  }
}

Type JsonElement::type() const {
  switch (this->data_.index()) {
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

bool JsonElement::isNull() const { return std::holds_alternative<std::nullptr_t>(this->data_); }
bool JsonElement::isBool() const { return std::holds_alternative<bool>(this->data_); }
bool JsonElement::isInt() const { return std::holds_alternative<int64_t>(this->data_); }
bool JsonElement::isDouble() const { return std::holds_alternative<double>(this->data_); }
bool JsonElement::isNumber() const { return this->isInt() || this->isDouble(); }
bool JsonElement::isString() const { return std::holds_alternative<std::string>(this->data_); }
bool JsonElement::isArray() const { return std::holds_alternative<JsonArray>(this->data_); }
bool JsonElement::isObject() const { return std::holds_alternative<JsonObject>(this->data_); }

bool JsonElement::asBool() const {
  return std::get<bool>(this->data_);
}

int64_t JsonElement::asInt() const {
  if (this->isInt()) {
    return std::get<int64_t>(this->data_);
  }
  if (this->isDouble()) {
    return static_cast<int64_t>(std::get<double>(this->data_));
  }
  return 0;
}

double JsonElement::asDouble() const {
  if (this->isDouble()) {
    return std::get<double>(this->data_);
  }
  if (this->isInt()) {
    return static_cast<double>(std::get<int64_t>(this->data_));
  }
  return 0.0;
}

const std::string& JsonElement::asString() const {
  return std::get<std::string>(this->data_);
}

const JsonArray& JsonElement::asArray() const {
  return std::get<JsonArray>(this->data_);
}

JsonArray& JsonElement::asArray() {
  if (!this->isArray()) {
    this->data_ = JsonArray{};
  }
  return std::get<JsonArray>(this->data_);
}

const JsonObject& JsonElement::asObject() const {
  return std::get<JsonObject>(this->data_);
}

JsonObject& JsonElement::asObject() {
  if (!this->isObject()) {
    this->data_ = JsonObject{};
  }
  return std::get<JsonObject>(this->data_);
}

bool JsonElement::contains(const std::string& key) const {
  if (!this->isObject()) {
    return false;
  }
  const JsonObject& obj = std::get<JsonObject>(this->data_);
  return obj.find(key) != obj.end();
}

size_t JsonElement::size() const {
  if (this->isArray()) {
    return std::get<JsonArray>(this->data_).size();
  }
  if (this->isObject()) {
    return std::get<JsonObject>(this->data_).size();
  }
  return 0;
}

const JsonElement& JsonElement::operator[](const std::string& key) const {
  if (this->isObject()) {
    const JsonObject& obj = std::get<JsonObject>(this->data_);
    auto it = obj.find(key);
    if (it != obj.end() && it->second) {
      return *(it->second);
    }
  }
  return nullElement_;
}

JsonElement& JsonElement::operator[](const std::string& key) {
  JsonObject& obj = this->asObject();
  auto it = obj.find(key);
  if (it == obj.end()) {
    auto inserted = obj.emplace(key, std::make_unique<JsonElement>());
    return *(inserted.first->second);
  }
  if (!it->second) {
    it->second = std::make_unique<JsonElement>();
  }
  return *(it->second);
}

const JsonElement& JsonElement::operator[](size_t index) const {
  if (this->isArray()) {
    const JsonArray& arr = std::get<JsonArray>(this->data_);
    if (index < arr.size() && arr[index]) {
      return *(arr[index]);
    }
  }
  return nullElement_;
}

JsonElement& JsonElement::operator[](size_t index) {
  JsonArray& arr = this->asArray();
  if (index >= arr.size()) {
    arr.resize(index + 1);
  }
  if (!arr[index]) {
    arr[index] = std::make_unique<JsonElement>();
  }
  return *(arr[index]);
}

} // namespace json
