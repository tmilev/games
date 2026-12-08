#include "database.h"

#include <cerrno>
#include <cstdio>
#include <cstring>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <sstream>

namespace fs = std::filesystem;

namespace database {

Database::Database(std::string rootDir, std::string backupRootDir)
    : rootDir_(std::move(rootDir)),
      backupRootDir_(std::move(backupRootDir)) {}

Database::~Database() {
  this->stopBackupThread();
}

bool Database::isValidName(const std::string& name) {
  if (name.empty() || name == "." || name == "..") {
    return false;
  }
  for (size_t i = 0; i < name.size(); ++i) {
    char ch = name[i];
    if (ch == '/' || ch == '\\') {
      return false;
    }
  }
  return true;
}

std::string Database::generateRandomId() {
  unsigned char bytes[32]{};
  std::ifstream urandom("/dev/urandom", std::ios::in | std::ios::binary);
  if (urandom.is_open()) {
    urandom.read(reinterpret_cast<char*>(bytes), sizeof(bytes));
  }
  static const char hexDigits[] = "0123456789abcdef";
  std::string id;
  id.reserve(64);
  for (size_t i = 0; i < sizeof(bytes); ++i) {
    id.push_back(hexDigits[(bytes[i] >> 4) & 0x0F]);
    id.push_back(hexDigits[bytes[i] & 0x0F]);
  }
  return id;
}

std::string Database::indexPath(const std::string& collection) const {
  return (fs::path(this->rootDir_) / (collection + ".json")).string();
}

std::string Database::documentPath(
  const std::string& collection,
  const std::string& id
) const {
  return (fs::path(this->rootDir_) / collection / (id + ".json")).string();
}

bool Database::writeJsonAtomic(
  const std::string& targetPath,
  const json::JsonElement& doc,
  std::string* errorOut
) const {
  std::error_code ec;
  fs::path parent = fs::path(targetPath).parent_path();
  if (!parent.empty()) {
    fs::create_directories(parent, ec);
    if (ec) {
      if (errorOut != nullptr) {
        *errorOut = "Failed to create directory: " + ec.message();
      }
      return false;
    }
  }

  std::string tempPath = targetPath + ".tmp";
  {
    std::ofstream output(tempPath, std::ios::out | std::ios::binary | std::ios::trunc);
    if (!output.is_open()) {
      if (errorOut != nullptr) {
        *errorOut = std::string("Failed to open temp file: ") + std::strerror(errno);
      }
      return false;
    }

    std::string serialized = doc.serialize(true);
    output.write(serialized.data(), static_cast<std::streamsize>(serialized.size()));
    output.write("\n", 1);
    output.flush();
    if (!output.good()) {
      if (errorOut != nullptr) {
        *errorOut = "Failed to write file.";
      }
      return false;
    }
  }

  if (std::rename(tempPath.c_str(), targetPath.c_str()) != 0) {
    if (errorOut != nullptr) {
      *errorOut = std::string("Failed to rename file: ") + std::strerror(errno);
    }
    return false;
  }
  return true;
}

bool Database::loadCollectionIndex(
  const std::string& collection,
  const std::string& path,
  std::string* errorOut
) {
  std::ifstream input(path, std::ios::in | std::ios::binary);
  if (!input.is_open()) {
    if (errorOut != nullptr) {
      *errorOut = "Failed to open index file: " + path;
    }
    return false;
  }

  std::ostringstream buffer;
  buffer << input.rdbuf();
  std::string parseError;
  json::JsonElement parsed;
  if (!json::JsonElement::parse(buffer.str(), parsed, &parseError) || !parsed.isObject()) {
    if (errorOut != nullptr) {
      *errorOut = "Failed to parse index " + path + ": " + parseError;
    }
    return false;
  }

  CollectionState& state = this->collections_[collection];

  const json::JsonObject& fields = parsed.asObject();
  for (auto fieldIt = fields.begin(); fieldIt != fields.end(); ++fieldIt) {
    if (fieldIt->second == nullptr || !fieldIt->second->isObject()) {
      continue;
    }
    std::vector<std::string> keyPath = Database::splitKeyPath(fieldIt->first);
    const json::JsonObject& docMap = fieldIt->second->asObject();
    std::unordered_map<std::string, std::string>& forward = state.forwardIndex[keyPath];
    std::unordered_map<std::string, std::unordered_set<std::string>>& inverted =
      state.invertedIndex[keyPath];

    for (auto docIt = docMap.begin(); docIt != docMap.end(); ++docIt) {
      if (docIt->second == nullptr) {
        continue;
      }
      std::string serializedVal = docIt->second->serialize(false);
      forward[docIt->first] = serializedVal;
      inverted[serializedVal].insert(docIt->first);
    }
  }
  return true;
}

bool Database::writeCollectionIndex(
  const std::string& collection,
  const CollectionState& state,
  std::string* errorOut
) const {
  json::JsonElement indexDoc(json::JsonObject{});
  for (auto fieldIt = state.forwardIndex.begin(); fieldIt != state.forwardIndex.end(); ++fieldIt) {
    json::JsonElement fieldObj(json::JsonObject{});
    for (auto docIt = fieldIt->second.begin(); docIt != fieldIt->second.end(); ++docIt) {
      json::JsonElement val;
      std::string err;
      if (json::JsonElement::parse(docIt->second, val, &err)) {
        fieldObj[docIt->first] = std::move(val);
      }
    }
    indexDoc[Database::joinKeyPath(fieldIt->first)] = std::move(fieldObj);
  }
  return this->writeJsonAtomic(this->indexPath(collection), indexDoc, errorOut);
}

bool Database::load(std::string* errorOut) {
  std::unique_lock<std::shared_mutex> lock(this->mutex_);
  if (this->loaded_) {
    if (errorOut != nullptr) {
      *errorOut = "Database already loaded.";
    }
    return false;
  }
  this->loaded_ = true;

  std::error_code ec;
  if (!fs::exists(this->rootDir_, ec)) {
    return true;
  }
  if (!fs::is_directory(this->rootDir_, ec)) {
    if (errorOut != nullptr) {
      *errorOut = "Database root path is not a directory.";
    }
    return false;
  }

  for (const fs::directory_entry& entry : fs::directory_iterator(this->rootDir_, ec)) {
    if (ec) {
      if (errorOut != nullptr) {
        *errorOut = "Failed to iterate database directory: " + ec.message();
      }
      return false;
    }
    if (!entry.is_regular_file() || entry.path().extension() != ".json") {
      continue;
    }
    std::string collection = entry.path().stem().string();
    if (!this->loadCollectionIndex(collection, entry.path().string(), errorOut)) {
      return false;
    }
  }
  return true;
}

void Database::registerIndex(
  const std::string& collection,
  const std::string& field
) {
  std::unique_lock<std::shared_mutex> lock(this->mutex_);
  CollectionState& state = this->collections_[collection];
  std::vector<std::string> keyPath = Database::splitKeyPath(field);
  state.forwardIndex[keyPath];
  state.invertedIndex[keyPath];
}

bool Database::readDocument(
  const std::string& collection,
  const std::string& id,
  CollectionState& state,
  json::JsonElement& outDoc
) const {
  auto cacheIt = state.cache.find(id);
  if (cacheIt != state.cache.end()) {
    outDoc = cacheIt->second;
    return true;
  }

  std::string path = this->documentPath(collection, id);
  std::ifstream input(path, std::ios::in | std::ios::binary);
  if (!input.is_open()) {
    return false;
  }
  std::ostringstream buffer;
  buffer << input.rdbuf();
  std::string parseError;
  json::JsonElement parsed;
  if (!json::JsonElement::parse(buffer.str(), parsed, &parseError) || !parsed.isObject()) {
    return false;
  }
  state.cache[id] = parsed;
  outDoc = std::move(parsed);
  return true;
}

bool Database::insert(
  const std::string& collection,
  const json::JsonElement& document,
  std::string* errorOut
) {
  if (!Database::isValidName(collection)) {
    if (errorOut != nullptr) {
      *errorOut = "Invalid collection name.";
    }
    return false;
  }
  if (!document.isObject()) {
    if (errorOut != nullptr) {
      *errorOut = "Document must be a JSON object.";
    }
    return false;
  }

  std::unique_lock<std::shared_mutex> lock(this->mutex_);
  json::JsonElement docCopy(document);
  std::string id;
  if (docCopy.contains("id") && docCopy["id"].isString()) {
    id = docCopy["id"].asString();
  } else {
    id = Database::generateRandomId();
    docCopy["id"] = json::JsonElement(id);
  }

  if (!Database::isValidName(id)) {
    if (errorOut != nullptr) {
      *errorOut = "Invalid document id.";
    }
    return false;
  }

  if (!this->writeJsonAtomic(this->documentPath(collection, id), docCopy, errorOut)) {
    return false;
  }

  CollectionState& state = this->collections_[collection];
  std::vector<std::string> idKey{"id"};
  state.forwardIndex[idKey][id] = json::JsonElement(id).serialize(false);
  state.invertedIndex[idKey][json::JsonElement(id).serialize(false)].insert(id);

  for (auto fieldIt = state.forwardIndex.begin(); fieldIt != state.forwardIndex.end(); ++fieldIt) {
    const std::vector<std::string>& keyPath = fieldIt->first;
    if (keyPath.size() == 1 && keyPath[0] == "id") {
      continue;
    }
    const json::JsonElement* val = Database::resolveNested(docCopy, keyPath);
    if (val != nullptr) {
      std::string serializedVal = val->serialize(false);
      fieldIt->second[id] = serializedVal;
      state.invertedIndex[keyPath][serializedVal].insert(id);
    }
  }

  state.cache[id] = std::move(docCopy);
  return this->writeCollectionIndex(collection, state, errorOut);
}

std::vector<std::string> Database::findMatchingIds(
  const QueryFind& query,
  const CollectionState& state
) const {
  std::vector<std::string> ids;
  auto invFieldIt = state.invertedIndex.find(query.nestedKeys);
  if (invFieldIt == state.invertedIndex.end()) {
    return ids;
  }
  auto valIt = invFieldIt->second.find(query.exactValue.serialize(false));
  if (valIt == invFieldIt->second.end()) {
    return ids;
  }
  for (auto idIt = valIt->second.begin(); idIt != valIt->second.end(); ++idIt) {
    ids.push_back(*idIt);
    if (query.requireSingle && ids.size() > 1) {
      return {};
    }
    if (!query.requireSingle && query.maxItems > 0 && ids.size() >= query.maxItems) {
      break;
    }
  }
  return ids;
}

std::vector<std::string> Database::listIndexedValues(
  const std::string& collection,
  const std::string& field,
  size_t limit,
  size_t* totalCountOut
) const {
  std::vector<std::string> values;
  if (totalCountOut != nullptr) {
    *totalCountOut = 0;
  }
  std::shared_lock<std::shared_mutex> lock(this->mutex_);
  auto collIt = this->collections_.find(collection);
  if (collIt == this->collections_.end()) {
    return values;
  }
  auto fieldIt = collIt->second.forwardIndex.find(Database::splitKeyPath(field));
  if (fieldIt == collIt->second.forwardIndex.end()) {
    return values;
  }
  if (totalCountOut != nullptr) {
    *totalCountOut = fieldIt->second.size();
  }
  values.reserve(limit > 0 ? std::min(limit, fieldIt->second.size()) : fieldIt->second.size());
  for (auto docIt = fieldIt->second.begin(); docIt != fieldIt->second.end(); ++docIt) {
    if (limit > 0 && values.size() >= limit) {
      break;
    }
    json::JsonElement val;
    std::string err;
    if (json::JsonElement::parse(docIt->second, val, &err) && val.isString()) {
      values.push_back(val.asString());
    }
  }
  return values;
}

std::vector<json::JsonElement> Database::find(const QueryFind& query) const {
  std::vector<json::JsonElement> results;
  std::shared_lock<std::shared_mutex> lock(this->mutex_);

  auto collIt = this->collections_.find(query.collection);
  if (collIt == this->collections_.end()) {
    return results;
  }
  CollectionState& state = const_cast<CollectionState&>(collIt->second);
  std::vector<std::string> ids = this->findMatchingIds(query, state);
  for (size_t i = 0; i < ids.size(); ++i) {
    json::JsonElement doc;
    if (this->readDocument(query.collection, ids[i], state, doc)) {
      results.push_back(std::move(doc));
    }
  }
  return results;
}

bool Database::updateIndexesForDocument(
  const std::string& id,
  CollectionState& state,
  const QueryUpdate& updateQuery
) {
  bool indexDirty = false;
  for (size_t f = 0; f < updateQuery.fields.size(); ++f) {
    const UpdateField& field = updateQuery.fields[f];
    if (field.keys.empty()) {
      continue;
    }
    auto forwardIterator = state.forwardIndex.find(field.keys);
    if (forwardIterator == state.forwardIndex.end()) {
      continue;
    }
    auto oldIt = forwardIterator->second.find(id);
    if (oldIt != forwardIterator->second.end()) {
      state.invertedIndex[field.keys][oldIt->second].erase(id);
    }
    std::string newSerialized = field.value.serialize(false);
    forwardIterator->second[id] = newSerialized;
    state.invertedIndex[field.keys][newSerialized].insert(id);
    indexDirty = true;
  }
  return indexDirty;
}

bool Database::updateDocument(
  const std::string& collection,
  const std::string& id,
  CollectionState& state,
  const QueryUpdate& updateQuery,
  bool& indexDirty
) {
  json::JsonElement document;
  if (!this->readDocument(collection, id, state, document)) {
    return false;
  }
  for (size_t f = 0; f < updateQuery.fields.size(); ++f) {
    if (!Database::setNested(document, updateQuery.fields[f].keys, updateQuery.fields[f].value)) {
      return false;
    }
  }
  if (!this->writeJsonAtomic(this->documentPath(collection, id), document, nullptr)) {
    return false;
  }

  if (this->updateIndexesForDocument(id, state, updateQuery)) {
    indexDirty = true;
  }
  state.cache[id] = std::move(document);
  return true;
}

size_t Database::update(
  const QueryFind& findQuery,
  const QueryUpdate& updateQuery
) {
  std::unique_lock<std::shared_mutex> lock(this->mutex_);
  auto collIt = this->collections_.find(findQuery.collection);
  if (collIt == this->collections_.end()) {
    return 0;
  }

  CollectionState& state = collIt->second;
  std::vector<std::string> ids = this->findMatchingIds(findQuery, state);
  size_t updatedCount = 0;
  bool indexDirty = false;

  for (size_t i = 0; i < ids.size(); ++i) {
    if (this->updateDocument(findQuery.collection, ids[i], state, updateQuery, indexDirty)) {
      ++updatedCount;
    }
  }

  if (indexDirty) {
    this->writeCollectionIndex(findQuery.collection, state, nullptr);
  }
  return updatedCount;
}

size_t Database::remove(const QueryFind& query) {
  std::unique_lock<std::shared_mutex> lock(this->mutex_);
  auto collIt = this->collections_.find(query.collection);
  if (collIt == this->collections_.end()) {
    return 0;
  }

  CollectionState& state = collIt->second;
  std::vector<std::string> ids = this->findMatchingIds(query, state);
  size_t removedCount = 0;

  for (size_t i = 0; i < ids.size(); ++i) {
    const std::string& id = ids[i];
    std::string path = this->documentPath(query.collection, id);
    std::remove(path.c_str());
    state.cache.erase(id);

    for (auto fieldIt = state.forwardIndex.begin(); fieldIt != state.forwardIndex.end(); ++fieldIt) {
      auto docIt = fieldIt->second.find(id);
      if (docIt != fieldIt->second.end()) {
        state.invertedIndex[fieldIt->first][docIt->second].erase(id);
        fieldIt->second.erase(docIt);
      }
    }
    ++removedCount;
  }

  if (removedCount > 0) {
    this->writeCollectionIndex(query.collection, state, nullptr);
  }
  return removedCount;
}

std::string Database::joinKeyPath(const std::vector<std::string>& keys) {
  std::string joined;
  for (size_t i = 0; i < keys.size(); ++i) {
    if (i > 0) {
      joined += '.';
    }
    joined += keys[i];
  }
  return joined;
}

std::vector<std::string> Database::splitKeyPath(const std::string& path) {
  std::vector<std::string> keys;
  size_t start = 0;
  while (start <= path.size()) {
    size_t dot = path.find('.', start);
    if (dot == std::string::npos) {
      keys.push_back(path.substr(start));
      break;
    }
    keys.push_back(path.substr(start, dot - start));
    start = dot + 1;
  }
  return keys;
}

const json::JsonElement* Database::resolveNested(
  const json::JsonElement& document,
  const std::vector<std::string>& nestedKeys
) {
  const json::JsonElement* current = &document;
  for (size_t i = 0; i < nestedKeys.size(); ++i) {
    if (!current->isObject() || !current->contains(nestedKeys[i])) {
      return nullptr;
    }
    current = &(*current)[nestedKeys[i]];
  }
  return current;
}

bool Database::setNested(
  json::JsonElement& document,
  const std::vector<std::string>& nestedKeys,
  const json::JsonElement& value
) {
  if (nestedKeys.empty() || !document.isObject()) {
    return false;
  }
  json::JsonElement* current = &document;
  for (size_t i = 0; i + 1 < nestedKeys.size(); ++i) {
    const std::string& key = nestedKeys[i];
    if (!current->contains(key) || !(*current)[key].isObject()) {
      (*current)[key] = json::JsonElement(json::JsonObject{});
    }
    current = &(*current)[key];
  }
  (*current)[nestedKeys.back()] = value;
  return true;
}

bool Database::elementsEqual(
  const json::JsonElement& a,
  const json::JsonElement& b
) {
  if (a.type() != b.type()) {
    return false;
  }
  return a.serialize(false) == b.serialize(false);
}

bool Database::backup() const {
  std::shared_lock<std::shared_mutex> lock(this->mutex_);
  std::error_code ec;
  if (!fs::exists(this->rootDir_, ec)) {
    return true;
  }

  std::time_t now = std::time(nullptr);
  std::tm tmNow{};
  localtime_r(&now, &tmNow);
  std::ostringstream stamp;
  stamp << std::put_time(&tmNow, "%Y%m%d-%H%M%S");

  fs::path destDir = fs::path(this->backupRootDir_) / stamp.str();
  fs::create_directories(destDir, ec);
  if (ec) {
    return false;
  }

  fs::copy(
    this->rootDir_,
    destDir,
    fs::copy_options::recursive | fs::copy_options::overwrite_existing,
    ec
  );
  return !ec;
}

void Database::runBackupLoop() {
  while (this->backupSleeper_.sleepFor(this->backupInterval_)) {
    this->backup();
  }
}

void Database::startBackupThread() {
  this->stopBackupThread();
  this->backupSleeper_.reset();
  this->backupThread_ = std::thread(&Database::runBackupLoop, this);
}

void Database::stopBackupThread() {
  this->backupSleeper_.stop();
  if (this->backupThread_.joinable()) {
    this->backupThread_.join();
  }
}

}  // namespace database
