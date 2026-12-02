BUNDLER := ../tools/bundler/bin/bundler
SRCS := assets/ui/character_silhouette.png assets/items/weapon_iron_sword.png assets/items/armor_padded_tunic.png assets/items/ring_copper_band.png assets/items/amulet_bone_charm.png src/data/weapons.js src/data/armor.js src/data/rings.js src/data/amulets.js src/sprites.js src/tile_object.js src/room.js src/map.js src/weapon.js src/equipment.js src/entities.js src/combat.js src/loot_item.js src/inventory.js src/control_panel.js src/stats_panel.js src/test_dungeon.js src/game.js

.PHONY: all clean test

all: drpg.bundle.js

test: drpg_test.bundle.js
	./tests/run_tests.sh

$(BUNDLER):
	$(MAKE) -C ../tools/bundler

drpg.bundle.js: $(BUNDLER) $(SRCS)
	$(BUNDLER) drpg.bundle.js $(SRCS)

drpg_test.bundle.js: $(BUNDLER) $(SRCS) tests/run_tests.js
	$(BUNDLER) drpg_test.bundle.js $(SRCS) tests/run_tests.js

clean:
	rm -f drpg.bundle.js drpg_test.bundle.js
