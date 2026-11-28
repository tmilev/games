CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -I../json

JSON_DIR = ../json
JSON_SRCS = $(JSON_DIR)/json.cpp $(JSON_DIR)/json_parser.cpp $(JSON_DIR)/json_serialize.cpp
JSON_OBJS = $(patsubst $(JSON_DIR)/%.cpp, $(BIN_DIR)/%.o, $(JSON_SRCS))

BIN_DIR = bin
TARGET = $(BIN_DIR)/chromedriver_cli
SRCS = main.cpp chromedriver.cpp
OBJS = $(patsubst %.cpp, $(BIN_DIR)/%.o, $(SRCS)) $(JSON_OBJS)

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(OBJS)

$(BIN_DIR)/%.o: %.cpp chromedriver.h js_snippets.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/%.o: $(JSON_DIR)/%.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

clean:
	rm -rf $(BIN_DIR) screenshot.png

.PHONY: all clean
