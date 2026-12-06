CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -pthread -I../cpp
LDFLAGS ?= -pthread -lssl -lcrypto

CPP_DIR = ../cpp
JSON_DIR = $(CPP_DIR)/json
DB_DIR = $(CPP_DIR)/database
BIN_DIR = bin
TARGET = $(BIN_DIR)/webserver
SRCS = main.cpp http_server.cpp client_connection.cpp request.cpp configuration.cpp runner.cpp auth.cpp
OBJS = $(patsubst %.cpp, $(BIN_DIR)/%.o, $(SRCS)) \
       $(BIN_DIR)/string_utilities.o \
       $(BIN_DIR)/file_utilities.o \
       $(BIN_DIR)/https_client.o \
       $(BIN_DIR)/database.o \
       $(BIN_DIR)/json.o \
       $(BIN_DIR)/json_parser.o \
       $(BIN_DIR)/json_serialize.o

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(OBJS) $(LDFLAGS)

$(BIN_DIR)/%.o: %.cpp http_server.h configuration.h runner.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/string_utilities.o: $(CPP_DIR)/string_utilities.cpp $(CPP_DIR)/string_utilities.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/file_utilities.o: $(CPP_DIR)/file_utilities.cpp $(CPP_DIR)/file_utilities.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/https_client.o: $(CPP_DIR)/https_client.cpp $(CPP_DIR)/https_client.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/database.o: $(DB_DIR)/database.cpp $(DB_DIR)/database.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/json.o: $(JSON_DIR)/json.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/json_parser.o: $(JSON_DIR)/json_parser.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/json_serialize.o: $(JSON_DIR)/json_serialize.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

test: $(TARGET)
	./test_webserver.sh

clean:
	rm -rf $(BIN_DIR)

.PHONY: all test clean
