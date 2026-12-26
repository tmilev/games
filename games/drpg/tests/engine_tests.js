/**
 * DRPG — FloorEngine Unit Tests
 */
import { GameState, FloorState } from '../src/game_state.js';
import { createTestMap } from './test_utilities.js';
import { PlayerAction } from '../src/player_action.js';
import { FloorEngine } from '../src/floor_engine.js';
import { GameEngine } from '../src/game_engine.js';
import { TILE_SIZE } from '../src/room.js';
import { Player, createEnemy, AggravationState } from '../src/entities.js';
import { DungeonMap, Tile, TileSetWithValues, MAP_COLS, MAP_ROWS } from '../src/map.js';
import { getLevelSpec } from '../src/data/levels.js';
import { TileObject } from '../src/tile_object.js';
import { LootItem } from '../src/loot_item.js';
import { SPELL_FIREBALL, SPELL_FROST_NOVA, MAX_SPELL_LEVEL } from '../src/data/spells.js';
import { NOOP_MULTIPLAYER_DIFFERENCE_UPDATER } from '../src/multiplayer_interfaces.js';
import { assert } from './test_utilities.js';

function createTestFloorEngine(floorState, context = {}) {
  return new FloorEngine(
    floorState,
    Object.assign({ multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER }, context)
  );
}

function createFloorTestState() {
  const gs = new GameState();
  const fs = new FloorState(createMockMap());
  gs.floorStates.set(0, fs);
  fs.floor = 0;
  fs.players = gs.players;
  fs.projectiles = gs.projectiles;
  fs.randomGenerator = gs.randomGenerator;
  fs.floorStates = gs.floorStates;
  fs.saveCurrentFloorState = () => {
    if (fs.map) {
      gs.floorStates.set(fs.floor, fs);
    }
  };
  fs.restoreFloorState = (f, p) => gs.restoreFloorState(f, p);
  return fs;
}

function createMockMap() {
  return {
    objects: [],
    customRoomPlacements: [],
    isSolidTile() { return false; },
    isSolidAt() { return false; },
    isSolidAtPixel() { return false; },
    blocksProjectileAtPixel() { return false; },
    findPath() { return []; },
    hasClearLine() { return true; },
    clearEntityTileAdjacencies() { },
    clearEntityCollectionTileAdjacencies() { },
    updateEntityCollectionTileAdjacencies() { },
    revealAround() { }
  };
}

function testEngineMovesPlayerWithAbstractInput() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  assert(engine.floorState === state, 'engine stores state reference');

  engine.updateFloor(0.1, { p1: [new PlayerAction({ type: 'move', moveX: 1 })] }, Array.from(state.players.values()));
  assert(player.x > 100 && player.y === 100, 'player moved right with abstract input');
  assert(player.facing === 1, 'player facing updated');
}

function testEngineUpdatesMultiplePlayersUniformly() {
  const state = createFloorTestState();
  const p1 = new Player(100, 100, 'p1');
  const p2 = new Player(200, 200, 'p2');
  state.players.set('p1', p1);
  state.players.set('p2', p2);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;

  const engine = createTestFloorEngine(state, { player: p1 });
  engine.updateFloor(0.1, { p1: [new PlayerAction({ type: 'move', moveX: 1 })], p2: [new PlayerAction({ type: 'move', moveY: 1 })] }, Array.from(state.players.values()));

  assert(p1.x > 100 && p1.y === 100, 'p1 moved right');
  assert(p2.x === 200 && p2.y > 200, 'p2 moved down');
}

function testEngineRegensMpAndTicksCooldown() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.mp = 10;
  player.attackCooldown = 0.5;
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.updateFloor(0.25, { p1: [] }, Array.from(state.players.values()));

  assert(player.mp === 10, 'mp should not regenerate by default without regen items');
  assert(player.attackCooldown === 0.25, 'attackCooldown ticked down by dt');

  player.hp = 50;
  player.inventoryData.equipped['shield'] = {
    id: 'regen_shield',
    name: 'Shield of Renewal',
    slot: 'shield',
    stats: { damageBonus: 0, defense: 0, maxHp: 0, maxMp: 0, critChance: 0, hpRegen: 8, mpRegen: 4 }
  };
  engine.updateFloor(0.25, { p1: [] }, Array.from(state.players.values()));
  assert(player.hp === 52, 'hp should regenerate from equipped hpRegen item');
  assert(player.mp === 11, 'mp should regenerate from equipped mpRegen item');
}

function testEngineStairTransitions() {
  const gameState = new GameState();
  const player = new Player(100, 100, 'p1');
  player.floor = 1;
  gameState.localPlayerId = 'p1';
  gameState.players.set('p1', player);

  const context = { player, multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER };
  const gameEngine = new GameEngine(gameState, context);
  context.engine = gameEngine;
  gameEngine.maybeBuildFloorEngine(1);

  const floor1Map = gameEngine.getExistingFloorEngine(1).floorState.map;
  player.x = floor1Map.stairsPosition.x;
  player.y = floor1Map.stairsPosition.y;
  gameEngine.update(0.016, { p1: [] });
  assert(player.floor === 2, 'descendStairs transitions player from floor 1 to floor 2');

  const floor2Map = gameEngine.getExistingFloorEngine(2).floorState.map;
  if (floor2Map.upStairsPosition) {
    player.stairCooldown = 0;
    player.x = floor2Map.upStairsPosition.x;
    player.y = floor2Map.upStairsPosition.y;
    gameEngine.update(0.016, { p1: [] });
    assert(player.floor === 1, 'ascendStairs transitions player from floor 2 to floor 1');
  }
}

function testEngineUpdatesEnemies() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;
  state.map.findPath = () => [];
  const e1 = { kind: 'skeleton', x: 180, y: 100, radius: 14, speed: 60, walkTimer: 0, path: [], pathTimer: 99, attackCooldown: 99, hitFlash: 0, chillTimer: 0, attackAnimTimer: 0, moveWithCollision(dx, dy) { this.x += dx; this.y += dy; } };
  state.enemies = [e1];

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.updateFloor(0.05, { p1: [] }, Array.from(state.players.values()));
  assert(e1.x < 180 && e1.isMoving, 'enemy moves toward player during engine update');
}

function testEngineEnemyProjectileDamagesPlayer() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  const startHp = player.hp;
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;
  state.map.isSolidAtPixel = () => false;
  state.projectiles.push({
    x: 96,
    y: 100,
    vx: 100,
    vy: 0,
    radius: 5,
    life: 1,
    damage: 15,
    fromEnemy: true
  });

  let hudUpdated = 0;
  const floatingTexts = [];
  const engine = createTestFloorEngine(state, {
    player,
    renderer: {
      getFloatingTexts() {
        return floatingTexts;
      },
      novaEffects: []
    },
    updateHeadsUpDisplay() {
      hudUpdated++;
    }
  });
  engine.updateFloor(0.05, { p1: [] }, Array.from(state.players.values()));

  assert(player.hp === startHp - 15, 'enemy projectile reduces player HP');
  assert(player.hitFlash > 0, 'enemy projectile sets hitFlash on player');
  assert(state.projectiles.length === 0, 'enemy projectile is removed after hit');
  assert(hudUpdated >= 1, 'updateHeadsUpDisplay is called when player takes damage');
  assert(floatingTexts.length === 1 && floatingTexts[0].text === '-15', 'damage floating text is emitted');
}

function testEngineSetsIsGameOverOnLethalDamage() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.hp = 10;
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;
  state.map.isSolidAtPixel = () => false;
  state.projectiles.push({
    x: 96,
    y: 100,
    vx: 100,
    vy: 0,
    radius: 5,
    life: 1,
    damage: 25,
    fromEnemy: true
  });

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.updateFloor(0.05, { p1: [] }, Array.from(state.players.values()));

  assert(player.hp === 0, 'lethal damage clamps player HP to 0');
}

