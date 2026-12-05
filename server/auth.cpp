#include "auth.h"

#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <vector>

#include "json/json.h"
#include "string_utilities.h"

namespace Auth {

namespace {

constexpr int kPbkdf2Iterations = 100000;
constexpr size_t kSaltBytes = 16;
constexpr size_t kHashBytes = 32;
constexpr size_t kSessionTokenBytes = 32;

std::string makeJsonError(const std::string& message) {
  json::JsonElement err(json::JsonObject{});
  err["ok"] = json::JsonElement(false);
  err["error"] = json::JsonElement(message);
  return err.serialize(false);
}

std::string extractSessionCookie(
  const std::map<std::string, std::string>& headers
) {
  auto it = headers.find("cookie");
  if (it == headers.end()) {
    return "";
  }
  const std::string& cookieHeader = it->second;
  const std::string prefix = "session=";
  size_t pos = cookieHeader.find(prefix);
  while (pos != std::string::npos) {
    if (pos == 0 || cookieHeader[pos - 1] == ' ' || cookieHeader[pos - 1] == ';') {
      size_t start = pos + prefix.size();
      size_t end = cookieHeader.find(';', start);
      if (end == std::string::npos) {
        return cookieHeader.substr(start);
      }
      return cookieHeader.substr(start, end - start);
    }
    pos = cookieHeader.find(prefix, pos + prefix.size());
  }
  return "";
}

}  // namespace

std::string generateRandomHex(size_t numBytes) {
  std::vector<unsigned char> buf(numBytes, 0);
  RAND_bytes(buf.data(), static_cast<int>(buf.size()));
  return StringUtilities::bytesToHex(buf.data(), buf.size());
}

std::string hashPassword(const std::string& password, const std::string& saltHex) {
  std::vector<unsigned char> saltBytes;
  if (!StringUtilities::hexToBytes(saltHex, saltBytes)) {
    return "";
  }
  unsigned char derived[kHashBytes]{};
  if (PKCS5_PBKDF2_HMAC(
        password.data(),
        static_cast<int>(password.size()),
        saltBytes.data(),
        static_cast<int>(saltBytes.size()),
        kPbkdf2Iterations,
        EVP_sha256(),
        static_cast<int>(kHashBytes),
        derived) != 1) {
    return "";
  }
  return StringUtilities::bytesToHex(derived, kHashBytes);
}

bool verifyPassword(
  const std::string& password,
  const std::string& saltHex,
  const std::string& expectedHashHex
) {
  std::string actualHex = hashPassword(password, saltHex);
  if (actualHex.empty() || actualHex.size() != expectedHashHex.size()) {
    return false;
  }
  return CRYPTO_memcmp(actualHex.data(), expectedHashHex.data(), actualHex.size()) == 0;
}

bool handleApiRequest(
  database::Database& db,
  bool isHttps,
  const std::string& method,
  const std::string& path,
  const std::map<std::string, std::string>& headers,
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut
) {
  setCookieOut.clear();

  if (path == "/api/register" && method == "POST") {
    json::JsonElement req;
    std::string parseErr;
    if (!json::JsonElement::parse(body, req, &parseErr) || !req.isObject()) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Invalid JSON body.");
      return true;
    }
    if (!req.contains("username") || !req["username"].isString() ||
        !req.contains("password") || !req["password"].isString()) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Missing username or password.");
      return true;
    }
    const std::string& username = req["username"].asString();
    const std::string& password = req["password"].asString();
    if (username.empty() || password.empty()) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Username and password must not be empty.");
      return true;
    }

    std::vector<json::JsonElement> existing = db.find(
      database::QueryFind("users", "username", json::JsonElement(username), 1)
    );
    if (!existing.empty()) {
      statusOut = 409;
      responseBodyOut = makeJsonError("Username already exists.");
      return true;
    }

    std::string salt = generateRandomHex(kSaltBytes);
    std::string hash = hashPassword(password, salt);
    json::JsonElement userDoc(json::JsonObject{});
    userDoc["username"] = json::JsonElement(username);
    userDoc["salt"] = json::JsonElement(salt);
    userDoc["passwordHash"] = json::JsonElement(hash);

    std::string dbErr;
    if (!db.insert("users", userDoc, &dbErr)) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Failed to create user.");
      return true;
    }

    json::JsonElement resp(json::JsonObject{});
    resp["ok"] = json::JsonElement(true);
    resp["username"] = json::JsonElement(username);
    statusOut = 201;
    responseBodyOut = resp.serialize(false);
    return true;
  }

  if (path == "/api/login" && method == "POST") {
    json::JsonElement req;
    std::string parseErr;
    if (!json::JsonElement::parse(body, req, &parseErr) || !req.isObject()) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Invalid JSON body.");
      return true;
    }
    if (!req.contains("username") || !req["username"].isString() ||
        !req.contains("password") || !req["password"].isString()) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Missing username or password.");
      return true;
    }
    const std::string& username = req["username"].asString();
    const std::string& password = req["password"].asString();

    std::vector<json::JsonElement> found = db.find(
      database::QueryFind("users", "username", json::JsonElement(username), 1)
    );
    if (found.empty() || !found[0].contains("salt") || !found[0].contains("passwordHash")) {
      statusOut = 401;
      responseBodyOut = makeJsonError("Invalid username or password.");
      return true;
    }

    const std::string& salt = found[0]["salt"].asString();
    const std::string& expectedHash = found[0]["passwordHash"].asString();
    if (!verifyPassword(password, salt, expectedHash)) {
      statusOut = 401;
      responseBodyOut = makeJsonError("Invalid username or password.");
      return true;
    }

    std::string token = generateRandomHex(kSessionTokenBytes);
    json::JsonElement sessionDoc(json::JsonObject{});
    sessionDoc["token"] = json::JsonElement(token);
    sessionDoc["username"] = json::JsonElement(username);

    std::string dbErr;
    if (!db.insert("sessions", sessionDoc, &dbErr)) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Failed to create session.");
      return true;
    }

    setCookieOut = "session=" + token + "; HttpOnly; SameSite=Lax; Path=/";
    if (isHttps) {
      setCookieOut += "; Secure";
    }
    json::JsonElement resp(json::JsonObject{});
    resp["ok"] = json::JsonElement(true);
    resp["username"] = json::JsonElement(username);
    statusOut = 200;
    responseBodyOut = resp.serialize(false);
    return true;
  }

  if (path == "/api/logout" && method == "POST") {
    std::string token = extractSessionCookie(headers);
    if (!token.empty()) {
      db.remove(database::QueryFind("sessions", "token", json::JsonElement(token)));
    }
    setCookieOut = "session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0";
    if (isHttps) {
      setCookieOut += "; Secure";
    }
    json::JsonElement resp(json::JsonObject{});
    resp["ok"] = json::JsonElement(true);
    statusOut = 200;
    responseBodyOut = resp.serialize(false);
    return true;
  }

  if (path == "/api/me" && method == "GET") {
    std::string token = extractSessionCookie(headers);
    if (token.empty()) {
      statusOut = 401;
      responseBodyOut = makeJsonError("Not authenticated.");
      return true;
    }
    std::vector<json::JsonElement> sessions = db.find(
      database::QueryFind("sessions", "token", json::JsonElement(token), 1)
    );
    if (sessions.empty() || !sessions[0].contains("username")) {
      statusOut = 401;
      responseBodyOut = makeJsonError("Invalid session.");
      return true;
    }
    json::JsonElement resp(json::JsonObject{});
    resp["ok"] = json::JsonElement(true);
    resp["username"] = json::JsonElement(sessions[0]["username"].asString());
    statusOut = 200;
    responseBodyOut = resp.serialize(false);
    return true;
  }

  return false;
}

}  // namespace Auth
