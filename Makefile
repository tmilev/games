SUBDIRS = server tools/chromedriver tools/bundler

all:
	@for dir in $(SUBDIRS); do $(MAKE) -C $$dir; done

test:
	$(MAKE) -C server test
	$(MAKE) -C games/drpg test

clean:
	@for dir in $(SUBDIRS); do $(MAKE) -C $$dir clean; done

.PHONY: all test clean
