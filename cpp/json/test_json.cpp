#include "json.h"

#include <iostream>
#include <vector>
#include <string>
#include <chrono>
#include <iomanip>
#include <cassert>

namespace {

using Clock = std::chrono::high_resolution_clock;

double elapsedSeconds(const Clock::time_point& start, const Clock::time_point& end) {
  return std::chrono::duration<double>(end - start).count();
}

double toMB(size_t bytes) {
  return static_cast<double>(bytes) / (1024.0 * 1024.0);
}

void printSpeed(const std::string& opName, size_t bytes, double seconds) {
  double mb = toMB(bytes);
  double speed = (seconds > 0.0) ? (mb / seconds) : 0.0;
  std::cout << "    " << opName << ": "
            << std::fixed << std::setprecision(2) << mb << " MB in "
            << std::setprecision(4) << seconds << " s ("
            << std::setprecision(2) << speed << " MB/s)\n";
}

} // namespace

// ============================================================================
// Part 1: Correctness Unit Tests
// ============================================================================

void testSimpleScalarAndObjectParsing() {
  std::cout << "  Testing simple scalar and object parsing...\n";
  std::string text = R"({"name": "Games Portal", "version": 1, "active": true, "ratio": 1.5, "extra": null})";
  json::JsonElement el;
  std::string err;
  bool ok = json::JsonElement::parse(text, el, &err);
  if (!ok) {
    std::cerr << "[-] testSimpleScalarAndObjectParsing failed: " << err << "\n";
    assert(false);
  }

  assert(el.isObject());
  const json::JsonObject& obj = el.asObject();
  assert(obj.find("name") != obj.end());
  assert(el["name"].asString() == "Games Portal");
  assert(el["version"].asInt() == 1);
  assert(el["active"].asBool() == true);
  assert(el["ratio"].asDouble() == 1.5);
  assert(el["extra"].isNull());
  std::cout << "  [✓] testSimpleScalarAndObjectParsing passed\n";
}

void testNestedArraysAndDevToolsPayloads() {
  std::cout << "  Testing nested arrays and DevTools payload parsing...\n";
  std::string text = R"([
    {
      "id": "PAGE_1",
      "title": "Spider Solitaire",
      "url": "https://localhost:8166/public_html/games/spider/index.html",
      "scores": [10, 20, 30]
    },
    {
      "id": "PAGE_2",
      "title": "Emily's Reversi",
      "url": "https://localhost:8166/public_html/games/reversiemily/emily.html",
      "scores": []
    }
  ])";

  json::JsonElement el;
  std::string err;
  bool ok = json::JsonElement::parse(text, el, &err);
  if (!ok) {
    std::cerr << "[-] testNestedArraysAndDevToolsPayloads failed: " << err << "\n";
    assert(false);
  }

  assert(el.isArray());
  const json::JsonArray& arr = el.asArray();
  assert(arr.size() == 2);
  assert((*arr[0])["title"].asString() == "Spider Solitaire");
  assert((*arr[0])["scores"].isArray());
  const json::JsonArray& scores = (*arr[0])["scores"].asArray();
  assert(scores.size() == 3);
  assert(scores[1]->asInt() == 20);
  assert((*arr[1])["scores"].size() == 0);
  std::cout << "  [✓] testNestedArraysAndDevToolsPayloads passed\n";
}

void testEscapedStringsAndSerializationRoundTrip() {
  std::cout << "  Testing escaped strings and serialization round-trip...\n";
  {
    std::string text = R"({"msg": "Hello\nWorld!\t\"Quotes\" and \u2660 spade symbol"})";
    json::JsonElement el;
    std::string err;
    bool ok = json::JsonElement::parse(text, el, &err);
    if (!ok) {
      std::cerr << "[-] String escape test failed: " << err << "\n";
      assert(false);
    }
    assert(el["msg"].asString().find("Quotes") != std::string::npos);
    assert(el["msg"].asString().find("\n") != std::string::npos);
  }

  {
    std::string text = R"({"alpha":123,"beta":[true,false,null],"gamma":{"nested":"value"}})";
    json::JsonElement el;
    bool ok = json::JsonElement::parse(text, el);
    assert(ok);

    std::string serialized = el.serialize(false);
    json::JsonElement el2;
    bool ok2 = json::JsonElement::parse(serialized, el2);
    assert(ok2);

    assert(el2["alpha"].asInt() == 123);
    assert(el2["beta"][0].asBool() == true);
    assert(el2["beta"][2].isNull());
    assert(el2["gamma"]["nested"].asString() == "value");
  }
  std::cout << "  [✓] testEscapedStringsAndSerializationRoundTrip passed\n";
}

void testReferenceStabilityAcrossReallocations() {
  std::cout << "  Testing reference stability across container growth...\n";

  // 1. JsonArray: take reference to arr[0], append thousands of elements, interact with arr[0] via reference
  {
    json::JsonElement arr(json::JsonArray{});
    arr[0] = 42;
    arr[1] = 99;
    json::JsonElement& ref0 = arr[0];

    // Force massive vector reallocations by expanding to 10,000 elements
    for (size_t i = 2; i < 10000; ++i) {
      arr[i] = static_cast<int>(i * 2);
    }

    // Verify reading through original reference
    assert(ref0.asInt() == 42);

    // Mutate through original reference
    ref0 = "updated_through_reference";

    // Verify reflected in container
    assert(arr[0].asString() == "updated_through_reference");
    assert(arr[9999].asInt() == 19998);
  }

  // 2. JsonObject: take reference to obj["first_key"], insert thousands of elements, interact with ref
  {
    json::JsonElement obj(json::JsonObject{});
    obj["first_key"] = 100;
    json::JsonElement& refKey = obj["first_key"];

    // Insert thousands of new keys causing tree rebalancing and node insertions
    for (size_t i = 0; i < 10000; ++i) {
      obj["key_" + std::to_string(i)] = static_cast<int>(i);
    }

    // Verify reading through original reference
    assert(refKey.asInt() == 100);

    // Mutate through original reference
    refKey = "updated_object_value";

    // Verify reflected in container
    assert(obj["first_key"].asString() == "updated_object_value");
    assert(obj["key_5000"].asInt() == 5000);
  }

  std::cout << "  [✓] testReferenceStabilityAcrossReallocations passed\n";
}