function testEngineCollectsNearbyLoot() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;
  state.map.isSolidAtPixel = () => false;
  state.loot.push(new LootItem(105, 100, 'gold', 10));

  let inventoryRendered = 0;
  const floatingTexts = [];
  const engine = createTestFloorEngine(state, {
    player,
    addFloatingTextAboveLocalPlayer(text, color, life) {
      floatingTexts.push({ text, color, life });
    },
    renderInventory() {
      inventoryRendered++;
    }
  });
  engine.updateFloor(0.05, { p1: [] }, Array.from(state.players.values()));

  assert(state.loot.length === 0, 'nearby loot is removed from state.loot after pickup');
  assert(player.gold === 10, 'player gold increases on gold loot pickup');
  assert(inventoryRendered === 1, 'renderInventory is called when loot is picked up');
  assert(floatingTexts.length === 1 && floatingTexts[0].text === '+10 Gold', 'pickup floating text is emitted');
}

function testEngineTriggersMeleeAttackOnSpace() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;
  state.map.findPath = () => [];
  const enemy = createEnemy(120, 100, 'skeleton');
  enemy.hp = 50;
  enemy.speed = 0;
  enemy.attackCooldown = 99;
  enemy.pathTimer = 99;
  state.enemies = [enemy];

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.updateFloor(0.05, { p1: [new PlayerAction({ type: 'attackMelee' })] }, Array.from(state.players.values()));

  assert(player.slashTimer > 0, 'performCleave sets slashTimer when attackMelee input is true');
  assert(enemy.hp < 50, 'performCleave damages nearby enemy when attackMelee input is true');
}

function testEngineTogglesNearbyDoor() {
  const state = createFloorTestState();
  const player = new Player(80, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  const door = { kind: 'door', x: 100, y: 100, isOpen: false, solid: true, blocksLight: true, angle: 0 };
  const doorCol = Math.floor(door.x / TILE_SIZE);
  const doorRow = Math.floor(door.y / TILE_SIZE);
  map.tiles = [];
  map.tiles[doorRow] = [];
  map.tiles[doorRow][doorCol] = { type: 0, explored: true, object: door };
  state.map = map;

  let rebaked = 0;
  const engine = createTestFloorEngine(state, {
    player,
    rebakeTorchesNear() {
      rebaked++;
    }
  });

  const info = engine.holdsReachableDoor(player, doorRow, doorCol);
  assert(info.holdsDoor && info.inReach && !info.isBlockedByPlayer, 'holdsReachableDoor detects reachable door');

  engine.closeNearbyDoors(player);
  assert(door.isOpen && !door.solid && !door.blocksLight, 'closeNearbyDoors opens closed reachable door');
  assert(rebaked === 1, 'rebakeTorchesNear is called when door toggles');
}

function testEngineEnemyApproachesPlayer() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;
  state.map.findPath = () => [];
  const enemy = createEnemy(260, 100, 'skeleton', 1);
  state.enemies = [enemy];

  const startDist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  for (let i = 0; i < 60; i++) {
    engine.updateFloor(0.05, { p1: [] }, Array.from(state.players.values()));
  }

  const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  assert(dist < startDist && dist < 45, `Expected enemy to approach player, start=${startDist}, end=${dist}`);
}

function testEngineEnemyNavigatesAroundWall() {
  const state = createFloorTestState();
  const map = createTestMap(12, 12, 0, false);
  for (let r = 2; r <= 7; r++) {
    map.tiles[r][5] = new Tile(1);
  }
  map.stairsPosition = { x: 0, y: 0 };
  const player = new Player(3 * TILE_SIZE + TILE_SIZE / 2, 5 * TILE_SIZE + TILE_SIZE / 2, 'p1');
  const enemy = createEnemy(7 * TILE_SIZE + TILE_SIZE / 2, 5 * TILE_SIZE + TILE_SIZE / 2, 'skeleton', 1);
  state.players.set('p1', player);
  state.map = map;
  state.enemies = [enemy];

  const startDist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  for (let i = 0; i < 120; i++) {
    engine.updateFloor(0.05, { p1: [] }, Array.from(state.players.values()));
  }

  const endDist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  assert(endDist < startDist && endDist < 45, `Expected enemy to navigate around wall, start=${startDist}, end=${endDist}`);
}

function testEngineDropInventoryItem() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.inventoryData.items = [
    { name: 'Iron Sword', slot: 'weapon' }
  ];
  state.players.set('p1', player);

  let floatingMessages = [];
  let renderCalls = 0;
  let hudCalls = 0;
  const engine = createTestFloorEngine(state, {
    player,
    addFloatingTextAboveLocalPlayer(text) { floatingMessages.push(text); },
    renderInventory() { renderCalls++; },
    updateHeadsUpDisplay() { hudCalls++; }
  });

  assert(!engine.dropInventoryItem(player, 5), 'dropInventoryItem should return false for invalid index');
  assert(engine.dropInventoryItem(player, 0), 'dropInventoryItem should return true for valid index');
  assert(player.inventoryData.items.length === 0, 'dropInventoryItem should remove item from inventory');
  assert(state.loot.length === 1 && state.loot[0].equipment && state.loot[0].equipment.name === 'Iron Sword', 'dropInventoryItem should spawn equipment loot');
  assert(floatingMessages[0] === 'Dropped Iron Sword', 'dropInventoryItem should show dropped floating text');
  assert(renderCalls === 1 && hudCalls === 1, 'dropInventoryItem should refresh inventory and HUD');
}

function testEngineDestroyInventoryItem() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.inventoryData.items = [
    { name: 'Health Potion', kind: 'potion' }
  ];
  state.players.set('p1', player);

  let floatingMessages = [];
  let renderCalls = 0;
  let hudCalls = 0;
  const engine = createTestFloorEngine(state, {
    player,
    addFloatingTextAboveLocalPlayer(text) { floatingMessages.push(text); },
    renderInventory() { renderCalls++; },
    updateHeadsUpDisplay() { hudCalls++; }
  });

  assert(!engine.destroyInventoryItem(player, 5), 'destroyInventoryItem should return false for invalid index');
  assert(engine.destroyInventoryItem(player, 0), 'destroyInventoryItem should return true for valid index');
  assert(player.inventoryData.items.length === 0, 'destroyInventoryItem should remove item from inventory');
  assert(state.loot.length === 0, 'destroyInventoryItem should not spawn loot');
  assert(floatingMessages[0] === 'Destroyed Health Potion', 'destroyInventoryItem should show destroyed floating text');
  assert(renderCalls === 1 && hudCalls === 1, 'destroyInventoryItem should refresh inventory and HUD');
}

