#ifndef MUSIC_SCORES_API_H
#define MUSIC_SCORES_API_H

#include <string>

#include "../../server/api_handler.h"

class MusicScoresApiHandler : public ApiHandler {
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
  bool handleSaveScore(
    const std::string& userId,
    const std::string& body,
    database::Database& db,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleListScores(
    const std::string& userId,
    database::Database& db,
    int& statusOut,
    std::string& responseBodyOut
  );
  bool handleDeleteScore(
    const std::string& userId,
    const std::string& body,
    database::Database& db,
    int& statusOut,
    std::string& responseBodyOut
  );
};

#endif
