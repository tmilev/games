/**
 * DRPG — GameEngine Unit Tests
 */
import { assert, createTestMap } from './test_utilities.js';
import { FloorSprite } from '../src/data/render_constants.js';
import { GameEngine } from '../src/game_engine.js';
import { GameState, FloorState } from '../src/game_state.js';
import { PlayerAction } from '../src/player_action.js';
import { Player } from '../src/entities.js';
import { DungeonMap, Tile } from '../src/map.js';
import { TILE_SIZE } from '../src/room.js';
import { SPELL_FIREBALL, SPELL_FROST_NOVA, SPELL_TOWN_PORTAL, SPELL_DESTROY_WALLS, MAX_SPELL_LEVEL, SPELL_LEVEL_STATS, getSpellStats, formatSpellTooltip } from '../src/data/spells.js';
import { RESET_DUNGEON_COST_GOLD } from '../src/data/npcs.js';
import { HERO_QUOTES } from '../src/data/hero_quotes.js';
import { HERO_MAX_POTIONS } from '../src/data/hero.js';
import { MAX_INVENTORY_SIZE } from '../src/inventory_data.js';
import { LootItem } from '../src/loot_item.js';
import { NOOP_MULTIPLAYER_DIFFERENCE_UPDATER } from '../src/multiplayer_interfaces.js';

function createWalkableMap(cols = 10, rows = 10) {
  return createTestMap(cols, rows, 0, false);
}

function testGameEngineGuestStairTransitionWithoutPingPong() {
  const state = new GameState();
  const townMap = createWalkableMap(10, 10);
  townMap.stairsPosition = { x: 5 * TILE_SIZE, y: 5 * TILE_SIZE };
  state.floorStates.set(0, new FloorState(townMap));

  const floor1Map = createWalkableMap(10, 10);
  floor1Map.upStairsPosition = { x: 2 * TILE_SIZE, y: 2 * TILE_SIZE };
  floor1Map.stairsPosition = { x: 8 * TILE_SIZE, y: 8 * TILE_SIZE };
  state.floorStates.set(1, new FloorState(floor1Map));

  const host = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'host');
  host.floor = 1;
  const guest = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'guest');
  guest.floor = 0;
  state.players.set('host', host);
  state.players.set('guest', guest);
  state.localPlayerId = 'host';

  let remoteFloorChanges = 0;
  const engine = new GameEngine(state, {
    player: host,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onRemotePlayerFloorChange: (p) => {
      if (p === guest) {
        remoteFloorChanges++;
      }
    }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  const inputs = { host: [], guest: [] };
  engine.update(0.016, inputs);
  assert(host.floor === 1, 'host floor should remain 1 when guest descends');
  assert(guest.floor === 1, 'guest should descend to floor 1');
  assert(remoteFloorChanges === 1, 'onRemotePlayerFloorChange should fire once for guest');

  engine.update(0.016, inputs);
  assert(guest.floor === 1, 'guest should not ping-pong back to floor 0 on next frame');
  assert(remoteFloorChanges === 1, 'onRemotePlayerFloorChange should not fire again during cooldown');
}

function testGameEngineRespawnsDeadHeroInTownWithoutWipingMap() {
  const state = new GameState();
  const townMap = createWalkableMap(10, 10);
  townMap.rooms = [{ cx: 5, cy: 5, x: 1, y: 1, w: 8, h: 8 }];
  state.floorStates.set(0, new FloorState(townMap));

  const floor1Map = createWalkableMap(10, 10);
  floor1Map.tiles[3][3].explored = true;
  const floor1State = new FloorState(floor1Map);
  floor1State.enemies.push({ x: 64, y: 64, hp: 20, maxHp: 20, radius: 12, speed: 0, effects: [] });
  state.floorStates.set(1, floor1State);

  const hero = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'hero');
  hero.floor = 1;
  hero.level = 4;
  hero.xp = 30;
  hero.maxHp = 130;
  hero.hp = 0;
  hero.gold = 250;
  hero.inventoryData.items.push({ kind: 'potion', name: 'Potion' });
  hero.inventoryData.equipped.weapon = { slot: 'weapon', name: 'Iron Sword' };
  hero.spells.knownSpells.push(SPELL_FIREBALL);
  state.players.set('hero', hero);
  state.localPlayerId = 'hero';

  let diedCalled = false;
  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onHeroDied() {
      diedCalled = true;
    }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  engine.update(0.016, { hero: [] });

  assert(diedCalled === true, 'hero death should invoke onHeroDied to show respawn modal');
  assert(hero.isDead === true, 'hero death should mark isDead');
  assert(hero.floor === 1, 'hero should wait on death floor until clicking respawn');
  assert(state.getFloorState(1).corpses.length === 1 && state.getFloorState(1).corpses[0].kind === 'hero', 'hero corpse should be dropped on death floor');
  assert(state.getFloorState(1).loot.length === 2, 'hero inventory and equipped items should drop on death floor');

  engine.respawnPlayerInTown(hero);

  assert(hero.floor === 0, `expected hero to respawn in Town (floor 0), got ${hero.floor}`);
  assert(hero.isDead === false, 'respawn should clear isDead');
  assert(hero.level === 3 && hero.xp === 0, 'expected hero level to drop by 1 and xp to reset to 0');
  assert(hero.hp === 120 && hero.maxHp === 120, 'expected hero HP to match level 3 (120/120)');
  assert(hero.gold === 0, 'expected hero gold to reset to 0');
  assert(hero.inventoryData.items.length === 0, 'expected hero inventory to be cleared');
  assert(hero.inventoryData.equipped.weapon && hero.inventoryData.equipped.weapon.id === 'rusty_dagger', 'expected hero to respawn with starter Rusty Dagger');
  assert(hero.spells.knownSpells.length === 0, 'expected hero spells to be cleared');
  assert(state.getFloorState(1).map.tiles[3][3].explored === true, 'dungeon explored tiles should be preserved');
  assert(state.getFloorState(1).enemies.length === 1, 'dungeon enemies should be preserved');
  assert(state.getFloorState(1).corpses.length === 1, 'hero corpse should remain on floor 1 after respawn');
}

