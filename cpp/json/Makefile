CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O3

BIN_DIR = bin
TARGET = $(BIN_DIR)/test_json
SRCS = test_json.cpp json.cpp json_parser.cpp json_serialize.cpp
OBJS = $(patsubst %.cpp, $(BIN_DIR)/%.o, $(SRCS))

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(OBJS)

$(BIN_DIR)/%.o: %.cpp json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

test: $(TARGET)
	./$(TARGET)

clean:
	rm -rf $(BIN_DIR)

.PHONY: all test clean
