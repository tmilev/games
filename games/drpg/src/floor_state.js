/**
 * DRPG — FloorState (pure per-floor state)
 */
import { DungeonMap, MAP_COLS, MAP_ROWS, MAX_FLOOR_NUMBER } from './map.js';
import { TILE_SIZE } from './room.js';
import { TileObject } from './tile_object.js';
import { Enemy, createEnemy } from './entities.js';
import { LootItem } from './loot_item.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';

export class ExplodingWall {
  /**
   * @param {number} row
   * @param {number} col
   * @param {number=} timer
   * @param {number=} maxTimer
   */
  constructor(row, col, timer = 0, maxTimer = timer) {
    /** @type {number} */
    this.row = row;
    /** @type {number} */
    this.col = col;
    /** @type {number} */
    this.timer = timer;
    /** @type {number} */
    this.maxTimer = maxTimer;
  }

  /**
   * Returns `[row, col]` grid coordinates for network sync.
   * @return {!Array<number>}
   */
  toCoords() {
    return [this.row, this.col];
  }

  /**
   * Returns normalized fuse progress in `[0, 1]`.
   * @return {number}
   */
  getProgress() {
    if (this.maxTimer <= 0) {
      return 0.4;
    }
    return Math.max(0, Math.min(1, 1 - this.timer / this.maxTimer));
  }

  /**
   * @return {!Object}
   */
  serialize() {
    return { r: this.row, c: this.col, t: this.timer, m: this.maxTimer };
  }

  /**
   * @param {!Object} data
   * @return {!ExplodingWall}
   */
  static deserialize(data) {
    return new ExplodingWall(data['r'], data['c'], data['t'] || 0, data['m'] || 0);
  }
}

export class FloorState {
  /**
   * @param {!DungeonMap} map
   * @param {!Array<!Enemy>=} enemies
   * @param {!Array<!Object>=} corpses
   * @param {!Array<!LootItem>=} loot
   */
  constructor(map, enemies = [], corpses = [], loot = []) {
    /** @type {!DungeonMap} */
    this.map = map;
    this.enemies = enemies;
    this.corpses = corpses;
    this.loot = loot;
    this.projectiles = [];
    this.novaEffects = [];
    /** @type {!Array<!Object>} */
    this.pendingFloatingTexts = [];
    /** @type {!Array<!Object>} */
    this.pendingNovaEffects = [];
    /** @type {!Array<!ExplodingWall>} */
    this.explodingWalls = [];
  }

  /**
   * Returns `[row, col]` pairs of walls currently marked for explosion (no timer data).
   * @return {!Array<!Array<number>>}
   */
  getMarkedExplodingWallCoords() {
    return this.explodingWalls.map((w) => w.toCoords());
  }

  /**
   * Replaces marked exploding wall coordinates on a guest from network `[row, col]` pairs.
   * @param {!Array<!Array<number>>} coords
   */
  setMarkedExplodingWallCoords(coords) {
    this.explodingWalls = coords.map((pair) => new ExplodingWall(pair[0], pair[1]));
  }

  /**
   * @param {function(!Array<!Array<!Object>>): !Array} encodeTiles
   * @return {!Object}
   */
  serialize(encodeTiles) {
    const serializedMap = {
      seed: this.map.seed,
      mapSeed: this.map.pseudoRandomGenerator.serialize(),
      tiles: encodeTiles(this.map.tiles),
      rooms: this.map.rooms,
      stairsPosition: this.map.stairsPosition,
      upStairsPosition: this.map.upStairsPosition || null,
      houses: this.map.houses || [],
      torches: this.map.torches.map((t) => ({ x: t.x, y: t.y, angle: t['angle'] })),
      objects: this.map.objects.map((o) => {
        const copy = Object.assign({}, o);
        if (!copy['locked']) {
          delete copy['locked'];
        }
        if (!copy['questDoor']) {
          delete copy['questDoor'];
        }
        if (!copy['loreId']) {
          delete copy['loreId'];
        }
        if (!copy['questRoomId']) {
          delete copy['questRoomId'];
        }
        return copy;
      })
    };
    if (this.map.npcs && this.map.npcs.length > 0) {
      serializedMap.npcs = this.map.npcs;
    }
    const serializedFloor = {
      map: serializedMap,
      enemies: this.enemies.map((e) => e.serialize()),
      corpses: this.corpses,
      loot: this.loot.map((l) => l.serialize())
    };
    if (this.explodingWalls.length > 0) {
      serializedFloor.explodingWalls = this.explodingWalls.map((w) => w.serialize());
    }
    return serializedFloor;
  }

