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

std::string base64Encode(const std::string& input) {
  static const char kTable[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::string out;
  out.reserve(((input.size() + 2) / 3) * 4);
  for (size_t i = 0; i < input.size(); i += 3) {
    unsigned int val = static_cast<unsigned char>(input[i]) << 16;
    if (i + 1 < input.size()) {
      val |= static_cast<unsigned char>(input[i + 1]) << 8;
    }
    if (i + 2 < input.size()) {
      val |= static_cast<unsigned char>(input[i + 2]);
    }
    out.push_back(kTable[(val >> 18) & 0x3F]);
    out.push_back(kTable[(val >> 12) & 0x3F]);
    out.push_back((i + 1 < input.size()) ? kTable[(val >> 6) & 0x3F] : '=');
    out.push_back((i + 2 < input.size()) ? kTable[val & 0x3F] : '=');
  }
  return out;
}

std::string redactEmail(const std::string& email) {
  if (email.size() <= 7) {
    return "***";
  }
  return email.substr(0, 3) + "***" + email.substr(email.size() - 4);
}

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

void setPasswordFields(json::JsonElement& doc, const std::string& password) {
  std::string salt = generateRandomHex(kSaltBytes);
  doc["salt"] = json::JsonElement(salt);
  doc["passwordHash"] = json::JsonElement(hashPassword(password, salt));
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

AuthApiHandler::AuthApiHandler(database::Database& db, const ServerConfiguration& config, bool isHttps)
    : db_(db), config_(config), isHttps_(isHttps) {}

bool AuthApiHandler::handle(
  const IncomingRequest& request,
  const std::string& decodedPath,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut,
  std::string& redirectLocationOut
) {
  setCookieOut.clear();
  redirectLocationOut.clear();

  if (!this->isHttps_) {
    statusOut = 403;
    responseBodyOut = makeJsonError("Authentication APIs require HTTPS.");
    return true;
  }

  const std::string& method = request.method();
  if (decodedPath == "/api/register" && method == "POST") {
    return this->handleRegister(request.body(), statusOut, responseBodyOut);
  }
  if (decodedPath == "/api/login" && method == "POST") {
    return this->handleLogin(request.body(), statusOut, responseBodyOut, setCookieOut);
  }
  if (decodedPath == "/api/logout" && method == "POST") {
    return this->handleLogout(request.headers(), statusOut, responseBodyOut, setCookieOut);
  }
  if (decodedPath == "/api/session" && method == "GET") {
    return this->handleSession(request.headers(), statusOut, responseBodyOut);
  }
  if (decodedPath == "/api/admin/users" && method == "GET") {
    return this->handleAdminUsers(request.headers(), statusOut, responseBodyOut);
  }
  if (decodedPath == "/api/admin/backup" && method == "POST") {
    return this->handleAdminBackup(request.headers(), statusOut, responseBodyOut);
  }
  if (decodedPath == "/api/activate" && method == "GET") {
    return this->handleActivate(
      request.target(), statusOut, responseBodyOut, setCookieOut, redirectLocationOut
    );
  }
  if (decodedPath == "/api/forgot-password" && method == "POST") {
    return this->handleForgotPassword(request.body(), statusOut, responseBodyOut);
  }
  if (decodedPath == "/api/reset-password" && method == "POST") {
    return this->handleResetPassword(request.body(), statusOut, responseBodyOut);
  }
  if (decodedPath == "/api/auth/google" && method == "GET") {
    return this->handleGoogleAuth(statusOut, responseBodyOut, setCookieOut, redirectLocationOut);
  }
  if (decodedPath == "/api/auth/google/callback" && method == "GET") {
    return this->handleGoogleCallback(
      request.target(), request.headers(), statusOut, responseBodyOut, setCookieOut, redirectLocationOut
    );
  }
  return false;
}

bool AuthApiHandler::handleRegister(
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut
) {
  json::JsonElement requestJson;
  std::string parseError;
  if (!json::JsonElement::parse(body, requestJson, &parseError) || !requestJson.isObject()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid JSON body.");
    return true;
  }
  if (!requestJson.contains("email") || !requestJson["email"].isString() ||
      !requestJson.contains("password") || !requestJson["password"].isString()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing email or password.");
    return true;
  }
  const std::string& email = requestJson["email"].asString();
  const std::string& password = requestJson["password"].asString();
  if (email.empty() || password.empty()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Email and password must not be empty.");
    return true;
  }

  std::vector<json::JsonElement> existing = this->db_.find(
    database::QueryFind("users", "email", json::JsonElement(email), 1)
  );
  if (!existing.empty()) {
    statusOut = 409;
    responseBodyOut = makeJsonError("Email already exists.");
    return true;
  }

  json::JsonElement userDoc(json::JsonObject{});
  userDoc["email"] = json::JsonElement(email);
  if (requestJson.contains("nickname") && requestJson["nickname"].isString() && !requestJson["nickname"].isString()) {
    userDoc["nickname"] = json::JsonElement(requestJson["nickname"].asString());
  }
  setPasswordFields(userDoc, password);

  bool requiresActivation = !this->config_.mailgunApiKey.empty();
  std::string activationToken;
  if (requiresActivation) {
    activationToken = generateRandomHex(16);
    userDoc["emailVerified"] = json::JsonElement(false);
    userDoc["activationToken"] = json::JsonElement(activationToken);
  } else {
    userDoc["emailVerified"] = json::JsonElement(true);
  }

  std::string dbErr;
  if (!this->db_.insert("users", userDoc, &dbErr)) {
    statusOut = 500;
    responseBodyOut = makeJsonError("Failed to create user.");
    return true;
  }

  if (requiresActivation && !this->sendActivationEmail(email, activationToken)) {
    statusOut = 502;
    responseBodyOut = makeJsonError("Failed to send activation email.");
    return true;
  }

  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(true);
  responseJson["email"] = json::JsonElement(email);
  responseJson["activationRequired"] = json::JsonElement(requiresActivation);
  statusOut = 201;
  responseBodyOut = responseJson.serialize(false);
  return true;
  }

bool AuthApiHandler::handleLogin(
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut
) {
  json::JsonElement requestJson;
  std::string parseError;
  if (!json::JsonElement::parse(body, requestJson, &parseError) || !requestJson.isObject()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid JSON body.");
    return true;
  }
  if (!requestJson.contains("email") || !requestJson["email"].isString() ||
      !requestJson.contains("password") || !requestJson["password"].isString()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing email or password.");
    return true;
  }
  const std::string& email = requestJson["email"].asString();
  const std::string& password = requestJson["password"].asString();

  std::vector<json::JsonElement> found = this->db_.find(
    database::QueryFind("users", "email", json::JsonElement(email), 1)
  );
  if (found.empty() || !found[0].contains("salt") || !found[0].contains("passwordHash")) {
    statusOut = 401;
    responseBodyOut = makeJsonError("Invalid email or password.");
    return true;
  }

  const std::string& salt = found[0]["salt"].asString();
  const std::string& expectedHash = found[0]["passwordHash"].asString();
  if (!verifyPassword(password, salt, expectedHash)) {
    statusOut = 401;
    responseBodyOut = makeJsonError("Invalid email or password.");
    return true;
  }
  if (found[0].contains("emailVerified") &&
      found[0]["emailVerified"].isBool() &&
      !found[0]["emailVerified"].asBool()) {
    statusOut = 403;
    responseBodyOut = makeJsonError("Please verify your email before signing in.");
    return true;
  }

  std::string token = generateRandomHex(kSessionTokenBytes);
  json::JsonElement sessionDoc(json::JsonObject{});
  sessionDoc["token"] = json::JsonElement(token);
  sessionDoc["email"] = json::JsonElement(email);

  std::string dbErr;
  if (!this->db_.insert("sessions", sessionDoc, &dbErr)) {
    statusOut = 500;
    responseBodyOut = makeJsonError("Failed to create session.");
    return true;
  }

  setCookieOut = "session=" + token + "; HttpOnly; SameSite=Lax; Path=/";
  if (this->isHttps_) {
    setCookieOut += "; Secure";
  }
  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(true);
  responseJson["email"] = json::JsonElement(email);
  statusOut = 200;
  responseBodyOut = responseJson.serialize(false);
  return true;
}

bool AuthApiHandler::handleLogout(
  const std::map<std::string, std::string>& headers,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut
) {
  std::string token = extractSessionCookie(headers);
  if (!token.empty()) {
  this->db_.remove(database::QueryFind("sessions", "token", json::JsonElement(token)));
  }
  setCookieOut = "session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0";
  if (this->isHttps_) {
    setCookieOut += "; Secure";
  }
  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(true);
  statusOut = 200;
  responseBodyOut = responseJson.serialize(false);
  return true;
}

bool AuthApiHandler::handleSession(
  const std::map<std::string, std::string>& headers,
  int& statusOut,
  std::string& responseBodyOut
) {
  bool googleEnabled =
    !this->config_.googleClientId.empty() && !this->config_.googleClientSecret.empty();
  bool emailActivationEnabled = !this->config_.mailgunApiKey.empty();
  std::string token = extractSessionCookie(headers);
  if (token.empty()) {
    json::JsonElement err(json::JsonObject{});
    err["ok"] = json::JsonElement(false);
    err["error"] = json::JsonElement("Not authenticated.");
    err["googleAuthEnabled"] = json::JsonElement(googleEnabled);
    err["emailActivationEnabled"] = json::JsonElement(emailActivationEnabled);
    statusOut = 401;
    responseBodyOut = err.serialize(false);
    return true;
  }
  std::vector<json::JsonElement> sessions = this->db_.find(
    database::QueryFind("sessions", "token", json::JsonElement(token), 1)
  );
  if (sessions.empty() || !sessions[0].contains("email")) {
    json::JsonElement err(json::JsonObject{});
    err["ok"] = json::JsonElement(false);
    err["error"] = json::JsonElement("Invalid session.");
    err["googleAuthEnabled"] = json::JsonElement(googleEnabled);
    err["emailActivationEnabled"] = json::JsonElement(emailActivationEnabled);
    statusOut = 401;
    responseBodyOut = err.serialize(false);
    return true;
  }
  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(true);
  responseJson["email"] = json::JsonElement(sessions[0]["email"].asString());
  responseJson["isAdmin"] = json::JsonElement(this->isAdminEmail(sessions[0]["email"].asString()));
  responseJson["googleAuthEnabled"] = json::JsonElement(googleEnabled);
  responseJson["emailActivationEnabled"] = json::JsonElement(emailActivationEnabled);
  statusOut = 200;
  responseBodyOut = responseJson.serialize(false);
  return true;
}

bool AuthApiHandler::isAdminEmail(const std::string& email) const {
  return this->config_.admins.find(email) != this->config_.admins.end();
}

std::string AuthApiHandler::authenticatedEmail(
  const std::map<std::string, std::string>& headers
) const {
  std::string token = extractSessionCookie(headers);
  if (token.empty()) {
    return "";
  }
  std::vector<json::JsonElement> sessions = this->db_.find(
    database::QueryFind("sessions", "token", json::JsonElement(token), 1)
  );
  if (sessions.empty() || !sessions[0].contains("email") || !sessions[0]["email"].isString()) {
    return "";
  }
  return sessions[0]["email"].asString();
}

std::string AuthApiHandler::authenticatedUserId(
  const std::map<std::string, std::string>& headers
) const {
  std::string email = this->authenticatedEmail(headers);
  if (email.empty()) {
    return "";
  }
  std::vector<json::JsonElement> users = this->db_.find(
    database::QueryFind("users", "email", json::JsonElement(email), 1)
  );
  if (users.empty() || !users[0].contains("id") || !users[0]["id"].isString()) {
    return "";
  }
  return users[0]["id"].asString();
}

bool AuthApiHandler::handleAdminUsers(
  const std::map<std::string, std::string>& headers,
  int& statusOut,
  std::string& responseBodyOut
) {
  std::string email = this->authenticatedEmail(headers);
  if (email.empty() || !this->isAdminEmail(email)) {
    statusOut = 403;
    responseBodyOut = makeJsonError("Admin privileges required.");
    return true;
  }

  size_t totalCount = 0;
  std::vector<std::string> emails = this->db_.listIndexedValues("users", "email", 100, &totalCount);
  json::JsonArray usersArr;
  for (size_t i = 0; i < emails.size(); ++i) {
    int64_t bytesUsed = 0;
    std::vector<json::JsonElement> userDocs = this->db_.find(
      database::QueryFind("users", "email", json::JsonElement(emails[i]), 1)
    );
    if (!userDocs.empty() && userDocs[0].contains("bytesUsed") && userDocs[0]["bytesUsed"].isNumber()) {
      bytesUsed = userDocs[0]["bytesUsed"].asInt();
    }
    int64_t resetAttempts = 0;
    if (!userDocs.empty() && userDocs[0].contains("resetAttempts") &&
        userDocs[0]["resetAttempts"].isNumber()) {
      resetAttempts = userDocs[0]["resetAttempts"].asInt();
    }
    json::JsonElement entry(json::JsonObject{});
    entry["email"] = json::JsonElement(redactEmail(emails[i]));
    entry["bytesUsed"] = json::JsonElement(bytesUsed);
    entry["resetAttempts"] = json::JsonElement(resetAttempts);
    usersArr.push_back(std::make_unique<json::JsonElement>(std::move(entry)));
  }
  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(true);
  responseJson["authToken"] = json::JsonElement(extractSessionCookie(headers));
  responseJson["totalCount"] = json::JsonElement(static_cast<int64_t>(totalCount));
  responseJson["users"] = json::JsonElement(std::move(usersArr));
  statusOut = 200;
  responseBodyOut = responseJson.serialize(false);
  return true;
}

bool AuthApiHandler::handleAdminBackup(
  const std::map<std::string, std::string>& headers,
  int& statusOut,
  std::string& responseBodyOut
) {
  std::string email = this->authenticatedEmail(headers);
  if (email.empty() || !this->isAdminEmail(email)) {
    statusOut = 403;
    responseBodyOut = makeJsonError("Admin privileges required.");
    return true;
  }
  bool ok = this->db_.backup();
  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(ok);
  statusOut = ok ? 200 : 500;
  responseBodyOut = responseJson.serialize(false);
  return true;
}

bool AuthApiHandler::sendEmail(
  const std::string& email,
  const std::string& subject,
  const std::string& text
) const {
  std::string body =
    "from=" + urlEncode(this->config_.mailgunFrom) +
    "&to=" + urlEncode(email) +
    "&subject=" + urlEncode(subject) +
    "&text=" + urlEncode(text);

  std::string authHeader = "Basic " + base64Encode("api:" + this->config_.mailgunApiKey);
  std::map<std::string, std::string> headers = {
    {"Authorization", authHeader},
    {"Content-Type", "application/x-www-form-urlencoded"}
  };

  HttpsClient::Response resp;
  HttpsClient::OutgoingRequest req = HttpsClient::constructRequest(
    "api.mailgun.net",
    "443",
    "POST",
    "/v3/" + this->config_.mailgunDomain + "/messages",
    headers,
    body
  );
  return HttpsClient::request(req, resp) && resp.status >= 200 && resp.status < 300;
}

bool AuthApiHandler::sendActivationEmail(
  const std::string& email,
  const std::string& token
) const {
  std::string activationUrl = this->config_.publicBaseUrl + "/api/activate?token=" + urlEncode(token);
  return this->sendEmail(
    email,
    "Activate your Games Portal account",
    "Click this link to activate your account:\n\n" + activationUrl
  );
}

bool AuthApiHandler::handleForgotPassword(
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut
) {
  json::JsonElement requestJson;
  std::string parseError;
  if (!json::JsonElement::parse(body, requestJson, &parseError) || !requestJson.isObject() ||
      !requestJson.contains("email") || !requestJson["email"].isString()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing email.");
    return true;
  }
  const std::string& email = requestJson["email"].asString();
  std::vector<json::JsonElement> users = this->db_.find(
    database::QueryFind("users", "email", json::JsonElement(email), 1)
  );
  if (!users.empty()) {
    const int64_t kMaxResetAttempts = 5;
    int64_t resetAttempts = 0;
    if (users[0].contains("resetAttempts") && users[0]["resetAttempts"].isNumber()) {
      resetAttempts = users[0]["resetAttempts"].asInt();
    }
    if (resetAttempts >= kMaxResetAttempts) {
      statusOut = 429;
      responseBodyOut = makeJsonError("Too many password reset attempts.");
      return true;
    }
    database::QueryFind byEmail("users", "email", json::JsonElement(email), 1);
    this->db_.update(byEmail, database::QueryUpdate{{
      {{"resetAttempts"}, json::JsonElement(resetAttempts + 1)}
    }});
    if (!this->config_.mailgunApiKey.empty()) {
      std::string resetToken = generateRandomHex(24);
      this->db_.update(byEmail, database::QueryUpdate{{
        {{"resetToken"}, json::JsonElement(resetToken)}
      }});
      std::string resetUrl = this->config_.publicBaseUrl + "/index.html?resetToken=" + urlEncode(resetToken);
      this->sendEmail(
        email,
        "Reset your Games Portal password",
        "Click this link to reset your password:\n\n" + resetUrl
      );
    }
  }
  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(true);
  responseJson["message"] = json::JsonElement("If an account exists for that email, a reset link has been sent.");
  statusOut = 200;
  responseBodyOut = responseJson.serialize(false);
  return true;
}

bool AuthApiHandler::handleResetPassword(
  const std::string& body,
  int& statusOut,
  std::string& responseBodyOut
) {
  json::JsonElement requestJson;
  std::string parseError;
  if (!json::JsonElement::parse(body, requestJson, &parseError) || !requestJson.isObject() ||
      !requestJson.contains("token") || !requestJson["token"].isString() ||
      !requestJson.contains("password") || !requestJson["password"].isString()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing token or password.");
    return true;
  }
  const std::string& token = requestJson["token"].asString();
  const std::string& password = requestJson["password"].asString();
  if (token.empty() || password.empty()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Token and password must not be empty.");
    return true;
  }
  std::vector<json::JsonElement> users = this->db_.find(
    database::QueryFind("users", "resetToken", json::JsonElement(token), 1)
  );
  if (users.empty()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid or expired reset token.");
    return true;
  }
  json::JsonElement passwordFields(json::JsonObject{});
  setPasswordFields(passwordFields, password);
  database::QueryFind byToken("users", "resetToken", json::JsonElement(token), 1);
  this->db_.update(byToken, database::QueryUpdate{{
    {{"salt"}, passwordFields["salt"]},
    {{"passwordHash"}, passwordFields["passwordHash"]},
    {{"resetAttempts"}, json::JsonElement(static_cast<int64_t>(0))},
    {{"resetToken"}, json::JsonElement("")}
  }});

  json::JsonElement responseJson(json::JsonObject{});
  responseJson["ok"] = json::JsonElement(true);
  statusOut = 200;
  responseBodyOut = responseJson.serialize(false);
  return true;
}

bool AuthApiHandler::handleActivate(
  const std::string& rawTarget,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut,
  std::string& redirectLocationOut
) {
  std::map<std::string, std::string> params = parseQueryParams(rawTarget);
  if (params.find("token") == params.end() || params["token"].empty()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Missing activation token.");
    return true;
  }

  std::vector<json::JsonElement> found = this->db_.find(
    database::QueryFind("users", "activationToken", json::JsonElement(params["token"]), 1)
  );
  if (found.empty() || !found[0].contains("email") || !found[0]["email"].isString()) {
    statusOut = 400;
    responseBodyOut = makeJsonError("Invalid or expired activation token.");
    return true;
  }

  const std::string& email = found[0]["email"].asString();
  database::QueryFind byEmail("users", "email", json::JsonElement(email), 1);
  this->db_.update(byEmail, database::QueryUpdate{{
    {{"emailVerified"}, json::JsonElement(true)},
    {{"activationToken"}, json::JsonElement("")}
  }});

  std::string sessionToken = generateRandomHex(kSessionTokenBytes);
  json::JsonElement sessionDoc(json::JsonObject{});
  sessionDoc["token"] = json::JsonElement(sessionToken);
  sessionDoc["email"] = json::JsonElement(email);
  this->db_.insert("sessions", sessionDoc, nullptr);

  setCookieOut = "session=" + sessionToken + "; HttpOnly; SameSite=Lax; Path=/";
  if (this->isHttps_) {
    setCookieOut += "; Secure";
  }
  redirectLocationOut = "/";
  statusOut = 302;
  responseBodyOut.clear();
  return true;
}

bool AuthApiHandler::handleGoogleAuth(
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut,
  std::string& redirectLocationOut
) {
  if (this->config_.googleClientId.empty() || this->config_.googleClientSecret.empty()) {
  statusOut = 500;
  responseBodyOut = makeJsonError("Google OAuth is not configured.");
  return true;
  }
  std::string state = generateRandomHex(16);
  setCookieOut = "oauth_state=" + state + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=600";
  if (this->isHttps_) {
  setCookieOut += "; Secure";
  }
  redirectLocationOut =
  "https://accounts.google.com/o/oauth2/v2/auth"
  "?client_id=" + urlEncode(this->config_.googleClientId) +
  "&redirect_uri=" + urlEncode(this->config_.googleRedirectUri) +
  "&response_type=code"
  "&scope=" + urlEncode("openid email profile") +
  "&state=" + urlEncode(state);
  statusOut = 302;
  responseBodyOut.clear();
  return true;
}

bool AuthApiHandler::exchangeGoogleCodeForToken(
  const std::string& code,
  std::string& accessTokenOut
) const {
  std::string tokenReqBody =
    "code=" + urlEncode(code) +
    "&client_id=" + urlEncode(this->config_.googleClientId) +
    "&client_secret=" + urlEncode(this->config_.googleClientSecret) +
    "&redirect_uri=" + urlEncode(this->config_.googleRedirectUri) +
    "&grant_type=authorization_code";

  std::map<std::string, std::string> tokenHeaders = {
    {"Content-Type", "application/x-www-form-urlencoded"}
  };
  HttpsClient::Response tokenResp;
  if (!HttpsClient::request(
        HttpsClient::constructRequest("oauth2.googleapis.com", "443", "POST", "/token", tokenHeaders, tokenReqBody),
        tokenResp) ||
      tokenResp.status != 200) {
    return false;
  }
  const std::string& tokenRespBody = tokenResp.body;

  json::JsonElement tokenJson;
  std::string parseError;
  if (!json::JsonElement::parse(tokenRespBody, tokenJson, &parseError) ||
      !tokenJson.contains("access_token") ||
      !tokenJson["access_token"].isString()) {
    return false;
  }
  accessTokenOut = tokenJson["access_token"].asString();
  return true;
}

bool AuthApiHandler::fetchGoogleUserEmail(
  const std::string& accessToken,
  std::string& emailOut
) const {
  std::map<std::string, std::string> userHeaders = {
    {"Authorization", "Bearer " + accessToken}
  };
  HttpsClient::Response userResp;
  if (!HttpsClient::request(
        HttpsClient::constructRequest("openidconnect.googleapis.com", "443", "GET", "/v1/userinfo", userHeaders),
        userResp) ||
      userResp.status != 200) {
    return false;
  }
  const std::string& userRespBody = userResp.body;

  json::JsonElement userInfo;
  std::string parseError;
  if (!json::JsonElement::parse(userRespBody, userInfo, &parseError) ||
      !userInfo.contains("email") ||
      !userInfo["email"].isString()) {
    return false;
  }
  emailOut = userInfo["email"].asString();
  return true;
}

void AuthApiHandler::findOrCreateGoogleUser(const std::string& email) {
  std::vector<json::JsonElement> existing = this->db_.find(
    database::QueryFind("users", "email", json::JsonElement(email), 1)
  );
  if (existing.empty()) {
    json::JsonElement newUser(json::JsonObject{});
    newUser["email"] = json::JsonElement(email);
    newUser["authProvider"] = json::JsonElement("google");
    this->db_.insert("users", newUser, nullptr);
  }
}

bool AuthApiHandler::handleGoogleCallback(
  const std::string& rawTarget,
  const std::map<std::string, std::string>& headers,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut,
  std::string& redirectLocationOut
) {
  if (this->config_.googleClientId.empty() || this->config_.googleClientSecret.empty()) {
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

  std::string accessToken;
  if (!this->exchangeGoogleCodeForToken(params["code"], accessToken)) {
    statusOut = 502;
    responseBodyOut = makeJsonError("Failed to exchange OAuth code.");
    return true;
  }

  std::string email;
  if (!this->fetchGoogleUserEmail(accessToken, email)) {
    statusOut = 502;
    responseBodyOut = makeJsonError("Failed to fetch Google userinfo.");
    return true;
  }

  this->findOrCreateGoogleUser(email);

  std::string token = generateRandomHex(kSessionTokenBytes);
  json::JsonElement sessionDoc(json::JsonObject{});
  sessionDoc["token"] = json::JsonElement(token);
  sessionDoc["email"] = json::JsonElement(email);
  this->db_.insert("sessions", sessionDoc, nullptr);
  setCookieOut = "session=" + token + "; HttpOnly; SameSite=Lax; Path=/";
  if (this->isHttps_) {
    setCookieOut += "; Secure";
  }
  redirectLocationOut = "/";
  statusOut = 302;
  responseBodyOut.clear();
  return true;
}

bool handleApiRequest(
  database::Database& db,
  const ServerConfiguration& config,
  bool isHttps,
  const IncomingRequest& request,
  const std::string& decodedPath,
  int& statusOut,
  std::string& responseBodyOut,
  std::string& setCookieOut,
  std::string& redirectLocationOut
) {
  AuthApiHandler handler(db, config, isHttps);
  return handler.handle(
    request,
    decodedPath,
    statusOut,
    responseBodyOut,
    setCookieOut,
    redirectLocationOut
  );
}

}  // namespace Auth
