CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -I.. -MMD -MP

CPP_DIR = ..
JSON_SRCS = $(CPP_DIR)/json/json.cpp $(CPP_DIR)/json/json_parser.cpp $(CPP_DIR)/json/json_serialize.cpp
LIB_SRCS = acme.cpp $(CPP_DIR)/https_client.cpp $(CPP_DIR)/http_headers.cpp $(CPP_DIR)/base64/base64.cpp $(JSON_SRCS)
SRCS = certbot_cli.cpp $(LIB_SRCS)
TEST_SRCS = acme_test.cpp $(LIB_SRCS)

BIN_DIR = bin
TARGET = $(BIN_DIR)/certbot
TEST_TARGET = $(BIN_DIR)/acme_test

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(SRCS)
	$(CXX) $(CXXFLAGS) -o $@ $(SRCS) -lssl -lcrypto

$(TEST_TARGET): $(BIN_DIR) $(TEST_SRCS)
	$(CXX) $(CXXFLAGS) -o $@ $(TEST_SRCS) -lssl -lcrypto

test: $(TEST_TARGET)
	./$(TEST_TARGET)

clean:
	rm -rf $(BIN_DIR)

.PHONY: all test clean