function testEngineConsumeInventoryItem() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.inventoryData.equipped = { weapon: { name: 'Rusty Dagger', slot: 'weapon' } };
  player.inventoryData.items = [
    { name: 'Iron Sword', slot: 'weapon' },
    { name: 'Fireball Tome', spell: SPELL_FIREBALL }
  ];
  player.spells.knownSpells = [];
  player.spells.activeSpell = null;
  state.players.set('p1', player);

  let floatingMessages = [];
  let renderCalls = 0;
  let hudCalls = 0;
  const engine = createTestFloorEngine(state, {
    player,
    addFloatingTextAboveLocalPlayer(text) { floatingMessages.push(text); },
    renderInventory() { renderCalls++; },
    updateHeadsUpDisplay() { hudCalls++; }
  });

  // Invalid index is a no-op.
  assert(!engine.consumeInventoryItem(player, 9), 'consumeInventoryItem should return false for invalid index');

  // Equipping swaps with previous weapon.
  assert(engine.consumeInventoryItem(player, 0), 'consumeInventoryItem should equip weapon');
  assert(player.inventoryData.equipped.weapon.name === 'Iron Sword', 'consumeInventoryItem should equip new weapon');
  assert(player.inventoryData.items.some((item) => item.name === 'Rusty Dagger'), 'consumeInventoryItem should return previous weapon to inventory');

  // Consuming spellbook learns spell and sets activeSpell.
  assert(engine.consumeInventoryItem(player, 0), 'consumeInventoryItem should learn spellbook');
  assert(player.spells.knownSpells.includes(SPELL_FIREBALL) && player.spells.activeSpell === SPELL_FIREBALL, 'consumeInventoryItem should learn and activate spell');

  // Duplicate spellbook upgrades spell level, then rejects once at MAX_SPELL_LEVEL.
  player.inventoryData.items.push({ name: 'Fireball Tome', spell: SPELL_FIREBALL });
  assert(engine.consumeInventoryItem(player, player.inventoryData.items.length - 1), 'consumeInventoryItem should upgrade spell on duplicate spellbook');
  assert(player.spells.getSpellLevel(SPELL_FIREBALL) === 2, 'consumeInventoryItem should raise spell level to 2');
  player.spells.spellLevels[SPELL_FIREBALL] = MAX_SPELL_LEVEL;
  player.inventoryData.items.push({ name: 'Fireball Tome', spell: SPELL_FIREBALL });
  assert(!engine.consumeInventoryItem(player, player.inventoryData.items.length - 1), 'consumeInventoryItem should reject spellbook at MAX_SPELL_LEVEL');
}

function testEngineUnequipSlot() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.inventoryData.equipped = { weapon: { name: 'Iron Sword', slot: 'weapon' }, armor: null };
  player.inventoryData.items = [];
  state.players.set('p1', player);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  assert(!engine.unequipSlot(player, 'armor'), 'unequipSlot should return false for empty slot');
  assert(engine.unequipSlot(player, 'weapon'), 'unequipSlot should return true for equipped slot');
  assert(player.inventoryData.equipped.weapon === null && player.inventoryData.items.length === 1 && player.inventoryData.items[0].name === 'Iron Sword', 'unequipSlot should move item to inventory');
}

function testEngineRevealMinimap() {
  const state = createFloorTestState();
  const player = new Player(10 * 48 + 24, 10 * 48 + 24, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;

  const mockRenderer = { minimapDirty: false };
  const engine = createTestFloorEngine(state, {
    player,
    renderer: mockRenderer
  });

  engine.revealMinimap(player);
  assert(state.map.tiles[10][10].explored === true, 'revealMinimap should mark player tile explored');
  assert(mockRenderer.minimapDirty === true, 'revealMinimap should mark renderer.minimapDirty');

  mockRenderer.minimapDirty = false;
  engine.revealMinimap(player);
  assert(mockRenderer.minimapDirty === false, 'revealMinimap should be a no-op on the same tile');
}

function testEngineFindEnemyNear() {
  const state = createFloorTestState();
  const enemy = { x: 100, y: 100, kind: 'goblin' };
  state.enemies.push(enemy);
  const engine = createTestFloorEngine(state, {});

  assert(engine.findEnemyNear(110, 100, 20) === enemy, 'findEnemyNear should return enemy within maxDist');
  assert(engine.findEnemyNear(200, 200, 20) === null, 'findEnemyNear should return null when out of range');
}

function testEngineCycleActiveSpell() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.spells.knownSpells = [SPELL_FIREBALL, SPELL_FROST_NOVA];
  player.spells.activeSpell = SPELL_FIREBALL;
  state.players.set('p1', player);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.cycleActiveSpell(player);
  assert(player.spells.activeSpell === SPELL_FROST_NOVA, 'cycleActiveSpell should cycle to frostnova');
  engine.cycleActiveSpell(player);
  assert(player.spells.activeSpell === SPELL_FIREBALL, 'cycleActiveSpell should wrap back to fireball');
}

function testEngineEntityEffects() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.hp = 100;
  player.applyEffect('poison', 1.2, 10);
  state.players.set('p1', player);

  const enemy = createEnemy(300, 300, 'goblin', 1);
  enemy.hp = 50;
  enemy.applyEffect('burning', 1.2, 20);
  state.enemies.push(enemy);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  // Step 0.6s -> no 1.0s tick yet
  engine.updateFloor(0.6, { p1: [] }, Array.from(state.players.values()));
  assert(player.hp === 100, `Expected player hp 100 before 1.0s poison tick, got ${player.hp}`);
  assert(enemy.hp === 50, `Expected enemy hp 50 before 1.0s burning tick, got ${enemy.hp}`);

  // Step another 0.5s -> total 1.1s -> 1 tick (1.0s) of poison (10 dmg) and burning (20 dmg)
  engine.updateFloor(0.5, { p1: [] }, Array.from(state.players.values()));
  assert(player.hp === 90, `Expected player hp 90 after poison tick, got ${player.hp}`);
  assert(enemy.hp === 30, `Expected enemy hp 30 after burning tick, got ${enemy.hp}`);

  // Step another 0.2s -> total 1.3s > 1.2s, both effects expire
  engine.updateFloor(0.2, { p1: [] }, Array.from(state.players.values()));
  assert(player.effects.length === 0, 'poison effect should expire');
  assert(enemy.effects.length === 0, 'burning effect should expire');
}

function testEngineApplyDamageAndKillEnemy() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  state.map = createMockMap();
  const enemy = createEnemy(200, 200, 'goblin', 1);
  enemy.hp = 20;
  state.enemies.push(enemy);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });

  engine.applyEnemyDamage(enemy, 25);
  assert(enemy.hp === -5, `Expected enemy hp -5, got ${enemy.hp}`);
  assert(enemy.hitFlash === 0.14, 'applyEnemyDamage sets hitFlash');
  assert(state.enemies.length === 1, 'applyEnemyDamage does not remove enemy');

  engine.killEnemyIfDead(enemy, 0);
  assert(state.enemies.length === 0, 'killEnemyIfDead removes dead enemy');
  assert(state.corpses.length === 1, 'killEnemyIfDead spawns corpse');
  assert(player.kills === 1, 'killEnemyIfDead increments player kills');

  const enemy2 = createEnemy(220, 220, 'goblin', 1);
  enemy2.hp = 10;
  state.enemies.push(enemy2);
  engine.damageEnemyAndKillIfDead(enemy2, 0, 10);
  assert(state.enemies.length === 0, 'damageEnemyAndKillIfDead removes lethal enemy');
  assert(player.kills === 2, 'damageEnemyAndKillIfDead increments player kills');
}

function testEngineEffectsLethalDamage() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.hp = 4;
  player.applyEffect('poison', 2.0, 10);
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  state.map = map;

  const enemy = createEnemy(200, 200, 'goblin', 1);
  enemy.hp = 4;
  enemy.applyEffect('burning', 2.0, 10);
  state.enemies.push(enemy);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });

  // Step 1.1s -> 1 tick (1.0s) of 10 dmg kills both enemy and player
  engine.updateFloor(1.1, { p1: [] }, Array.from(state.players.values()));
  assert(state.enemies.length === 0, 'lethal effect kills and removes enemy');
  assert(state.corpses.length === 1, 'lethal effect spawns enemy corpse');
  assert(player.hp === 0, `Expected player hp 0, got ${player.hp}`);
}

function testEngineImpFireballAppliesBurning() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  map.isSolidAtPixel = () => false;
  state.map = map;

  const imp = createEnemy(200, 100, 'imp', 1);
  state.enemies.push(imp);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  // Step so imp fires a fireball toward the player
  engine.updateFloor(0.016, { p1: [] }, Array.from(state.players.values()));
  assert(state.projectiles.length === 1, 'imp should fire a projectile');
  assert(state.projectiles[0].projectileType === SPELL_FIREBALL, 'imp projectile should be fireball');

  // Move fireball onto player and step
  state.projectiles[0].x = player.x;
  state.projectiles[0].y = player.y;
  engine.updateFloor(0.016, { p1: [] }, Array.from(state.players.values()));
  assert(player.effects.some((e) => e.kind === 'burning'), 'imp fireball should apply burning to player');
}

