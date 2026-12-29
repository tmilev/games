CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -Werror -O2

BIN_DIR = bin
TARGET = $(BIN_DIR)/png_test

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) png.cpp png_diffing.cpp png_test.cpp png.h png_diffing.h
	$(CXX) $(CXXFLAGS) -o $@ png.cpp png_diffing.cpp png_test.cpp

test: $(TARGET)
	./$(TARGET)

clean:
	rm -rf $(BIN_DIR)

.PHONY: all test clean
