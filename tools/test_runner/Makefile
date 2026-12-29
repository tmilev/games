CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -pthread -I../../cpp -I../../cpp/base64 -I../../cpp/json -I../../cpp/png -I../../cpp/websocket -I../chromedriver -I../../server -MMD -MP

BASE64_DIR = ../../cpp/base64
CHROMEDRIVER_DIR = ../chromedriver
CHROMEDRIVER_OBJS = \
	$(CHROMEDRIVER_DIR)/bin/chromedriver.o \
	$(CHROMEDRIVER_DIR)/bin/command_line_runner.o \
	$(CHROMEDRIVER_DIR)/bin/json.o \
	$(CHROMEDRIVER_DIR)/bin/json_parser.o \
	$(CHROMEDRIVER_DIR)/bin/json_serialize.o \
	$(CHROMEDRIVER_DIR)/bin/websocket.o \
	$(CHROMEDRIVER_DIR)/bin/https_client.o \
	$(CHROMEDRIVER_DIR)/bin/http_headers.o
SERVER_DIR = ../../server
SERVER_OBJS = \
	$(SERVER_DIR)/bin/http_server.o \
	$(SERVER_DIR)/bin/client_connection.o \
	$(SERVER_DIR)/bin/request.o \
	$(SERVER_DIR)/bin/configuration.o \
	$(SERVER_DIR)/bin/auth.o \
	$(SERVER_DIR)/bin/session_manager.o \
	$(SERVER_DIR)/bin/thread_pool.o \
	$(SERVER_DIR)/bin/artworks_api.o \
	$(SERVER_DIR)/bin/string_utilities.o \
	$(SERVER_DIR)/bin/url.o \
	$(SERVER_DIR)/bin/file_utilities.o \
	$(SERVER_DIR)/bin/signals.o \
	$(SERVER_DIR)/bin/acme.o \
	$(SERVER_DIR)/bin/database.o
BIN_DIR = bin
TARGET = $(BIN_DIR)/test_runner

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(CHROMEDRIVER_OBJS):
	$(MAKE) -C $(CHROMEDRIVER_DIR)

$(SERVER_OBJS):
	$(MAKE) -C $(SERVER_DIR)

$(TARGET): $(BIN_DIR) $(BIN_DIR)/main.o $(BIN_DIR)/base64.o $(BIN_DIR)/png.o $(BIN_DIR)/png_diffing.o $(BIN_DIR)/process_utilities.o $(CHROMEDRIVER_OBJS) $(SERVER_OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(BIN_DIR)/main.o $(BIN_DIR)/base64.o $(BIN_DIR)/png.o $(BIN_DIR)/png_diffing.o $(BIN_DIR)/process_utilities.o $(CHROMEDRIVER_OBJS) $(SERVER_OBJS) -pthread -lssl -lcrypto

$(BIN_DIR)/main.o: main.cpp | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c main.cpp -o $@

$(BIN_DIR)/base64.o: $(BASE64_DIR)/base64.cpp $(BASE64_DIR)/base64.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $(BASE64_DIR)/base64.cpp -o $@

$(BIN_DIR)/png.o: ../../cpp/png/png.cpp ../../cpp/png/png.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c ../../cpp/png/png.cpp -o $@

$(BIN_DIR)/png_diffing.o: ../../cpp/png/png_diffing.cpp ../../cpp/png/png_diffing.h ../../cpp/png/png.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c ../../cpp/png/png_diffing.cpp -o $@

$(BIN_DIR)/process_utilities.o: ../../cpp/process_utilities.cpp ../../cpp/process_utilities.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c ../../cpp/process_utilities.cpp -o $@

clean:
	rm -rf $(BIN_DIR)

DEPS = $(BIN_DIR)/main.d $(BIN_DIR)/base64.d
-include $(DEPS)

.PHONY: all clean