function testEngineEnemyCanOpenDoors() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  const door = { kind: 'door', x: 130, y: 100, isOpen: false, solid: true, blocksLight: true };
  map.objects = [door];
  state.map = map;

  const enemyWithout = createEnemy(150, 100, 'goblin', 1);
  enemyWithout.canOpenDoors = false;
  state.enemies.push(enemyWithout);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.updateFloor(0.016, { p1: [] }, Array.from(state.players.values()));
  assert(door.isOpen === false, 'enemy without canOpenDoors should not open door');

  enemyWithout.canOpenDoors = true;
  for (let i = 0; i < 15; i++) {
    engine.updateFloor(0.016, { p1: [] }, Array.from(state.players.values()));
  }
  assert(door.isOpen === true && door.solid === false && door.blocksLight === false, 'enemy with canOpenDoors should open nearby closed door');
  assert(enemyWithout.actionCounter === 0, 'actionCounter should reset after reaching threshold');
}

function testEnginePoisonSlimeAppliesPoison() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  state.players.set('p1', player);
  const map = createMockMap();
  map.tiles = Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => ({ type: 0, explored: false })));
  map.isSolidAtPixel = () => false;
  state.map = map;

  const slime = createEnemy(200, 100, 'poison_slime', 1);
  state.enemies.push(slime);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.updateFloor(0.016, { p1: [] }, Array.from(state.players.values()));
  assert(state.projectiles.length === 1, 'poison_slime should fire a projectile');
  assert(state.projectiles[0].projectileType === 'slime', 'poison_slime projectile should be slime');

  state.projectiles[0].x = player.x;
  state.projectiles[0].y = player.y;
  engine.updateFloor(0.016, { p1: [] }, Array.from(state.players.values()));
  assert(player.effects.some((e) => e.kind === 'poison'), 'poison_slime projectile should apply poison to player');
}

function testEngineEnemiesBumpIntoEachOther() {
  const state = createFloorTestState();
  const player = new Player(500, 500, 'p1');
  state.players.set('p1', player);
  const map = createTestMap(20, 20, 0, false);
  state.map = map;

  const e1 = createEnemy(100, 100, 'goblin', 1);
  const e2 = createEnemy(105, 100, 'goblin', 1);
  state.enemies.push(e1, e2);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.updateFloor(0.016, { p1: [] }, Array.from(state.players.values()));

  const dist = Math.hypot(e2.x - e1.x, e2.y - e1.y);
  assert(dist > 5, `Expected overlapping enemies to separate, got dist=${dist}`);
}

function testEngineCleaveBlockedByClosedDoor() {
  const state = createFloorTestState();
  const map = createTestMap(10, 10, 0, false);
  const door = { kind: 'door', x: 2 * TILE_SIZE + TILE_SIZE / 2, y: 2 * TILE_SIZE + TILE_SIZE / 2, isOpen: false, solid: true, blocksLight: true };
  map.tiles[2][2].object = door;
  state.map = map;

  const player = new Player(1 * TILE_SIZE + TILE_SIZE - 8, 2 * TILE_SIZE + TILE_SIZE / 2, 'p1');
  player.moveAngle = 0;
  state.players.set('p1', player);

  const enemy = createEnemy(2 * TILE_SIZE + TILE_SIZE + 8, 2 * TILE_SIZE + TILE_SIZE / 2, 'goblin', 1);
  const initialHp = enemy.hp;
  state.enemies.push(enemy);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  engine.performCleave(player);
  assert(enemy.hp === initialHp, 'cleave should not hit enemy through a closed door');

  door.isOpen = true;
  door.solid = false;
  player.attackCooldown = 0;
  enemy.x = player.x + 30;
  engine.performCleave(player);
  assert(enemy.hp < initialHp, 'cleave should hit enemy once door is open');
}

function testEngineProcessesQueuedPlayerActions() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.hp = 50;
  player.potions = 2;
  player.spells.knownSpells = [SPELL_FIREBALL, SPELL_FROST_NOVA];
  player.spells.activeSpell = SPELL_FIREBALL;
  state.players.set('p1', player);
  state.map = createMockMap();

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });
  const actions = [
    new PlayerAction({ type: 'drinkPotion', timestamp: 1000 }),
    new PlayerAction({ type: 'cycleSpell', timestamp: 1001 })
  ];
  engine.updateFloor(0.016, { p1: actions }, [player]);

  assert(player.hp === 95 && player.potions === 1, `Expected queued drinkPotion to heal to 95 HP, got ${player.hp}`);
  assert(player.spells.activeSpell === SPELL_FROST_NOVA, `Expected queued cycleSpell to switch to frostnova, got ${player.spells.activeSpell}`);
}

function testEnginePersistsMoveActionAcrossTicks() {
  const state = new FloorState();
  const player = new Player(100, 100, 'p1');
  state.map = createMockMap();
  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });

  engine.updateFloor(0.1, { p1: [new PlayerAction({ type: 'move', moveX: 1, timestamp: 1 })] }, [player]);
  const xAfterTick1 = player.x;
  assert(xAfterTick1 > 100, `Expected player to move right on tick 1, got x=${xAfterTick1}`);

  engine.updateFloor(0.1, { p1: [] }, [player]);
  const xAfterTick2 = player.x;
  assert(xAfterTick2 > xAfterTick1, `Expected player to keep moving on tick 2 without new move action, got x=${xAfterTick2}`);

  engine.updateFloor(0.1, { p1: [new PlayerAction({ type: 'move', moveX: 0, timestamp: 2 })] }, [player]);
  assert(player.x === xAfterTick2, `Expected player to stop after moveX=0 action, got x=${player.x} vs ${xAfterTick2}`);
}

function testEngineDropInventoryItemAvoidsWall() {
  const state = createFloorTestState();
  const map = createMockMap();
  // Only the player's own tile (col 2, row 2) is walkable; all surrounding tiles are solid.
  const px = 2 * TILE_SIZE + TILE_SIZE / 2;
  const py = 2 * TILE_SIZE + TILE_SIZE / 2;
  map.isSolidAtPixel = (x, y) => {
    const c = Math.floor(x / TILE_SIZE);
    const r = Math.floor(y / TILE_SIZE);
    return !(c === 2 && r === 2);
  };
  state.map = map;

  const player = new Player(px, py, 'p1');
  player.inventoryData.add({ kind: 'potion', name: 'Health Potion' });
  state.players.set('p1', player);

  const engine = createTestFloorEngine(state, { player });
  const dropped = engine.dropInventoryItem(player, 0);
  assert(dropped, 'dropInventoryItem should succeed');
  assert(state.loot.length === 1, 'one loot item should be spawned');
  assert(!map.isSolidAtPixel(state.loot[0].x, state.loot[0].y), 'dropped item must not land on a solid wall tile');
}