function testGameEngineRespawnPlayerAction() {
  const state = new GameState();
  const townMap = createWalkableMap(10, 10);
  townMap.rooms = [{ cx: 5, cy: 5, x: 1, y: 1, w: 8, h: 8 }];
  townMap.stairsPosition = null;
  state.floorStates.set(0, new FloorState(townMap));
  const floor1Map = createWalkableMap(10, 10);
  floor1Map.upStairsPosition = null;
  floor1Map.stairsPosition = null;
  state.floorStates.set(1, new FloorState(floor1Map));
  const hero = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'hero');
  hero.floor = 1;
  hero.hp = 0;
  hero.isDead = true;
  state.players.set('hero', hero);
  state.localPlayerId = 'hero';

  const engine = new GameEngine(state, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  engine.update(0.016, { hero: [new PlayerAction({ type: 'respawn', timestamp: 100 })] });
  assert(hero.floor === 0, `expected respawn PlayerAction to return hero to floor 0, got ${hero.floor}`);
  assert(hero.isDead === false && hero.hp === 100, 'expected respawn PlayerAction to revive hero with full HP');

  hero.floor = 1;
  engine.update(0.016, { hero: [new PlayerAction({ type: 'respawn', timestamp: 200 })] });
  assert(hero.floor === 1, 'expected respawn PlayerAction to be a no-op while hero is alive');
}

function testResetDungeonRequiresAllPlayersInTownAndGold() {
  const state = new GameState();
  state.localPlayerId = 'host';
  const host = new Player(100, 100, 'host');
  const startingGold = RESET_DUNGEON_COST_GOLD + 500;
  host.gold = startingGold;
  const guest = new Player(100, 100, 'guest');
  guest.floor = 1;
  state.players.set(host.id, host);
  state.players.set(guest.id, guest);

  const floor0 = new FloorState(createWalkableMap());
  const floor1 = new FloorState(createWalkableMap());
  state.floorStates.set(0, floor0);
  state.floorStates.set(1, floor1);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  // Blocked before the Floor 6 Bram quest is unlocked.
  guest.floor = 0;
  engine.handlePlayerAction(host, new PlayerAction({ type: 'resetDungeon' }));
  assert(host.gold === startingGold, 'should not deduct gold before bram_floor_6_reward is unlocked');
  assert(state.floorStates.has(1) && engine.floorEngines.has(1), 'should not wipe dungeon before bram_floor_6_reward is unlocked');

  // Blocked while guest is still in the dungeon (floor 1).
  state.unlockQuest('bram_floor_6_reward');
  guest.floor = 1;
  engine.handlePlayerAction(host, new PlayerAction({ type: 'resetDungeon' }));
  assert(host.gold === startingGold, 'should not deduct gold when a player is not in town');
  assert(state.floorStates.has(1) && engine.floorEngines.has(1), 'should not wipe dungeon when a player is not in town');

  // Blocked when a guest tries to leave town even if all players are in town and guest has >= RESET_DUNGEON_COST_GOLD.
  guest.floor = 0;
  guest.gold = startingGold;
  engine.handlePlayerAction(guest, new PlayerAction({ type: 'resetDungeon' }));
  assert(guest.gold === startingGold, 'should not allow guest to leave town or deduct guest gold');
  assert(state.floorStates.has(1) && engine.floorEngines.has(1), 'should not wipe dungeon when guest requests resetDungeon');

  // Blocked when host lacks RESET_DUNGEON_COST_GOLD even if all players are in town.
  guest.floor = 0;
  host.gold = RESET_DUNGEON_COST_GOLD - 1;
  engine.handlePlayerAction(host, new PlayerAction({ type: 'resetDungeon' }));
  assert(host.gold === RESET_DUNGEON_COST_GOLD - 1, 'should not deduct gold when player has < RESET_DUNGEON_COST_GOLD');
  assert(state.floorStates.has(1) && engine.floorEngines.has(1), 'should not wipe dungeon when player has < RESET_DUNGEON_COST_GOLD');

  // Succeeds when all players are in town and host has >= RESET_DUNGEON_COST_GOLD.
  host.gold = startingGold;
  engine.handlePlayerAction(host, new PlayerAction({ type: 'resetDungeon' }));
  assert(host.gold === 500, 'should deduct RESET_DUNGEON_COST_GOLD when resetting dungeon');
  assert(state.floorStates.has(0) && engine.floorEngines.has(0), 'should keep town floor 0');
  assert(!state.floorStates.has(1) && !engine.floorEngines.has(1), 'should wipe dungeon floor 1');
}

