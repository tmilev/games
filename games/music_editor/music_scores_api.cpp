#include "music_scores_api.h"

#include <algorithm>
#include <ctime>
#include <memory>
#include <vector>

#include "json/json.h"

namespace {

std::string makeJsonError(const std::string& message) {
  json::JsonElement err(json::JsonObject{});
  err["ok"] = json::JsonElement(false);
  err["error"] = json::JsonElement(message);
  return err.serialize(false);
}

struct ExistingScoreMatch {
  std::string id;
  int64_t payloadSize = 0;
};

constexpr size_t kMaxScoresPerUser = 200;

ExistingScoreMatch findExistingScoreByName(
  database::Database& db,
  const std::string& userId,
  const std::string& name
) {
  ExistingScoreMatch match;
  std::vector<json::JsonElement> existing = db.find(
    database::QueryFind("music_scores", "userId", json::JsonElement(userId), kMaxScoresPerUser)
  );
  for (size_t i = 0; i < existing.size(); ++i) {
    if (existing[i].contains("name") && existing[i]["name"].isString() &&
        existing[i]["name"].asString() == name) {
      if (existing[i].contains("id") && existing[i]["id"].isString()) {
        match.id = existing[i]["id"].asString();
      }
      if (existing[i].contains("steps")) {
        match.payloadSize = static_cast<int64_t>(existing[i]["steps"].serialize(false).size());
      }
      return match;
    }
  }
  return match;
}

}  // namespace

void MusicScoresApiHandler::registerIndexes(database::Database& db) {
  db.registerIndex("music_scores", "userId");
}

bool MusicScoresApiHandler::handleRequest(
  const IncomingRequest& request,
  const std::string& decodedPath,
  const ApiContext& context,
  int& statusOut,
  std::string& responseBodyOut
) {
  const std::string& method = request.method();
  if (decodedPath == "/api/music_scores" && method == "POST") {
    return this->handleSaveScore(
      context.authenticatedUserId, request.body(), context.db, statusOut, responseBodyOut
    );
  }
  if (decodedPath == "/api/music_scores" && method == "GET") {
    return this->handleListScores(
      context.authenticatedUserId, context.db, statusOut, responseBodyOut
    );
  }
  if (decodedPath == "/api/music_scores" && method == "DELETE") {
    return this->handleDeleteScore(
      context.authenticatedUserId, request.body(), context.db, statusOut, responseBodyOut
    );
  }
  return false;
}

bool MusicScoresApiHandler::handleSaveScore(
  const std::string& userId,
  const std::string& body,
  database::Database& db,
  int& statusOut,
  std::string& responseBodyOut
) {
  if (userId.empty()) {
    statusOut = 401;
    responseBodyOut = makeJsonError("Authentication required.");
    return true;
  }

  json::JsonElement requestJson;
  std::string parseErr;
  if (!json::JsonElement::parse(body, requestJson, &parseErr) || !requestJson.isObject()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid JSON body.");
    return true;
  }
  if (!requestJson.contains("name") || !requestJson["name"].isString() ||
      !requestJson.contains("steps") || !requestJson["steps"].isArray()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing name or steps array.");
    return true;
  }

  const std::string& name = requestJson["name"].asString();
  if (name.empty() || name.size() > 128) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid score name.");
    return true;
  }

  const json::JsonElement& steps = requestJson["steps"];
  if (steps.asArray().empty()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Score steps array cannot be empty.");
    return true;
  }

  std::string serializedSteps = steps.serialize(false);
  if (static_cast<int64_t>(serializedSteps.size()) > db.maxBytesPerFile()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Oversized score payload.");
    return true;
  }

  double stepSec = 0.45;
  if (requestJson.contains("stepSec") && requestJson["stepSec"].isNumber()) {
    stepSec = requestJson["stepSec"].asDouble();
    if (stepSec <= 0.05 || stepSec > 5.0) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Invalid stepSec duration.");
      return true;
    }
  }

  const int64_t maxBytesPerUser = db.maxBytesPerUser();
  std::vector<json::JsonElement> users = db.find(
    database::QueryFind("users", "id", json::JsonElement(userId), 1)
  );
  int64_t currentBytesUsed = 0;
  if (!users.empty() && users[0].contains("bytesUsed") && users[0]["bytesUsed"].isNumber()) {
    currentBytesUsed = users[0]["bytesUsed"].asInt();
  }

  ExistingScoreMatch existingMatch = findExistingScoreByName(db, userId, name);
  int64_t newBytesUsed = std::max<int64_t>(0, currentBytesUsed - existingMatch.payloadSize) +
    static_cast<int64_t>(serializedSteps.size());
  if (newBytesUsed > maxBytesPerUser) {
    statusOut = 413;
    responseBodyOut = makeJsonError("Storage quota exceeded.");
    return true;
  }

  if (!existingMatch.id.empty()) {
    database::QueryFind byId("music_scores", "id", json::JsonElement(existingMatch.id), 1);
    database::QueryUpdate updateQuery;
    updateQuery.fields.push_back({{"stepSec"}, json::JsonElement(stepSec)});
    updateQuery.fields.push_back({{"steps"}, steps});
    updateQuery.fields.push_back({{"updatedAt"}, json::JsonElement(static_cast<int64_t>(std::time(nullptr)))});
    db.update(byId, updateQuery);
  } else {
    json::JsonElement doc(json::JsonObject{});
    doc["userId"] = json::JsonElement(userId);
    doc["name"] = json::JsonElement(name);
    doc["stepSec"] = json::JsonElement(stepSec);
    doc["steps"] = steps;
    doc["updatedAt"] = json::JsonElement(static_cast<int64_t>(std::time(nullptr)));

    std::string dbErr;
    if (!db.insert("music_scores", doc, &dbErr)) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Failed to save music score.");
      return true;
    }
  }

  if (!users.empty()) {
    db.update(
      database::QueryFind("users", "id", json::JsonElement(userId), 1),
      database::QueryUpdate{{{{"bytesUsed"}, json::JsonElement(newBytesUsed)}}}
    );
  }

  json::JsonElement resp(json::JsonObject{});
  resp["ok"] = json::JsonElement(true);
  statusOut = 200;
  responseBodyOut = resp.serialize(false);
  return true;
}