function testDungeonAllRoomsAndStairsReachable() {
  let totalRooms = 0;
  let totalLecterns = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const floorNumber = ((seed - 1) % 13) + 1;
    const map = new DungeonMap(80, 60, seed, 0x6D2B79F5);
    map.generate(false, false, null, floorNumber);
    totalRooms += map.rooms.length;
    const lecterns = map.objects.filter((o) => o.kind === 'lectern');
    assert(lecterns.length <= 1, `Expected at most 1 lectern on floor ${floorNumber} (seed ${seed}), got ${lecterns.length}`);
    if (lecterns.length === 1) {
      assert(typeof lecterns[0].loreId === 'string' && lecterns[0].loreId.length > 0, `Lectern on floor ${floorNumber} missing loreId`);
    }
    totalLecterns += lecterns.length;
    assert(map.rooms.length >= 2, `Expected at least 2 rooms for seed ${seed}`);
    const startingRoom = map.rooms[0];
    const startingStaircaseX = startingRoom.cx * TILE_SIZE + TILE_SIZE / 2;
    const startingStaircaseY = startingRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    for (let i = 1; i < map.rooms.length; i++) {
      const room = map.rooms[i];
      const roomCenterX = (room.x + room.w / 2) * TILE_SIZE;
      const roomCenterY = (room.y + room.h / 2) * TILE_SIZE;
      const halfDiagonalPixels = Math.hypot((room.w / 2) * TILE_SIZE, (room.h / 2) * TILE_SIZE);
      const minimumCenterDistancePixels = halfDiagonalPixels + 320 + 2 * TILE_SIZE;
      const distancePixels = Math.hypot(roomCenterX - startingStaircaseX, roomCenterY - startingStaircaseY);
      assert(
        distancePixels >= minimumCenterDistancePixels,
        `Room ${i} on seed ${seed} is too close to starting staircase (${distancePixels} < ${minimumCenterDistancePixels})`
      );
    }
    const startRow = Math.floor(map.upStairsPosition.y / TILE_SIZE) + 1;
    const startCol = Math.floor(map.upStairsPosition.x / TILE_SIZE);
    const reachable = map.computeReachableTiles(startRow, startCol, false);
    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        if (map.isTilePassableForConnectivity(r, c, false)) {
          assert(
            reachable.hasTile(r, c),
            `Passable tile (${r}, ${c}) should be reachable for seed ${seed}`
          );
        }
      }
    }
  }
  assert(totalLecterns > 0 && totalLecterns < 30, `Expected between 1 and 29 lecterns across 30 seeds, got ${totalLecterns}`);
  console.log(`AVERAGE_ROOMS_PER_DUNGEON (30 seeds): ${(totalRooms / 30).toFixed(2)}`);
  console.log(`LECTERNS_GENERATED (30 seeds): ${totalLecterns}`);

  // Verify ensurePassableAfterObjects clears a non-door solid object blocking a corridor.
}

function testDungeonEnsurePassableAfterObjectsClearsBlockingFurniture() {
  const map = new DungeonMap(30, 20, 42, 0x6D2B79F5);
  map.generate(false);
  const targetRoom = map.rooms[map.rooms.length - 1];
  const startSet = new TileSetWithValues(map.cols);
  startSet.setTile(map.rooms[0].cy, map.rooms[0].cx);
  const path = map.findShortestFloorPathToSet(targetRoom.cy, targetRoom.cx, startSet);
  assert(path.length > 2, 'Expected non-trivial floor path to last room');
  const [br, bc] = path[Math.floor(path.length / 2)];
  map.placeTileObject(new TileObject('table', bc * TILE_SIZE + TILE_SIZE / 2, br * TILE_SIZE + TILE_SIZE / 2, [[br, bc]]));
  map.ensurePassableAfterObjects();
  const afterReachable = map.computeReachableTiles(map.rooms[0].cy, map.rooms[0].cx, false);
  assert(
    afterReachable.hasTile(targetRoom.cy, targetRoom.cx),
    'ensurePassableAfterObjects should clear blocking furniture on path to room'
  );
}

function testEngineDrinkManaPotion() {
  const state = createFloorTestState();
  const player = new Player(100, 100, 'p1');
  player.mp = 10;
  player.manaPotions = 2;
  state.players.set('p1', player);
  state.map = createMockMap();

  const engine = createTestFloorEngine(state, { player });
  engine.updateFloor(0.05, { p1: [new PlayerAction({ type: 'drinkManaPotion' })] }, [player]);

  assert(player.manaPotions === 1, 'drinkManaPotion should decrement manaPotions');
  assert(player.mp === 45, 'drinkManaPotion should restore 35 MP');
}

function testEngineLongDistanceHitAggrosAndPathsEnemy() {
  const state = createFloorTestState();
  const map = createTestMap(16, 16, 0, false);
  map.stairsPosition = { x: 0, y: 0 };

  const player = new Player(1 * TILE_SIZE + TILE_SIZE / 2, 1 * TILE_SIZE + TILE_SIZE / 2, 'p1');
  const farEnemy = createEnemy(12 * TILE_SIZE + TILE_SIZE / 2, 1 * TILE_SIZE + TILE_SIZE / 2, 'skeleton', 1);
  farEnemy.hp = 50;
  farEnemy.maxHp = 50;
  state.players.set('p1', player);
  state.map = map;
  state.enemies = [farEnemy];

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });

  // Hit from > 320px away with a clear path -> should become highly aggravated and assign a path.
  engine.damageEnemyAndKillIfDead(farEnemy, 0, 10, player);
  assert(farEnemy.aggravationState === AggravationState.HIGHLY_AGGRAVATED, 'long-distance hit with clear path should highly aggravate enemy');
  assert(farEnemy.path.length > 0, 'long-distance hit with clear path should assign path to enemy');

  // Stepping should keep the enemy highly aggravated and moving closer even while still > 320px away.
  const startX = farEnemy.x;
  engine.updateFloor(0.2, { p1: [] }, [player]);
  assert(farEnemy.aggravationState === AggravationState.HIGHLY_AGGRAVATED, 'enemy should stay highly aggravated while highAggroTimer > 0');
  assert(farEnemy.x < startX, 'enemy should move toward player along long-distance path');

  // Once highAggroTimer expires without new damage or line of sight while still > 8 tiles away,
  // it drops to aggravated and short pathfinding returns [] so it settles back to calm.
  map.tiles[1][6] = new Tile(1);
  farEnemy.x = 13 * TILE_SIZE + TILE_SIZE / 2;
  farEnemy.path = [];
  farEnemy.pathTimer = 0;
  farEnemy.highAggroTimer = 0.05;
  engine.updateFloor(0.1, { p1: [] }, [player]);
  assert(farEnemy.aggravationState === AggravationState.CALM, 'expired high aggro far from player should drop to calm when short path fails');
  assert(farEnemy.path.length === 0, 'short pathfinding beyond 8 tiles should return empty path');

  // Line of sight when already aggroed within sight radius should grant high aggro.
  const losEnemy = createEnemy(10 * TILE_SIZE + TILE_SIZE / 2, 3 * TILE_SIZE + TILE_SIZE / 2, 'skeleton', 1);
  losEnemy.aggravationState = AggravationState.AGGRAVATED;
  state.enemies = [losEnemy];
  engine.updateFloor(0.1, { p1: [] }, [player]);
  assert(losEnemy.aggravationState === AggravationState.HIGHLY_AGGRAVATED, 'clear line of sight when aggroed should grant high aggro');

  // If completely walled off, long-distance hit should not aggro or assign a path.
  for (let r = 0; r < 16; r++) {
    map.tiles[r][6] = new Tile(1);
  }
  const walledEnemy = createEnemy(12 * TILE_SIZE + TILE_SIZE / 2, 4 * TILE_SIZE + TILE_SIZE / 2, 'skeleton', 1);
  walledEnemy.hp = 50;
  state.enemies = [walledEnemy];
  engine.damageEnemyAndKillIfDead(walledEnemy, 0, 10, player);
  assert(walledEnemy.aggravationState === AggravationState.CALM, 'long-distance hit without clear path should stay calm');
  assert(walledEnemy.path.length === 0, 'long-distance hit without clear path should not assign path');
}

