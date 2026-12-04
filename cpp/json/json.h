#pragma once

#include <string>
#include <vector>
#include <map>
#include <variant>
#include <memory>
#include <cstdint>
#include <string_view>
#include <ostream>

namespace json {

enum class Type {
  Null,
  Bool,
  Int64,
  Double,
  String,
  Array,
  Object
};

class JsonElement;

using JsonArray = std::vector<std::unique_ptr<JsonElement>>;
using JsonObject = std::map<std::string, std::unique_ptr<JsonElement>>;

class JsonElement {
public:
  using Storage = std::variant<
    std::nullptr_t,
    bool,
    int64_t,
    double,
    std::string,
    JsonArray,
    JsonObject
  >;

  JsonElement();
  JsonElement(std::nullptr_t);
  JsonElement(bool b);
  JsonElement(int v);
  JsonElement(int64_t v);
  JsonElement(double d);
  JsonElement(const std::string& s);
  JsonElement(std::string&& s);
  JsonElement(const char* s);
  JsonElement(const JsonArray& arr);
  JsonElement(JsonArray&& arr);
  JsonElement(const JsonObject& obj);
  JsonElement(JsonObject&& obj);

  // Copying deep clones elements
  JsonElement(const JsonElement& other);
  JsonElement& operator=(const JsonElement& other);

  // Move operations
  JsonElement(JsonElement&& other) noexcept = default;
  JsonElement& operator=(JsonElement&& other) noexcept = default;

  // Custom iterative destructor to prevent thread call-stack overflow on deep JSON hierarchies
  ~JsonElement();

  // Explicit iterative cleanup method
  void clear();

  Type type() const;

  bool isNull() const;
  bool isBool() const;
  bool isInt() const;
  bool isDouble() const;
  bool isNumber() const;
  bool isString() const;
  bool isArray() const;
  bool isObject() const;

  bool asBool() const;
  int64_t asInt() const;
  double asDouble() const;
  const std::string& asString() const;
  const JsonArray& asArray() const;
  JsonArray& asArray();
  const JsonObject& asObject() const;
  JsonObject& asObject();

  // Object / Array accessors
  const JsonElement& operator[](const std::string& key) const;
  JsonElement& operator[](const std::string& key);
  const JsonElement& operator[](size_t index) const;
  JsonElement& operator[](size_t index);

  bool contains(const std::string& key) const;
  size_t size() const;

  // Serialization (iterative stack to handle arbitrarily deep nesting)
  std::string serialize(bool pretty = false) const;

  // Direct single-pass LR Shift-Reduce Parser
  static bool parse(std::string_view input, JsonElement& outResult, std::string* outError = nullptr);

private:
  Storage data_;
  static const JsonElement nullElement_;
};

} // namespace json
