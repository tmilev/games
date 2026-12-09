CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -Werror -O2

BIN_DIR = bin
TARGET = $(BIN_DIR)/base64_test

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) base64.cpp base64_test.cpp base64.h
	$(CXX) $(CXXFLAGS) -o $@ base64.cpp base64_test.cpp

test: $(TARGET)
	./$(TARGET)

clean:
	rm -rf $(BIN_DIR)

.PHONY: all test clean
