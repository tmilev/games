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

  QueryFind() = default;

  QueryFind(
    std::string collectionName,
    std::string key,
    json::JsonElement value,
    size_t limit = 0
  )
      : collection(std::move(collectionName)),
        nestedKeys({std::move(key)}),
        exactValue(std::move(value)),
        maxItems(limit) {}

  QueryFind(
    std::string collectionName,
    std::vector<std::string> keys,
    json::JsonElement value,
    size_t limit = 0
  )
      : collection(std::move(collectionName)),
        nestedKeys(std::move(keys)),
        exactValue(std::move(value)),
        maxItems(limit) {}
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
    const std::vector<std::string>& updateKeys,
    const json::JsonElement& newValue
  );

  size_t remove(const QueryFind& query);

 private:
  struct CollectionState {
    // field -> (docId -> serializedValue)
    std::unordered_map<std::string, std::unordered_map<std::string, std::string>> forwardIndex;
    // field -> (serializedValue -> set of docIds)
    std::unordered_map<std::string, std::unordered_map<std::string, std::unordered_set<std::string>>> invertedIndex;
    // Lazy-loaded document cache: docId -> document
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
  std::vector<std::string> findMatchingIds(
    const QueryFind& query,
    const CollectionState& state
  ) const;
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
