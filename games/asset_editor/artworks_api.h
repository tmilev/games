#ifndef ARTWORKS_API_H
#define ARTWORKS_API_H

#include <string>

#include "../../server/api_handler.h"

class ArtworksApiHandler : public ApiHandler {
public:
  void registerIndexes(database::Database& db) override;

  bool handleRequest(
    const IncomingRequest& request,
    const std::string& decodedPath,
    const ApiContext& context,
    int& statusOut,
    std::string& responseBodyOut
  ) override;

private:
  bool handleSaveArtwork(
    const std::string& userId,
    const std::string& body,
    database::Database& db,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleListArtworks(
    const std::string& userId,
    database::Database& db,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleDeleteArtwork(
    const std::string& userId,
    const std::string& body,
    database::Database& db,
    int& statusOut,
    std::string& responseBodyOut
  );
};

#endif
