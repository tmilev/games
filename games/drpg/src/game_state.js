/**
 * DRPG — Pure Game State (decoupled from rendering and DOM)
 */
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { DungeonMap, Tile, MAP_COLS, MAP_ROWS } from './map.js';
import { TILE_SIZE } from './room.js';
import { Player, createEnemy } from './entities.js';
import { LootItem } from './loot_item.js';

function encodeTileRow(row) {
  const normalized = row.map((tile) => ({ type: tile.type, explored: tile.explored }));
  const encoded = [];
  let index = 0;
  while (index < normalized.length) {
    const current = normalized[index];
    let run = 1;
    while (index + run < normalized.length) {
      const next = normalized[index + run];
      if (current.type !== next.type || current.explored !== next.explored) {
        break;
      }
      run++;
    }
    if (run > 1) {
      encoded.push({ type: current.type, explored: current.explored, repeat: run - 1 });
    } else {
      encoded.push(current);
    }
    index += run;
  }
  return encoded;
}

function decodeTileRow(row) {
  const decoded = [];
  for (let i = 0; i < row.length; i++) {
    const entry = row[i];
    const count = 1 + (entry.repeat || 0);
    for (let k = 0; k < count; k++) {
      decoded.push(new Tile(entry.type, Boolean(entry.explored)));
    }
  }
  return decoded;
}

function encodeTiles(tiles) {
  const encodedRows = tiles.map((row) => encodeTileRow(row));
  const result = [];
  let index = 0;
  while (index < encodedRows.length) {
    const current = encodedRows[index];
    const currentKey = JSON.stringify(current);
    let run = 1;
    while (index + run < encodedRows.length && JSON.stringify(encodedRows[index + run]) === currentKey) {
      run++;
    }
    if (run > 1) {
      result.push({ row: current, repeat: run - 1 });
    } else {
      result.push(current);
    }
    index += run;
  }
  return result;
}

function decodeTiles(encodedTiles) {
  const tiles = [];
  for (let i = 0; i < encodedTiles.length; i++) {
    const entry = encodedTiles[i];
    if (Array.isArray(entry)) {
      tiles.push(decodeTileRow(entry));
    } else {
      const count = 1 + (entry.repeat || 0);
      for (let k = 0; k < count; k++) {
        tiles.push(decodeTileRow(entry.row));
      }
    }
  }
  return tiles;
}

export class FloorState {
  constructor(map = null, enemies = [], corpses = [], loot = []) {
    this.map = map;
    this.enemies = enemies;
    this.corpses = corpses;
    this.loot = loot;
    this.floatingTexts = [];
    this.novaEffects = [];
  }
}

export class GameState {
  constructor() {
    /** @type {number} */
    this.floor = 0;
    /** @type {boolean} */
    this.isGameOver = false;
    /** @type {DungeonMap | null} */
    this.map = null;
    /** @type {Map<string, Player>} */
    this.players = new Map();
    /** @type {string} */
    this.localPlayerId = 'local';
    /** @type {Array<import('./entities.js').Enemy>} */
    this.enemies = [];
    /** @type {Array<{ x: number, y: number, kind: string, facingAngle: number }>} */
    this.corpses = [];
    /** @type {Array<LootItem>} */
    this.loot = [];
    /** @type {Array<Object>} */
    this.projectiles = [];
    /** @type {PseudoRandomGenerator} */
    this.lootRng = new PseudoRandomGenerator();
    /** @type {Map<number, { map: DungeonMap, enemies: Array<import('./entities.js').Enemy>, corpses: Array<{ x: number, y: number, kind: string, facingAngle: number }>, loot: Array<LootItem> }>} */
    this.floorStates = new Map();
  }

  get player() {
    return this.players.get(this.localPlayerId) || null;
  }

  clearTransient() {
    this.projectiles = [];
  }

  saveCurrentFloorState() {
    if (!this.map) {
      return;
    }
    this.floorStates.set(this.floor, new FloorState(
      this.map,
      this.enemies,
      this.corpses,
      this.loot
    ));
  }

