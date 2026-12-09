#include "certbot.h"

#include "base64/base64.h"
#include "https_client.h"

#include <openssl/bn.h>
#include <openssl/ec.h>
#include <openssl/sha.h>

#include <iostream>
#include <vector>

namespace certbot {

namespace {

std::string sha256Base64Url(const std::string& input) {
  uint8_t digest[SHA256_DIGEST_LENGTH];
  SHA256(reinterpret_cast<const uint8_t*>(input.data()), input.size(), digest);
  return base64::encodeUrl(std::vector<unsigned char>(digest, digest + SHA256_DIGEST_LENGTH));
}

bool parseHttpsUrl(const std::string& url, std::string& hostOut, std::string& pathOut) {
  const std::string prefix = "https://";
  if (url.rfind(prefix, 0) != 0) {
    return false;
  }
  size_t hostStart = prefix.size();
  size_t slash = url.find('/', hostStart);
  if (slash == std::string::npos) {
    hostOut = url.substr(hostStart);
    pathOut = "/";
  } else {
    hostOut = url.substr(hostStart, slash - hostStart);
    pathOut = url.substr(slash);
  }
  return !hostOut.empty();
}

}  // namespace

AcmeClient::AcmeClient(bool staging)
    : directoryUrl_(
        staging
          ? "https://acme-staging-v02.api.letsencrypt.org/directory"
          : "https://acme-v02.api.letsencrypt.org/directory"
      ) {}

AcmeClient::~AcmeClient() {
  if (this->accountKey_ != nullptr) {
    EVP_PKEY_free(this->accountKey_);
  }
}

bool AcmeClient::generateAccountKey() {
  EVP_PKEY_CTX* ctx = EVP_PKEY_CTX_new_id(EVP_PKEY_EC, nullptr);
  if (ctx == nullptr) {
    return false;
  }
  bool ok = EVP_PKEY_keygen_init(ctx) == 1 &&
            EVP_PKEY_CTX_set_ec_paramgen_curve_nid(ctx, NID_X9_62_prime256v1) == 1 &&
            EVP_PKEY_keygen(ctx, &this->accountKey_) == 1;
  EVP_PKEY_CTX_free(ctx);
  return ok;
}

bool AcmeClient::fetchDirectory() {
  std::string host;
  std::string path;
  if (!parseHttpsUrl(this->directoryUrl_, host, path)) {
    return false;
  }
  int status = 0;
  std::string body;
  std::string err;
  if (!HttpsClient::request(host, "443", "GET", path, {}, "", status, body, &err) || status != 200) {
    std::cerr << "[-] Failed to fetch ACME directory (" << status << "): " << err << "\n";
    return false;
  }
  json::JsonElement dir;
  if (!json::JsonElement::parse(body, dir, &err) || !dir.isObject()) {
    std::cerr << "[-] Invalid ACME directory JSON: " << err << "\n";
    return false;
  }
  this->newNonceUrl_ = dir["newNonce"].asString();
  this->newAccountUrl_ = dir["newAccount"].asString();
  this->newOrderUrl_ = dir["newOrder"].asString();
  return !this->newNonceUrl_.empty() && !this->newAccountUrl_.empty() && !this->newOrderUrl_.empty();
}

std::string AcmeClient::keyThumbprint() const {
  json::JsonElement jsonWebKey = this->exportJsonWebKey();
  const std::string& x = jsonWebKey["x"].asString();
  const std::string& y = jsonWebKey["y"].asString();
  // RFC 7638 requires keys in exact lexicographical order (crv, kty, x, y) with no whitespace.
  // Do NOT replace with jsonWebKey.serialize(false): JsonObject uses std::unordered_map,
  // which does not guarantee key order.
  std::string canonical =
    std::string("{\"crv\":\"P-256\",\"kty\":\"EC\",\"x\":\"") + x +
    "\",\"y\":\"" + y + "\"}";
  return sha256Base64Url(canonical);
}

const std::string& AcmeClient::newAccountUrl() const {
  return this->newAccountUrl_;
}

const std::string& AcmeClient::newOrderUrl() const {
  return this->newOrderUrl_;
}

json::JsonElement AcmeClient::exportJsonWebKey() const {
  BIGNUM* x = nullptr;
  BIGNUM* y = nullptr;
  EVP_PKEY_get_bn_param(this->accountKey_, "qx", &x);
  EVP_PKEY_get_bn_param(this->accountKey_, "qy", &y);
  uint8_t xBuf[32] = {0};
  uint8_t yBuf[32] = {0};
  if (x != nullptr) {
    BN_bn2binpad(x, xBuf, 32);
    BN_free(x);
  }
  if (y != nullptr) {
    BN_bn2binpad(y, yBuf, 32);
    BN_free(y);
  }
  json::JsonElement result(json::JsonObject{});
  result["kty"] = json::JsonElement("EC");
  result["crv"] = json::JsonElement("P-256");
  result["x"] = json::JsonElement(base64::encodeUrl(std::vector<unsigned char>(xBuf, xBuf + 32)));
  result["y"] = json::JsonElement(base64::encodeUrl(std::vector<unsigned char>(yBuf, yBuf + 32)));
  return result;
}

}  // namespace certbot