function testDungeonRegenerateResetsUpStairsPosition() {
  const map = new DungeonMap(120, 90, 1112726830, 2100198749);
  map.generate(false);
  let floorCount = 0;
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      if (map.tiles[r][c].type === 0) {
        floorCount++;
      }
    }
  }
  assert(floorCount > 50, `regenerated dungeon should not wipe out floors, got ${floorCount}`);
  const [spawnRow, spawnCol] = map.getSpawnTile();
  const reachable = map.computeReachableTiles(spawnRow, spawnCol, true);
  for (let i = 0; i < map.rooms.length; i++) {
    const room = map.rooms[i];
    assert(reachable.hasTile(room.cy, room.cx), `room ${i} should be reachable after regenerate`);
  }
}

function testEngineIntelligentRangedMobPathsUntilLosAndKeepsOutOfSwordReach() {
  const state = createFloorTestState();
  const map = createTestMap(12, 12, 0, false);
  // Wall column at c=5 from r=2..6, leaving r=1 open at the top.
  for (let r = 2; r <= 6; r++) {
    map.tiles[r][5] = new Tile(1);
  }
  state.map = map;

  // Player on left of wall, intelligent ranged mob (archer: canOpenDoors=true) on right within attackRange (220px).
  const player = new Player(4 * TILE_SIZE + TILE_SIZE / 2, 4 * TILE_SIZE + TILE_SIZE / 2, 'p1');
  const archer = createEnemy(6 * TILE_SIZE + TILE_SIZE / 2, 4 * TILE_SIZE + TILE_SIZE / 2, 'archer', 1);
  assert(archer.canOpenDoors === true, 'archer should be intelligent (canOpenDoors)');
  state.players.set('p1', player);
  state.enemies = [archer];

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });

  // 1. Even though archer is within attackRange, wall blocks LOS -> must path toward opening instead of shooting into wall.
  const startY = archer.y;
  for (let i = 0; i < 30; i++) {
    engine.updateFloor(0.05, { p1: [] }, [player]);
  }
  assert(archer.y < startY, `intelligent ranged mob should path toward opening to gain LOS (y: ${startY} -> ${archer.y})`);

  // 2. If the next path node would put the mob inside SWORD_REACH, fall back to basic ranged behavior (do not advance into sword reach).
  archer.x = 2 * TILE_SIZE + TILE_SIZE / 2;
  archer.y = 2 * TILE_SIZE + TILE_SIZE / 2;
  player.x = archer.x + 120;
  player.y = archer.y;
  archer.path = [{ x: player.x - 20, y: player.y }];
  archer.pathTimer = 1.0;
  archer.attackCooldown = 1.0;
  const xBefore = archer.x;
  engine.updateFloor(0.1, { p1: [] }, [player]);
  assert(archer.x === xBefore, `intelligent ranged mob should not step into sword reach (x: ${xBefore} -> ${archer.x})`);
}

function testEngineSlashRespectsWeaponCleaveTargetsAndPrioritizesClosest() {
  const state = createFloorTestState();
  state.map = createTestMap(10, 10, 0, false);
  const player = new Player(2 * TILE_SIZE, 2 * TILE_SIZE, 'p1');
  player.moveAngle = 0;
  state.players.set('p1', player);

  const engine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });

  // 4 enemies in front within SWORD_REACH (52px), placed farthest-first in array to ensure distance sort works.
  const distances = [48, 36, 16, 28];
  state.enemies = distances.map((d) => {
    const e = createEnemy(player.x + d, player.y, 'skeleton', 1);
    e.hp = 100;
    e.maxHp = 100;
    return e;
  });

  // Default weapon (rusty_dagger) has cleaveTargets = 1: only the closest (d=16) should take damage.
  engine.performCleave(player, player.x + 20, player.y);
  assert(state.enemies[2].hp < 100, 'closest enemy should be hit by default weapon');
  assert(state.enemies[0].hp === 100 && state.enemies[1].hp === 100 && state.enemies[3].hp === 100, 'farther enemies should not be hit when cleaveTargets is 1');

  // Axe weapon has cleaveTargets = 5: all 4 enemies in reach should be hit.
  player.attackCooldown = 0;
  player.inventoryData.equipped['weapon'] = { slot: 'weapon', cleaveTargets: 5, stats: { damageBonusMin: 6, damageBonusMax: 12 } };
  for (const e of state.enemies) {
    e.hp = 100;
  }
  engine.performCleave(player, player.x + 20, player.y);
  assert(state.enemies.every((e) => e.hp < 100), 'axe with cleaveTargets=5 should hit all 4 enemies in reach');

  // Outer-arc [POINT_BLANK_REACH, SWORD_REACH] prioritizes facing angle over closer off-axis enemies.
  player.attackCooldown = 0;
  player.inventoryData.equipped['weapon'] = { slot: 'weapon', cleaveTargets: 1, stats: { damageBonusMin: 4, damageBonusMax: 8 } };
  const offAxisCloser = createEnemy(player.x + 36 * Math.cos(Math.PI / 3), player.y + 36 * Math.sin(Math.PI / 3), 'skeleton', 1);
  const onAxisFarther = createEnemy(player.x + 48, player.y, 'skeleton', 1);
  offAxisCloser.hp = 100;
  onAxisFarther.hp = 100;
  state.enemies = [offAxisCloser, onAxisFarther];
  engine.performCleave(player, player.x + 20, player.y);
  assert(onAxisFarther.hp < 100 && offAxisCloser.hp === 100, 'outer-arc cleave should prioritize facing angle over closer off-axis enemy');
}

function testEngineCalmBehaviorStillAndPatrolling() {
  const state = createFloorTestState();
  state.map = createTestMap(20, 20, 0, false);
  const player = new Player(2 * TILE_SIZE, 2 * TILE_SIZE, 'p1');
  state.players.set('p1', player);
  const floorEngine = createTestFloorEngine(state, {
    player,
    state: {
      getPlayer() { return player; },
      randomGenerator: state.randomGenerator
    }
  });

  // Put mobs outside aggro radius (320px) but within CALM_UPDATE_MAX_DISTANCE (18 tiles) so they remain CALM and update.
  const stillMob = createEnemy(10 * TILE_SIZE, 10 * TILE_SIZE, 'skeleton', 1);
  stillMob.behavior.type = 'still';
  const patrolMob = createEnemy(11 * TILE_SIZE, 11 * TILE_SIZE, 'goblin', 1);
  patrolMob.behavior.type = 'patrolling';
  patrolMob.behavior.patrolWaitTimer = 0;
  state.enemies.push(stillMob, patrolMob);

  const stillStartX = stillMob.x;
  const stillStartY = stillMob.y;
  for (let i = 0; i < 15; i++) {
    floorEngine.updateOneEnemy(stillMob, 0.1, 0, [player]);
    floorEngine.updateOneEnemy(patrolMob, 0.1, 1, [player]);
  }
  assert(stillMob.x === stillStartX && stillMob.y === stillStartY, 'still calm mob should not move');
  assert(
    patrolMob.x !== patrolMob.behavior.spawnX || patrolMob.y !== patrolMob.behavior.spawnY,
    'patrolling calm mob should move from spawn'
  );
  const distFromSpawn = Math.hypot(patrolMob.x - patrolMob.behavior.spawnX, patrolMob.y - patrolMob.behavior.spawnY);
  assert(distFromSpawn <= patrolMob.behavior.patrolRadius + 4, 'patrolling mob should stay near spawn');
}