function testDropGoldClampsAndSpawnsLoot() {
  const state = new GameState();
  state.localPlayerId = 'host';
  const host = new Player(100, 100, 'host');
  host.gold = 250;
  state.players.set(host.id, host);

  const floor0 = new FloorState(createWalkableMap());
  state.floorStates.set(0, floor0);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  engine.maybeBuildFloorEngine(0);

  assert(engine.dropGold(host, 100), 'should drop requested gold');
  assert(host.gold === 150, 'should deduct 100 gold');
  assert(floor0.loot.length === 1 && floor0.loot[0].kind === 'gold' && floor0.loot[0].amount === 100,
    'should spawn 100 gold loot on the floor');

  assert(engine.dropGold(host, 500), 'should clamp drop amount to available gold');
  assert(host.gold === 0, 'should have 0 gold remaining');
  assert(floor0.loot.length === 2 && floor0.loot[1].amount === 150,
    'should spawn remaining 150 gold loot on the floor');

  assert(!engine.dropGold(host, 50), 'should return false when player has 0 gold');
}

function testHealAtInnRestoresHpAndMpInTown() {
  const state = new GameState();
  state.localPlayerId = 'host';
  const host = new Player(100, 100, 'host');
  host.hp = 12;
  host.mp = 5;
  host.gold = 1;
  state.players.set(host.id, host);

  const floor0 = new FloorState(createWalkableMap());
  state.floorStates.set(0, floor0);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  engine.maybeBuildFloorEngine(0);

  engine.handlePlayerAction(host, new PlayerAction({ type: 'healAtInn' }));
  assert(host.hp === 12 && host.mp === 5 && host.gold === 1, 'should not heal when player has < 2 gold');

  host.gold = 10;
  engine.handlePlayerAction(host, new PlayerAction({ type: 'healAtInn' }));
  assert(host.gold === 8, 'should deduct 2 gold for inn heal');
  assert(host.hp === host.maxHp && host.mp === 5, 'should restore full HP without restoring MP in town');
}

