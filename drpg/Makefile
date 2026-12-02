BUNDLER := ../tools/bundler/bin/bundler
SRCS := src/sprites.js src/tile_object.js src/room.js src/map.js src/entities.js src/loot_item.js src/inventory.js src/test_dungeon.js src/game.js

.PHONY: all clean

all: drpg.bundle.js

$(BUNDLER):
	$(MAKE) -C ../tools/bundler

drpg.bundle.js: $(BUNDLER) $(SRCS)
	$(BUNDLER) drpg.bundle.js $(SRCS)

clean:
	rm -f drpg.bundle.js
