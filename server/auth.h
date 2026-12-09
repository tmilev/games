#pragma once

#include <map>
#include <string>

#include "configuration.h"
#include "database/database.h"
#include "request.h"

namespace Auth {

std::string generateRandomHex(size_t numBytes);
std::string hashPassword(const std::string& password, const std::string& saltHex);
bool verifyPassword(
  const std::string& password,
  const std::string& saltHex,
  const std::string& expectedHashHex
);

class AuthApiHandler {
 public:
  AuthApiHandler(database::Database& db, const ServerConfiguration& config, bool isHttps);

  bool handle(
    const IncomingRequest& request,
    const std::string& decodedPath,
    int& statusOut,
    std::string& responseBodyOut,
    std::string& setCookieOut,
    std::string& redirectLocationOut
  );

   std::string authenticatedEmail(const std::map<std::string, std::string>& headers) const;
  std::string authenticatedUserId(const std::map<std::string, std::string>& headers) const;

private:
  bool handleRegister(const std::string& body, int& statusOut, std::string& responseBodyOut);
  bool handleLogin(
    const std::string& body,
    int& statusOut,
    std::string& responseBodyOut,
    std::string& setCookieOut
  );
  bool handleLogout(
    const std::map<std::string, std::string>& headers,
    int& statusOut,
    std::string& responseBodyOut,
    std::string& setCookieOut
  );
  bool handleSession(
    const std::map<std::string, std::string>& headers,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleAdminUsers(
    const std::map<std::string, std::string>& headers,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleAdminBackup(
    const std::map<std::string, std::string>& headers,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleSaveArtwork(
    const std::map<std::string, std::string>& headers,
    const std::string& body,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleListArtworks(
    const std::map<std::string, std::string>& headers,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool isAdminEmail(const std::string& email) const;
  bool handleGoogleAuth(
    int& statusOut,
    std::string& responseBodyOut,
    std::string& setCookieOut,
    std::string& redirectLocationOut
  );
  bool handleActivate(
    const std::string& rawTarget,
    int& statusOut,
    std::string& responseBodyOut,
    std::string& setCookieOut,
    std::string& redirectLocationOut
  );
  bool sendActivationEmail(const std::string& email, const std::string& token) const;
  bool sendEmail(
    const std::string& email,
    const std::string& subject,
    const std::string& text
  ) const;
  bool handleForgotPassword(
    const std::string& body,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleResetPassword(
    const std::string& body,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleGoogleCallback(
    const std::string& rawTarget,
    const std::map<std::string, std::string>& headers,
    int& statusOut,
    std::string& responseBodyOut,
    std::string& setCookieOut,
    std::string& redirectLocationOut
  );
  bool exchangeGoogleCodeForToken(const std::string& code, std::string& accessTokenOut) const;
  bool fetchGoogleUserEmail(const std::string& accessToken, std::string& emailOut) const;
  void findOrCreateGoogleUser(const std::string& email);

  database::Database& db_;
  const ServerConfiguration& config_;
  bool isHttps_;
};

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
);

}  // namespace Auth
