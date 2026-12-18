/**
 * DRPG — Pure Game State (decoupled from rendering and DOM)
 */
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { DungeonMap, Tile, MAP_COLS, MAP_ROWS } from './map.js';
import { TILE_SIZE } from './room.js';
import { Player, createEnemy } from './entities.js';
import { LootItem } from './loot_item.js';
import { FloorState } from './floor_state.js';

export { FloorState };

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

export class GameState {
  constructor() {
    /** @type {boolean} */
    this.isGameOver = false;
    /** @type {!Map<string, !Player>} */
    this.players = new Map();
    /** @type {!Map<string, !Player>} */
    this.disconnectedPlayers = new Map();
    /** @type {string} */
    this.localPlayerId = 'local';
    /** @type {!Array<!Object>} */
    this.projectiles = [];
    /** @type {!PseudoRandomGenerator} */
    this.lootRng = new PseudoRandomGenerator();
    /** @type {!Map<number, !FloorState>} */
    this.floorStates = new Map();
  }

  /**
   * @param {number} floor
   * @returns {!FloorState}
   */
  getFloorState(floor) {
    const floorState = this.floorStates.get(floor);
    if (!floorState) {
      throw new Error(`Floor state not found: ${floor}`);
    }
    return floorState;
  }

  /**
   * @param {number} floor
   * @returns {!FloorState}
   */
  getOrCreateFloorState(floor) {
    let fs = this.floorStates.get(floor);
    if (!fs) {
      fs = new FloorState();
      this.floorStates.set(floor, fs);
    }
    return fs;
  }

  clear() {
    this.players.clear();
    this.disconnectedPlayers.clear();
    this.floorStates.clear();
    this.isGameOver = false;
  }

  getPlayer() {
    const player = this.players.get(this.localPlayerId);
    if (!player) {
      throw new Error(`Local player not found: ${this.localPlayerId}`);
    }
    return player;
  }

  clearTransient() {
    this.projectiles = [];
  }

  saveCurrentFloorState() { }

  /**
   * @param {number} floor
   * @param {!Player} player
   * @return {boolean}
   */
  restoreFloorState(floor, player) {
    const saved = this.floorStates.get(floor);
    if (!saved || !saved.map) {
      return false;
    }
    if (player && saved.map.rooms && saved.map.rooms.length > 0) {
      const startRoom = saved.map.rooms[0];
      player.x = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
      player.y = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
      player.moveTarget = null;
    }
    this.projectiles = [];
    return true;
  }

  /**
   * @param {!Player} player
   * @param {boolean} inventoryOpen
   * @return {!Object}
   */
  serializeSaveState(player, inventoryOpen) {
    let floor = player.floor;
    if (floor === undefined || floor === null) {
      floor = 0;
    }
    const fs = this.getOrCreateFloorState(floor);
    return {
      floor,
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
        seed: fs.map.seed,
        mapSeed: fs.map.pseudoRandomGenerator.serialize(),
        tiles: encodeTiles(fs.map.tiles),
        rooms: fs.map.rooms,
        stairsPosition: fs.map.stairsPosition,
        upStairsPosition: fs.map.upStairsPosition || null,
        houses: fs.map.houses || [],
        torches: fs.map.torches.map((t) => ({ x: t.x, y: t.y })),
        objects: fs.map.objects
      },
      lootSeed: this.lootRng.serialize(),
      enemies: fs.enemies.map((e) => ({
        x: e.x, y: e.y, kind: e.kind, hp: e.hp, maxHp: e.maxHp,
        damage: e.damage, speed: e.speed, xpValue: e.xpValue
      })),
      corpses: fs.corpses,
      loot: fs.loot.map((l) => ({
        x: l.x, y: l.y, kind: l.kind, amount: l.amount,
        equipment: l.equipment || null
      }))
    };
  }

  /**
   * @param {!Object} state
   * @param {string} localPlayerId
   * @param {function(!Object): !LootItem} jsonToLootItem
   */
  loadSaveState(state, localPlayerId, jsonToLootItem) {
    let floor = state.floor;
    if (floor === undefined || floor === null) {
      floor = 1;
    }
    const initialMapSeed = state.map.mapSeed ? state.map.mapSeed.state : state.map.seed;
    const map = new DungeonMap(MAP_COLS, MAP_ROWS, initialMapSeed);
    map.isTown = (floor === 0);
    if (state.map.mapSeed) {
      map.pseudoRandomGenerator = PseudoRandomGenerator.deserialize(state.map.mapSeed);
    }
    this.lootRng = PseudoRandomGenerator.deserialize(state.lootSeed);
    map.tiles = decodeTiles(state.map.tiles);
    map.rooms = state.map.rooms;
    map.stairsPosition = state.map.stairsPosition || state.map.stairsPos || { x: 0, y: 0 };
    map.upStairsPosition = state.map.upStairsPosition || null;
    map.houses = state.map.houses || [];
    if (state.map.torches) {
      map.torches = state.map.torches.map((t) => ({ x: t.x, y: t.y }));
    }

    this.players.clear();
    this.disconnectedPlayers.clear();
    this.floorStates.clear();
    const player = new Player(state.player.x, state.player.y, localPlayerId);
    Object.assign(player, state.player);
    player.floor = floor;
    player.id = localPlayerId;
    this.players.set(localPlayerId, player);

    const enemies = (state.enemies || []).map((ed) => {
      const e = createEnemy(ed.x, ed.y, ed.kind, floor);
      e.hp = ed.hp;
      e.maxHp = ed.maxHp;
      return e;
    });
    const corpses = state.corpses || [];
    const loot = (state.loot || []).map((ld) => jsonToLootItem(ld));
    this.floorStates.set(floor, new FloorState(map, enemies, corpses, loot));
    this.projectiles = [];
  }
}
