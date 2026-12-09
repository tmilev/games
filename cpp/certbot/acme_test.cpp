#include "acme.h"

#include <cassert>
#include <iostream>
#include <string>

namespace {

void testHttpChallengeDefaults() {
  certbot::HttpChallenge challenge;
  assert(!challenge.ok);
  assert(challenge.token.empty());
  assert(challenge.keyAuthorization.empty());
  assert(challenge.orderUrl.empty());
  assert(challenge.finalizeUrl.empty());
  assert(challenge.challengeUrl.empty());
}

void testInitialState() {
  certbot::AcmeClient client(/*staging=*/true);
  assert(client.newAccountUrl().empty());
  assert(client.newOrderUrl().empty());
}

void testGenerateAccountKeyAndThumbprint() {
  certbot::AcmeClient client(/*staging=*/true);
  assert(client.generateAccountKey());

  std::string thumbprint = client.keyThumbprint();
  // SHA-256 digest (32 bytes) encoded with unpadded base64url is 43 characters.
  assert(thumbprint.size() == 43);
  for (char c : thumbprint) {
    assert(c != '+' && c != '/' && c != '=');
  }

  certbot::AcmeClient otherClient(/*staging=*/true);
  assert(otherClient.generateAccountKey());
  assert(otherClient.keyThumbprint() != thumbprint);
}

void testCompleteCertificateIssuanceRejectsInvalidChallenge() {
  certbot::AcmeClient client(/*staging=*/true);
  assert(client.generateAccountKey());

  certbot::HttpChallenge invalidChallenge;
  assert(!client.completeCertificateIssuance(
    "example.org",
    invalidChallenge,
    "/tmp/unused_cert.pem",
    "/tmp/unused_key.pem"
  ));
}

}  // namespace

int main() {
  testHttpChallengeDefaults();
  testInitialState();
  testGenerateAccountKeyAndThumbprint();
  testCompleteCertificateIssuanceRejectsInvalidChallenge();
  std::cout << "All acme tests passed!" << std::endl;
  return 0;
}
