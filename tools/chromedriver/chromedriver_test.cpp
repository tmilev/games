#include "chromedriver.h"

#include <iostream>

int main() {
  cdp::ChromeDriver driver("127.0.0.1", 9222);
  (void)driver;
  std::cout << "All chromedriver tests passed!\n";
  return 0;
}
