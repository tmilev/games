SUBDIRS = server tools/chromedriver tools/bundler tools/devserver games/drpg
TEST_DIRS = server cpp/json cpp/database games/drpg

all:
	@for dir in $(SUBDIRS); do $(MAKE) -C $$dir; done

test: all
	@for dir in $(TEST_DIRS); do $(MAKE) -C $$dir test || exit 1; done

clean:
	@for dir in $(SUBDIRS); do $(MAKE) -C $$dir clean; done

.PHONY: all test clean
