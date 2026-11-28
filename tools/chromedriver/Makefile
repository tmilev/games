CXX ?= g++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -O2

BIN_DIR = bin
TARGET = $(BIN_DIR)/chromedriver_cli
SRCS = main.cpp chromedriver.cpp
OBJS = $(patsubst %.cpp, $(BIN_DIR)/%.o, $(SRCS))

all: $(TARGET)

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

$(TARGET): $(BIN_DIR) $(OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(OBJS)

$(BIN_DIR)/%.o: %.cpp chromedriver.h | $(BIN_DIR)
	$(CXX) $(CXXFLAGS) -c $< -o $@

clean:
	rm -rf $(BIN_DIR) screenshot.png

.PHONY: all clean
