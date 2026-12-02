CXX := g++
CXXFLAGS := -std=c++17 -Wall -Wextra -O2 -I../base64

TARGET := bin/bundler

.PHONY: all clean

all: $(TARGET)

$(TARGET): main.cpp ../base64/base64.cpp ../base64/base64.h
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) main.cpp ../base64/base64.cpp -o $(TARGET)

clean:
	rm -rf bin
