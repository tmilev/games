CXX := g++
CXXFLAGS := -std=c++17 -Wall -Wextra -O2

TARGET := bin/bundler

.PHONY: all clean

all: $(TARGET)

$(TARGET): main.cpp
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) main.cpp -o $(TARGET)

clean:
	rm -rf bin