function testLevelSpecMandatoryCustomRooms() {
  const customRoomSpec = {
    id: 'test_sanctum',
    layout: [
      'C...C...C',
      '.#######.',
      '.#T...T#.',
      '.#.1.2.#.',
      'C#.....#C',
      '.###D###.',
      'C...C...C'
    ],
    legend: {
      '1': { tile: '.', marker: 'boss_a' },
      '2': { tile: '.', marker: 'boss_b' }
    }
  };
  const levelSpec = {
    floor: 13,
    isFinalFloor: true,
    mandatoryCustomRooms: [customRoomSpec]
  };
  const map = new DungeonMap(120, 90, 0x12345678, 0x9ABCDEF1);
  map.generate(false, true, levelSpec);

  assert(map.customRoomPlacements.length === 1, 'mandatoryCustomRooms should place 1 custom room');
  const placement = map.customRoomPlacements[0];
  const customRoom = placement.room;
  assert(map.customRooms.has(customRoom), 'custom room should be registered in map.customRooms');
  assert(placement.doors.length === 1, 'custom room should have 1 door');
  assert(placement.markers['boss_a'].length === 1, 'custom room should record boss_a marker');
  assert(placement.markers['boss_b'].length === 1, 'custom room should record boss_b marker');

  // Verify all border wall tiles (except the door) are indestructible.
  for (let r = 0; r < customRoom.h; r++) {
    for (let c = 0; c < customRoom.w; c++) {
      const isBorder = r === 0 || r === customRoom.h - 1 || c === 0 || c === customRoom.w - 1;
      if (!isBorder) {
        continue;
      }
      const worldRow = customRoom.y + r;
      const worldCol = customRoom.x + c;
      const tile = map.tiles[worldRow][worldCol];
      if (tile.type === 1) {
        assert(tile.indestructible === true, 'custom room border wall should be indestructible');
      }
    }
  }

  // Verify custom room does not overlap any other room.
  for (let i = 0; i < map.rooms.length; i++) {
    const other = map.rooms[i];
    if (other === customRoom) {
      continue;
    }
    assert(!customRoom.overlaps(other, 0), `custom room should not overlap room ${i}`);
  }

  // Verify reachability from spawn tile.
  const [spawnRow, spawnCol] = map.getSpawnTile();
  const reachable = map.computeReachableTiles(spawnRow, spawnCol, true);
  assert(reachable.hasTile(customRoom.cy, customRoom.cx), 'custom room should be reachable from spawn');
}

function testQuestDoorsAndNormalDoors() {
  const roomSpec = {
    id: 'door_test_room',
    layout: [
      '#######',
      '#.....#',
      'D.....Q',
      '#.....#',
      '#######'
    ]
  };
  const map = createTestMap(20, 20, 0, false);
  const placement = map.stampRoomSpec(roomSpec, 4, 4);
  assert(placement.doors.length === 2, 'should place both normal and quest doors');

  const normalDoor = placement.doors[0];
  const questDoor = placement.doors[1];
  assert(!normalDoor.locked, 'D should create a normal unlocked door');
  assert(questDoor.locked === true, 'Q should create a locked quest door');

  // Verify savefile round-trip preserves locked state.
  const serialized = new FloorState(map, []).serialize((tiles) => tiles);
  const loadedObjectsMap = createTestMap(20, 20, 0, false);
  FloorState.loadMapObjects(loadedObjectsMap, serialized['map']['objects']);
  const loadedDoors = loadedObjectsMap.objects.filter((o) => o.kind === 'door');
  assert(loadedDoors.length === 2, 'round-trip should preserve both doors');
  assert(loadedDoors[0].locked === false, 'normal door should remain unlocked after load');
  assert(loadedDoors[1].locked === true, 'quest door should remain locked after load');

  const state = createFloorTestState();
  state.map = map;
  const engine = createTestFloorEngine(state, { state });
  const player = new Player(questDoor.x - TILE_SIZE, questDoor.y, 'p1');
  state.players.set('p1', player);

  // Enemies and players cannot open a locked quest door.
  const goblin = createEnemy(questDoor.x - 10, questDoor.y, 'goblin', 1);
  goblin.canOpenDoors = true;
  goblin.actionCounter = 15;
  engine.openNearbyDoorsForEnemy(goblin);
  assert(questDoor.isOpen === false, 'enemy must not open locked quest door');

  engine.closeNearbyDoors(player);
  assert(questDoor.isOpen === false, 'player must not open locked quest door');

  // Once unlocked, player can open the quest door.
  questDoor.locked = false;
  engine.closeNearbyDoors(player);
  assert(questDoor.isOpen === true, 'player should open quest door after unlocking');

  // Normal door opens as before.
  player.x = normalDoor.x + TILE_SIZE;
  player.y = normalDoor.y;
  engine.closeNearbyDoors(player);
  assert(normalDoor.isOpen === true, 'normal door should open via closeNearbyDoors');
}

function testCustomRoomUnlocksQuestDoorWhenMobCountDropsBelowThreshold() {
  const roomSpec = {
    id: 'unlock_threshold_room',
    layout: [
      '#####',
      '#...#',
      '##Q##'
    ],
    remaining_mob_count_to_unlock: 1
  };
  const map = createTestMap(20, 20, 0, false);
  const placement = map.stampRoomSpec(roomSpec, 4, 4);
  const door = placement.doors[0];
  assert(door.locked === true, 'quest door should start locked');

  const state = createFloorTestState();
  state.map = map;
  const player = new Player(TILE_SIZE, TILE_SIZE, 'p1');
  state.players.set('p1', player);

  const e1 = createEnemy(2 * TILE_SIZE, 2 * TILE_SIZE, 'goblin', 1);
  const e2 = createEnemy(3 * TILE_SIZE, 2 * TILE_SIZE, 'goblin', 1);
  const e3 = createEnemy(4 * TILE_SIZE, 2 * TILE_SIZE, 'goblin', 1);
  state.enemies = [e1, e2, e3];

  const engine = createTestFloorEngine(state, { state });

  // Killing e1 leaves 2 mobs (> 1), so door stays locked.
  e1.hp = 0;
  engine.killEnemyIfDead(e1, 0, player);
  assert(state.enemies.length === 2, 'should have 2 enemies left');
  assert(door.locked === true, 'quest door should remain locked when alive count > threshold');

  // Killing e2 leaves 1 mob (<= 1), so door unlocks.
  e2.hp = 0;
  engine.killEnemyIfDead(e2, 0, player);
  assert(state.enemies.length === 1, 'should have 1 enemy left');
  assert(door.locked === false, 'quest door should unlock when alive count <= threshold');
}

function testAllFloorsGenerateWithoutThrowing() {
  const numSeeds = 50;
  for (let floor = 1; floor <= 13; floor++) {
    const levelSpec = getLevelSpec(floor);
    for (let seedIndex = 1; seedIndex <= numSeeds; seedIndex++) {
      const map = new DungeonMap(MAP_COLS, MAP_ROWS, seedIndex * 1337, 1);
      map.generate(false, Boolean(levelSpec?.isFinalFloor), levelSpec, floor);
      assert(map.rooms.length > 0, `floor ${floor} seed ${seedIndex} should generate rooms`);
    }
    console.log(`ALL_FLOORS_GEN_TEST: floor ${floor}/13 (${numSeeds} seeds) ok`);
  }
}

/**
 * Records unique wall-edge tiles and free wall-edge tiles for a single non-custom room.
 * @param {!DungeonMap} map
 * @param {!Room} room
 * @param {!TileSetWithValues} seenWallTiles
 * @param {!TileSetWithValues} seenFreeWallTiles
 */
function recordRoomWallTiles(map, room, seenWallTiles, seenFreeWallTiles) {
  const edges = map.collectRoomWallEdges(room);
  for (let e = 0; e < edges.length; e++) {
    const edge = edges[e];
    if (map.isInsideAnyCustomRoom(edge.tileRow, edge.tileColumn) ||
      seenWallTiles.hasTile(edge.tileRow, edge.tileColumn)) {
      continue;
    }
    const floorTile = map.tiles[edge.tileRow] && map.tiles[edge.tileRow][edge.tileColumn];
    const wallTile = map.tiles[edge.tileRow + edge.wallDeltaRow] &&
      map.tiles[edge.tileRow + edge.wallDeltaRow][edge.tileColumn + edge.wallDeltaColumn];
    if (floorTile && floorTile.type === 0 && wallTile && wallTile.type === 1) {
      seenWallTiles.setTile(edge.tileRow, edge.tileColumn);
      if (!floorTile.object) {
        seenFreeWallTiles.setTile(edge.tileRow, edge.tileColumn);
      }
    }
  }
}

