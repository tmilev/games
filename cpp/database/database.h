#pragma once

#include <chrono>
#include <cstddef>
#include <shared_mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <unordered_set>
#include <vector>

#include "../json/json.h"
#include "../time_utilities.h"

namespace database {

struct QueryFind {
  std::string collection;
  std::vector<std::string> nestedKeys;
  json::JsonElement exactValue;
  size_t maxItems = 0;
  bool requireSingle = false;

  QueryFind() = default;

  QueryFind(
    std::string collectionName,
    std::string key,
    json::JsonElement value,
    size_t limit = 0,
    bool requireSingleMatch = false
  )
      : collection(std::move(collectionName)),
        nestedKeys({std::move(key)}),
        exactValue(std::move(value)),
        maxItems(limit),
        requireSingle(requireSingleMatch) {}

  QueryFind(
    std::string collectionName,
    std::vector<std::string> keys,
    json::JsonElement value,
    size_t limit = 0,
    bool requireSingleMatch = false
  )
      : collection(std::move(collectionName)),
        nestedKeys(std::move(keys)),
        exactValue(std::move(value)),
        maxItems(limit),
        requireSingle(requireSingleMatch) {}
};

struct UpdateField {
  std::vector<std::string> keys;
  json::JsonElement value;
};

struct QueryUpdate {
  std::vector<UpdateField> fields;
};

class Database {
 public:
  explicit Database(
    std::string rootDir = "database/production",
    std::string backupRootDir = "database/backups"
  );
  ~Database();

  Database(const Database&) = delete;
  Database& operator=(const Database&) = delete;

  bool load(std::string* errorOut = nullptr);
  bool backup() const;
  int64_t maxBytesPerUser() const { return this->maxBytesPerUser_; }
  // For testing only.
  void setMaxBytesPerUserForTesting(int64_t maxBytes) { this->maxBytesPerUser_ = maxBytes; }
  int64_t maxBytesPerFile() const { return this->maxBytesPerFile_; }
  // For testing only.
  void setMaxBytesPerFileForTesting(int64_t maxBytes) { this->maxBytesPerFile_ = maxBytes; }
  // Starts a background thread that periodically calls `backup()`
  // every `interval` (default: 48 hours).
  //
  // Concurrency:
  // - Lifecycle: If a backup thread is already running, `startBackupThread()`
  //   stops and joins it before starting a new one. `~Database()` calls
  //   `stopBackupThread()` so shutdown never hangs waiting for `interval`.
  // - Sleep & wakeup: Uses `backupSleeper_` (`TimeUtilities::InterruptibleSleeper`)
  //   so `stopBackupThread()` wakes the worker immediately.
  // - Backup locking: `backup()` acquires a `std::shared_lock<std::shared_mutex>`
  //   on `mutex_`, allowing concurrent `find()` reads while blocking exclusive
  //   writes (`insert`, `update`, `remove`, `load`).
  void startBackupThread();
  void stopBackupThread();

  void registerIndex(
    const std::string& collection,
    const std::string& field
  );

  bool insert(
    const std::string& collection,
    const json::JsonElement& document,
    std::string* errorOut = nullptr
  );

  std::vector<json::JsonElement> find(const QueryFind& query) const;
  std::vector<std::string> listIndexedValues(
    const std::string& collection,
    const std::string& field,
    size_t limit = 0,
    size_t* totalCountOut = nullptr
  ) const;

  size_t update(
    const QueryFind& findQuery,
    const QueryUpdate& updateQuery
  );

  size_t remove(const QueryFind& query);

 private:
  struct StringVectorHash {
    size_t operator()(const std::vector<std::string>& keys) const {
      size_t h = keys.size();
      std::hash<std::string> strHash;
      for (size_t i = 0; i < keys.size(); ++i) {
        h ^= strHash(keys[i]) + 0x9e3779b9 + (h << 6) + (h >> 2);
      }
      return h;
    }
  };

