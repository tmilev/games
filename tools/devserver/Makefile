CXX := g++
CXXFLAGS := -std=c++17 -Wall -Wextra -Werror -O2 -I../../cpp -I../../server

JSON_SRCS := ../../cpp/json/json.cpp ../../cpp/json/json_parser.cpp ../../cpp/json/json_serialize.cpp
EXTRA_SRCS := ../../cpp/database/database.cpp ../../cpp/base64/base64.cpp ../../cpp/process_utilities.cpp ../../cpp/https_client.cpp ../../cpp/http_headers.cpp
BIN := bin/devserver

all: $(BIN)

$(BIN): main.cpp $(JSON_SRCS) $(EXTRA_SRCS)
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) -pthread -o $@ main.cpp $(JSON_SRCS) $(EXTRA_SRCS) -lssl -lcrypto

clean:
	rm -rf bin

.PHONY: all clean
