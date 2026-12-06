CXX := g++
CXXFLAGS := -std=c++17 -Wall -Wextra -Werror -O2 -pthread

JSON_SRCS := ../json/json.cpp ../json/json_parser.cpp ../json/json_serialize.cpp
TEST_BIN := bin/database_test

all: $(TEST_BIN)

$(TEST_BIN): database.cpp database.h database_test.cpp $(JSON_SRCS)
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) -o $@ database.cpp database_test.cpp $(JSON_SRCS)

test: $(TEST_BIN)
	./$(TEST_BIN)

clean:
	rm -rf bin

.PHONY: all test clean
