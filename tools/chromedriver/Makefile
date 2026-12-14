CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -I../../cpp -I../../cpp/json -I../../cpp/base64 -I../../cpp/websocket -MMD -MP

JSON_DIR = ../../cpp/json
JSON_SRCS = $(JSON_DIR)/json.cpp $(JSON_DIR)/json_parser.cpp $(JSON_DIR)/json_serialize.cpp
JSON_OBJS = $(patsubst $(JSON_DIR)/%.cpp, $(BIN_DIR)/%.o, $(JSON_SRCS))

BASE64_DIR = ../../cpp/base64
BASE64_OBJS = $(BIN_DIR)/base64.o

WEBSOCKET_DIR = ../../cpp/websocket
WEBSOCKET_OBJS = $(BIN_DIR)/websocket.o

BIN_DIR = bin
TARGET = $(BIN_DIR)/chromedriver_cli
SRCS = main.cpp chromedriver.cpp command_line_runner.cpp
OBJS = $(patsubst %.cpp, $(BIN_DIR)/%.o, $(SRCS)) $(JSON_OBJS) $(BASE64_OBJS) $(WEBSOCKET_OBJS) $(BIN_DIR)/https_client.o $(BIN_DIR)/http_headers.o

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(OBJS) -lssl -lcrypto

$(BIN_DIR)/%.o: %.cpp chromedriver.h js_snippets.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/%.o: $(JSON_DIR)/%.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/base64.o: $(BASE64_DIR)/base64.cpp $(BASE64_DIR)/base64.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/websocket.o: $(WEBSOCKET_DIR)/websocket.cpp $(WEBSOCKET_DIR)/websocket.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/https_client.o: ../../cpp/https_client.cpp ../../cpp/https_client.h ../../cpp/http_headers.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/http_headers.o: ../../cpp/http_headers.cpp ../../cpp/http_headers.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

test: $(BIN_DIR)/chromedriver_test $(BIN_DIR)/command_line_runner_test
	./$(BIN_DIR)/chromedriver_test
	./$(BIN_DIR)/command_line_runner_test

$(BIN_DIR)/chromedriver_test: $(BIN_DIR) chromedriver_test.cpp $(BIN_DIR)/chromedriver.o $(JSON_OBJS) $(BASE64_OBJS) $(WEBSOCKET_OBJS) $(BIN_DIR)/https_client.o $(BIN_DIR)/http_headers.o
	$(CXX) $(CXXFLAGS) -o $@ chromedriver_test.cpp $(BIN_DIR)/chromedriver.o $(JSON_OBJS) $(BASE64_OBJS) $(WEBSOCKET_OBJS) $(BIN_DIR)/https_client.o $(BIN_DIR)/http_headers.o -lssl -lcrypto

$(BIN_DIR)/command_line_runner_test: $(BIN_DIR) command_line_runner_test.cpp $(BIN_DIR)/chromedriver.o $(BIN_DIR)/command_line_runner.o $(JSON_OBJS) $(BASE64_OBJS) $(WEBSOCKET_OBJS) $(BIN_DIR)/https_client.o $(BIN_DIR)/http_headers.o
	$(CXX) $(CXXFLAGS) -o $@ command_line_runner_test.cpp $(BIN_DIR)/chromedriver.o $(BIN_DIR)/command_line_runner.o $(JSON_OBJS) $(BASE64_OBJS) $(WEBSOCKET_OBJS) $(BIN_DIR)/https_client.o $(BIN_DIR)/http_headers.o -lssl -lcrypto

clean:
	rm -rf $(BIN_DIR) screenshot.png

DEPS = $(OBJS:.o=.d)
-include $(DEPS)

.PHONY: all clean