function testTownPortalOpensForOwnerAndAllowsFreeRideForOthers() {
  const state = new GameState();
  state.localPlayerId = 'host';
  const townMap = createWalkableMap(20, 20);
  townMap.spawnPos = { x: 10 * TILE_SIZE + TILE_SIZE / 2, y: 10 * TILE_SIZE + TILE_SIZE / 2 };
  state.floorStates.set(0, new FloorState(townMap));
  state.floorStates.set(1, new FloorState(createWalkableMap(20, 20)));

  const host = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'host');
  host.floor = 1;
  host.mp = 80;
  host.maxMp = 80;
  host.spells.knownSpells.push(SPELL_TOWN_PORTAL);

  const guest = new Player(8 * TILE_SIZE, 5 * TILE_SIZE, 'guest');
  guest.floor = 1;

  state.players.set(host.id, host);
  state.players.set(guest.id, guest);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onRemotePlayerFloorChange: () => { }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  const targetX = 6 * TILE_SIZE + TILE_SIZE / 2;
  const targetY = 5 * TILE_SIZE + TILE_SIZE / 2;
  engine.update(0.05, { host: [new PlayerAction({ type: 'castSpell', spell: SPELL_TOWN_PORTAL, targetX, targetY })] });
  assert(state.townPortals.length === 1, 'should open 1 town portal');
  assert(state.townPortals[0]['ownerId'] === 'host', 'portal should belong to host');
  assert(state.townPortals[0]['dungeonX'] === targetX && state.townPortals[0]['dungeonY'] === targetY,
    'portal should open at center of targeted open tile');
  assert(host.mp === 0, 'should deduct Town Portal mana cost');
  assert(host.floor === 1, 'caster should stay on dungeon floor until stepping into portal');
  assert(state.townPortals[0]['openTimer'] > 0, 'newly cast Town Portal should have an opening timer');

  // Stepping onto an opening portal does not teleport yet (even at 3s).
  guest.x = state.townPortals[0]['dungeonX'];
  guest.y = state.townPortals[0]['dungeonY'];
  guest.stairCooldown = 0;
  engine.update(3.0, {});
  assert(guest.floor === 1 && state.townPortals[0]['openTimer'] > 0, 'portal should not teleport while still opening');

  // Finish the 10s opening timer, then guest enters town.
  engine.update(7.0, {});
  assert(state.townPortals[0]['openTimer'] === 0, 'portal openTimer should reach 0');
  assert(guest.floor === 0 && state.townPortals.length === 1, 'guest entering town keeps portal open');

  // Host steps onto dungeon -> town portal (stays open).
  host.x = state.townPortals[0]['dungeonX'];
  host.y = state.townPortals[0]['dungeonY'];
  host.stairCooldown = 0;
  engine.update(0.05, {});
  assert(host.floor === 0 && state.townPortals.length === 1, 'host entering town keeps portal open');

  // Guest steps onto town -> dungeon portal (free ride, stays open!).
  guest.x = state.townPortals[0]['townX'];
  guest.y = state.townPortals[0]['townY'];
  guest.stairCooldown = 0;
  engine.update(0.05, {});
  assert(guest.floor === 1 && state.townPortals.length === 1, 'guest returning from town keeps portal open');

  // Host (owner) steps onto town -> dungeon portal (portal closes!).
  host.x = state.townPortals[0]['townX'];
  host.y = state.townPortals[0]['townY'];
  host.stairCooldown = 0;
  engine.update(0.05, {});
  assert(host.floor === 1 && state.townPortals.length === 0, 'owner returning from town closes portal');
}

function testSpellLevelTableAndUpgrades() {
  assert(MAX_SPELL_LEVEL === 200, 'MAX_SPELL_LEVEL should be 200');
  for (const spell of [SPELL_FIREBALL, SPELL_FROST_NOVA, SPELL_TOWN_PORTAL, SPELL_DESTROY_WALLS]) {
    assert(
      Array.isArray(SPELL_LEVEL_STATS[spell]) && SPELL_LEVEL_STATS[spell].length === 200,
      `Expected 200 level entries for ${spell}`
    );
  }
  const p = new Player(100, 100, 'mage');
  const first = p.spells.learnSpell(SPELL_FIREBALL);
  assert(first.learned && !first.upgraded && first.level === 1, 'First tome should learn spell at Lv.1');
  const second = p.spells.learnSpell(SPELL_FIREBALL);
  assert(!second.learned && second.upgraded && second.level === 2, 'Second tome should upgrade spell to Lv.2');
  assert(p.spells.getSpellLevel(SPELL_FIREBALL) === 2, 'getSpellLevel should return 2');

  const lv1Fireball = getSpellStats(SPELL_FIREBALL, 1);
  const lv50Fireball = getSpellStats(SPELL_FIREBALL, 50);
  assert(lv50Fireball.damage > lv1Fireball.damage && lv50Fireball.manaCost < lv1Fireball.manaCost,
    'Lv.50 Fireball should deal more damage for less mana than Lv.1');

  const lv1Nova = getSpellStats(SPELL_FROST_NOVA, 1);
  const lv50Nova = getSpellStats(SPELL_FROST_NOVA, 50);
  assert(lv50Nova.radius > lv1Nova.radius && lv50Nova.chillDuration > lv1Nova.chillDuration,
    'Lv.50 Frost Nova should have larger radius and longer chill than Lv.1');

  const lv1Portal = getSpellStats(SPELL_TOWN_PORTAL, 1);
  const lv50Portal = getSpellStats(SPELL_TOWN_PORTAL, 50);
  assert(lv50Portal.openDuration < lv1Portal.openDuration && lv50Portal.manaCost < lv1Portal.manaCost,
    'Lv.50 Town Portal should open faster for less mana than Lv.1');

  p.spells.spellLevels[SPELL_FIREBALL] = 50;
  const pastFifty = p.spells.learnSpell(SPELL_FIREBALL);
  assert(!pastFifty.learned && pastFifty.upgraded && pastFifty.level === 51,
    'Spellbook at Lv.50 should upgrade spell by +1 to Lv.51');

  const lv200Fireball = getSpellStats(SPELL_FIREBALL, 200);
  assert(lv200Fireball.damage === 160 && lv200Fireball.manaCost === 3 && lv200Fireball.radius === 160 && lv200Fireball.cooldown === 0.15,
    'Lv.200 Fireball should match exact target stats');
  const lv199Nova = getSpellStats(SPELL_FROST_NOVA, 199);
  const lv200Nova = getSpellStats(SPELL_FROST_NOVA, 200);
  assert(lv200Nova.damage > lv199Nova.damage && lv200Nova.radius > lv199Nova.radius && lv200Nova.chillDuration > lv199Nova.chillDuration,
    'Lv.200 Frost Nova should be strictly better than Lv.199');
  assert(lv200Nova.damage === 140 && lv200Nova.manaCost === 6 && lv200Nova.radius === 240 && lv200Nova.chillDuration === 10 && lv200Nova.cooldown === 0.25,
    'Lv.200 Frost Nova should match exact target stats');
  const lv200Dig = getSpellStats(SPELL_DESTROY_WALLS, 200);
  assert(lv200Dig.manaCost === 10 && lv200Dig.digDelay === 0.4,
    'Lv.200 Dig should match exact target stats');
  const lv200Portal = getSpellStats(SPELL_TOWN_PORTAL, 200);
  assert(lv200Portal.manaCost === 10 && lv200Portal.openDuration === 1.5,
    'Lv.200 Town Portal should match exact target stats');

  p.spells.spellLevels[SPELL_FIREBALL] = MAX_SPELL_LEVEL;
  const capped = p.spells.learnSpell(SPELL_FIREBALL);
  assert(!capped.learned && !capped.upgraded && capped.level === MAX_SPELL_LEVEL,
    'Should not upgrade spell past MAX_SPELL_LEVEL');
}

