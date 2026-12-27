/**
 * DRPG — Pure Game State (decoupled from rendering and DOM)
 */
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { Tile } from './map.js';
import { TILE_SIZE } from './room.js';
import { Player } from './entities.js';
import { FloorState } from './floor_state.js';
import { FloorSprite, WallDecor } from './data/render_constants.js';
import { createTutorialState, TutorialState } from './tutorial_dungeon.js';

export { FloorState };

/**
 * @param {{ type: number, explored: boolean, lowered: (boolean|undefined), lowerable: (boolean|undefined), impassable: (boolean|undefined), fs: (number|undefined), wd: (number|undefined), indestructible: (boolean|undefined) }} a
 * @param {{ type: number, explored: boolean, lowered: (boolean|undefined), lowerable: (boolean|undefined), impassable: (boolean|undefined), fs: (number|undefined), wd: (number|undefined), indestructible: (boolean|undefined) }} b
 * @return {boolean}
 */
function encodedTilesEqual(a, b) {
  return a.type === b.type &&
    a.explored === b.explored &&
    a.lowered === b.lowered &&
    a.lowerable === b.lowerable &&
    a.impassable === b.impassable &&
    a.fs === b.fs &&
    a.wd === b.wd &&
    a.indestructible === b.indestructible;
}

/**
 * @param {!Array<!Tile>} row
 * @return {!Array<!Object>}
 */
function encodeTileRow(row) {
  const normalized = row.map((tile) => tile.encode());
  const encoded = [];
  let index = 0;
  while (index < normalized.length) {
    const current = normalized[index];
    let run = 1;
    while (index + run < normalized.length) {
      const next = normalized[index + run];
      if (!encodedTilesEqual(current, next)) {
        break;
      }
      run++;
    }
    if (run > 1) {
      const runEntry = { type: current.type, explored: current.explored, repeat: run - 1 };
      if (current.lowered) {
        runEntry.lowered = true;
      }
      if (current.lowerable) {
        runEntry.lowerable = true;
      }
      if (current.impassable) {
        runEntry.impassable = true;
      }
      if (typeof current.fs === 'number' && current.fs !== FloorSprite.NONE) {
        runEntry.fs = current.fs;
      }
      if (typeof current.wd === 'number' && current.wd !== WallDecor.NONE) {
        runEntry.wd = current.wd;
      }
      if (current.indestructible) {
        runEntry.indestructible = true;
      }
      encoded.push(runEntry);
    } else {
      encoded.push(current);
    }
    index += run;
  }
  return encoded;
}

/**
 * @param {!Array<!Object>} row
 * @return {!Array<!Tile>}
 */
function decodeTileRow(row) {
  const decoded = [];
  for (let i = 0; i < row.length; i++) {
    const entry = row[i];
    const count = 1 + (entry['repeat'] || 0);
    const lowered = Boolean(entry['lowered']);
    const lowerable = Boolean(entry['lowerable']);
    const impassable = Boolean(entry['impassable']);
    const floorSprite = typeof entry['fs'] === 'number' ? entry['fs'] : FloorSprite.NONE;
    const wallDecor = typeof entry['wd'] === 'number' ? entry['wd'] : WallDecor.NONE;
    const indestructible = Boolean(entry['indestructible']);
    for (let k = 0; k < count; k++) {
      const tile = new Tile(entry['type'], Boolean(entry['explored']));
      tile.lowered = lowered;
      tile.lowerable = lowerable;
      tile.impassable = impassable;
      tile.floorSprite = floorSprite;
      tile.wallDecor = wallDecor;
      tile.indestructible = indestructible;
      decoded.push(tile);
    }
  }
  return decoded;
}

/**
 * @param {!Array<!Array<!Tile>>} tiles
 * @return {!Array}
 */
