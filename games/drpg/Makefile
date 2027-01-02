BUNDLER := ../../tools/bundler/bin/bundler
PERSONAL_CONFIG := ../../.agents/rules/personal/externally_hosted.json

SRCS := \
	assets/ui/character_silhouette.png \
	$(wildcard assets/hero/*.png) \
	$(wildcard assets/items/*.png) \
	$(wildcard assets/town/*.png) \
	$(wildcard assets/tiles/*.png) \
	$(wildcard assets/npcs/*.png) \
	assets/enemies/archer.png \
	assets/enemies/archer_walk1.png \
	assets/enemies/archer_walk2.png \
	assets/enemies/archer_atk1.png \
	assets/enemies/archer_atk2.png \
	assets/enemies/skeleton.png \
	assets/enemies/skeleton_walk1.png \
	assets/enemies/skeleton_walk2.png \
	assets/enemies/skeleton_atk1.png \
	assets/enemies/skeleton_atk2.png \
	assets/enemies/goblin.png \
	assets/enemies/goblin_walk1.png \
	assets/enemies/goblin_walk2.png \
	assets/enemies/goblin_atk1.png \
	assets/enemies/goblin_atk2.png \
	assets/enemies/boss.png \
	assets/enemies/boss_walk1.png \
	assets/enemies/boss_walk2.png \
	assets/enemies/boss_atk1.png \
	assets/enemies/boss_atk2.png \
	assets/enemies/skeleton_corpse.png \
	assets/enemies/goblin_corpse.png \
	assets/enemies/archer_corpse.png \
	assets/enemies/boss_corpse.png \
	$(wildcard assets/enemies/*.png) \
	src/data/weapons.js \
	src/data/armor.js \
	src/data/shields.js \
	src/data/amulets.js \
	src/data/quest_artifacts.js \
	src/data/helmets.js \
	src/data/pants.js \
	src/data/item_lookup.js \
	src/data/spells.js \
	src/data/loot_tables.js \
	src/data/hero_quotes.js \
	src/data/hero.js \
	src/data/npc_dialogues.js \
	src/data/npcs.js \
	src/data/enemies.js \
	src/data/room_specs.js \
	src/data/levels.js \
	src/data/quests.js \
	src/data/control_options.js \
	src/data/render_constants.js \
	src/data/music_scores.js \
	src/pseudo_random_generator.js \
	src/url_utilities.js \
	src/local_storage.js \
	src/sound_manager.js \
	src/music_debug_panel.js \
	src/sprites.js \
	src/tile_object.js \
	src/room.js \
	src/map.js \
	src/weapon.js \
	src/equipment.js \
	src/entities.js \
	src/combat.js \
	src/loot_item.js \
	src/player_spells.js \
	src/inventory_data.js \
	src/inventory.js \
	src/control_panel.js \
	src/stats_panel.js \
	src/hero_stats_panel.js \
	src/touch_tooltip.js \
	src/message_log.js \
	src/chat_panel.js \
	src/npc_panel.js \
	src/javascript_dom_printer.js \
	src/test_dungeon.js \
	src/tutorial_dungeon.js \
	../authentication/authentication.js \
	src/multiplayer.js \
	src/multiplayer_interfaces.js \
	src/floor_state.js \
	src/game_state.js \
	src/player_action.js \
	src/floor_engine.js \
	src/game_engine.js \
	src/engine_worker_host.js \
	src/profiler.js \
	src/floor_chunk_cache.js \
	src/renderer.js \
	src/multiplayer_session.js \
	src/game.js

WORKER_SRCS := \
	src/data/weapons.js \
	src/data/armor.js \
	src/data/shields.js \
	src/data/amulets.js \
	src/data/quest_artifacts.js \
	src/data/helmets.js \
	src/data/pants.js \
	src/data/item_lookup.js \
	src/data/spells.js \
	src/data/loot_tables.js \
	src/data/hero_quotes.js \
	src/data/hero.js \
	src/data/npc_dialogues.js \
	src/data/npcs.js \
	src/data/enemies.js \
	src/data/room_specs.js \
	src/data/levels.js \
	src/data/quests.js \
	src/data/control_options.js \
	src/data/render_constants.js \
	src/data/music_scores.js \
	src/pseudo_random_generator.js \
	src/url_utilities.js \
	src/tile_object.js \
	src/room.js \
	src/map.js \
	src/weapon.js \
	src/equipment.js \
	src/entities.js \
	src/combat.js \
	src/loot_item.js \
	src/player_spells.js \
	src/inventory_data.js \
	src/test_dungeon.js \
	src/tutorial_dungeon.js \
	src/multiplayer_interfaces.js \
	src/floor_state.js \
	src/game_state.js \
	src/player_action.js \
	src/floor_engine.js \
	src/game_engine.js \
	src/engine_worker_host.js

.PHONY: all clean externally_hosted test utils

all: drpg.bundle.js externally_hosted

externally_hosted: externally_hosted/drpg_externally_hosted.bundle.js externally_hosted/index.html externally_hosted/style.css

test.html: index.html
	sed 's/drpg\.bundle\.js/drpg_test.bundle.js/' index.html > test.html

test: drpg_test.bundle.js drpg.bundle.js test.html
	$(MAKE) -C ../../tools/test_runner
	../../tools/test_runner/bin/test_runner \
		--url "http://127.0.0.1:18779/drpg/test.html?test=auto" \
		--wait-for "typeof window.runDRPGTests === 'function'" \
		--eval "window.runDRPGTests()" \
		--pass-token "DRPG_TEST_PASS" \
		--root ".." \
		--port 18779
	../../tools/test_runner/bin/test_runner \
		--url "http://127.0.0.1:18780/drpg/index.html?skip_tutorial=1&inventory=1" \
		--wait-for-selector ".game-root[data-ready='1']" \
		--viewport "360x800" \
		--max-diff-percent 5.0 \
		--screenshot "tests/data/actual/standing_phone_360x800.png" \
		--root ".." \
		--port 18780
	../../tools/test_runner/bin/test_runner \
		--url "http://127.0.0.1:18781/drpg/index.html?skip_tutorial=1&inventory=1" \
		--wait-for-selector ".game-root[data-ready='1']" \
		--viewport "800x360" \
		--max-diff-percent 5.0 \
		--screenshot "tests/data/actual/landscape_phone_800x360.png" \
		--root ".." \
		--port 18781
	../../tools/test_runner/bin/test_runner \
		--url "http://127.0.0.1:18782/drpg/index.html?skip_tutorial=1&inventory=1" \
		--wait-for-selector ".game-root[data-ready='1']" \
		--viewport "1280x800" \
		--max-diff-percent 5.0 \
		--screenshot "tests/data/actual/wide_screen_1280x800.png" \
		--root ".." \
		--port 18782
	../../tools/test_runner/bin/test_runner \
		--url "http://127.0.0.1:18783/drpg/index.html?skip_tutorial=1&inventory=1" \
		--wait-for-selector ".game-root[data-ready='1']" \
		--viewport "1920x1080" \
		--max-diff-percent 5.0 \
		--screenshot "tests/data/actual/wide_screen_1920x1080.png" \
		--root ".." \
		--port 18783
	../../tools/test_runner/bin/test_runner \
		--url "http://127.0.0.1:18784/drpg/index.html?skip_tutorial=1&inventory=1" \
		--wait-for-selector ".game-root[data-ready='1']" \
		--viewport "768x1024" \
		--max-diff-percent 5.0 \
		--screenshot "tests/data/actual/small_window_768x1024.png" \
		--root ".." \
		--port 18784
	../../tools/test_runner/bin/test_runner \
		--url "http://127.0.0.1:18785/drpg/index.html?skip_tutorial=1&inventory=1" \
		--wait-for-selector ".game-root[data-ready='1']" \
		--viewport "1024x768" \
		--max-diff-percent 5.0 \
		--screenshot "tests/data/actual/small_window_1024x768.png" \
		--root ".." \
		--port 18785

$(BUNDLER):
	$(MAKE) -C ../../tools/bundler

drpg.bundle.js: $(BUNDLER) $(SRCS) src/game_main.js
	$(BUNDLER) drpg.bundle.js $(SRCS) src/game_main.js

drpg_worker.bundle.js: $(BUNDLER) $(WORKER_SRCS) src/engine_worker_main.js
	$(BUNDLER) drpg_worker.bundle.js $(WORKER_SRCS) src/engine_worker_main.js

src/worker_bundle_source.js: $(BUNDLER) drpg_worker.bundle.js
	$(BUNDLER) --base64-export-javascript WORKER_BUNDLE_SOURCE_BASE64 drpg_worker.bundle.js src/worker_bundle_source.js

externally_hosted/drpg_externally_hosted.bundle.js: $(BUNDLER) $(SRCS) src/game_externally_hosted.js $(wildcard $(PERSONAL_CONFIG))
	@mkdir -p externally_hosted
	$(BUNDLER) --config $(PERSONAL_CONFIG) externally_hosted/drpg_externally_hosted.bundle.js $(SRCS) src/game_externally_hosted.js

externally_hosted/index.html: $(BUNDLER) index.html $(wildcard $(PERSONAL_CONFIG))
	@mkdir -p externally_hosted
	$(BUNDLER) --html index.html externally_hosted/index.html --bundle-name drpg_externally_hosted.bundle.js --config $(PERSONAL_CONFIG)

externally_hosted/style.css: style.css
	@mkdir -p externally_hosted
	cp style.css externally_hosted/style.css

TEST_SRCS := \
	$(wildcard tests/data/reference/*.png) \
	tests/test_utilities.js \
	tests/mock_multiplayer_client.js \
	tests/asset_tests.js \
	tests/game_tests.js \
	tests/game_state_tests.js \
	tests/engine_tests.js \
	tests/game_engine_tests.js \
	tests/game_balance_tests.js \
	tests/multiplayer_tests.js \
	tests/pseudo_random_generator_tests.js \
	tests/loot_tests.js \
	tests/run_tests.js

drpg_test.bundle.js: $(BUNDLER) $(SRCS) $(TEST_SRCS)
	$(BUNDLER) drpg_test.bundle.js $(SRCS) $(TEST_SRCS)

# Dev-only utility runner (requires Node.js installed; not used by `all` or deployment).
utils:
	node utils/run_utils.js

clean:
	rm -rf drpg.bundle.js drpg_worker.bundle.js src/worker_bundle_source.js drpg_test.bundle.js test.html externally_hosted
