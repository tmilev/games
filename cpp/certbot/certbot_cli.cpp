#include "certbot.h"

#include <iostream>
#include <string>

int main(int argc, char* argv[]) {
  bool staging = false;
  std::string domain;
  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--staging") {
      staging = true;
    } else if (arg == "-d" && i + 1 < argc) {
      domain = argv[++i];
    }
  }
  if (domain.empty()) {
    std::cout << "Usage: certbot -d <domain> [--staging]\n";
    return 1;
  }

  certbot::AcmeClient client(staging);
  if (!client.generateAccountKey()) {
    std::cerr << "[-] Failed to generate ECDSA P-256 account key.\n";
    return 1;
  }
  if (!client.fetchDirectory()) {
    return 1;
  }
  std::cout << "[+] Connected to Let's Encrypt ACME v2" << (staging ? " (staging)" : "") << "\n"
            << "    newAccount: " << client.newAccountUrl() << "\n"
            << "    newOrder:   " << client.newOrderUrl() << "\n"
            << "    JWK thumbprint: " << client.keyThumbprint() << "\n";
  return 0;
}