  /**
   * @param {number} floor
   * @param {Player} player
   * @return {boolean}
   */
  restoreFloorState(floor, player) {
    const saved = this.floorStates.get(floor);
    if (!saved) {
      return false;
    }
    this.map = saved.map;
    this.enemies = saved.enemies;
    this.corpses = saved.corpses || [];
    this.loot = saved.loot;
    const startRoom = this.map.rooms[0];
    player.x = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
    player.y = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    player.moveTarget = null;
    this.projectiles = [];
    return true;
  }

  /**
   * @param {Player} player
   * @param {boolean} inventoryOpen
   * @return {Object}
   */
  serializeSaveState(player, inventoryOpen) {
    return {
      floor: this.floor,
      inventoryOpen,
      player: {
        x: player.x,
        y: player.y,
        hp: player.hp,
        maxHp: player.maxHp,
        mp: player.mp,
        maxMp: player.maxMp,
        level: player.level,
        xp: player.xp,
        xpToNext: player.xpToNext,
        gold: player.gold,
        kills: player.kills,
        potions: player.potions,
        knownSpells: player.knownSpells,
        activeSpell: player.activeSpell,
        inventory: player.inventory,
        equipped: player.equipped
      },
      map: {
        seed: this.map.seed,
        mapSeed: this.map.pseudoRandomGenerator.serialize(),
        tiles: encodeTiles(this.map.tiles),
        rooms: this.map.rooms,
        stairsPosition: this.map.stairsPosition,
        upStairsPosition: this.map.upStairsPosition || null,
        houses: this.map.houses || [],
        torches: this.map.torches.map((t) => ({ x: t.x, y: t.y })),
        objects: this.map.objects
      },
      lootSeed: this.lootRng.serialize(),
      enemies: this.enemies.map((e) => ({
        x: e.x, y: e.y, kind: e.kind, hp: e.hp, maxHp: e.maxHp,
        damage: e.damage, speed: e.speed, xpValue: e.xpValue
      })),
      corpses: this.corpses,
      loot: this.loot.map((l) => ({
        x: l.x, y: l.y, kind: l.kind, amount: l.amount,
        equipment: l.equipment || null
      }))
    };
  }

  /**
   * @param {Object} state
   * @param {string} localPlayerId
   * @param {function(Object): LootItem} jsonToLootItem
   */
  loadSaveState(state, localPlayerId, jsonToLootItem) {
    const initialMapSeed = state.map.mapSeed ? state.map.mapSeed.state : state.map.seed;
    this.map = new DungeonMap(MAP_COLS, MAP_ROWS, initialMapSeed);
    this.map.isTown = (this.floor === 0);
    if (state.map.mapSeed) {
      this.map.pseudoRandomGenerator = PseudoRandomGenerator.deserialize(state.map.mapSeed);
    }
    this.lootRng = PseudoRandomGenerator.deserialize(state.lootSeed);
    this.map.tiles = decodeTiles(state.map.tiles);
    this.map.rooms = state.map.rooms;
    this.map.stairsPosition = state.map.stairsPosition || state.map.stairsPos || { x: 0, y: 0 };
    this.map.upStairsPosition = state.map.upStairsPosition || null;
    this.map.houses = state.map.houses || [];
    if (state.map.torches) {
      this.map.torches = state.map.torches.map((t) => ({ x: t.x, y: t.y }));
    }

    this.players.clear();
    this.floorStates.clear();
    const player = new Player(state.player.x, state.player.y);
    Object.assign(player, state.player);
    this.players.set(localPlayerId, player);

    this.enemies = (state.enemies || []).map((ed) => {
      const e = createEnemy(ed.x, ed.y, ed.kind, this.floor);
      e.hp = ed.hp;
      e.maxHp = ed.maxHp;
      return e;
    });
    this.corpses = state.corpses || [];
    this.loot = (state.loot || []).map((ld) => jsonToLootItem(ld));
    this.projectiles = [];
  }
}
