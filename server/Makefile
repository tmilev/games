CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2 -pthread -I../cpp -MMD -MP
LDFLAGS ?= -pthread -lssl -lcrypto

CPP_DIR = ../cpp
JSON_DIR = $(CPP_DIR)/json
DB_DIR = $(CPP_DIR)/database
BIN_DIR = bin
TARGET = $(BIN_DIR)/webserver
SRCS = main.cpp http_server.cpp client_connection.cpp request.cpp configuration.cpp runner.cpp auth.cpp session_manager.cpp thread_pool.cpp
OBJS = $(patsubst %.cpp, $(BIN_DIR)/%.o, $(SRCS)) \
       $(BIN_DIR)/artworks_api.o \
       $(BIN_DIR)/music_scores_api.o \
       $(BIN_DIR)/string_utilities.o \
       $(BIN_DIR)/url.o \
       $(BIN_DIR)/file_utilities.o \
       $(BIN_DIR)/https_client.o \
       $(BIN_DIR)/http_headers.o \
       $(BIN_DIR)/signals.o \
       $(BIN_DIR)/acme.o \
       $(BIN_DIR)/base64.o \
       $(BIN_DIR)/websocket.o \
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

$(BIN_DIR)/artworks_api.o: ../games/asset_editor/artworks_api.cpp ../games/asset_editor/artworks_api.h api_handler.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -I. -c $< -o $@

$(BIN_DIR)/music_scores_api.o: ../games/music_editor/music_scores_api.cpp ../games/music_editor/music_scores_api.h api_handler.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -I. -c $< -o $@

$(BIN_DIR)/string_utilities.o: $(CPP_DIR)/string_utilities.cpp $(CPP_DIR)/string_utilities.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/url.o: $(CPP_DIR)/url.cpp $(CPP_DIR)/url.h $(CPP_DIR)/string_utilities.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/file_utilities.o: $(CPP_DIR)/file_utilities.cpp $(CPP_DIR)/file_utilities.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/https_client.o: $(CPP_DIR)/https_client.cpp $(CPP_DIR)/https_client.h $(CPP_DIR)/http_headers.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/http_headers.o: $(CPP_DIR)/http_headers.cpp $(CPP_DIR)/http_headers.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/signals.o: $(CPP_DIR)/signals.cpp $(CPP_DIR)/signals.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/acme.o: $(CPP_DIR)/certbot/acme.cpp $(CPP_DIR)/certbot/acme.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/base64.o: $(CPP_DIR)/base64/base64.cpp $(CPP_DIR)/base64/base64.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/websocket.o: $(CPP_DIR)/websocket/websocket.cpp $(CPP_DIR)/websocket/websocket.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/database.o: $(DB_DIR)/database.cpp $(DB_DIR)/database.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/json.o: $(JSON_DIR)/json.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/json_parser.o: $(JSON_DIR)/json_parser.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BIN_DIR)/json_serialize.o: $(JSON_DIR)/json_serialize.cpp $(JSON_DIR)/json.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

TEST_AUTH_BIN = $(BIN_DIR)/auth_test
TEST_WEB_BIN = $(BIN_DIR)/http_server_test
TEST_ARTWORKS_BIN = $(BIN_DIR)/artworks_api_test
TEST_MUSIC_SCORES_BIN = $(BIN_DIR)/music_scores_api_test
AUTH_TEST_OBJS = $(BIN_DIR)/auth_test.o \
                 $(BIN_DIR)/auth.o \
                 $(BIN_DIR)/request.o \
                 $(BIN_DIR)/configuration.o \
                 $(BIN_DIR)/artworks_api.o \
       $(BIN_DIR)/music_scores_api.o \
       $(BIN_DIR)/string_utilities.o \
       $(BIN_DIR)/url.o \
                 $(BIN_DIR)/file_utilities.o \
                 $(BIN_DIR)/https_client.o \
       $(BIN_DIR)/http_headers.o \
       $(BIN_DIR)/signals.o \
                 $(BIN_DIR)/database.o \
                 $(BIN_DIR)/json.o \
                 $(BIN_DIR)/json_parser.o \
                 $(BIN_DIR)/json_serialize.o