bool MusicScoresApiHandler::handleListScores(
  const std::string& userId,
  database::Database& db,
  int& statusOut,
  std::string& responseBodyOut
) {
  if (userId.empty()) {
    statusOut = 401;
    responseBodyOut = makeJsonError("Authentication required.");
    return true;
  }

  std::vector<json::JsonElement> docs = db.find(
    database::QueryFind("music_scores", "userId", json::JsonElement(userId), kMaxScoresPerUser)
  );
  json::JsonArray scoresArray;
  for (size_t i = 0; i < docs.size(); ++i) {
    json::JsonElement entry(json::JsonObject{});
    if (docs[i].contains("id")) {
      entry["id"] = docs[i]["id"];
    }
    if (docs[i].contains("name")) {
      entry["name"] = docs[i]["name"];
    }
    if (docs[i].contains("stepSec")) {
      entry["stepSec"] = docs[i]["stepSec"];
    }
    if (docs[i].contains("steps")) {
      entry["steps"] = docs[i]["steps"];
    }
    if (docs[i].contains("updatedAt")) {
      entry["updatedAt"] = docs[i]["updatedAt"];
    }
    scoresArray.push_back(std::make_unique<json::JsonElement>(std::move(entry)));
  }

  json::JsonElement resp(json::JsonObject{});
  resp["ok"] = json::JsonElement(true);
  resp["scores"] = json::JsonElement(std::move(scoresArray));
  statusOut = 200;
  responseBodyOut = resp.serialize(false);
  return true;
}

bool MusicScoresApiHandler::handleDeleteScore(
  const std::string& userId,
  const std::string& body,
  database::Database& db,
  int& statusOut,
  std::string& responseBodyOut
) {
  if (userId.empty()) {
    statusOut = 401;
    responseBodyOut = makeJsonError("Authentication required.");
    return true;
  }

  json::JsonElement requestJson;
  std::string parseErr;
  if (!json::JsonElement::parse(body, requestJson, &parseErr) || !requestJson.isObject() ||
      !requestJson.contains("id") || !requestJson["id"].isString()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing score id.");
    return true;
  }
  const std::string& id = requestJson["id"].asString();

  std::vector<json::JsonElement> docs = db.find(
    database::QueryFind("music_scores", "id", json::JsonElement(id), 1)
  );
  if (docs.empty() || !docs[0].contains("userId") || !docs[0]["userId"].isString() ||
      docs[0]["userId"].asString() != userId) {
    statusOut = 404;
    responseBodyOut = makeJsonError("Music score not found.");
    return true;
  }

  int64_t oldSize = 0;
  if (docs[0].contains("steps")) {
    oldSize = static_cast<int64_t>(docs[0]["steps"].serialize(false).size());
  }

  db.remove(database::QueryFind("music_scores", "id", json::JsonElement(id), 1));

  std::vector<json::JsonElement> users = db.find(
    database::QueryFind("users", "id", json::JsonElement(userId), 1)
  );
  if (!users.empty() && users[0].contains("bytesUsed") && users[0]["bytesUsed"].isNumber()) {
    int64_t newBytesUsed = std::max<int64_t>(0, users[0]["bytesUsed"].asInt() - oldSize);
    db.update(
      database::QueryFind("users", "id", json::JsonElement(userId), 1),
      database::QueryUpdate{{{{"bytesUsed"}, json::JsonElement(newBytesUsed)}}}
    );
  }

  json::JsonElement resp(json::JsonObject{});
  resp["ok"] = json::JsonElement(true);
  statusOut = 200;
  responseBodyOut = resp.serialize(false);
  return true;
}
