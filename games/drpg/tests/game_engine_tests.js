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
import { SPELL_FIREBALL, SPELL_TOWN_PORTAL } from '../src/data/spells.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { WEAPONS } from '../src/data/weapons.js';
import { ARMOR } from '../src/data/armor.js';
import { RINGS } from '../src/data/rings.js';
import { AMULETS } from '../src/data/amulets.js';
import { getEffectiveStats } from '../src/combat.js';
import { isInFloorRange } from '../src/equipment.js';
import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';
import { rollEnemyLoot } from '../src/loot_item.js';
import { NOOP_MULTIPLAYER_DIFFERENCE_UPDATER } from '../src/multiplayer_interfaces.js';

function createWalkableMap(cols = 10, rows = 10) {
  const map = new DungeonMap(cols, rows, 1, 0x6D2B79F5);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      map.tiles[r][c] = new Tile(0, false);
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

class FloorExpectation {
  /**
   * @param {{
   *   floor: number,
   *   heroLevel: (?Array<number>|undefined),
   *   floorXp: (?Array<number>|undefined),
   *   cumulativeXp: (?Array<number>|undefined),
   *   unequippedHitsToKillHero: (?Array<number>|undefined),
   *   unequippedHitsToKillMob: (?Array<number>|undefined),
   *   equippedHitsToKillHero: (?Array<number>|undefined),
   *   equippedHitsToKillMob: (?Array<number>|undefined)
   * }} spec
   */
  constructor(spec) {
    this.floor = spec.floor;
    this.heroLevel = spec.heroLevel || null;
    this.floorXp = spec.floorXp || null;
    this.cumulativeXp = spec.cumulativeXp || null;
    this.unequippedHitsToKillHero = spec.unequippedHitsToKillHero || null;
    this.unequippedHitsToKillMob = spec.unequippedHitsToKillMob || null;
    this.equippedHitsToKillHero = spec.equippedHitsToKillHero || null;
    this.equippedHitsToKillMob = spec.equippedHitsToKillMob || null;
  }

  /**
   * @param {string} name
   * @param {number} value
   * @param {?Array<number>} range
   */
  checkRange(name, value, range) {
    if (!range) {
      return
    }
    assert(
      value >= range[0] && value <= range[1],
      `floor ${this.floor} ${name}: expected [${range[0]}, ${range[1]}], got ${value}`
    );

  }

  /**
   * @param {!FloorProgressionRecord} record
   */
  verify(record) {
    this.checkRange('heroLevel', record.heroLevel, this.heroLevel);
    this.checkRange('floorXp', record.floorXp, this.floorXp);
    this.checkRange('cumulativeXp', record.cumulativeXp, this.cumulativeXp);
    this.checkRange('unequippedHitsToKillHero', record.unequippedHitsToKillHero, this.unequippedHitsToKillHero);
    this.checkRange('unequippedHitsToKillMob', record.unequippedHitsToKillMob, this.unequippedHitsToKillMob);
    this.checkRange('equippedHitsToKillHero', record.equippedHitsToKillHero, this.equippedHitsToKillHero);
    this.checkRange('equippedHitsToKillMob', record.equippedHitsToKillMob, this.equippedHitsToKillMob);
  }
}

class FloorProgressionRecord {
  /**
   * @param {{
   *   floor: number,
   *   enteringLevel: number,
   *   floorXp: number,
   *   cumulativeXp: number,
   *   floorGold: number,
   *   cumulativeGold: number,
   *   heroLevel: number,
   *   heroMaxHp: number,
   *   heroBaseDamage: number,
   *   avgMobHp: number,
   *   avgMobDamage: number,
   *   unequippedHitsToKillHero: number,
   *   unequippedHitsToKillMob: number,
   *   equippedHitsToKillHero: number,
   *   equippedHitsToKillMob: number,
   *   bossKind: ?string,
   *   bossHp: number,
   *   bossDamage: number
   * }} data
   */
  constructor(data) {
    this.floor = data.floor;
    this.enteringLevel = data.enteringLevel;
    this.floorXp = data.floorXp;
    this.cumulativeXp = data.cumulativeXp;
    this.floorGold = data.floorGold;
    this.cumulativeGold = data.cumulativeGold;
    this.heroLevel = data.heroLevel;
    this.heroMaxHp = data.heroMaxHp;
    this.heroBaseDamage = data.heroBaseDamage;
    this.avgMobHp = data.avgMobHp;
    this.avgMobDamage = data.avgMobDamage;
    this.unequippedHitsToKillHero = data.unequippedHitsToKillHero;
    this.unequippedHitsToKillMob = data.unequippedHitsToKillMob;
    this.equippedHitsToKillHero = data.equippedHitsToKillHero;
    this.equippedHitsToKillMob = data.equippedHitsToKillMob;
    this.bossKind = data.bossKind;
    this.bossHp = data.bossHp;
    this.bossDamage = data.bossDamage;
  }
}

/**
 * Picks the base (lowest-tier) item whose floorRange starts at `targetFloor`,
 * falling back to the highest-tier item with `floorRange[0] <= targetFloor`.
 * @param {!Array<!Object>} list
 * @param {number} targetFloor
 * @return {?Object}
 */
function pickBaseItemForFloor(list, targetFloor) {
  const exact = list.find((item) => item.floorRange && item.floorRange[0] === targetFloor);
  if (exact) {
    return exact;
  }
  let best = null;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item.floorRange && item.floorRange[0] <= targetFloor) {
      best = item;
    }
  }
  return best;
}