  /**
   * @param {number} floor
   * @param {*} fd
   * @param {function(!Array): !Array<!Array<!Object>>} decodeTiles
   * @return {!FloorState}
   */
  static deserialize(floor, fd, decodeTiles) {
    const mapData = fd['map'];
    const mapSeed = mapData['mapSeed'];
    const initialMapSeed = mapSeed ? mapSeed['state'] : mapData['seed'];
    const initialMapIncrement = mapSeed ? mapSeed['increment'] : 0x6D2B79F5;
    const map = new DungeonMap(MAP_COLS, MAP_ROWS, initialMapSeed, initialMapIncrement);
    map.isTown = (floor === 0);
    if (mapSeed) {
      map.pseudoRandomGenerator = PseudoRandomGenerator.deserialize(mapSeed);
    }
    map.tiles = decodeTiles(mapData['tiles']);
    map.rooms = mapData['rooms'];
    map.stairsPosition = (floor >= MAX_FLOOR_NUMBER) ? null : (mapData['stairsPosition'] || mapData['stairsPos'] || null);
    map.upStairsPosition = mapData['upStairsPosition'] || null;
    map.houses = mapData['houses'] || [];
    map.npcs = mapData['npcs'] || [];
    if (floor === 0 && map.npcs.length === 0) {
      map.populateTownNpcs();
    }
    if (floor === 0) {
      for (let i = 0; i < map.npcs.length; i++) {
        const npc = map.npcs[i];
        const nr = Math.floor(npc['y'] / TILE_SIZE);
        const nc = Math.floor(npc['x'] / TILE_SIZE);
        if (map.tiles[nr] && map.tiles[nr][nc]) {
          map.tiles[nr][nc].impassable = true;
        }
      }
    }
    if (mapData['torches']) {
      map.torches = mapData['torches'].map((t) => ({
        x: t['x'],
        y: t['y'],
        angle: typeof t['angle'] === 'number' ? t['angle'] : 0
      }));
    }
    const enemies = (fd['enemies'] || []).map((ed) => {
      const e = createEnemy(ed['x'], ed['y'], ed['kind'], floor);
      if (ed['id'] !== undefined) {
        e.id = ed['id'];
        if (typeof ed['id'] === 'number' && ed['id'] >= Enemy.nextId) {
          Enemy.nextId = ed['id'] + 1;
        }
      }
      e.hp = ed['hp'];
      e.maxHp = ed['maxHp'];
      if (ed['behavior'] && typeof ed['behavior'] === 'object') {
        const b = ed['behavior'];
        if (typeof b['type'] === 'string') {
          e.behavior.type = b['type'];
        }
        if (b['canOpenDoors'] !== undefined) {
          e.behavior.canOpenDoors = Boolean(b['canOpenDoors']);
        }
        if (typeof b['spawnX'] === 'number') {
          e.behavior.spawnX = b['spawnX'];
        }
        if (typeof b['spawnY'] === 'number') {
          e.behavior.spawnY = b['spawnY'];
        }
        if (typeof b['patrolRadius'] === 'number') {
          e.behavior.patrolRadius = b['patrolRadius'];
        }
      }
      return e;
    });
    const corpses = fd['corpses'] || [];
    const loot = (fd['loot'] || []).map((ld) => LootItem.deserialize(ld));
    FloorState.loadMapObjects(map, mapData['objects']);
    map.markIndestructibleTiles();
    map.attachTorchesToWalls();
    const state = new FloorState(map, enemies, corpses, loot);
    if (Array.isArray(fd['explodingWalls'])) {
      state.explodingWalls = fd['explodingWalls'].map((w) => ExplodingWall.deserialize(w));
    }
    return state;
  }

  /**
   * @param {!DungeonMap} map
   * @param {?Array<*>} serializedObjects
   */
  static loadMapObjects(map, serializedObjects) {
    map.objects = [];
    if (!serializedObjects) {
      return;
    }
    for (let i = 0; i < serializedObjects.length; i++) {
      const o = serializedObjects[i];
      const obj = new TileObject(o['kind'], o['x'], o['y'], o['tileIndices'], o['angle']);
      if (obj.kind === 'door') {
        obj.isOpen = Boolean(o['isOpen']);
        obj.solid = !obj.isOpen;
        obj.blocksLight = !obj.isOpen;
        if (o['locked'] !== undefined) {
          obj.locked = Boolean(o['locked']);
        }
        if (o['questDoor'] !== undefined) {
          obj.questDoor = Boolean(o['questDoor']);
        }
      }
      if (o['loreId']) {
        obj.loreId = String(o['loreId']);
      }
      if (o['questRoomId']) {
        obj.questRoomId = String(o['questRoomId']);
      }
      if (obj.kind === 'lever') {
        obj.isOpen = Boolean(o['isOpen']);
      }
      map.placeTileObject(obj);
    }
  }
}
