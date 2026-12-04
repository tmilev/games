CXX := g++
CXXFLAGS := -std=c++17 -Wall -Wextra -O2 -I../../cpp/base64

TARGET := bin/bundler

.PHONY: all clean

all: $(TARGET)

$(TARGET): main.cpp ../../cpp/base64/base64.cpp ../../cpp/base64/base64.h
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) main.cpp ../../cpp/base64/base64.cpp -o $(TARGET)

clean:
	rm -rf bin