/**
 * Builds a Player at `enteringLevel` equipped with starter gear on floor 1,
 * or the base gear of `floor - 1` on deeper floors.
 * @param {number} enteringLevel
 * @param {number} floor
 * @return {!Player}
 */
function buildEquippedHeroForFloor(enteringLevel, floor) {
  const equippedHero = new Player(0, 0, 'equipped_probe');
  equippedHero.applyLevelStats(enteringLevel);
  if (floor === 1) {
    equippedHero.inventoryData.equipped = { weapon: WEAPONS[0], armor: null, ring: null, amulet: null };
  } else {
    const gearFloor = floor - 1;
    equippedHero.inventoryData.equipped = {
      weapon: pickBaseItemForFloor(WEAPONS, gearFloor),
      armor: pickBaseItemForFloor(ARMOR, gearFloor),
      ring: pickBaseItemForFloor(RINGS, gearFloor),
      amulet: pickBaseItemForFloor(AMULETS, gearFloor)
    };
  }
  return equippedHero;
}

/**
 * Rolls loot for one enemy on `floor` and returns the total gold dropped.
 * @param {string} kind
 * @param {!PseudoRandomGenerator} lootRng
 * @param {number} floor
 * @return {number}
 */
function rollFloorGoldForEnemy(kind, lootRng, floor) {
  let gold = 0;
  const drops = rollEnemyLoot({ x: 0, y: 0, kind }, lootRng, floor);
  for (let d = 0; d < drops.length; d++) {
    if (drops[d].kind === 'gold') {
      gold += drops[d].amount;
    }
  }
  return gold;
}

