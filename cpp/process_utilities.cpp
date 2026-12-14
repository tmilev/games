#include "process_utilities.h"

#include <cstdio>
#include <sys/wait.h>
#include <unistd.h>

namespace ProcessUtilities {

namespace {

class PipeGuard {
 public:
  ~PipeGuard() {
    closeBoth();
  }

  bool open() {
    if (pipe(descriptors_) < 0) {
      std::perror("pipe");
      return false;
    }
    return true;
  }

  void closeBoth() {
    if (descriptors_[0] >= 0) {
      close(descriptors_[0]);
      descriptors_[0] = -1;
    }
    if (descriptors_[1] >= 0) {
      close(descriptors_[1]);
      descriptors_[1] = -1;
    }
  }

  void redirectChildOutput() {
    close(descriptors_[0]);
    descriptors_[0] = -1;
    dup2(descriptors_[1], STDOUT_FILENO);
    dup2(descriptors_[1], STDERR_FILENO);
    close(descriptors_[1]);
    descriptors_[1] = -1;
  }

  void readAll(std::string& output) {
    close(descriptors_[1]);
    descriptors_[1] = -1;
    char buffer[4096];
    ssize_t bytesRead = 0;
    while ((bytesRead = read(descriptors_[0], buffer, sizeof(buffer))) > 0) {
      output.append(buffer, static_cast<size_t>(bytesRead));
    }
    close(descriptors_[0]);
    descriptors_[0] = -1;
  }

 private:
  int descriptors_[2] = {-1, -1};
};

int runCommandInternal(const std::vector<std::string>& arguments, std::string* output) {
  PipeGuard outputPipe;
  if (output != nullptr) {
    output->clear();
    if (!outputPipe.open()) {
      return 1;
    }
  }

  pid_t processId = fork();
  if (processId < 0) {
    std::perror("fork");
    return 1;
  }

  if (processId == 0) {
    if (output != nullptr) {
      outputPipe.redirectChildOutput();
    }

    std::vector<char*> cArguments;
    cArguments.reserve(arguments.size() + 1);
    for (size_t i = 0; i < arguments.size(); ++i) {
      cArguments.push_back(const_cast<char*>(arguments[i].c_str()));
    }
    cArguments.push_back(nullptr);
    execvp(cArguments[0], cArguments.data());
    std::perror("execvp");
    _exit(127);
  }

  if (output != nullptr) {
    outputPipe.readAll(*output);
  }

  int status = 0;
  if (waitpid(processId, &status, 0) < 0) {
    std::perror("waitpid");
    return 1;
  }
  if (WIFEXITED(status)) {
    return WEXITSTATUS(status);
  }
  return 1;
}

}  // namespace

int runCommand(const std::vector<std::string>& arguments) {
  return runCommandInternal(arguments, nullptr);
}

int runCommandCapture(const std::vector<std::string>& arguments, std::string& output) {
  return runCommandInternal(arguments, &output);
}

}  // namespace ProcessUtilities