// ============================================================================
// Part 2: Heavy Stress Benchmarks in Two Distinct Phases:
//   Phase 1: Generate Test Inputs via Dedicated Helper Methods
//   Phase 2: Parse, Benchmark & Verify
// ============================================================================

struct BenchmarkInput {
  std::string testName;
  std::string sample;
  std::string jsonString;
};

// Generator 1: Returns BenchmarkInput directly for a string array
BenchmarkInput generateStringArrayBenchmarkInput(size_t count) {
  std::string sample = "[\"str_0\",\"str_1\",\"str_2\"]";
  std::string json;
  json.reserve(count * 12 + 10);
  json += '[';
  for (size_t i = 0; i < count; ++i) {
    if (i > 0) {
      json += ',';
    }
    json += "\"str_";
    json += std::to_string(i);
    json += '"';
  }
  json += ']';
  return {
    std::to_string(count) + "-Element String Array",
    std::move(sample),
    std::move(json)
  };
}

// Generator 2: Returns BenchmarkInput directly for a doubled object
BenchmarkInput generateDoubledObjectBenchmarkInput(size_t targetBytes) {
  std::string sample = "{\"a\":{\"a\":true,\"b\":123},\"b\":{\"a\":true,\"b\":123}}";
  std::string current = "{\"a\":true,\"b\":123}";
  while (current.size() < targetBytes) {
    std::string next;
    next.reserve(current.size() * 2 + 32);
    next += "{\"a\":";
    next += current;
    next += ",\"b\":";
    next += current;
    next += "}";
    current = std::move(next);
  }
  return {
    "Doubled Object (> 5MB)",
    std::move(sample),
    std::move(current)
  };
}

// Helper: Generates deeply nested JSON string of given depth
std::string generateDeepNestedObjectString(size_t depth) {
  std::string json;
  json.reserve(depth * 6 + 10);
  for (size_t i = 0; i < depth; ++i) {
    json += "{\"a\":";
  }
  json += "1";
  for (size_t i = 0; i < depth; ++i) {
    json += '}';
  }
  return json;
}

// Generator 3: Returns BenchmarkInput directly for a deeply nested object
BenchmarkInput generateDeepNestedObjectBenchmarkInput(size_t targetDepth, size_t sampleDepth) {
  std::string sample = generateDeepNestedObjectString(sampleDepth);
  std::string json = generateDeepNestedObjectString(targetDepth);
  return {
    std::to_string(targetDepth) + "-Deep Nested Object",
    std::move(sample),
    std::move(json)
  };
}

// Generates benchmark test inputs
std::vector<BenchmarkInput> generateBenchmarkInputs() {
  std::cout << "\n[--- Phase 1: Generating Benchmark Test Inputs ---]\n";

  std::vector<BenchmarkInput> inputs = {
    generateStringArrayBenchmarkInput(5000000),
    generateDoubledObjectBenchmarkInput(5 * 1024 * 1024),
    generateDeepNestedObjectBenchmarkInput(5000000, 3)
  };

  std::cout << "  [✓] Generated " << inputs.size() << " benchmark inputs.\n";
  return inputs;
}

// Phase 2: Single unified method taking a BenchmarkInput struct
void runBenchmarkParsingAndSerialization(const BenchmarkInput& input) {
  std::cout << "\n[=== Benchmark: " << input.testName << " ("
            << toMB(input.jsonString.size()) << " MB) ===]\n";
  std::cout << "  Sample: " << input.sample << "\n";
  json::JsonElement root;
  std::string err;

  auto parseStart = Clock::now();
  bool ok = json::JsonElement::parse(input.jsonString, root, &err);
  auto parseEnd = Clock::now();
  if (!ok) {
    std::cerr << "[-] Benchmark parse failed for '" << input.testName << "': " << err << "\n";
    assert(false);
  }
  printSpeed("Parse", input.jsonString.size(), elapsedSeconds(parseStart, parseEnd));

  auto serStart = Clock::now();
  std::string serialized = root.serialize(false);
  auto serEnd = Clock::now();
  assert(serialized.size() == input.jsonString.size());
  printSpeed("Serialize", serialized.size(), elapsedSeconds(serStart, serEnd));
  std::cout << "  [✓] Benchmark '" << input.testName << "' complete!\n";
}

int main() {
  std::cout << "========================================================\n"
            << "  JsonElement Correctness & Speed Benchmark Tests       \n"
            << "========================================================\n";

  std::cout << "\n[--- Part 1: Correctness Tests ---]\n";
  testSimpleScalarAndObjectParsing();
  testNestedArraysAndDevToolsPayloads();
  testEscapedStringsAndSerializationRoundTrip();
  testReferenceStabilityAcrossReallocations();

  // Part 2: Generate inputs via helpers, then run each benchmark through the single method
  std::vector<BenchmarkInput> inputs = generateBenchmarkInputs();
  std::cout << "\n[--- Phase 2: Parsing & Serialization Benchmarks ---]\n";
  for (const auto& input : inputs) {
    runBenchmarkParsingAndSerialization(input);
  }

  std::cout << "\n[+] All tests and benchmarks passed successfully!\n";
  return 0;
}
