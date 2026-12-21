/**
 * DRPG — GameEngine Unit Tests
 */
import { assert } from './test_utilities.js';
import { GameEngine } from '../src/game_engine.js';
import { GameState, FloorState } from '../src/game_state.js';
import { PlayerAction } from '../src/player_action.js';
import { Player } from '../src/entities.js';
import { DungeonMap, Tile } from '../src/map.js';
import { TILE_SIZE } from '../src/room.js';
import { SPELL_FIREBALL } from '../src/data/spells.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { isInFloorRange } from '../src/equipment.js';
import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';
import { NOOP_MULTIPLAYER_DIFFERENCE_UPDATER } from '../src/multiplayer_interfaces.js';

function createWalkableMap(cols = 10, rows = 10) {
  const map = new DungeonMap(cols, rows, 1, 0x6D2B79F5);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      map.tiles[r][c] = new Tile(1, false);
    }
  }
  return map;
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
  hero.inventoryData.knownSpells.push(SPELL_FIREBALL);
  hero.inventoryData.activeSpell = SPELL_FIREBALL;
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
  assert(hero.inventoryData.knownSpells.length === 0 && hero.inventoryData.activeSpell === null, 'expected hero spells to be cleared');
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

function testHeroXpProgressionFloors1To13() {
  const rng = new PseudoRandomGenerator(12345, 0x6D2B79F5);
  const hero = new Player(0, 0, 'hero');
  const expectedLevels = [6, 9, 11, 13, 15, 17, 19, 21, 23, 25, 26, 27, 28];
  let cumulativeXp = 0;
  for (let floor = 1; floor <= 13; floor++) {
    const pool = Object.values(ENEMY_TYPES).filter((c) => !c.isBoss && isInFloorRange(c.floorRange, floor));
    const bossConfig = Object.values(ENEMY_TYPES).find((c) => c.isBoss && isInFloorRange(c.floorRange, floor));
    let floorXp = 0;
    for (let i = 0; i < 150; i++) {
      const mob = pool[rng.int(0, pool.length - 1)];
      floorXp += mob.xpValue;
      hero.gainXp(mob.xpValue);
    }
    if (bossConfig) {
      floorXp += bossConfig.xpValue;
      hero.gainXp(bossConfig.xpValue);
    }
    cumulativeXp += floorXp;
    assert(
      hero.level === expectedLevels[floor - 1],
      `floor ${floor} (${floorXp} XP, cumulative ${cumulativeXp} XP): expected level ${expectedLevels[floor - 1]}, got ${hero.level}`
    );
  }
}

export function runGameEngineTests() {
  testGameEngineGuestStairTransitionWithoutPingPong();
  testGameEngineRespawnsDeadHeroInTownWithoutWipingMap();
  testGameEngineRespawnPlayerAction();
  testHeroXpProgressionFloors1To13();
}
