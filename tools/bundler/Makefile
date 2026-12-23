CXX := g++
CXXFLAGS := -std=c++17 -Wall -Wextra -O2 -I../../cpp/base64 -I../../cpp/json -I../common

TARGET := bin/bundler

.PHONY: all clean

all: $(TARGET)

$(TARGET): main.cpp ../common/configuration_utilities.cpp ../common/configuration_utilities.h ../../cpp/base64/base64.cpp ../../cpp/base64/base64.h ../../cpp/json/json.cpp ../../cpp/json/json_parser.cpp ../../cpp/json/json_serialize.cpp ../../cpp/json/json.h
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) main.cpp ../common/configuration_utilities.cpp ../../cpp/base64/base64.cpp ../../cpp/json/json.cpp ../../cpp/json/json_parser.cpp ../../cpp/json/json_serialize.cpp -o $(TARGET)

clean:
	rm -rf bin
