#ifndef CPP_CERTBOT_CERTBOT_H
#define CPP_CERTBOT_CERTBOT_H

#include "json/json.h"

#include <openssl/evp.h>
#include <string>

namespace certbot {

class AcmeClient {
 public:
  explicit AcmeClient(bool staging = false);
  ~AcmeClient();

  bool generateAccountKey();
  bool fetchDirectory();
  std::string keyThumbprint() const;

  const std::string& newAccountUrl() const;
  const std::string& newOrderUrl() const;

 private:
  json::JsonElement exportJsonWebKey() const;

  std::string directoryUrl_;
  std::string newNonceUrl_;
  std::string newAccountUrl_;
  std::string newOrderUrl_;
  EVP_PKEY* accountKey_ = nullptr;
};

}  // namespace certbot

#endif  // CPP_CERTBOT_CERTBOT_H
