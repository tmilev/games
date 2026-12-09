#ifndef CPP_CERTBOT_CERTBOT_H
#define CPP_CERTBOT_CERTBOT_H

#include "json/json.h"

#include <openssl/evp.h>
#include <map>
#include <string>

namespace certbot {

struct HttpChallenge {
  bool ok = false;
  std::string token;
  std::string keyAuthorization;
  std::string orderUrl;
  std::string finalizeUrl;
  std::string challengeUrl;
};

class AcmeClient {
 public:
  explicit AcmeClient(bool staging = false);
  ~AcmeClient();

  bool generateAccountKey();
  bool fetchDirectory();
  std::string keyThumbprint() const;

  bool registerAccount();
  HttpChallenge prepareHttpChallenge(const std::string& domain);
  bool completeCertificateIssuance(
    const std::string& domain,
    const HttpChallenge& challenge,
    const std::string& certOutputPath,
    const std::string& keyOutputPath
  );

  const std::string& newAccountUrl() const;
  const std::string& newOrderUrl() const;

 private:
  json::JsonElement exportJsonWebKey() const;
  bool fetchNonce();
  std::string signJws(const std::string& url, const std::string& payloadJson, bool useJwk) const;
  bool signedPost(
    const std::string& url,
    const std::string& payloadJson,
    bool useJwk,
    int& statusOut,
    std::string& bodyOut,
    std::map<std::string, std::string>* headersOut = nullptr
  );

  std::string directoryUrl_;
  std::string newNonceUrl_;
  std::string newAccountUrl_;
  std::string newOrderUrl_;
  std::string accountUrl_;
  std::string replayNonce_;
  EVP_PKEY* accountKey_ = nullptr;
};

}  // namespace certbot

#endif  // CPP_CERTBOT_CERTBOT_H
