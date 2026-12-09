#include "auth.h"

#include <cassert>
#include <filesystem>
#include <iostream>
#include <map>
#include <string>

#include "configuration.h"
#include "database/database.h"
#include "json/json.h"

namespace {

constexpr const char* kTestAuthDbDir = "database/test_auth";

void initTestDb(database::Database& db) {
  std::filesystem::remove_all(kTestAuthDbDir);
  db.registerIndex("users", "email");
  db.registerIndex("sessions", "token");
  std::string err;
  assert(db.load(&err));
}

IncomingRequest makeRequest(
  const std::string& method,
  const std::string& target,
  const std::string& body = "",
  const std::string& cookie = ""
) {
  IncomingRequest req;
  std::string raw = method + " " + target + " HTTP/1.1\r\nHost: localhost\r\n";
  if (!cookie.empty()) {
    raw += "Cookie: " + cookie + "\r\n";
  }
  raw += "\r\n";
  int errStatus = 0;
  std::string errReason;
  std::string errBody;
  assert(req.parseHeaders(raw, errStatus, errReason, errBody));
  if (!body.empty()) {
    req.setBody(body);
  }
  return req;
}

void testRegisterAndDuplicateEmail() {
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  db.registerIndex("users", "resetToken");
  ServerConfiguration config;

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;
  std::map<std::string, std::string> headers;

  bool handled = Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/register", R"({"email":"alice@example.com","password":"secret"})"),
    "/api/register",
    status, respBody, setCookie, redirectLocation
  );
  assert(handled);
  assert(status == 201);

  handled = Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/register", R"({"email":"alice@example.com","password":"other"})"),
    "/api/register",
    status, respBody, setCookie, redirectLocation
  );
  assert(handled);
  assert(status == 409);

  std::filesystem::remove_all(kTestAuthDbDir);
}

void testLoginSessionAndLogout() {
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  db.registerIndex("users", "resetToken");
  ServerConfiguration config;

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;
  std::map<std::string, std::string> headers;

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/register", R"({"email":"bob@example.com","password":"pw123"})"),
    "/api/register",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 201);

  // Wrong password -> 401
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/login", R"({"email":"bob@example.com","password":"wrong"})"),
    "/api/login",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 401);

  // Correct password -> 200 + session cookie
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/login", R"({"email":"bob@example.com","password":"pw123"})"),
    "/api/login",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);
  assert(setCookie.find("session=") == 0);
  assert(setCookie.find("; Secure") != std::string::npos);

  size_t semi = setCookie.find(';');
  std::string cookiePair = (semi == std::string::npos) ? setCookie : setCookie.substr(0, semi);

  // /api/session -> 200
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("GET", "/api/session", "", cookiePair),
    "/api/session",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);
  json::JsonElement meJson;
  std::string parseErr;
  assert(json::JsonElement::parse(respBody, meJson, &parseErr));
  assert(meJson["email"].asString() == "bob@example.com");

  // /api/logout -> 200, then /api/session -> 401
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/logout", "", cookiePair),
    "/api/logout",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("GET", "/api/session", "", cookiePair),
    "/api/session",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 401);

  std::filesystem::remove_all(kTestAuthDbDir);
}

void testValidationErrors() {
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  db.registerIndex("users", "resetToken");
  ServerConfiguration config;

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;
  std::map<std::string, std::string> headers;

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/register", "{bad json"),
    "/api/register",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 400);

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/register", R"({"email":"","password":"secret"})"),
    "/api/register",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 400);

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("GET", "/api/session"),
    "/api/session",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 401);

  std::filesystem::remove_all(kTestAuthDbDir);
}

void testOAuthStartAndInvalidCallback() {
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  db.registerIndex("users", "resetToken");
  ServerConfiguration config;
  config.googleClientId = "test-client-id";
  config.googleClientSecret = "test-client-secret";
  config.googleRedirectUri = "https://localhost:8443/api/auth/google/callback";

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;
  std::map<std::string, std::string> headers;

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("GET", "/api/auth/google"),
    "/api/auth/google",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 302);
  assert(redirectLocation.find("https://accounts.google.com/o/oauth2/v2/auth") == 0);
  assert(setCookie.find("oauth_state=") == 0);

  // Mismatched state -> 400
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("GET", "/api/auth/google/callback?code=abc&state=wrong", "", "oauth_state=expected"),
    "/api/auth/google/callback",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 400);

  std::filesystem::remove_all(kTestAuthDbDir);
}

