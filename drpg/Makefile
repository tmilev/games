BUNDLER := ../tools/bundler/bin/bundler
SRCS := src/sprites.js src/tile_object.js src/room.js src/map.js src/entities.js src/loot_item.js src/inventory.js src/test_dungeon.js src/game.js

.PHONY: all clean test

all: drpg.bundle.js

test: drpg_test.bundle.js
	../tools/chromedriver/bin/chromedriver_cli --console --async --eval "window.runDRPGTests()"

$(BUNDLER):
	$(MAKE) -C ../tools/bundler

drpg.bundle.js: $(BUNDLER) $(SRCS)
	$(BUNDLER) drpg.bundle.js $(SRCS)

drpg_test.bundle.js: $(BUNDLER) $(SRCS) tests/run_tests.js
	$(BUNDLER) drpg_test.bundle.js $(SRCS) tests/run_tests.js

clean:
	rm -f drpg.bundle.js drpg_test.bundle.js