function testDeathPenaltyDropsSpellLevelsAndKeepsTownPortal() {
  const p = new Player(100, 100, 'hero');
  p.spells.knownSpells = [SPELL_FIREBALL, SPELL_FROST_NOVA, SPELL_TOWN_PORTAL];
  p.spells.spellLevels = {
    [SPELL_FIREBALL]: 5,
    [SPELL_FROST_NOVA]: 3,
    [SPELL_TOWN_PORTAL]: 2
  };

  p.resetForRespawn(200, 200);
  assert(p.spells.getSpellLevel(SPELL_FIREBALL) === 2, 'Fireball Lv.5 should drop by 3 to Lv.2');
  assert(!p.spells.knownSpells.includes(SPELL_FROST_NOVA) && p.spells.getSpellLevel(SPELL_FROST_NOVA) === 0,
    'Frost Nova Lv.3 should be forgotten on death');
  assert(p.spells.knownSpells.includes(SPELL_TOWN_PORTAL) && p.spells.getSpellLevel(SPELL_TOWN_PORTAL) === 1,
    'Town Portal Lv.2 should drop to Lv.1 and never be forgotten');
}

function testSpellBlockedWithQuoteWhenCostExceedsMaxMp() {
  const state = new GameState();
  state.localPlayerId = 'host';
  state.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  const floor1State = new FloorState(createWalkableMap(20, 20));
  state.floorStates.set(1, floor1State);

  const host = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'host');
  host.floor = 1;
  host.maxMp = 60;
  host.mp = 60;
  host.spells.knownSpells.push(SPELL_TOWN_PORTAL);
  state.players.set(host.id, host);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onRemotePlayerFloorChange: () => { }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  const targetX = 6 * TILE_SIZE + TILE_SIZE / 2;
  const targetY = 5 * TILE_SIZE + TILE_SIZE / 2;
  engine.update(0.05, { host: [new PlayerAction({ type: 'castSpell', spell: SPELL_TOWN_PORTAL, targetX, targetY })] });

  assert(state.townPortals.length === 0, 'spell costing more than maxMp should not cast');
  assert(host.mp === 60, 'blocked spell should not deduct mana');
  assert(floor1State.pendingFloatingTexts.length === 1, 'should emit a MAX_MANA_TOO_LOW hero quote floating text');
  const ft = floor1State.pendingFloatingTexts[0];
  const expectedQuote = HERO_QUOTES['MAX_MANA_TOO_LOW'];
  assert(expectedQuote.texts.includes(ft.text), `floating text should be a MAX_MANA_TOO_LOW quote, got: ${ft.text}`);
  assert(ft.color === expectedQuote.color, 'floating text color should match MAX_MANA_TOO_LOW');
}

