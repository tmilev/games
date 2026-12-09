#include "artworks_api.h"

#include <cassert>
#include <filesystem>
#include <iostream>
#include <string>
#include <vector>

#include "database/database.h"
#include "json/json.h"
#include "request.h"

namespace {

const char* kTestArtworksDbDir = "database/test_artworks_api";

IncomingRequest makeRequest(const std::string& method, const std::string& target, const std::string& body) {
  std::string rawHeaders = method + " " + target + " HTTP/1.1\r\n"
    "Host: localhost\r\n"
    "Content-Length: " + std::to_string(body.size()) + "\r\n";
  IncomingRequest req;
  int errStatus = 0;
  std::string errReason;
  std::string errBody;
  assert(req.parseHeaders(rawHeaders, errStatus, errReason, errBody));
  req.setBody(body);
  return req;
}

void initTestDb(database::Database& db, ArtworksApiHandler& handler) {
  db.registerIndex("users", "email");
  handler.registerIndexes(db);
  std::string err;
  assert(db.load(&err));
}

void testUnauthenticatedRejected() {
  std::filesystem::remove_all(kTestArtworksDbDir);
  database::Database db(kTestArtworksDbDir);
  ArtworksApiHandler handler;
  initTestDb(db, handler);

  ApiContext context{ db, "" };
  int status = 0;
  std::string body;

  IncomingRequest postReq = makeRequest("POST", "/api/artworks", "{\"name\":\"a.png\",\"dataUrl\":\"data:image/png;base64,AA==\"}");
  assert(handler.handleRequest(postReq, "/api/artworks", context, status, body));
  assert(status == 401);

  IncomingRequest getReq = makeRequest("GET", "/api/artworks", "");
  assert(handler.handleRequest(getReq, "/api/artworks", context, status, body));
  assert(status == 401);

  std::filesystem::remove_all(kTestArtworksDbDir);
}

void testValidationErrors() {
  std::filesystem::remove_all(kTestArtworksDbDir);
  database::Database db(kTestArtworksDbDir);
  ArtworksApiHandler handler;
  initTestDb(db, handler);

  ApiContext context{ db, "user-1" };
  int status = 0;
  std::string body;

  IncomingRequest badJson = makeRequest("POST", "/api/artworks", "{not-json");
  assert(handler.handleRequest(badJson, "/api/artworks", context, status, body));
  assert(status == 400);

  IncomingRequest missingFields = makeRequest("POST", "/api/artworks", "{\"name\":\"a.png\"}");
  assert(handler.handleRequest(missingFields, "/api/artworks", context, status, body));
  assert(status == 400);

  IncomingRequest badPrefix = makeRequest("POST", "/api/artworks", "{\"name\":\"a.png\",\"dataUrl\":\"data:image/jpeg;base64,AA==\"}");
  assert(handler.handleRequest(badPrefix, "/api/artworks", context, status, body));
  assert(status == 400);

  std::filesystem::remove_all(kTestArtworksDbDir);
}

void testSaveListAndBytesUsed() {
  std::filesystem::remove_all(kTestArtworksDbDir);
  database::Database db(kTestArtworksDbDir);
  ArtworksApiHandler handler;
  initTestDb(db, handler);

  std::string err;
  json::JsonElement user1(json::JsonObject{});
  user1["email"] = json::JsonElement("u1@example.com");
  assert(db.insert("users", user1, &err));
  std::vector<json::JsonElement> u1Docs = db.find(
    database::QueryFind("users", "email", json::JsonElement("u1@example.com"), 1)
  );
  assert(u1Docs.size() == 1);
  std::string user1Id = u1Docs[0]["id"].asString();

  const std::string dataUrl = "data:image/png;base64,iVBORw0KGgo=";
  ApiContext ctx1{ db, user1Id };
  int status = 0;
  std::string body;

  IncomingRequest saveReq = makeRequest(
    "POST",
    "/api/artworks",
    "{\"name\":\"hero.png\",\"dataUrl\":\"" + dataUrl + "\",\"width\":32,\"height\":32}"
  );
  assert(handler.handleRequest(saveReq, "/api/artworks", ctx1, status, body));
  assert(status == 200);

  // Verify bytesUsed updated on user1
  u1Docs = db.find(database::QueryFind("users", "id", json::JsonElement(user1Id), 1));
  assert(u1Docs.size() == 1);
  assert(u1Docs[0].contains("bytesUsed"));
  assert(u1Docs[0]["bytesUsed"].asInt() == static_cast<int64_t>(dataUrl.size()));

  // Verify user1 sees their artwork, and user2 does not
  IncomingRequest listReq = makeRequest("GET", "/api/artworks", "");
  assert(handler.handleRequest(listReq, "/api/artworks", ctx1, status, body));
  assert(status == 200);
  json::JsonElement parsed;
  assert(json::JsonElement::parse(body, parsed));
  assert(parsed["ok"].asBool());
  assert(parsed["artworks"].asArray().size() == 1);
  assert(parsed["artworks"].asArray()[0]->operator[]("name").asString() == "hero.png");

  ApiContext ctx2{ db, "other-user-id" };
  assert(handler.handleRequest(listReq, "/api/artworks", ctx2, status, body));
  assert(status == 200);
  assert(json::JsonElement::parse(body, parsed));
  assert(parsed["artworks"].asArray().empty());

  std::filesystem::remove_all(kTestArtworksDbDir);
}

void testQuotaExceeded() {
  std::filesystem::remove_all(kTestArtworksDbDir);
  database::Database db(kTestArtworksDbDir);
  ArtworksApiHandler handler;
  initTestDb(db, handler);
  db.setMaxBytesPerUserForTesting(40);

  std::string err;
  json::JsonElement user1(json::JsonObject{});
  user1["email"] = json::JsonElement("quota@example.com");
  assert(db.insert("users", user1, &err));
  std::vector<json::JsonElement> u1Docs = db.find(
    database::QueryFind("users", "email", json::JsonElement("quota@example.com"), 1)
  );
  assert(u1Docs.size() == 1);
  std::string user1Id = u1Docs[0]["id"].asString();

  ApiContext context{ db, user1Id };
  int status = 0;
  std::string body;

  // 41+ bytes exceeds the 40-byte testing limit
  IncomingRequest tooBig = makeRequest(
    "POST",
    "/api/artworks",
    "{\"name\":\"big.png\",\"dataUrl\":\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==\"}"
  );
  assert(handler.handleRequest(tooBig, "/api/artworks", context, status, body));
  assert(status == 413);

  std::filesystem::remove_all(kTestArtworksDbDir);
}

void testMaxBytesPerFileExceeded() {
  std::filesystem::remove_all(kTestArtworksDbDir);
  database::Database db(kTestArtworksDbDir);
  ArtworksApiHandler handler;
  initTestDb(db, handler);
  db.setMaxBytesPerFileForTesting(30);

  ApiContext context{ db, "user-1" };
  int status = 0;
  std::string body;

  IncomingRequest tooBigFile = makeRequest(
    "POST",
    "/api/artworks",
    "{\"name\":\"bigfile.png\",\"dataUrl\":\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==\"}"
  );
  assert(handler.handleRequest(tooBigFile, "/api/artworks", context, status, body));
  assert(status == 400);

  std::filesystem::remove_all(kTestArtworksDbDir);
}

}  // namespace

int main() {
  testUnauthenticatedRejected();
  testValidationErrors();
  testSaveListAndBytesUsed();
  testQuotaExceeded();
  testMaxBytesPerFileExceeded();
  std::cout << "All artworks API tests passed!\n";
  return 0;
}
