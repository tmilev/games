#include "auth.h"

#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <vector>

#include "https_client.h"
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

std::string extractCookie(
  const std::map<std::string, std::string>& headers,
  const std::string& name
) {
  auto it = headers.find("cookie");
  if (it == headers.end()) {
    return "";
  }
  const std::string& cookieHeader = it->second;
  const std::string prefix = name + "=";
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

std::string extractSessionCookie(
  const std::map<std::string, std::string>& headers
) {
  return extractCookie(headers, "session");
}

std::string urlEncode(const std::string& value) {
  static const char hex[] = "0123456789ABCDEF";
  std::string out;
  out.reserve(value.size());
  for (size_t i = 0; i < value.size(); ++i) {
    unsigned char c = static_cast<unsigned char>(value[i]);
    if (std::isalnum(c) || c == '-' || c == '_' || c == '.' || c == '~') {
      out.push_back(static_cast<char>(c));
    } else {
      out.push_back('%');
      out.push_back(hex[(c >> 4) & 0x0F]);
      out.push_back(hex[c & 0x0F]);
    }
  }
  return out;
}

std::map<std::string, std::string> parseQueryParams(const std::string& rawTarget) {
  std::map<std::string, std::string> params;
  size_t qPos = rawTarget.find('?');
  if (qPos == std::string::npos) {
    return params;
  }
  std::string query = rawTarget.substr(qPos + 1);
  size_t start = 0;
  while (start < query.size()) {
    size_t amp = query.find('&', start);
    std::string pair = (amp == std::string::npos)
      ? query.substr(start)
      : query.substr(start, amp - start);
    size_t eq = pair.find('=');
    if (eq != std::string::npos) {
      std::string key;
      std::string val;
      StringUtilities::urlDecode(pair.substr(0, eq), key);
      StringUtilities::urlDecode(pair.substr(eq + 1), val);
      params[key] = val;
    }
    if (amp == std::string::npos) {
      break;
    }
    start = amp + 1;
  }
  return params;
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
  const ServerConfiguration& config,
  bool isHttps,
  const std::string& method,
  const std::string& path,
  const std::string& rawTarget,
  const std::map<std::string, std::string>& headers,
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut,
  std::string& redirectLocationOut
) {
  setCookieOut.clear();
  redirectLocationOut.clear();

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

  if (path == "/api/auth/google" && method == "GET") {
    if (config.googleClientId.empty() || config.googleClientSecret.empty()) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Google OAuth is not configured.");
      return true;
    }
    std::string state = generateRandomHex(16);
    setCookieOut = "oauth_state=" + state + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=600";
    if (isHttps) {
      setCookieOut += "; Secure";
    }
    redirectLocationOut =
      "https://accounts.google.com/o/oauth2/v2/auth"
      "?client_id=" + urlEncode(config.googleClientId) +
      "&redirect_uri=" + urlEncode(config.googleRedirectUri) +
      "&response_type=code"
      "&scope=" + urlEncode("openid email profile") +
      "&state=" + urlEncode(state);
    statusOut = 302;
    responseBodyOut.clear();
    return true;
  }

  if (path == "/api/auth/google/callback" && method == "GET") {
    if (config.googleClientId.empty() || config.googleClientSecret.empty()) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Google OAuth is not configured.");
      return true;
    }
    std::map<std::string, std::string> params = parseQueryParams(rawTarget);
    std::string expectedState = extractCookie(headers, "oauth_state");
    if (params.find("code") == params.end() ||
        params.find("state") == params.end() ||
        expectedState.empty() ||
        params["state"] != expectedState) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Invalid OAuth state or missing code.");
      return true;
    }

    std::string tokenReqBody =
      "code=" + urlEncode(params["code"]) +
      "&client_id=" + urlEncode(config.googleClientId) +
      "&client_secret=" + urlEncode(config.googleClientSecret) +
      "&redirect_uri=" + urlEncode(config.googleRedirectUri) +
      "&grant_type=authorization_code";

    int tokenStatus = 0;
    std::string tokenRespBody;
    std::string netErr;
    std::map<std::string, std::string> tokenHeaders = {
      {"Content-Type", "application/x-www-form-urlencoded"}
    };
    if (!HttpsClient::request(
          "oauth2.googleapis.com",
          "443",
          "POST",
          "/token",
          tokenHeaders,
          tokenReqBody,
          tokenStatus,
          tokenRespBody,
          &netErr) ||
        tokenStatus != 200) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Failed to exchange OAuth code.");
      return true;
    }

    json::JsonElement tokenJson;
    std::string parseErr;
    if (!json::JsonElement::parse(tokenRespBody, tokenJson, &parseErr) ||
        !tokenJson.contains("access_token") ||
        !tokenJson["access_token"].isString()) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Invalid token response from Google.");
      return true;
    }

    int userStatus = 0;
    std::string userRespBody;
    std::map<std::string, std::string> userHeaders = {
      {"Authorization", "Bearer " + tokenJson["access_token"].asString()}
    };
    if (!HttpsClient::request(
          "openidconnect.googleapis.com",
          "443",
          "GET",
          "/v1/userinfo",
          userHeaders,
          "",
          userStatus,
          userRespBody,
          &netErr) ||
        userStatus != 200) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Failed to fetch Google userinfo.");
      return true;
    }

    json::JsonElement userInfo;
    if (!json::JsonElement::parse(userRespBody, userInfo, &parseErr) ||
        !userInfo.contains("email") ||
        !userInfo["email"].isString()) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Google userinfo missing email.");
      return true;
    }

    const std::string& email = userInfo["email"].asString();
    std::string username = email;
    std::vector<json::JsonElement> existing = db.find(
      database::QueryFind("users", "email", json::JsonElement(email), 1)
    );
    if (!existing.empty() && existing[0].contains("username") && existing[0]["username"].isString()) {
      username = existing[0]["username"].asString();
    } else {
      json::JsonElement newUser(json::JsonObject{});
      newUser["username"] = json::JsonElement(username);
      newUser["email"] = json::JsonElement(email);
      newUser["authProvider"] = json::JsonElement("google");
      db.insert("users", newUser, nullptr);
    }

    std::string token = generateRandomHex(kSessionTokenBytes);
    json::JsonElement sessionDoc(json::JsonObject{});
    sessionDoc["token"] = json::JsonElement(token);
    sessionDoc["username"] = json::JsonElement(username);
    db.insert("sessions", sessionDoc, nullptr);

    setCookieOut = "session=" + token + "; HttpOnly; SameSite=Lax; Path=/";
    if (isHttps) {
      setCookieOut += "; Secure";
    }
    redirectLocationOut = "/";
    statusOut = 302;
    responseBodyOut.clear();
    return true;
  }

  if (path == "/api/auth/google" && method == "GET") {
    if (config.googleClientId.empty() || config.googleClientSecret.empty()) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Google OAuth is not configured.");
      return true;
    }
    std::string state = generateRandomHex(16);
    setCookieOut = "oauth_state=" + state + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=600";
    if (isHttps) {
      setCookieOut += "; Secure";
    }
    redirectLocationOut =
      "https://accounts.google.com/o/oauth2/v2/auth"
      "?client_id=" + urlEncode(config.googleClientId) +
      "&redirect_uri=" + urlEncode(config.googleRedirectUri) +
      "&response_type=code"
      "&scope=" + urlEncode("openid email profile") +
      "&state=" + urlEncode(state);
    statusOut = 302;
    responseBodyOut.clear();
    return true;
  }

  if (path == "/api/auth/google/callback" && method == "GET") {
    if (config.googleClientId.empty() || config.googleClientSecret.empty()) {
      statusOut = 500;
      responseBodyOut = makeJsonError("Google OAuth is not configured.");
      return true;
    }
    std::map<std::string, std::string> params = parseQueryParams(rawTarget);
    std::string expectedState = extractCookie(headers, "oauth_state");
    if (params.find("code") == params.end() ||
        params.find("state") == params.end() ||
        expectedState.empty() ||
        params["state"] != expectedState) {
      statusOut = 400;
      responseBodyOut = makeJsonError("Invalid OAuth state or missing code.");
      return true;
    }

    std::string tokenReqBody =
      "code=" + urlEncode(params["code"]) +
      "&client_id=" + urlEncode(config.googleClientId) +
      "&client_secret=" + urlEncode(config.googleClientSecret) +
      "&redirect_uri=" + urlEncode(config.googleRedirectUri) +
      "&grant_type=authorization_code";

    int tokenStatus = 0;
    std::string tokenRespBody;
    std::string netErr;
    std::map<std::string, std::string> tokenHeaders = {
      {"Content-Type", "application/x-www-form-urlencoded"}
    };
    if (!HttpsClient::request(
          "oauth2.googleapis.com",
          "443",
          "POST",
          "/token",
          tokenHeaders,
          tokenReqBody,
          tokenStatus,
          tokenRespBody,
          &netErr) ||
        tokenStatus != 200) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Failed to exchange OAuth code.");
      return true;
    }

    json::JsonElement tokenJson;
    std::string parseErr;
    if (!json::JsonElement::parse(tokenRespBody, tokenJson, &parseErr) ||
        !tokenJson.contains("access_token") ||
        !tokenJson["access_token"].isString()) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Invalid token response from Google.");
      return true;
    }

    int userStatus = 0;
    std::string userRespBody;
    std::map<std::string, std::string> userHeaders = {
      {"Authorization", "Bearer " + tokenJson["access_token"].asString()}
    };
    if (!HttpsClient::request(
          "openidconnect.googleapis.com",
          "443",
          "GET",
          "/v1/userinfo",
          userHeaders,
          "",
          userStatus,
          userRespBody,
          &netErr) ||
        userStatus != 200) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Failed to fetch Google userinfo.");
      return true;
    }

    json::JsonElement userInfo;
    if (!json::JsonElement::parse(userRespBody, userInfo, &parseErr) ||
        !userInfo.contains("email") ||
        !userInfo["email"].isString()) {
      statusOut = 502;
      responseBodyOut = makeJsonError("Google userinfo missing email.");
      return true;
    }

    const std::string& email = userInfo["email"].asString();
    std::string username = email;
    std::vector<json::JsonElement> existing = db.find(
      database::QueryFind("users", "email", json::JsonElement(email), 1)
    );
    if (!existing.empty() && existing[0].contains("username") && existing[0]["username"].isString()) {
      username = existing[0]["username"].asString();
    } else {
      json::JsonElement newUser(json::JsonObject{});
      newUser["username"] = json::JsonElement(username);
      newUser["email"] = json::JsonElement(email);
      newUser["authProvider"] = json::JsonElement("google");
      db.insert("users", newUser, nullptr);
    }

    std::string token = generateRandomHex(kSessionTokenBytes);
    json::JsonElement sessionDoc(json::JsonObject{});
    sessionDoc["token"] = json::JsonElement(token);
    sessionDoc["username"] = json::JsonElement(username);
    db.insert("sessions", sessionDoc, nullptr);

    setCookieOut = "session=" + token + "; HttpOnly; SameSite=Lax; Path=/";
    if (isHttps) {
      setCookieOut += "; Secure";
    }
    redirectLocationOut = "/";
    statusOut = 302;
    responseBodyOut.clear();
    return true;
  }

  return false;
}

}  // namespace Auth