function testLootStaysOnGroundWhenPotionsOrInventoryFull() {
  const state = new GameState();
  state.localPlayerId = 'host';
  state.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  const floor1State = new FloorState(createWalkableMap(20, 20));
  state.floorStates.set(1, floor1State);

  const host = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'host');
  host.floor = 1;
  host.potions = HERO_MAX_POTIONS;
  for (let i = 0; i < MAX_INVENTORY_SIZE; i++) {
    host.inventoryData.add({ name: `Filler ${i}`, slot: 'weapon', stats: {} });
  }
  state.players.set(host.id, host);

  const potionDrop = new LootItem(host.x + 4, host.y, 'potion', 1);
  const swordDrop = new LootItem(host.x - 4, host.y, 'equipment', 1);
  swordDrop.equipment = { name: 'Iron Sword', slot: 'weapon', stats: { damageBonus: 3 } };
  floor1State.loot.push(potionDrop, swordDrop);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onRemotePlayerFloorChange: () => { }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  engine.update(0.05, {});
  assert(floor1State.loot.length === 2, 'potion and equipment should remain on ground when full');
  assert(host.potions === HERO_MAX_POTIONS, 'potions count should stay capped');
  assert(host.inventoryData.items.length === MAX_INVENTORY_SIZE, 'inventory size should stay capped');
  assert(floor1State.pendingFloatingTexts.length === 1, 'should emit INVENTORY_FULL quote once per cooldown');
  assert(floor1State.pendingFloatingTexts[0].color === HERO_QUOTES['INVENTORY_FULL'].color, 'quote color should match INVENTORY_FULL');

  engine.update(0.05, {});
  assert(floor1State.loot.length === 2, 'items should still remain on ground on subsequent ticks');
  assert(floor1State.pendingFloatingTexts.length === 1, 'should not spam INVENTORY_FULL quote before cooldown expires');
}

function testPotionsAndRegenUseEffectiveMaxHpAndMaxMp() {
  const state = new GameState();
  state.localPlayerId = 'host';
  state.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  state.floorStates.set(1, new FloorState(createWalkableMap(20, 20)));

  const host = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'host');
  host.floor = 1;
  host.maxHp = 130;
  host.hp = 130;
  host.maxMp = 75;
  host.mp = 75;
  host.potions = 1;
  host.manaPotions = 1;
  host.inventoryData.equipped.amulet = {
    name: 'Vital Arcane Charm',
    slot: 'amulet',
    stats: { maxHp: 73, maxMp: 29, hpRegen: 2, mpRegen: 2 }
  };
  state.players.set(host.id, host);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onRemotePlayerFloorChange: () => { }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  engine.update(1.0, {});
  assert(host.hp === 132, `hpRegen should heal past base maxHp (130), got ${host.hp}`);
  assert(host.mp === 77, `mpRegen should restore past base maxMp (75), got ${host.mp}`);

  engine.update(0.05, {
    host: [
      new PlayerAction({ type: 'drinkPotion' }),
      new PlayerAction({ type: 'drinkManaPotion' })
    ]
  });
  assert(host.potions === 0 && host.hp > 170, `drinkPotion should heal past base maxHp, got ${host.hp}`);
  assert(host.manaPotions === 0 && host.mp === 104, `drinkManaPotion should restore up to effective maxMp (104), got ${host.mp}`);
}