  // In-memory index and lazy-loaded document cache for a single collection.
  struct CollectionState {
    // Map of forward indices: keyPath -> (docId -> serializedValue).
    // keyPath is the sequence of object keys from the document root to the indexed field,
    // and serializedValue is the compact JSON string from JsonElement::serialize(false).
    // Example. Suppose the collection is:
    // [
    //   {"id": "p1", "stats": {"score": 200}},
    //   {"id": "p2", "stats": {"score": 150}}
    // ]
    //   keyPath ["id"]             -> {"p1": "\"p1\"", "p2": "\"p2\""}
    //   keyPath ["stats", "score"] -> {"p1": "200",    "p2": "150"}
    std::unordered_map<
      std::vector<std::string>,
      std::unordered_map<std::string, std::string>,
      StringVectorHash
    > forwardIndex;
    // Map of inverted indices: keyPath -> (serializedValue -> set of docIds).
    // Shares the same keyPath and serializedValue representation as forwardIndex
    // for O(1) exact-match lookups.
    // For the same example collection:
    //   keyPath ["id"]             -> {"\"p1\"": {"p1"}, "\"p2\"": {"p2"}}
    //   keyPath ["stats", "score"] -> {"200": {"p1"},    "150": {"p2"}}
    std::unordered_map<
      std::vector<std::string>,
      std::unordered_map<std::string, std::unordered_set<std::string>>,
      StringVectorHash
    > invertedIndex;
    // Lazy-loaded document cache: docId -> parsed JsonElement document.
    mutable std::unordered_map<std::string, json::JsonElement> cache;
  };

  static const json::JsonElement* resolveNested(
    const json::JsonElement& document,
    const std::vector<std::string>& nestedKeys
  );
  static bool setNested(
    json::JsonElement& document,
    const std::vector<std::string>& nestedKeys,
    const json::JsonElement& value
  );
  static bool elementsEqual(
    const json::JsonElement& a,
    const json::JsonElement& b
  );
  static bool isValidName(const std::string& name);
  static std::string generateRandomId();

  std::string indexPath(const std::string& collection) const;
  std::string documentPath(
    const std::string& collection,
    const std::string& id
  ) const;

  bool loadCollectionIndex(
    const std::string& collection,
    const std::string& path,
    std::string* errorOut
  );
  bool writeCollectionIndex(
    const std::string& collection,
    const CollectionState& state,
    std::string* errorOut
  ) const;
  bool writeJsonAtomic(
    const std::string& targetPath,
    const json::JsonElement& doc,
    std::string* errorOut
  ) const;
  bool readDocument(
    const std::string& collection,
    const std::string& id,
    CollectionState& state,
    json::JsonElement& outDoc
  ) const;
  static std::string joinKeyPath(const std::vector<std::string>& keys);
  static std::vector<std::string> splitKeyPath(const std::string& path);
  std::vector<std::string> findMatchingIds(
    const QueryFind& query,
    const CollectionState& state
  ) const;
  bool updateIndexesForDocument(
    const std::string& id,
    CollectionState& state,
    const QueryUpdate& updateQuery
  );
  bool updateDocument(
    const std::string& collection,
    const std::string& id,
    CollectionState& state,
    const QueryUpdate& updateQuery,
    bool& indexDirty
  );
  void runBackupLoop();

  std::string rootDir_;
  std::string backupRootDir_;
  std::chrono::hours backupInterval_{48};
  mutable std::shared_mutex mutex_;
  std::unordered_map<std::string, CollectionState> collections_;
  bool loaded_ = false;
  int64_t maxBytesPerUser_ = 32LL * 1024 * 1024;
  int64_t maxBytesPerFile_ = 16LL * 1024 * 1024;
  TimeUtilities::InterruptibleSleeper backupSleeper_;
  std::thread backupThread_;
};

}  // namespace database
