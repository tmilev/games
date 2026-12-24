#include "artworks_api.h"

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

struct ExistingArtworkMatch {
  std::string id;
  int64_t dataUrlSize = 0;
};

constexpr size_t kMaxArtworksPerUser = 500;

ExistingArtworkMatch findExistingArtworkByName(
  database::Database& db,
  const std::string& userId,
  const std::string& name
) {
  ExistingArtworkMatch match;
  std::vector<json::JsonElement> existing = db.find(
    database::QueryFind("artworks", "userId", json::JsonElement(userId), kMaxArtworksPerUser)
  );
  for (size_t i = 0; i < existing.size(); ++i) {
    if (existing[i].contains("name") && existing[i]["name"].isString() &&
        existing[i]["name"].asString() == name) {
      if (existing[i].contains("id") && existing[i]["id"].isString()) {
        match.id = existing[i]["id"].asString();
      }
      if (existing[i].contains("dataUrl") && existing[i]["dataUrl"].isString()) {
        match.dataUrlSize = static_cast<int64_t>(existing[i]["dataUrl"].asString().size());
      }
      return match;
    }
  }
  return match;
}

}  // namespace

void ArtworksApiHandler::registerIndexes(database::Database& db) {
  db.registerIndex("artworks", "userId");
}

bool ArtworksApiHandler::handleRequest(
  const IncomingRequest& request,
  const std::string& decodedPath,
  const ApiContext& context,
  int& statusOut,
  std::string& responseBodyOut
) {
  const std::string& method = request.method();
  if (decodedPath == "/api/artworks" && method == "POST") {
    return this->handleSaveArtwork(
      context.authenticatedUserId, request.body(), context.db, statusOut, responseBodyOut
    );
  }
  if (decodedPath == "/api/artworks" && method == "GET") {
    return this->handleListArtworks(
      context.authenticatedUserId, context.db, statusOut, responseBodyOut
    );
  }
  if (decodedPath == "/api/artworks" && method == "DELETE") {
    return this->handleDeleteArtwork(
      context.authenticatedUserId, request.body(), context.db, statusOut, responseBodyOut
    );
  }
  return false;
}

bool ArtworksApiHandler::handleSaveArtwork(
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
      !requestJson.contains("dataUrl") || !requestJson["dataUrl"].isString()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing name or dataUrl.");
    return true;
  }
  const std::string& name = requestJson["name"].asString();
  const std::string& dataUrl = requestJson["dataUrl"].asString();
  if (name.empty() || name.size() > 128) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid artwork name.");
    return true;
  }
  const std::string prefix = "data:image/png;base64,";
  if (dataUrl.rfind(prefix, 0) != 0 ||
      static_cast<int64_t>(dataUrl.size()) > db.maxBytesPerFile()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid or oversized PNG dataUrl.");
    return true;
  }

  const int64_t maxBytesPerUser = db.maxBytesPerUser();
  std::vector<json::JsonElement> users = db.find(
    database::QueryFind("users", "id", json::JsonElement(userId), 1)
  );
  int64_t currentBytesUsed = 0;
  if (!users.empty() && users[0].contains("bytesUsed") && users[0]["bytesUsed"].isNumber()) {
    currentBytesUsed = users[0]["bytesUsed"].asInt();
  }

  ExistingArtworkMatch existingMatch = findExistingArtworkByName(db, userId, name);

  int64_t newBytesUsed = std::max<int64_t>(0, currentBytesUsed - existingMatch.dataUrlSize) +
    static_cast<int64_t>(dataUrl.size());
  if (newBytesUsed > maxBytesPerUser) {
    statusOut = 413;
    responseBodyOut = makeJsonError("Artwork storage quota (32 MB) exceeded.");
    return true;
  }

  if (!existingMatch.id.empty()) {
    database::QueryFind byId("artworks", "id", json::JsonElement(existingMatch.id), 1);
    database::QueryUpdate updateQuery;
    updateQuery.fields.push_back({{"dataUrl"}, json::JsonElement(dataUrl)});
    if (requestJson.contains("width") && requestJson["width"].isNumber()) {
      updateQuery.fields.push_back({{"width"}, requestJson["width"]});
    }
    if (requestJson.contains("height") && requestJson["height"].isNumber()) {
      updateQuery.fields.push_back({{"height"}, requestJson["height"]});
    }
    updateQuery.fields.push_back({{"updatedAt"}, json::JsonElement(static_cast<int64_t>(std::time(nullptr)))});
    db.update(byId, updateQuery);
  } else {
    json::JsonElement doc(json::JsonObject{});
    doc["userId"] = json::JsonElement(userId);
    doc["name"] = json::JsonElement(name);
    doc["dataUrl"] = json::JsonElement(dataUrl);
    if (requestJson.contains("width") && requestJson["width"].isNumber()) {
      doc["width"] = requestJson["width"];
    }
    if (requestJson.contains("height") && requestJson["height"].isNumber()) {
      doc["height"] = requestJson["height"];
    }
    doc["updatedAt"] = json::JsonElement(static_cast<int64_t>(std::time(nullptr)));

    std::string dbErr;
    if (!db.insert("artworks", doc, &dbErr)) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Failed to save artwork.");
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

bool ArtworksApiHandler::handleListArtworks(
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
    database::QueryFind("artworks", "userId", json::JsonElement(userId), kMaxArtworksPerUser)
  );
  json::JsonArray artworksArray;
  for (size_t i = 0; i < docs.size(); ++i) {
    json::JsonElement entry(json::JsonObject{});
    if (docs[i].contains("id")) {
      entry["id"] = docs[i]["id"];
    }
    if (docs[i].contains("name")) {
      entry["name"] = docs[i]["name"];
    }
    if (docs[i].contains("dataUrl")) {
      entry["dataUrl"] = docs[i]["dataUrl"];
    }
    if (docs[i].contains("width")) {
      entry["width"] = docs[i]["width"];
    }
    if (docs[i].contains("height")) {
      entry["height"] = docs[i]["height"];
    }
    if (docs[i].contains("updatedAt")) {
      entry["updatedAt"] = docs[i]["updatedAt"];
    }
    artworksArray.push_back(std::make_unique<json::JsonElement>(std::move(entry)));
  }

  json::JsonElement resp(json::JsonObject{});
  resp["ok"] = json::JsonElement(true);
  resp["artworks"] = json::JsonElement(std::move(artworksArray));
  statusOut = 200;
  responseBodyOut = resp.serialize(false);
  return true;
}

bool ArtworksApiHandler::handleDeleteArtwork(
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
    responseBodyOut = makeJsonError("Missing artwork id.");
    return true;
  }
  const std::string& id = requestJson["id"].asString();

  std::vector<json::JsonElement> docs = db.find(
    database::QueryFind("artworks", "id", json::JsonElement(id), 1)
  );
  if (docs.empty() || !docs[0].contains("userId") || !docs[0]["userId"].isString() ||
      docs[0]["userId"].asString() != userId) {
    statusOut = 404;
    responseBodyOut = makeJsonError("Artwork not found.");
    return true;
  }

  int64_t oldSize = 0;
  if (docs[0].contains("dataUrl") && docs[0]["dataUrl"].isString()) {
    oldSize = static_cast<int64_t>(docs[0]["dataUrl"].asString().size());
  }

  db.remove(database::QueryFind("artworks", "id", json::JsonElement(id), 1));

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
