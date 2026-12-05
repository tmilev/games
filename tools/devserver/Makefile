CXX := g++
CXXFLAGS := -std=c++17 -Wall -Wextra -Werror -O2

BIN := bin/devserver

all: $(BIN)

$(BIN): main.cpp
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) -o $@ $<

clean:
	rm -rf bin

.PHONY: all clean
