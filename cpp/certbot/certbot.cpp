#include "certbot.h"

#include "base64/base64.h"
#include "https_client.h"

#include <openssl/bn.h>
#include <openssl/ec.h>
#include <openssl/ecdsa.h>
#include <openssl/pem.h>
#include <openssl/sha.h>
#include <openssl/x509.h>
#include <openssl/x509v3.h>

#include <chrono>
#include <fstream>
#include <iostream>
#include <thread>
#include <vector>

namespace certbot {

namespace {

std::string encodeUrlString(const std::string& input) {
  return base64::encodeUrl(std::vector<unsigned char>(input.begin(), input.end()));
}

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

bool writeTextFile(const std::string& path, const std::string& content) {
  std::ofstream out(path, std::ios::binary | std::ios::trunc);
  if (!out.is_open()) {
    return false;
  }
  out.write(content.data(), static_cast<std::streamsize>(content.size()));
  return out.good();
}

bool generateDomainKeyAndCsr(
  const std::string& domain,
  std::string& privateKeyPemOut,
  std::vector<unsigned char>& csrDerOut
) {
  EVP_PKEY* domainKey = nullptr;
  EVP_PKEY_CTX* kctx = EVP_PKEY_CTX_new_id(EVP_PKEY_EC, nullptr);
  if (kctx == nullptr) {
    return false;
  }
  bool keyOk = EVP_PKEY_keygen_init(kctx) == 1 &&
               EVP_PKEY_CTX_set_ec_paramgen_curve_nid(kctx, NID_X9_62_prime256v1) == 1 &&
               EVP_PKEY_keygen(kctx, &domainKey) == 1;
  EVP_PKEY_CTX_free(kctx);
  if (!keyOk || domainKey == nullptr) {
    return false;
  }

  BIO* keyBio = BIO_new(BIO_s_mem());
  PEM_write_bio_PrivateKey(keyBio, domainKey, nullptr, nullptr, 0, nullptr, nullptr);
  BUF_MEM* keyBuf = nullptr;
  BIO_get_mem_ptr(keyBio, &keyBuf);
  privateKeyPemOut.assign(keyBuf->data, keyBuf->length);
  BIO_free(keyBio);

  X509_REQ* req = X509_REQ_new();
  X509_REQ_set_version(req, 0);
  X509_NAME* name = X509_REQ_get_subject_name(req);
  X509_NAME_add_entry_by_txt(
    name, "CN", MBSTRING_ASC, reinterpret_cast<const unsigned char*>(domain.c_str()), -1, -1, 0
  );

  STACK_OF(X509_EXTENSION)* exts = sk_X509_EXTENSION_new_null();
  std::string san = "DNS:" + domain;
  X509_EXTENSION* ext = X509V3_EXT_conf_nid(nullptr, nullptr, NID_subject_alt_name, san.c_str());
  if (ext != nullptr) {
    sk_X509_EXTENSION_push(exts, ext);
    X509_REQ_add_extensions(req, exts);
  }
  sk_X509_EXTENSION_pop_free(exts, X509_EXTENSION_free);

  X509_REQ_set_pubkey(req, domainKey);
  bool signedOk = X509_REQ_sign(req, domainKey, EVP_sha256()) > 0;
  if (signedOk) {
    int derLen = i2d_X509_REQ(req, nullptr);
    if (derLen > 0) {
      csrDerOut.resize(static_cast<size_t>(derLen));
      unsigned char* p = csrDerOut.data();
      i2d_X509_REQ(req, &p);
    } else {
      signedOk = false;
    }
  }
  X509_REQ_free(req);
  EVP_PKEY_free(domainKey);
  return signedOk;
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
  HttpsClient::OutgoingRequest req;
  req.host = host;
  req.path = path;
  int status = 0;
  std::string body;
  std::string err;
  if (!HttpsClient::request(req, status, body, &err) || status != 200) {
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

bool AcmeClient::fetchNonce() {
  std::string host;
  std::string path;
  if (!parseHttpsUrl(this->newNonceUrl_, host, path)) {
    return false;
  }
  HttpsClient::OutgoingRequest req;
  req.host = host;
  req.method = "HEAD";
  req.path = path;
  int status = 0;
  std::string body;
  std::map<std::string, std::string> headers;
  if (!HttpsClient::request(req, status, body, nullptr, &headers)) {
    return false;
  }
  auto it = headers.find("replay-nonce");
  if (it == headers.end() || it->second.empty()) {
    return false;
  }
  this->replayNonce_ = it->second;
  return true;
}

std::string AcmeClient::signJws(
  const std::string& url,
  const std::string& payloadJson,
  bool useJwk
) const {
  json::JsonElement protectedObj(json::JsonObject{});
  protectedObj["alg"] = json::JsonElement("ES256");
  protectedObj["nonce"] = json::JsonElement(this->replayNonce_);
  protectedObj["url"] = json::JsonElement(url);
  if (useJwk) {
    protectedObj["jwk"] = this->exportJsonWebKey();
  } else {
    protectedObj["kid"] = json::JsonElement(this->accountUrl_);
  }

  std::string protectedB64 = encodeUrlString(protectedObj.serialize(false));
  std::string payloadB64 = encodeUrlString(payloadJson);
  std::string signingInput = protectedB64 + "." + payloadB64;

  EVP_MD_CTX* mdCtx = EVP_MD_CTX_new();
  size_t derSigLen = 0;
  std::vector<unsigned char> derSig;
  if (mdCtx != nullptr &&
      EVP_DigestSignInit(mdCtx, nullptr, EVP_sha256(), nullptr, this->accountKey_) == 1 &&
      EVP_DigestSignUpdate(mdCtx, signingInput.data(), signingInput.size()) == 1 &&
      EVP_DigestSignFinal(mdCtx, nullptr, &derSigLen) == 1) {
    derSig.resize(derSigLen);
    EVP_DigestSignFinal(mdCtx, derSig.data(), &derSigLen);
    derSig.resize(derSigLen);
  }
  if (mdCtx != nullptr) {
    EVP_MD_CTX_free(mdCtx);
  }

  const unsigned char* p = derSig.data();
  ECDSA_SIG* ecSig = d2i_ECDSA_SIG(nullptr, &p, static_cast<long>(derSig.size()));
  std::vector<unsigned char> rawSig(64, 0);
  if (ecSig != nullptr) {
    const BIGNUM* r = nullptr;
    const BIGNUM* s = nullptr;
    ECDSA_SIG_get0(ecSig, &r, &s);
    BN_bn2binpad(r, rawSig.data(), 32);
    BN_bn2binpad(s, rawSig.data() + 32, 32);
    ECDSA_SIG_free(ecSig);
  }

  json::JsonElement jws(json::JsonObject{});
  jws["protected"] = json::JsonElement(protectedB64);
  jws["payload"] = json::JsonElement(payloadB64);
  jws["signature"] = json::JsonElement(base64::encodeUrl(rawSig));
  return jws.serialize(false);
}

bool AcmeClient::signedPost(
  const std::string& url,
  const std::string& payloadJson,
  bool useJwk,
  int& statusOut,
  std::string& bodyOut,
  std::map<std::string, std::string>* headersOut
) {
  if (this->replayNonce_.empty() && !this->fetchNonce()) {
    return false;
  }
  std::string host;
  std::string path;
  if (!parseHttpsUrl(url, host, path)) {
    return false;
  }
  HttpsClient::OutgoingRequest req;
  req.host = host;
  req.method = "POST";
  req.path = path;
  req.headers["Content-Type"] = "application/jose+json";
  req.body = this->signJws(url, payloadJson, useJwk);
  std::map<std::string, std::string> respHeaders;
  std::string err;
  bool ok = HttpsClient::request(
    req, statusOut, bodyOut, &err, &respHeaders
  );
  auto nonceIt = respHeaders.find("replay-nonce");
  if (nonceIt != respHeaders.end() && !nonceIt->second.empty()) {
    this->replayNonce_ = nonceIt->second;
  } else {
    this->replayNonce_.clear();
  }
  if (headersOut != nullptr) {
    *headersOut = std::move(respHeaders);
  }
  return ok;
}

bool AcmeClient::registerAccount() {
  json::JsonElement payload(json::JsonObject{});
  payload["termsOfServiceAgreed"] = json::JsonElement(true);
  int status = 0;
  std::string body;
  std::map<std::string, std::string> headers;
  if (!this->signedPost(this->newAccountUrl_, payload.serialize(false), true, status, body, &headers) ||
      (status != 200 && status != 201)) {
    std::cerr << "[-] ACME newAccount failed (" << status << "): " << body << "\n";
    return false;
  }
  auto locIt = headers.find("location");
  if (locIt == headers.end() || locIt->second.empty()) {
    return false;
  }
  this->accountUrl_ = locIt->second;
  return true;
}

HttpChallenge AcmeClient::prepareHttpChallenge(const std::string& domain) {
  HttpChallenge result;
  if (this->accountUrl_.empty() && !this->registerAccount()) {
    return result;
  }

  json::JsonElement ident(json::JsonObject{});
  ident["type"] = json::JsonElement("dns");
  ident["value"] = json::JsonElement(domain);
  json::JsonArray idents;
  idents.push_back(std::make_unique<json::JsonElement>(std::move(ident)));
  json::JsonElement orderPayload(json::JsonObject{});
  orderPayload["identifiers"] = json::JsonElement(std::move(idents));

  int status = 0;
  std::string body;
  std::map<std::string, std::string> headers;
  if (!this->signedPost(this->newOrderUrl_, orderPayload.serialize(false), false, status, body, &headers) ||
      status != 201) {
    std::cerr << "[-] ACME newOrder failed (" << status << "): " << body << "\n";
    return result;
  }
  result.orderUrl = headers["location"];
  json::JsonElement orderJson;
  if (!json::JsonElement::parse(body, orderJson) || !orderJson.contains("finalize") ||
      !orderJson.contains("authorizations") || orderJson["authorizations"].asArray().empty()) {
    return result;
  }
  result.finalizeUrl = orderJson["finalize"].asString();
  std::string authzUrl = orderJson["authorizations"].asArray()[0]->asString();

  if (!this->signedPost(authzUrl, "", false, status, body) || status != 200) {
    std::cerr << "[-] ACME authz fetch failed (" << status << ")\n";
    return result;
  }
  json::JsonElement authzJson;
  if (!json::JsonElement::parse(body, authzJson) || !authzJson.contains("challenges")) {
    return result;
  }
  const json::JsonArray& challenges = authzJson["challenges"].asArray();
  for (size_t i = 0; i < challenges.size(); ++i) {
    if (challenges[i] != nullptr && (*challenges[i])["type"].asString() == "http-01") {
      result.token = (*challenges[i])["token"].asString();
      result.challengeUrl = (*challenges[i])["url"].asString();
      break;
    }
  }
  if (result.token.empty() || result.challengeUrl.empty()) {
    std::cerr << "[-] No http-01 challenge offered.\n";
    return result;
  }

  result.keyAuthorization = result.token + "." + this->keyThumbprint();
  result.ok = true;
  return result;
}

bool AcmeClient::completeCertificateIssuance(
  const std::string& domain,
  const HttpChallenge& challenge,
  const std::string& certOutputPath,
  const std::string& keyOutputPath
) {
  int status = 0;
  std::string body;
  if (!this->signedPost(challenge.challengeUrl, "{}", false, status, body) || status != 200) {
    std::cerr << "[-] ACME challenge trigger failed (" << status << "): " << body << "\n";
    return false;
  }

  for (int i = 0; i < 30; ++i) {
    std::this_thread::sleep_for(std::chrono::seconds(2));
    if (!this->signedPost(challenge.orderUrl, "", false, status, body) || status != 200) {
      continue;
    }
    json::JsonElement pollJson;
    if (json::JsonElement::parse(body, pollJson)) {
      std::string orderStatus = pollJson["status"].asString();
      if (orderStatus == "ready" || orderStatus == "valid") {
        break;
      }
      if (orderStatus == "invalid") {
        std::cerr << "[-] ACME order became invalid: " << body << "\n";
        return false;
      }
    }
  }

  std::string privateKeyPem;
  std::vector<unsigned char> csrDer;
  if (!generateDomainKeyAndCsr(domain, privateKeyPem, csrDer)) {
    std::cerr << "[-] Failed to generate domain key/CSR.\n";
    return false;
  }
  json::JsonElement finalizePayload(json::JsonObject{});
  finalizePayload["csr"] = json::JsonElement(base64::encodeUrl(csrDer));
  if (!this->signedPost(challenge.finalizeUrl, finalizePayload.serialize(false), false, status, body) ||
      (status != 200 && status != 202)) {
    std::cerr << "[-] ACME finalize failed (" << status << "): " << body << "\n";
    return false;
  }

  std::string certUrl;
  for (int i = 0; i < 30; ++i) {
    json::JsonElement pollJson;
    if (json::JsonElement::parse(body, pollJson) && pollJson["status"].asString() == "valid" &&
        pollJson.contains("certificate")) {
      certUrl = pollJson["certificate"].asString();
      break;
    }
    std::this_thread::sleep_for(std::chrono::seconds(2));
    this->signedPost(challenge.orderUrl, "", false, status, body);
  }
  if (certUrl.empty()) {
    std::cerr << "[-] Timed out waiting for certificate URL.\n";
    return false;
  }

  std::string fullchainPem;
  if (!this->signedPost(certUrl, "", false, status, fullchainPem) || status != 200) {
    std::cerr << "[-] Failed to download certificate (" << status << ").\n";
    return false;
  }
  return writeTextFile(certOutputPath, fullchainPem) && writeTextFile(keyOutputPath, privateKeyPem);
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
