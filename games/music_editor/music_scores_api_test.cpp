#include "music_scores_api.h"

#include <cassert>
#include <filesystem>
#include <iostream>
#include <string>
#include <vector>

#include "database/database.h"
#include "json/json.h"
#include "request.h"

namespace {

const char* kTestMusicDbDir = "database/test_music_scores_api";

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

void initTestDb(database::Database& db, MusicScoresApiHandler& handler) {
  db.registerIndex("users", "email");
  handler.registerIndexes(db);
  std::string err;
  assert(db.load(&err));
}

void testUnauthenticatedRejected() {
  std::filesystem::remove_all(kTestMusicDbDir);
  database::Database db(kTestMusicDbDir);
  MusicScoresApiHandler handler;
  initTestDb(db, handler);

  ApiContext context{ db, "" };
  int status = 0;
  std::string body;

  IncomingRequest postReq = makeRequest("POST", "/api/music_scores", "{\"name\":\"theme\",\"steps\":[{\"pluck\":220}]}");
  assert(handler.handleRequest(postReq, "/api/music_scores", context, status, body));
  assert(status == 401);

  IncomingRequest getReq = makeRequest("GET", "/api/music_scores", "");
  assert(handler.handleRequest(getReq, "/api/music_scores", context, status, body));
  assert(status == 401);

  std::filesystem::remove_all(kTestMusicDbDir);
}

void testValidationErrors() {
  std::filesystem::remove_all(kTestMusicDbDir);
  database::Database db(kTestMusicDbDir);
  MusicScoresApiHandler handler;
  initTestDb(db, handler);

  ApiContext context{ db, "user-1" };
  int status = 0;
  std::string body;

  IncomingRequest badJson = makeRequest("POST", "/api/music_scores", "{not-json");
  assert(handler.handleRequest(badJson, "/api/music_scores", context, status, body));
  assert(status == 400);

  IncomingRequest missingSteps = makeRequest("POST", "/api/music_scores", "{\"name\":\"theme\"}");
  assert(handler.handleRequest(missingSteps, "/api/music_scores", context, status, body));
  assert(status == 400);

  IncomingRequest emptySteps = makeRequest("POST", "/api/music_scores", "{\"name\":\"theme\",\"steps\":[]}");
  assert(handler.handleRequest(emptySteps, "/api/music_scores", context, status, body));
  assert(status == 400);

  std::filesystem::remove_all(kTestMusicDbDir);
}

void testSaveListUpdateAndDeleteIsolation() {
  std::filesystem::remove_all(kTestMusicDbDir);
  database::Database db(kTestMusicDbDir);
  MusicScoresApiHandler handler;
  initTestDb(db, handler);

  ApiContext ctx1{ db, "user-1" };
  ApiContext ctx2{ db, "user-2" };
  int status = 0;
  std::string body;

  IncomingRequest saveReq = makeRequest(
    "POST",
    "/api/music_scores",
    "{\"name\":\"daughter_song\",\"stepSec\":0.42,\"steps\":[{\"pluck\":220},{\"bell\":440}]}"
  );
  assert(handler.handleRequest(saveReq, "/api/music_scores", ctx1, status, body));
  assert(status == 200);

  // Upsert same name overwrites rather than duplicating
  IncomingRequest updateReq = makeRequest(
    "POST",
    "/api/music_scores",
    "{\"name\":\"daughter_song\",\"stepSec\":0.50,\"steps\":[{\"pluck\":261.63}]}"
  );
  assert(handler.handleRequest(updateReq, "/api/music_scores", ctx1, status, body));
  assert(status == 200);

  IncomingRequest listReq = makeRequest("GET", "/api/music_scores", "");
  assert(handler.handleRequest(listReq, "/api/music_scores", ctx1, status, body));
  assert(status == 200);

  json::JsonElement parsed;
  std::string parseErr;
  assert(json::JsonElement::parse(body, parsed, &parseErr));
  assert(parsed["ok"].asBool());
  assert(parsed["scores"].asArray().size() == 1);
  const json::JsonElement& firstScore = *parsed["scores"].asArray()[0];
  const std::string savedId = firstScore["id"].asString();
  assert(firstScore["name"].asString() == "daughter_song");

  // Different user sees 0 scores and cannot delete user-1's score
  assert(handler.handleRequest(listReq, "/api/music_scores", ctx2, status, body));
  assert(status == 200);
  assert(json::JsonElement::parse(body, parsed, &parseErr));
  assert(parsed["scores"].asArray().empty());

  IncomingRequest delByOther = makeRequest("DELETE", "/api/music_scores", "{\"id\":\"" + savedId + "\"}");
  assert(handler.handleRequest(delByOther, "/api/music_scores", ctx2, status, body));
  assert(status == 404);

  // Owner can delete
  IncomingRequest delByOwner = makeRequest("DELETE", "/api/music_scores", "{\"id\":\"" + savedId + "\"}");
  assert(handler.handleRequest(delByOwner, "/api/music_scores", ctx1, status, body));
  assert(status == 200);

  assert(handler.handleRequest(listReq, "/api/music_scores", ctx1, status, body));
  assert(status == 200);
  assert(json::JsonElement::parse(body, parsed, &parseErr));
  assert(parsed["scores"].asArray().empty());

  std::filesystem::remove_all(kTestMusicDbDir);
}

}  // namespace

int main() {
  testUnauthenticatedRejected();
  testValidationErrors();
  testSaveListUpdateAndDeleteIsolation();
  std::cout << "[music_scores_api_test] All tests passed!" << std::endl;
  return 0;
}
