CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -I.. -MMD -MP

CPP_DIR = ..
JSON_SRCS = $(CPP_DIR)/json/json.cpp $(CPP_DIR)/json/json_parser.cpp $(CPP_DIR)/json/json_serialize.cpp
SRCS = certbot_cli.cpp certbot.cpp $(CPP_DIR)/https_client.cpp $(CPP_DIR)/base64/base64.cpp $(JSON_SRCS)

BIN_DIR = bin
TARGET = $(BIN_DIR)/certbot

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(SRCS)
	$(CXX) $(CXXFLAGS) -o $@ $(SRCS) -lssl -lcrypto

clean:
	rm -rf $(BIN_DIR)

.PHONY: all clean