WEB_TEST_OBJS = $(BIN_DIR)/http_server_test.o \
                $(BIN_DIR)/http_server.o \
                $(BIN_DIR)/client_connection.o \
                $(BIN_DIR)/session_manager.o \
                $(BIN_DIR)/thread_pool.o \
                $(BIN_DIR)/request.o \
                $(BIN_DIR)/configuration.o \
                $(BIN_DIR)/auth.o \
                $(BIN_DIR)/artworks_api.o \
       $(BIN_DIR)/music_scores_api.o \
       $(BIN_DIR)/string_utilities.o \
       $(BIN_DIR)/url.o \
                $(BIN_DIR)/file_utilities.o \
                $(BIN_DIR)/https_client.o \
       $(BIN_DIR)/http_headers.o \
       $(BIN_DIR)/signals.o \
                $(BIN_DIR)/acme.o \
                $(BIN_DIR)/base64.o \
                $(BIN_DIR)/websocket.o \
                $(BIN_DIR)/database.o \
                $(BIN_DIR)/json.o \
                $(BIN_DIR)/json_parser.o \
                $(BIN_DIR)/json_serialize.o

$(TEST_AUTH_BIN): $(BIN_DIR) $(AUTH_TEST_OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(AUTH_TEST_OBJS) $(LDFLAGS)

$(TEST_WEB_BIN): $(BIN_DIR) $(WEB_TEST_OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(WEB_TEST_OBJS) $(LDFLAGS)

$(BIN_DIR)/artworks_api_test.o: ../games/asset_editor/artworks_api_test.cpp ../games/asset_editor/artworks_api.h api_handler.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -I. -c $< -o $@

$(TEST_ARTWORKS_BIN): $(BIN_DIR) $(BIN_DIR)/artworks_api_test.o $(BIN_DIR)/artworks_api.o $(BIN_DIR)/request.o $(BIN_DIR)/http_headers.o $(BIN_DIR)/string_utilities.o $(BIN_DIR)/database.o $(BIN_DIR)/json.o $(BIN_DIR)/json_parser.o $(BIN_DIR)/json_serialize.o
	$(CXX) $(CXXFLAGS) -o $@ $(BIN_DIR)/artworks_api_test.o $(BIN_DIR)/artworks_api.o $(BIN_DIR)/request.o $(BIN_DIR)/http_headers.o $(BIN_DIR)/string_utilities.o $(BIN_DIR)/database.o $(BIN_DIR)/json.o $(BIN_DIR)/json_parser.o $(BIN_DIR)/json_serialize.o $(LDFLAGS)

$(BIN_DIR)/music_scores_api_test.o: ../games/music_editor/music_scores_api_test.cpp ../games/music_editor/music_scores_api.h api_handler.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -I. -c $< -o $@

$(TEST_MUSIC_SCORES_BIN): $(BIN_DIR) $(BIN_DIR)/music_scores_api_test.o $(BIN_DIR)/music_scores_api.o $(BIN_DIR)/request.o $(BIN_DIR)/http_headers.o $(BIN_DIR)/string_utilities.o $(BIN_DIR)/database.o $(BIN_DIR)/json.o $(BIN_DIR)/json_parser.o $(BIN_DIR)/json_serialize.o
	$(CXX) $(CXXFLAGS) -o $@ $(BIN_DIR)/music_scores_api_test.o $(BIN_DIR)/music_scores_api.o $(BIN_DIR)/request.o $(BIN_DIR)/http_headers.o $(BIN_DIR)/string_utilities.o $(BIN_DIR)/database.o $(BIN_DIR)/json.o $(BIN_DIR)/json_parser.o $(BIN_DIR)/json_serialize.o $(LDFLAGS)

test: $(TARGET) $(TEST_AUTH_BIN) $(TEST_WEB_BIN) $(TEST_ARTWORKS_BIN) $(TEST_MUSIC_SCORES_BIN)
	./$(TEST_AUTH_BIN)
	./$(TEST_WEB_BIN)
	./$(TEST_ARTWORKS_BIN)
	./$(TEST_MUSIC_SCORES_BIN)

clean:
	rm -rf $(BIN_DIR)

DEPS = $(OBJS:.o=.d) $(BIN_DIR)/auth_test.d $(BIN_DIR)/http_server_test.d
-include $(DEPS)

.PHONY: all test clean