function testDestroyWallsMarksExplodesAndRecomputesTorches() {
  const lv1 = getSpellStats(SPELL_DESTROY_WALLS, 1);
  const lv50 = getSpellStats(SPELL_DESTROY_WALLS, 50);
  assert(lv1.digTiles === 1 && lv50.digTiles === 6, 'Destroy Walls should scale 1..6 tiles');
  assert(lv50.digDelay < lv1.digDelay, 'Destroy Walls fuse delay should decrease with level');

  const state = new GameState();
  state.localPlayerId = 'host';
  state.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  const map1 = createWalkableMap(20, 20);
  for (let c = 6; c <= 12; c++) {
    map1.tiles[5][c].type = 1;
  }
  // Place a torch in floor tile (6, 6) attached to north wall (5, 6).
  map1.torches = [{ x: 6 * TILE_SIZE + TILE_SIZE / 2, y: 6 * TILE_SIZE + 8, angle: 0 }];
  map1.attachTorchesToWalls();
  assert(map1.tiles[5][6].attachedTorches.length === 1, 'torch in (6,6) should attach to north wall (5,6)');
  let rebakedCount = 0;
  map1.onWallDestroyed = () => {
    rebakedCount++;
  };
  const floor1State = new FloorState(map1);
  state.floorStates.set(1, floor1State);

  const host = new Player(5 * TILE_SIZE + TILE_SIZE / 2, 5 * TILE_SIZE + TILE_SIZE / 2, 'host');
  host.floor = 1;
  host.maxMp = 100;
  host.mp = 100;
  host.spells.knownSpells.push(SPELL_DESTROY_WALLS);
  host.spells.spellLevels[SPELL_DESTROY_WALLS] = 20; // digTiles = 3
  state.players.set(host.id, host);

  const engine = new GameEngine(state, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onRemotePlayerFloorChange: () => { }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  engine.update(0.05, {
    host: [new PlayerAction({ type: 'castSpell', spell: SPELL_DESTROY_WALLS, targetX: 8 * TILE_SIZE, targetY: 5 * TILE_SIZE + TILE_SIZE / 2 })]
  });

  assert(floor1State.explodingWalls.length === 3, `Lv.20 should mark 3 walls, got ${floor1State.explodingWalls.length}`);
  assert(map1.tiles[5][6].type === 1, 'marked walls should not explode immediately');

  const delay = getSpellStats(SPELL_DESTROY_WALLS, 20).digDelay || 3.0;
  engine.update(delay + 0.1, {});
  assert(floor1State.explodingWalls.length === 0, 'explodingWalls should clear after fuse expires');
  assert(map1.tiles[5][6].type === 0 && map1.tiles[5][6].floorSprite === FloorSprite.BROKEN, 'destroyed wall should become broken floor');
  assert(map1.tiles[5][8].type === 0 && map1.tiles[5][8].floorSprite === FloorSprite.BROKEN, 'third wall should become broken floor');
  assert(map1.tiles[5][9].type === 1, 'fourth wall beyond digTiles=3 should remain intact');
  assert(map1.torches.length === 0 && map1.tiles[5][6].attachedTorches.length === 0,
    'torch attached to destroyed wall should be removed');
  assert(rebakedCount === 3, `torchlight recompute callback should fire for each destroyed wall, got ${rebakedCount}`);

  // Edge tiles and the 3 tiles around an up-staircase must be indestructible.
  map1.upStairsPosition = { x: 10 * TILE_SIZE + TILE_SIZE / 2, y: 10 * TILE_SIZE + TILE_SIZE / 2 };
  map1.tiles[9][10].type = 1;
  map1.tiles[10][9].type = 1;
  map1.tiles[10][11].type = 1;
  map1.markIndestructibleTiles();
  assert(map1.tiles[0][5].indestructible === true && !map1.destroyWallTile(0, 5), 'edge tile must be indestructible');
  assert(map1.tiles[9][10].indestructible === true && !map1.destroyWallTile(9, 10), 'top staircase tile must be indestructible');
  assert(map1.tiles[10][9].indestructible === true && !map1.destroyWallTile(10, 9), 'left staircase tile must be indestructible');
  assert(map1.tiles[10][11].indestructible === true && !map1.destroyWallTile(10, 11), 'right staircase tile must be indestructible');
}

function testLevelUpPreservesEquippedHpAndMpBonuses() {
  const player = new Player(100, 100, 'p1');
  player.inventoryData.equipped['amulet'] = { slot: 'amulet', stats: { maxHp: 120, maxMp: 40 } };
  player.hp = 200;
  player.mp = 80;
  const xpNeeded = player.xpToNext;
  const leveled = player.gainXp(xpNeeded);
  assert(leveled === true && player.level === 2, 'player should level up to 2');
  assert(player.hp === player.maxHp + 120, `level-up hp should include equipped maxHp, got ${player.hp} vs ${player.maxHp + 120}`);
  assert(player.mp === player.maxMp + 40, `level-up mp should include equipped maxMp, got ${player.mp} vs ${player.maxMp + 40}`);
}

function testFormatSpellTooltipForAllSpells() {
  const fb = formatSpellTooltip(SPELL_FIREBALL, 3);
  assert(fb.includes('Fireball (Lv.3)') && fb.includes('Mana Cost:') && fb.includes('Damage:') && fb.includes('Radius:') && fb.includes('Cooldown:'), `unexpected fireball tooltip: ${fb}`);
  const nova = formatSpellTooltip(SPELL_FROST_NOVA, 2);
  assert(nova.includes('Frost Nova (Lv.2)') && nova.includes('Radius:') && nova.includes('Chill Duration:') && nova.includes('Cooldown:'), `unexpected nova tooltip: ${nova}`);
  const tp = formatSpellTooltip(SPELL_TOWN_PORTAL, 5);
  assert(tp.includes('Town Portal (Lv.5)') && tp.includes('Open Duration:'), `unexpected town portal tooltip: ${tp}`);
  const dig = formatSpellTooltip(SPELL_DESTROY_WALLS, 8);
  assert(dig.includes('Destroy Walls (Lv.8)') && dig.includes('Max Walls: 1') && dig.includes('Fuse Delay:'), `unexpected dig tooltip: ${dig}`);
}

function testFinalBossKillTriggersVictory() {
  const state = new GameState();
  const floor1Map = createWalkableMap(10, 10);
  const floor13Map = createWalkableMap(10, 10);
  const floor1State = new FloorState(floor1Map, [
    { kind: 'dungeon_warlord', x: 64, y: 64, hp: 5, maxHp: 130, radius: 18, speed: 0, xpValue: 60, effects: [] }
  ]);
  const floor13State = new FloorState(floor13Map, [
    { kind: 'goblin', x: 64, y: 64, hp: 5, maxHp: 50, radius: 12, speed: 0, xpValue: 10, effects: [] },
    { kind: 'abyssal_overlord', x: 96, y: 64, hp: 5, maxHp: 3300, radius: 20, speed: 0, xpValue: 220, effects: [] }
  ]);
  state.floorStates.set(1, floor1State);
  state.floorStates.set(13, floor13State);

  const hero = new Player(48, 64, 'hero');
  hero.floor = 1;
  state.players.set('hero', hero);
  state.localPlayerId = 'hero';

  let victoryPlayer = null;
  const engine = new GameEngine(state, {
    state,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onVictory(p) {
      victoryPlayer = p;
    }
  });

  const floor1Engine = engine.buildFloorEngine(1);
  floor1Engine.damageEnemyAndKillIfDead(floor1State.enemies[0], 0, 10, hero);
  assert(victoryPlayer === null, 'killing floor 1 boss should not trigger victory');

  hero.floor = 13;
  const floor13Engine = engine.buildFloorEngine(13);
  floor13Engine.damageEnemyAndKillIfDead(floor13State.enemies[0], 0, 10, hero);
  assert(victoryPlayer === null, 'killing regular mob on floor 13 should not trigger victory');

  floor13Engine.damageEnemyAndKillIfDead(floor13State.enemies[0], 0, 10, hero);
  assert(victoryPlayer === hero, 'killing final boss on floor 13 should trigger onVictory with hero');
}

function testFireballAoeDamageScalesWithLevel() {
  const lv1Stats = getSpellStats(SPELL_FIREBALL, 1);
  const lv10Stats = getSpellStats(SPELL_FIREBALL, 10);
  assert(lv1Stats.radius > 0 && lv10Stats.radius > lv1Stats.radius,
    `expected fireball AOE radius to start small and grow with level (${lv1Stats.radius} -> ${lv10Stats.radius})`);

  const state = new GameState();
  const map = createWalkableMap(10, 10);
  const hero = new Player(48, 48, 'local');
  hero.floor = 1;
  hero.mp = 200;
  hero.spells.knownSpells = [SPELL_FIREBALL];
  hero.spells.spellLevels[SPELL_FIREBALL] = 1;
  state.players.set('local', hero);

  const target = { kind: 'goblin', x: 100, y: 48, hp: 50, maxHp: 50, radius: 12, speed: 0, xpValue: 10, effects: [] };
  const nearby = { kind: 'goblin', x: 100, y: 68, hp: 50, maxHp: 50, radius: 12, speed: 0, xpValue: 10, effects: [] };
  const far = { kind: 'goblin', x: 190, y: 48, hp: 50, maxHp: 50, radius: 12, speed: 0, xpValue: 10, effects: [] };
  const floorState = new FloorState(map, [target, nearby, far]);
  state.floorStates.set(1, floorState);

  const engine = new GameEngine(state, {
    state,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  const floorEngine = engine.buildFloorEngine(1);
  floorEngine.castFireball(hero, 100, 48);
  assert(floorState.projectiles.length === 1, 'expected fireball projectile to be spawned');
  assert(floorState.projectiles[0].aoeRadius === lv1Stats.radius, 'expected fireball projectile to carry level AOE radius');

  for (let i = 0; i < 20 && floorState.projectiles.length > 0; i++) {
    floorEngine.updateProjectiles(0.02, [hero]);
  }
  assert(floorState.projectiles.length === 0, 'expected fireball to detonate on impact');
  assert(target.hp === 50 - lv1Stats.damage, `expected primary target to take ${lv1Stats.damage}, got ${50 - target.hp}`);
  assert(nearby.hp === 50 - lv1Stats.damage, `expected nearby enemy in AOE to take ${lv1Stats.damage}, got ${50 - nearby.hp}`);
  assert(far.hp === 50, `expected far enemy outside AOE to take 0 damage, got ${50 - far.hp}`);
}

export function runGameEngineTests() {
  testGameEngineGuestStairTransitionWithoutPingPong();
  testGameEngineRespawnsDeadHeroInTownWithoutWipingMap();
  testGameEngineRespawnPlayerAction();
  testResetDungeonRequiresAllPlayersInTownAndGold();
  testDropGoldClampsAndSpawnsLoot();
  testHealAtInnRestoresHpAndMpInTown();
  testTownPortalOpensForOwnerAndAllowsFreeRideForOthers();
  testSpellLevelTableAndUpgrades();
  testDeathPenaltyDropsSpellLevelsAndKeepsTownPortal();
  testSpellBlockedWithQuoteWhenCostExceedsMaxMp();
  testLootStaysOnGroundWhenPotionsOrInventoryFull();
  testPotionsAndRegenUseEffectiveMaxHpAndMaxMp();
  testDestroyWallsMarksExplodesAndRecomputesTorches();
  testLevelUpPreservesEquippedHpAndMpBonuses();
  testFormatSpellTooltipForAllSpells();
  testFinalBossKillTriggersVictory();
  testFireballAoeDamageScalesWithLevel();
}
