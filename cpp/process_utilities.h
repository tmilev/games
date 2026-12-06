#pragma once

#include <cstdio>
#include <string>
#include <sys/wait.h>
#include <unistd.h>
#include <vector>

namespace ProcessUtilities {

inline int runCommand(const std::vector<std::string>& args) {
  pid_t pid = fork();
  if (pid < 0) {
    std::perror("fork");
    return 1;
  }
  if (pid == 0) {
    std::vector<char*> cArgs;
    cArgs.reserve(args.size() + 1);
    for (size_t i = 0; i < args.size(); ++i) {
      cArgs.push_back(const_cast<char*>(args[i].c_str()));
    }
    cArgs.push_back(nullptr);
    execvp(cArgs[0], cArgs.data());
    std::perror("execvp");
    _exit(127);
  }

  int status = 0;
  if (waitpid(pid, &status, 0) < 0) {
    std::perror("waitpid");
    return 1;
  }
  if (WIFEXITED(status)) {
    return WEXITSTATUS(status);
  }
  return 1;
}

}  // namespace ProcessUtilities
