#ifndef API_HANDLER_H
#define API_HANDLER_H

#include <string>

#include "database/database.h"
#include "request.h"

struct ApiContext {
  database::Database& db;
  std::string authenticatedUserId;
};

class ApiHandler {
public:
  virtual ~ApiHandler() = default;

  virtual void registerIndexes(database::Database& db) {
    (void)db;
  }

  virtual bool handleRequest(
    const IncomingRequest& request,
    const std::string& decodedPath,
    const ApiContext& context,
    int& statusOut,
    std::string& responseBodyOut
  ) = 0;
};

#endif