/**
 * Increments `countsByKind[obj.kind]` for every object in `objects`.
 * @param {!Array<!TileObject>} objects
 * @param {!Object<string, number>} countsByKind
 */
function countObjectsByKind(objects, countsByKind) {
  for (let i = 0; i < objects.length; i++) {
    const kind = objects[i].kind;
    countsByKind[kind] = (countsByKind[kind] || 0) + 1;
  }
}

/**
 * Computes room and object generation counts for a single generated DungeonMap.
 * @param {!DungeonMap} map
 * @return {{ rooms: number, nonCustomRooms: number, objects: number, flatObjects: number, roomWallTiles: number, freeRoomWallTiles: number, countsByKind: !Object<string, number> }}
 */
function computeMapGenerationStats(map) {
  let nonCustomRooms = 0;
  const seenWallTiles = new TileSetWithValues(map.cols);
  const seenFreeWallTiles = new TileSetWithValues(map.cols);
  for (let i = 1; i < map.rooms.length; i++) {
    const room = map.rooms[i];
    if (!room.isCustom) {
      nonCustomRooms++;
      recordRoomWallTiles(map, room, seenWallTiles, seenFreeWallTiles);
    }
  }
  const countsByKind = {};
  countObjectsByKind(map.objects, countsByKind);
  countObjectsByKind(map.flatObjects, countsByKind);
  return {
    rooms: map.rooms.length,
    nonCustomRooms,
    objects: map.objects.length,
    flatObjects: map.flatObjects.length,
    roomWallTiles: seenWallTiles.tiles.size,
    freeRoomWallTiles: seenFreeWallTiles.tiles.size,
    countsByKind
  };
}

function testDungeonMapGenerationStatistics() {
  const numFloors = 13;
  const seedsPerFloor = 3;
  const totalMaps = numFloors * seedsPerFloor;
  let totalRooms = 0;
  let totalNonCustomRooms = 0;
  let totalObjects = 0;
  let totalFlatObjects = 0;
  let totalRoomWallTiles = 0;
  let totalFreeRoomWallTiles = 0;
  const aggregateCounts = {};

  for (let floor = 1; floor <= numFloors; floor++) {
    const levelSpec = getLevelSpec(floor);
    for (let s = 1; s <= seedsPerFloor; s++) {
      const seed = (floor - 1) * seedsPerFloor + s;
      const map = new DungeonMap(MAP_COLS, MAP_ROWS, seed, 0x6D2B79F5);
      map.generate(false, Boolean(levelSpec && levelSpec.isFinalFloor), levelSpec, floor);
      const stats = computeMapGenerationStats(map);
      totalRooms += stats.rooms;
      totalNonCustomRooms += stats.nonCustomRooms;
      totalObjects += stats.objects;
      totalFlatObjects += stats.flatObjects;
      totalRoomWallTiles += stats.roomWallTiles;
      totalFreeRoomWallTiles += stats.freeRoomWallTiles;
      const kinds = Object.keys(stats.countsByKind);
      for (let k = 0; k < kinds.length; k++) {
        const kind = kinds[k];
        aggregateCounts[kind] = (aggregateCounts[kind] || 0) + stats.countsByKind[kind];
      }
    }
  }

  const wallBlockKinds = [
    'bookshelf', 'bookshelf_empty',
    'wardrobe', 'wardrobe_empty',
    'cupboard', 'cupboard_empty',
    'apothecary_cabinet', 'apothecary_cabinet_empty',
    'tool_cabinet', 'tool_cabinet_empty',
    'pillar', 'pillar_dark',
    'furnace', 'furnace_empty'
  ];
  let totalWallBlocks = 0;
  for (let i = 0; i < wallBlockKinds.length; i++) {
    totalWallBlocks += aggregateCounts[wallBlockKinds[i]] || 0;
  }
  const totalWallCrafting = (aggregateCounts['weapon_rack'] || 0) +
    (aggregateCounts['coal_bin'] || 0) +
    (aggregateCounts['alchemy_table'] || 0);

  assert(totalRooms > 0, 'Expected rooms to be generated across 39 maps');
  assert(totalWallBlocks > 0, 'Expected full-height wall blocks across 39 maps');
  console.log(
    `MAP_GEN_STATS (${totalMaps} maps): avgRooms=${(totalRooms / totalMaps).toFixed(2)}, ` +
    `avgNonCustomRooms=${(totalNonCustomRooms / totalMaps).toFixed(2)}, ` +
    `avgObjects=${(totalObjects / totalMaps).toFixed(2)}, ` +
    `avgFlatObjects=${(totalFlatObjects / totalMaps).toFixed(2)}, ` +
    `wallBlocksPerNonCustomRoom=${(totalWallBlocks / totalNonCustomRooms).toFixed(2)}, ` +
    `wallCraftingPerNonCustomRoom=${(totalWallCrafting / totalNonCustomRooms).toFixed(2)}, ` +
    `roomWallTiles=${totalRoomWallTiles}, ` +
    `freeRoomWallTiles=${totalFreeRoomWallTiles}, ` +
    `occupiedWallPct=${(((totalRoomWallTiles - totalFreeRoomWallTiles) / totalRoomWallTiles) * 100).toFixed(2)}%`
  );
  console.log('MAP_GEN_OBJECT_COUNTS (39 maps): ' + JSON.stringify(aggregateCounts));
}

export function runEngineTests() {
  testEngineProcessesQueuedPlayerActions();
  testEnginePersistsMoveActionAcrossTicks();
  testEngineMovesPlayerWithAbstractInput();
  testEngineUpdatesMultiplePlayersUniformly();
  testEngineRegensMpAndTicksCooldown();
  testEngineStairTransitions();
  testEngineUpdatesEnemies();
  testEngineEnemyProjectileDamagesPlayer();
  testEngineSetsIsGameOverOnLethalDamage();
  testEngineCollectsNearbyLoot();
  testEngineTriggersMeleeAttackOnSpace();
  testEngineTogglesNearbyDoor();
  testEngineEnemyApproachesPlayer();
  testEngineEnemyNavigatesAroundWall();
  testEngineDropInventoryItem();
  testEngineDropInventoryItemAvoidsWall();
  testEngineDestroyInventoryItem();
  testEngineConsumeInventoryItem();
  testEngineUnequipSlot();
  testEngineRevealMinimap();
  testEngineFindEnemyNear();
  testEngineCycleActiveSpell();
  testEngineEntityEffects();
  testEngineApplyDamageAndKillEnemy();
  testEngineEffectsLethalDamage();
  testEngineImpFireballAppliesBurning();
  testEngineEnemyCanOpenDoors();
  testEnginePoisonSlimeAppliesPoison();
  testEngineEnemiesBumpIntoEachOther();
  testEngineCleaveBlockedByClosedDoor();
  testDungeonAllRoomsAndStairsReachable();
  testDungeonEnsurePassableAfterObjectsClearsBlockingFurniture();
  testEngineDrinkManaPotion();
  testEngineLongDistanceHitAggrosAndPathsEnemy();
  testDungeonRegenerateResetsUpStairsPosition();
  testEngineIntelligentRangedMobPathsUntilLosAndKeepsOutOfSwordReach();
  testEngineSlashRespectsWeaponCleaveTargetsAndPrioritizesClosest();
  testEngineCalmBehaviorStillAndPatrolling();
  testLevelSpecMandatoryCustomRooms();
  testQuestDoorsAndNormalDoors();
  testCustomRoomUnlocksQuestDoorWhenMobCountDropsBelowThreshold();
  testAllFloorsGenerateWithoutThrowing();
  testDungeonMapGenerationStatistics();
}
