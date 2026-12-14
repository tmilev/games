CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -I../../cpp -I../../cpp/base64 -MMD -MP

BASE64_DIR = ../../cpp/base64
BIN_DIR = bin
TARGET = $(BIN_DIR)/test_runner

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(BIN_DIR)/main.o $(BIN_DIR)/base64.o $(BIN_DIR)/process_utilities.o
	$(CXX) $(CXXFLAGS) -o $@ $(BIN_DIR)/main.o $(BIN_DIR)/base64.o $(BIN_DIR)/process_utilities.o

$(BIN_DIR)/main.o: main.cpp | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c main.cpp -o $@

$(BIN_DIR)/base64.o: $(BASE64_DIR)/base64.cpp $(BASE64_DIR)/base64.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $(BASE64_DIR)/base64.cpp -o $@

$(BIN_DIR)/process_utilities.o: ../../cpp/process_utilities.cpp ../../cpp/process_utilities.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c ../../cpp/process_utilities.cpp -o $@

clean:
	rm -rf $(BIN_DIR)

DEPS = $(BIN_DIR)/main.d $(BIN_DIR)/base64.d
-include $(DEPS)

.PHONY: all clean