void testRejectsHttpAuth() {
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  db.registerIndex("users", "resetToken");
  ServerConfiguration config;

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;

  assert(Auth::handleApiRequest(
    db, config, false,
    makeRequest("POST", "/api/login", R"({"email":"a@b.com","password":"pw"})"),
    "/api/login",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 403);
  assert(respBody.find("Authentication APIs require HTTPS.") != std::string::npos);

  std::filesystem::remove_all(kTestAuthDbDir);
}

void testForgotAndResetPasswordPreservesAdminAndResetsCount() {
  std::filesystem::remove_all(kTestAuthDbDir);
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  db.registerIndex("users", "resetToken");
  ServerConfiguration config;

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/register", R"({"email":"admin@example.com","password":"oldpassword1"})"),
    "/api/register",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 201);

  // Mark user as admin.
  database::QueryUpdate makeAdmin;
  makeAdmin.fields.push_back({{"isAdmin"}, json::JsonElement(true)});
  assert(db.update(
    database::QueryFind("users", "email", json::JsonElement("admin@example.com")),
    makeAdmin
  ) == 1);

  // Trigger forgot-password.
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/forgot-password", R"({"email":"admin@example.com"})"),
    "/api/forgot-password",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);

  std::vector<json::JsonElement> usersAfterForgot = db.find(
    database::QueryFind("users", "email", json::JsonElement("admin@example.com"))
  );
  assert(usersAfterForgot.size() == 1);
  assert(usersAfterForgot[0]["resetAttempts"].asInt() == 1);

  // Set resetToken directly (mailgunApiKey is empty in unit tests).
  std::string resetToken = "test_reset_token_123";
  db.update(
    database::QueryFind("users", "email", json::JsonElement("admin@example.com")),
    database::QueryUpdate{{
      {{"resetToken"}, json::JsonElement(resetToken)}
    }}
  );

  // Invalid token fails.
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/reset-password", R"({"token":"badtoken","password":"newpassword1"})"),
    "/api/reset-password",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 400);

  // Valid token resets password, clears resetAttempts, and preserves isAdmin.
  std::string resetBody = std::string(R"({"token":")") + resetToken + R"(","password":"newpassword1"})";
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/reset-password", resetBody),
    "/api/reset-password",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);

  std::vector<json::JsonElement> usersAfterReset = db.find(
    database::QueryFind("users", "email", json::JsonElement("admin@example.com"))
  );
  assert(usersAfterReset.size() == 1);
  assert(usersAfterReset[0]["resetAttempts"].asInt() == 0);
  assert(usersAfterReset[0]["isAdmin"].asBool() == true);

  // Old password fails, new password succeeds.
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/login", R"({"email":"admin@example.com","password":"oldpassword1"})"),
    "/api/login",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 401);

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/login", R"({"email":"admin@example.com","password":"newpassword1"})"),
    "/api/login",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);
  std::string cookiePair = setCookie.substr(0, setCookie.find(';'));
  assert(!cookiePair.empty());

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("GET", "/api/session", "", cookiePair),
    "/api/session",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);
  assert(respBody.find("admin@example.com") != std::string::npos);

  std::filesystem::remove_all(kTestAuthDbDir);
}

void testForgotPasswordExceedsMaxAttempts() {
  std::filesystem::remove_all(kTestAuthDbDir);
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  ServerConfiguration config;

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;

  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/register", R"({"email":"limit@example.com","password":"password123"})"),
    "/api/register",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 201);

  for (int attempt = 0; attempt < 5; ++attempt) {
    assert(Auth::handleApiRequest(
      db, config, true,
      makeRequest("POST", "/api/forgot-password", R"({"email":"limit@example.com"})"),
      "/api/forgot-password",
      status, respBody, setCookie, redirectLocation
    ));
    assert(status == 200);
  }

  // 6th attempt exceeds kMaxResetAttempts (5) and returns 429.
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/forgot-password", R"({"email":"limit@example.com"})"),
    "/api/forgot-password",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 429);
  assert(respBody.find("Too many password reset attempts.") != std::string::npos);

  std::filesystem::remove_all(kTestAuthDbDir);
}

void testForgotPasswordMissingAndUnknownEmail() {
  std::filesystem::remove_all(kTestAuthDbDir);
  database::Database db(kTestAuthDbDir);
  initTestDb(db);
  ServerConfiguration config;

  int status = 0;
  std::string respBody;
  std::string setCookie;
  std::string redirectLocation;

  // Missing email field returns 400.
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/forgot-password", R"({})"),
    "/api/forgot-password",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 400);
  assert(respBody.find("Missing email.") != std::string::npos);

  // Unknown email still returns 200 to avoid leaking account existence.
  assert(Auth::handleApiRequest(
    db, config, true,
    makeRequest("POST", "/api/forgot-password", R"({"email":"nobody@example.com"})"),
    "/api/forgot-password",
    status, respBody, setCookie, redirectLocation
  ));
  assert(status == 200);

  std::filesystem::remove_all(kTestAuthDbDir);
}

}  // namespace

int main() {
  testRegisterAndDuplicateEmail();
  testLoginSessionAndLogout();
  testValidationErrors();
  testOAuthStartAndInvalidCallback();
  testRejectsHttpAuth();
  testForgotAndResetPasswordPreservesAdminAndResetsCount();
  testForgotPasswordExceedsMaxAttempts();
  testForgotPasswordMissingAndUnknownEmail();
  std::cout << "All auth tests passed!\n";
  return 0;
}