function testHeroXpProgressionFloors1To13() {
  const rng = new PseudoRandomGenerator(12345, 0x6D2B79F5);
  const lootRng = new PseudoRandomGenerator(12345, 0x6D2B79F5);
  const mobsPerFloor = Math.round(29.4 * 4);
  const hero = new Player(0, 0, 'hero');
  const expectations = [
    { floor: 1, equippedHitsToKillHero: [10.5, 13.5], equippedHitsToKillMob: [8.0, 10.0] },
    { floor: 2, equippedHitsToKillHero: [10.5, 13.5], equippedHitsToKillMob: [7.0, 9.0] },
    { floor: 3, equippedHitsToKillHero: [10.5, 13.5], equippedHitsToKillMob: [6.5, 9.0] },
    { floor: 4, equippedHitsToKillHero: [10.5, 13.5], equippedHitsToKillMob: [7.0, 9.0] },
    { floor: 5, equippedHitsToKillHero: [10.5, 13.5], equippedHitsToKillMob: [7.5, 9.5] },
    { floor: 6, equippedHitsToKillHero: [10.5, 13.5], equippedHitsToKillMob: [8.0, 10.0] },
    { floor: 7, equippedHitsToKillHero: [10.0, 13.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 8, equippedHitsToKillHero: [10.0, 13.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 9, equippedHitsToKillHero: [10.0, 13.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 10, equippedHitsToKillHero: [10.0, 13.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 11, equippedHitsToKillHero: [10.0, 13.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 12, equippedHitsToKillHero: [10.0, 13.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 13, equippedHitsToKillHero: [6.0, 12.5], equippedHitsToKillMob: [9.0, 15.0] }
  ].map((spec) => new FloorExpectation(spec));
  let cumulativeXp = 0;
  let cumulativeGold = 0;
  /** @type {!Array<!FloorProgressionRecord>} */
  const records = [];
  for (let floor = 1; floor <= 13; floor++) {
    const enteringLevel = hero.level;
    const enteringMaxHp = hero.maxHp;
    const enteringBaseDamage = hero.damage;

    const equippedHero = buildEquippedHeroForFloor(enteringLevel, floor);
    const eqStats = getEffectiveStats(equippedHero);

    const pool = Object.values(ENEMY_TYPES).filter((c) => !c.isBoss && isInFloorRange(c.floorRange, floor));
    const bossConfig = Object.values(ENEMY_TYPES).find((c) => c.isBoss && isInFloorRange(c.floorRange, floor)) || null;
    let floorXp = 0;
    let floorGold = 0;
    let totalMobHp = 0;
    let totalMobDamage = 0;
    for (let i = 0; i < mobsPerFloor; i++) {
      const mob = pool[rng.int(0, pool.length - 1)];
      floorXp += mob.xpValue;
      totalMobHp += mob.baseHp;
      totalMobDamage += mob.baseDamage;
      hero.gainXp(mob.xpValue);
      floorGold += rollFloorGoldForEnemy(mob.kind, lootRng, floor);
    }
    if (bossConfig) {
      floorXp += bossConfig.xpValue;
      hero.gainXp(bossConfig.xpValue);
      floorGold += rollFloorGoldForEnemy(bossConfig.kind, lootRng, floor);
    }
    cumulativeXp += floorXp;
    cumulativeGold += floorGold;

    const avgMobHp = totalMobHp / mobsPerFloor;
    const avgMobDamage = totalMobDamage / mobsPerFloor;
    const unequippedHitsToKillHero = Math.round((enteringMaxHp / avgMobDamage) * 10) / 10;
    const unequippedHitsToKillMob = Math.round((avgMobHp / enteringBaseDamage) * 10) / 10;

    const eqMobDmgTaken = Math.max(1, avgMobDamage - eqStats.defense);
    const eqAvgHeroDmg = (eqStats.baseDamage + (eqStats.damageBonusMin + eqStats.damageBonusMax) / 2) *
      (1 + (eqStats.critChance || 0) * 0.75);
    const equippedHitsToKillHero = Math.round((eqStats.maxHp / eqMobDmgTaken) * 10) / 10;
    const equippedHitsToKillMob = Math.round((avgMobHp / eqAvgHeroDmg) * 10) / 10;

    const record = new FloorProgressionRecord({
      floor,
      enteringLevel,
      floorXp,
      cumulativeXp,
      floorGold,
      cumulativeGold,
      heroLevel: hero.level,
      heroMaxHp: hero.maxHp,
      heroBaseDamage: hero.damage,
      avgMobHp: Math.round(avgMobHp),
      avgMobDamage: Math.round(avgMobDamage * 10) / 10,
      unequippedHitsToKillHero,
      unequippedHitsToKillMob,
      equippedHitsToKillHero,
      equippedHitsToKillMob,
      bossKind: bossConfig ? bossConfig.kind : null,
      bossHp: bossConfig ? bossConfig.baseHp : 0,
      bossDamage: bossConfig ? bossConfig.baseDamage : 0
    });
    records.push(record);
    expectations[floor - 1].verify(record);
    assert(record.avgMobHp > 0 && record.avgMobDamage > 0, `floor ${floor} should have positive mob stats`);
  }
  console.log('FLOOR_PROGRESSION_RECORDS:', JSON.stringify(records));
}

function testResetDungeonRequiresAllPlayersInTownAndGold() {
  const state = new GameState();
  state.localPlayerId = 'host';
  const host = new Player(100, 100, 'host');
  host.gold = 1500;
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

  // Blocked while guest is still in the dungeon (floor 1).
  engine.handlePlayerAction(host, new PlayerAction({ type: 'resetDungeon' }));
  assert(host.gold === 1500, 'should not deduct gold when a player is not in town');
  assert(state.floorStates.has(1) && engine.floorEngines.has(1), 'should not wipe dungeon when a player is not in town');

  // Blocked when host lacks 1,000 gold even if all players are in town.
  guest.floor = 0;
  host.gold = 999;
  engine.handlePlayerAction(host, new PlayerAction({ type: 'resetDungeon' }));
  assert(host.gold === 999, 'should not deduct gold when player has < 1000 gold');
  assert(state.floorStates.has(1) && engine.floorEngines.has(1), 'should not wipe dungeon when player has < 1000 gold');

  // Succeeds when all players are in town and host has >= 1,000 gold.
  host.gold = 1500;
  engine.handlePlayerAction(host, new PlayerAction({ type: 'resetDungeon' }));
  assert(host.gold === 500, 'should deduct 1000 gold when resetting dungeon');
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
  assert(host.hp === host.maxHp && host.mp === host.maxMp, 'should restore full HP and MP in town');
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
  host.inventoryData.knownSpells.push(SPELL_TOWN_PORTAL);
  host.inventoryData.activeSpell = SPELL_TOWN_PORTAL;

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
  engine.update(0.05, { host: [new PlayerAction({ type: 'castSpell', targetX, targetY })] });
  assert(state.townPortals.length === 1, 'should open 1 town portal');
  assert(state.townPortals[0]['ownerId'] === 'host', 'portal should belong to host');
  assert(state.townPortals[0]['dungeonX'] === targetX && state.townPortals[0]['dungeonY'] === targetY,
    'portal should open at center of targeted open tile');
  assert(host.mp === 20, 'should deduct Town Portal mana cost');
  assert(host.floor === 1, 'caster should stay on dungeon floor until stepping into portal');

  // Guest steps onto dungeon -> town portal (stays open).
  guest.x = state.townPortals[0]['dungeonX'];
  guest.y = state.townPortals[0]['dungeonY'];
  guest.stairCooldown = 0;
  engine.update(0.05, {});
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

export function runGameEngineTests() {
  testGameEngineGuestStairTransitionWithoutPingPong();
  testGameEngineRespawnsDeadHeroInTownWithoutWipingMap();
  testGameEngineRespawnPlayerAction();
  testHeroXpProgressionFloors1To13();
  testResetDungeonRequiresAllPlayersInTownAndGold();
  testDropGoldClampsAndSpawnsLoot();
  testHealAtInnRestoresHpAndMpInTown();
  testTownPortalOpensForOwnerAndAllowsFreeRideForOthers();
}
