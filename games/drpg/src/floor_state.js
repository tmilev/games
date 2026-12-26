/**
 * DRPG — FloorState (pure per-floor state)
 */
import { DungeonMap, MAP_COLS, MAP_ROWS, MAX_FLOOR_NUMBER, CustomRoomPlacement } from './map.js';
import { Room, TILE_SIZE } from './room.js';
import { ROOM_SPECS } from './data/room_specs.js';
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
   * Serializes a torch entry into a plain JSON-friendly object.
   * @param {{ x: number, y: number }} torch
   * @return {{ x: number, y: number, angle: * }}
   */
  static serializeTorch(torch) {
    return { x: torch.x, y: torch.y, angle: torch['angle'] };
  }

  /**
   * Serializes a map TileObject, deleting falsy optional flags 
   * for JSON compression
   * (TileObject initializes them back to false/null on load).
   * @param {!TileObject} tileObject
   * @return {!Object}
   */
  static serializeMapObject(tileObject) {
    const copy = Object.assign({}, tileObject);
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
  }

  /**
   * Serializes an array of objects that each implement `.serialize()`.
   * @param {!Array<{ serialize: function(): !Object }>} items
   * @return {!Array<!Object>}
   */
  static serializeList(items) {
    const result = [];
    for (let i = 0; i < items.length; i++) {
      result.push(items[i].serialize());
    }
    return result;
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
      torches: this.map.torches.map(FloorState.serializeTorch),
      objects: this.map.objects.concat(this.map.flatObjects).map(FloorState.serializeMapObject)
    };
    if (this.map.npcs && this.map.npcs.length > 0) {
      serializedMap.npcs = this.map.npcs;
    }
    if (this.map.customRoomPlacements && this.map.customRoomPlacements.length > 0) {
      serializedMap.customRoomPlacements = FloorState.serializeCustomRoomPlacements(this.map.customRoomPlacements);
    }
    const serializedFloor = {
      map: serializedMap,
      enemies: FloorState.serializeList(this.enemies),
      corpses: this.corpses,
      loot: FloorState.serializeList(this.loot)
    };
    if (this.explodingWalls.length > 0) {
      serializedFloor.explodingWalls = FloorState.serializeList(this.explodingWalls);
    }
    return serializedFloor;
  }

  /**
   * Deserializes a torch entry from saved JSON.
   * @param {!Object} t
   * @return {{ x: number, y: number, angle: number }}
   */
  static deserializeTorch(t) {
    return {
      x: t['x'],
      y: t['y'],
      angle: typeof t['angle'] === 'number' ? t['angle'] : 0
    };
  }

  /**
   * Deserializes a single enemy from saved JSON.
   * @param {*} ed
   * @param {number} floor
   * @return {!Enemy}
   */
  static deserializeEnemy(ed, floor) {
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
  }

  /**
   * Deserializes an array of items using the provided deserializer function.
   * @template T
   * @param {!Array<*>} items
   * @param {function(!Object): T} deserializer
   * @return {!Array<T>}
   */
  static deserializeList(items, deserializer) {
    const result = [];
    for (let i = 0; i < items.length; i++) {
      result.push(deserializer(/** @type {!Object} */(items[i])));
    }
    return result;
  }

  /**
   * For town (`floor === 0`), populates default town NPCs if missing and marks their tiles impassable.
   * @param {number} floor
   * @param {!DungeonMap} map
   */
  static restoreTownNpcs(floor, map) {
    if (floor !== 0) {
      return;
    }
    if (map.npcs.length === 0) {
      map.populateTownNpcs();
    }
    for (let i = 0; i < map.npcs.length; i++) {
      const npc = map.npcs[i];
      const nr = Math.floor(npc['y'] / TILE_SIZE);
      const nc = Math.floor(npc['x'] / TILE_SIZE);
      if (map.tiles[nr] && map.tiles[nr][nc]) {
        map.tiles[nr][nc].impassable = true;
      }
    }
  }

  /**
   * @param {number} floor
   * @param {*} floorData
   * @param {function(!Array): !Array<!Array<!Object>>} decodeTiles
   * @return {!FloorState}
   */
  static deserialize(floor, floorData, decodeTiles) {
    const mapData = floorData['map'];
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
    FloorState.restoreTownNpcs(floor, map);
    if (mapData['torches']) {
      map.torches = FloorState.deserializeList(mapData['torches'], FloorState.deserializeTorch);
    }
    const rawEnemies = floorData['enemies'] || [];
    const enemies = [];
    for (let i = 0; i < rawEnemies.length; i++) {
      enemies.push(FloorState.deserializeEnemy(rawEnemies[i], floor));
    }
    const corpses = floorData['corpses'] || [];
    const loot = FloorState.deserializeList(floorData['loot'] || [], LootItem.deserialize);
    FloorState.loadMapObjects(map, mapData['objects']);
    FloorState.loadCustomRoomPlacements(map, mapData['customRoomPlacements']);
    map.markIndestructibleTiles();
    map.attachTorchesToWalls();
    const state = new FloorState(map, enemies, corpses, loot);
    if (Array.isArray(floorData['explodingWalls'])) {
      state.explodingWalls = FloorState.deserializeList(floorData['explodingWalls'], ExplodingWall.deserialize);
    }
    return state;
  }

  /**
   * Inverse of `FloorState.serializeMapObject`: reconstructs a TileObject from saved JSON.
   * @param {*} o
   * @return {!TileObject}
   */
  static deserializeMapObject(o) {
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
    return obj;
  }

  /**
   * @param {!DungeonMap} map
   * @param {?Array<*>} serializedObjects
   */
  static loadMapObjects(map, serializedObjects) {
    map.objects = [];
    map.flatObjects = [];
    if (!serializedObjects) {
      return;
    }
    for (let i = 0; i < serializedObjects.length; i++) {
      map.placeTileObject(FloorState.deserializeMapObject(serializedObjects[i]));
    }
  }

  /**
   * Serializes custom room placements (spec ID, room bounds, gate tiles, and door coordinates).
   * @param {!Array<!CustomRoomPlacement>} placements
   * @return {!Array<!Object>}
   */
  static serializeCustomRoomPlacements(placements) {
    const result = [];
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const doorCoords = [];
      const doors = p.doors || [];
      for (let j = 0; j < doors.length; j++) {
        doorCoords.push({ x: doors[j].x, y: doors[j].y });
      }
      const gateTiles = [];
      const gates = p.gateTiles || [];
      for (let j = 0; j < gates.length; j++) {
        gateTiles.push({ row: gates[j].row, col: gates[j].col });
      }
      result.push({
        specId: p.spec.id,
        room: { x: p.room.x, y: p.room.y, w: p.room.w, h: p.room.h },
        gateTiles,
        doorCoords
      });
    }
    return result;
  }

  /**
   * Restores `map.customRoomPlacements` and `map.customRooms` from serialized placement data.
   * @param {!DungeonMap} map
   * @param {?Array<*>} serializedPlacements
   */
  static loadCustomRoomPlacements(map, serializedPlacements) {
    map.customRoomPlacements = [];
    map.customRooms.clear();
    if (!Array.isArray(serializedPlacements)) {
      return;
    }
    for (let i = 0; i < serializedPlacements.length; i++) {
      const entry = serializedPlacements[i];
      const spec = ROOM_SPECS[entry['specId']];
      if (!spec) {
        continue;
      }
      const rData = entry['room'];
      let room = null;
      if (rData) {
        for (let j = 0; j < map.rooms.length; j++) {
          const candidate = map.rooms[j];
          if (candidate.x === rData['x'] && candidate.y === rData['y']) {
            room = candidate;
            break;
          }
        }
        if (!room) {
          room = new Room(rData['x'], rData['y'], rData['w'], rData['h']);
        }
      } else {
        room = new Room(0, 0, 0, 0);
      }
      const doors = [];
      const doorCoords = entry['doorCoords'] || [];
      for (let j = 0; j < doorCoords.length; j++) {
        const dc = doorCoords[j];
        for (let k = 0; k < map.objects.length; k++) {
          const obj = map.objects[k];
          if (obj.kind === 'door' && obj.x === dc['x'] && obj.y === dc['y']) {
            doors.push(obj);
            break;
          }
        }
      }
      const gateTiles = [];
      const rawGates = entry['gateTiles'] || [];
      for (let j = 0; j < rawGates.length; j++) {
        gateTiles.push({ row: rawGates[j]['row'], col: rawGates[j]['col'] });
      }
      map.customRooms.add(room);
      map.customRoomPlacements.push({
        spec,
        room,
        markers: {},
        doors,
        gateTiles
      });
    }
  }
}