export function encodeTiles(tiles) {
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

/**
 * @param {!Array} encodedTiles
 * @return {!Array<!Array<!Tile>>}
 */
export function decodeTiles(encodedTiles) {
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
    /** @type {!Map<string, !Player>} */
    this.players = new Map();
    /** @type {!Map<string, !Player>} */
    this.disconnectedPlayers = new Map();
    /** @type {string} */
    this.localPlayerId = 'local';
    /** @type {!Array<!Object>} */
    this.projectiles = [];
    /** @type {!PseudoRandomGenerator} */
    this.randomGenerator = new PseudoRandomGenerator(null, null);
    /** @type {!Map<number, !FloorState>} */
    this.floorStates = new Map();
    /** @type {!TutorialState} */
    this.tutorial = createTutorialState();
    /** @type {!Array<!Object>} */
    this.townPortals = [];
    /** @type {!Array<string>} */
    this.unlockedQuests = [];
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

  clear() {
    this.players.clear();
    this.disconnectedPlayers.clear();
    this.floorStates.clear();
    this.tutorial = createTutorialState();
    this.townPortals = [];
    this.unlockedQuests = [];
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
   * Unlocks `questId` on the shared world/party state if not already unlocked.
   * @param {string} questId
   */
  unlockQuest(questId) {
    if (questId && !this.unlockedQuests.includes(questId)) {
      this.unlockedQuests.push(questId);
    }
  }

  /**
   * Returns a flat list of all inventory items carried by active players in the party.
   * @return {!Array<!Object>}
   */
  getPartyItems() {
    const items = [];
    for (const p of this.players.values()) {
      if (p.inventoryData && Array.isArray(p.inventoryData.items)) {
        items.push(...p.inventoryData.items);
      }
    }
    return items;
  }

  /**
   * @return {!Object}
   */
  serializeSaveStateForNetwork() {
    const players = [];
    for (const p of this.players.values()) {
      players.push(p.serialize());
    }
    const floors = {};
    for (const entry of this.floorStates.entries()) {
      const floorIndex = /** @type {number} */ (entry[0]);
      const floor = /** @type {!FloorState} */ (entry[1]);
      floors[floorIndex] = floor.serialize(encodeTiles);
    }
    const result = {
      players,
      lootSeed: this.randomGenerator.serialize(),
      floors
    };
    if (this.townPortals.length > 0) {
      result['townPortals'] = this.townPortals;
    }
    if (this.unlockedQuests.length > 0) {
      result['unlockedQuests'] = this.unlockedQuests.slice();
    }
    return result;
  }

  /**
   * @param {boolean} inventoryOpen
   * @return {!Object}
   */
  serializeSaveStateLocally(inventoryOpen) {
    if (typeof inventoryOpen !== 'boolean') {
      throw new Error('serializeSaveStateLocally: inventoryOpen (boolean) is required');
    }
    // When loading local saves, 
    // all players other than the local one will be
    // disconnected, so we store them in 
    // disconnectedPlayers to preserve their
    // characters without spawning them as
    // active until those guests rejoin.
    const playersForSavefile = [];
    const disconnectedPlayersForSavefile = [];
    for (const p of this.players.values()) {
      if (p.id === this.localPlayerId) {
        playersForSavefile.push(p.serialize());
      } else {
        disconnectedPlayersForSavefile.push(p.serialize());
      }
    }
    for (const p of this.disconnectedPlayers.values()) {
      disconnectedPlayersForSavefile.push(p.serialize());
    }
    const netState = this.serializeSaveStateForNetwork();
    const result = {
      inventoryOpen,
      localPlayerId: this.localPlayerId,
      players: playersForSavefile,
      disconnectedPlayers: disconnectedPlayersForSavefile,
      lootSeed: netState['lootSeed'],
      floors: netState['floors']
    };
    if (netState['townPortals']) {
      result['townPortals'] = netState['townPortals'];
    }
    if (netState['unlockedQuests']) {
      result['unlockedQuests'] = netState['unlockedQuests'];
    }
    return result;
  }

  /**
   * @param {!Array<!Object>} entries
   * @param {!Map<string, !Player>} targetMap
   */
  loadPlayersIntoMap(entries, targetMap) {
    for (const pd of entries) {
      const p = Player.deserialize(pd);
      targetMap.set(p.id, p);
    }
  }

  /**
   * @param {!Object} state
   * @param {string} localPlayerId
   */
  loadSaveState(state, localPlayerId) {
    this.randomGenerator = PseudoRandomGenerator.deserialize(state['lootSeed']);
    this.players.clear();
    this.disconnectedPlayers.clear();
    this.floorStates.clear();
    this.tutorial = createTutorialState();
    this.projectiles = [];
    this.townPortals = Array.isArray(state['townPortals']) ? state['townPortals'].slice() : [];
    this.unlockedQuests = Array.isArray(state['unlockedQuests']) ? state['unlockedQuests'].slice() : [];
    this.localPlayerId = state['localPlayerId'] || localPlayerId;

    this.loadPlayersIntoMap(state['players'] || [], this.players);
    this.loadPlayersIntoMap(state['disconnectedPlayers'] || [], this.disconnectedPlayers);

    for (const [floorKey, fd] of Object.entries(state['floors'] || {})) {
      const floor = Number(floorKey);
      this.floorStates.set(floor, FloorState.deserialize(floor, fd, decodeTiles));
    }
  }
}
