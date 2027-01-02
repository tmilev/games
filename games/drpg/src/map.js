/**
 * DRPG — Dungeon Action RPG
 * Zero-dependency 2D Canvas engine using ES6 classes.
 */

import { TileObject, isTileObjectOnFloor, filterTileObjectKindsForFloor } from './tile_object.js';
import { Room, TILE_SIZE, ENEMY_AGGRO_RADIUS } from './room.js';
import { Entity } from './entities.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { NPC_TYPES } from './data/npcs.js';
import { RoomSpec, getOptionalCustomRoomsForFloor, getMobOvertakenRoomsForFloor } from './data/room_specs.js';
import { LevelSpec } from './data/levels.js';
import { pickLoreIdForFloor } from './data/quests.js';
import { FloorSprite, WallDecor, getWallDecorPoolForFloor } from './data/render_constants.js';
export const MAP_COLS = 120;
export const MAP_ROWS = 90;
export const MAX_FLOOR_NUMBER = 13;

/** @const {number} */
const WALL_OBJECT_SPAWN_CHANCE = 0.06;
/** @const {number} */
const ROOM_WALL_DECOR_CHANCE = 0.06;
/** @const {number} */
const CORRIDOR_WALL_DECOR_CHANCE = 0.08;
/** @const {number} */
const CRAFTING_WALL_OBJECT_CHANCE = 0.50;
/** @const {number} */
const WEAPON_RACK_WEIGHT = 0.22;
/** @const {number} */
const COAL_BIN_WEIGHT = 0.16;
/** @const {number} */
const ALCHEMY_TABLE_WEIGHT = 0.12;
/** @const {!Array<string>} */
const FULL_HEIGHT_WALL_BLOCKS = [
  'bookshelf', 'bookshelf_empty',
  'wardrobe', 'wardrobe_empty',
  'cupboard', 'cupboard_empty',
  'apothecary_cabinet', 'apothecary_cabinet_empty',
  'tool_cabinet', 'tool_cabinet_empty',
  'pillar', 'pillar_dark',
  'furnace', 'furnace_empty'
];

/**
 * Candidate wall-edge tile inside a room for placing wall-hugging furniture or racks.
 * @typedef {{
 *   tileRow: number,
 *   tileColumn: number,
 *   wallDeltaRow: number,
 *   wallDeltaColumn: number,
 *   angle: number,
 *   allowCrafting: boolean
 * }}
 */
let RoomWallEdge;


export class TileSetWithValues {
  /**
   * @param {number} cols
   */
  constructor(cols) {
    /** @type {number} */
    this.cols = cols;
    /** @type {!Map<number, *>} */
    this.tiles = new Map();
  }

  /**
   * @param {number} r
   * @param {number} c
   * @param {*=} value
   */
  setTile(r, c, value = true) {
    this.tiles.set(r * this.cols + c, value);
  }

  /**
   * @param {number} r
   * @param {number} c
   * @return {boolean}
   */
  hasTile(r, c) {
    return this.tiles.has(r * this.cols + c);
  }

  /**
   * @param {number} r
   * @param {number} c
   * @return {*}
   */
  getTile(r, c) {
    return this.tiles.get(r * this.cols + c);
  }
}

export class Tile {
  constructor(type = 1, explored = false) {
    this.type = type; // 0 = floor, 1 = wall
    this.explored = explored;
    this.object = null;
    /**
     * Runtime-only list of entities (players and enemies) whose 3x3 tile neighborhood overlaps this tile.
     * Rebuilt each simulation tick by `DungeonMap.updateEntityCollectionTileAdjacencies`.
     * @type {!Array<!Entity>}
     */
    this.adjacentEntities = [];
    this.occupied = false;
    this.impassable = false;
    this.floorSprite = FloorSprite.NONE;
    this.wallDecor = WallDecor.NONE;
    this.lowering = false;
    this.lowered = false;
    this.lowerable = false;
    this.indestructible = false;
    /** @type {!Array<!Object>} */
    this.attachedTorches = [];
    /** @type {?Array<!Array<!Object>>} */
    this.wallPatches = null;
  }

  isSolid() {
    return (this.type === 1 && !this.lowered) || this.impassable || Boolean(this.object && this.object.solid);
  }

  /**
   * Serializes this tile's persistent fields for row run-length encoding.
   * @return {!Object}
   */
  encode() {
    const entry = { type: this.type, explored: this.explored };
    if (this.lowered) {
      entry.lowered = true;
    }
    if (this.lowerable) {
      entry.lowerable = true;
    }
    if (this.impassable) {
      entry.impassable = true;
    }
    if (this.floorSprite !== FloorSprite.NONE) {
      entry.fs = this.floorSprite;
    }
    if (this.wallDecor !== WallDecor.NONE) {
      entry.wd = this.wallDecor;
    }
    if (this.indestructible) {
      entry.indestructible = true;
    }
    return entry;
  }
}

/**
 * @typedef {{
 *   spec: !RoomSpec,
 *   room: !Room,
 *   markers: !Object<string, !Array<!Object>>,
 *   doors: !Array<!TileObject>,
 *   gateTiles: !Array<{ row: number, col: number }>
 * }}
 */
export let CustomRoomPlacement;

/**
 * @typedef {{
 *   wallBlocks: !Array<string>,
 *   wallCrafting: !Array<!Array>,
 *   centerCrafting: !Array<string>,
 *   flatRegular: !Array<string>,
 *   flatBroken: !Array<string>
 * }}
 */
export let ObjectPools;

export class DungeonMap {
  /**
   * @param {number} cols
   * @param {number} rows
   * @param {number} seed
   * @param {number} increment
   */
  constructor(cols, rows, seed, increment) {
    if (typeof seed !== 'number') {
      throw new Error('DungeonMap seed (number) is required');
    }
    if (typeof increment !== 'number') {
      throw new Error('DungeonMap increment (number) is required');
    }
    this.cols = cols;
    this.rows = rows;
    this.pseudoRandomGenerator = new PseudoRandomGenerator(seed, increment);
    this.seed = this.pseudoRandomGenerator.state;
    this.increment = this.pseudoRandomGenerator.increment;
    this.tiles = [];
    this.rooms = [];
    /** @type {!Array<!CustomRoomPlacement>} */
    this.customRoomPlacements = [];
    /** @type {!Set<!Room>} */
    this.customRooms = new Set();
    this.torches = [];
    this.objects = [];
    this.flatObjects = [];
    /** @type {?Array<!TileObject>} */
    this.cachedLevers = null;
    /** @type {!Array<!Array<number>>} */
    this.loweredWallCoords = [];
    /** @type {boolean} */
    this.isTown = false;
    /** @type {number} */
    this.floorNumber = 0;
    /** @type {?{x: number, y: number}} */
    this.spawnPos = null;
    /** @type {?function(!Object): void} */
    this.onDoorToggle = null;
    /** @type {?function(number, number): void} */
    this.onWallDestroyed = null;
    this.houses = [];
    /** @type {!Array<!Object>} */
    this.npcs = [];
    /** @type {?{ x: number, y: number }} */
    this.stairsPosition = null;
    /** @type {{ x: number, y: number }|null} */
    this.upStairsPosition = null;
  }

  /**
   * Initializes `this.tiles` as a `rows x cols` grid of solid wall tiles.
   */
  initWallGrid() {
    /** @type {!Array<!Array<!Tile>>} */
    this.tiles = [];
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        row.push(new Tile(1)); // 1 = wall, 0 = floor
      }
      this.tiles.push(row);
    }
  }

  generateRandom() {
    return this.pseudoRandomGenerator.next();
  }

  /**
   * @param {!Room} room
   * @param {number=} padding
   * @return {boolean}
   */
  roomOverlapsAny(room, padding = 1) {
    for (let j = 0; j < this.rooms.length; j++) {
      if (this.rooms[j] !== room && room.overlaps(this.rooms[j], padding)) {
        return true;
      }
    }
    return false;
  }

  /**
   * @param {!Room} room
   * @return {boolean}
   */
  roomOverlapsCustomRoom(room) {
    for (const customRoom of this.customRooms) {
      if (room.overlaps(customRoom, 1)) {
        return true;
      }
    }
    return false;
  }

  /**
   * @param {!Room} room
   * @param {?Set<!Room>=} allowedRooms Optional set of non-custom rooms to restrict candidates.
   * @return {!Room}
   */
  findNearestRoom(room, allowedRooms = null) {
    let nearest = this.rooms[0];
    let bestDist = Infinity;
    for (let i = 0; i < this.rooms.length; i++) {
      const candidate = this.rooms[i];
      if (candidate.isCustom) {
        continue;
      }
      if (allowedRooms && !allowedRooms.has(candidate)) {
        continue;
      }
      const dx = candidate.cx - room.cx;
      const dy = candidate.cy - room.cy;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        nearest = candidate;
      }
    }
    return nearest;
  }

  /**
   * Returns true if `room`'s center is closer to the starting staircase than its half-diagonal
   * plus `ENEMY_AGGRO_RADIUS` and slack.
   * @param {!Room} room
   * @return {boolean}
   */
  isTooCloseToStartRoom(room) {
    if (this.rooms.length === 0) {
      return false;
    }
    const startingRoom = this.rooms[0];
    const startingStaircaseX = startingRoom.cx * TILE_SIZE + TILE_SIZE / 2;
    const startingStaircaseY = startingRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    const roomCenterX = (room.x + room.w / 2) * TILE_SIZE;
    const roomCenterY = (room.y + room.h / 2) * TILE_SIZE;
    const halfDiagonalPixels = Math.hypot((room.w / 2) * TILE_SIZE, (room.h / 2) * TILE_SIZE);
    const slackPixels = 2 * TILE_SIZE;
    const requiredDistancePixels = halfDiagonalPixels + ENEMY_AGGRO_RADIUS + slackPixels;
    const maximumSensibleDistancePixels = Math.hypot(this.cols * TILE_SIZE, this.rows * TILE_SIZE) * 0.45;
    const minimumCenterDistancePixels = Math.min(requiredDistancePixels, maximumSensibleDistancePixels);
    return Math.hypot(roomCenterX - startingStaircaseX, roomCenterY - startingStaircaseY) < minimumCenterDistancePixels;
  }

  /**
   * @return {!Room}
   */
  findLastNonCustomRoom() {
    for (let i = this.rooms.length - 1; i >= 0; i--) {
      if (!this.customRooms.has(this.rooms[i])) {
        return this.rooms[i];
      }
    }
    return this.rooms[0];
  }

  tryAddRandomRoom() {
    const maxRerolls = 10;
    let room = null;
    for (let attempt = 0; attempt < maxRerolls; attempt++) {
      const w = 5 + Math.floor(this.generateRandom() * 5);
      const h = 5 + Math.floor(this.generateRandom() * 4);
      const x = 1 + Math.floor(this.generateRandom() * (this.cols - w - 2));
      const y = 1 + Math.floor(this.generateRandom() * (this.rows - h - 2));
      const candidate = new Room(x, y, w, h);
      if (!this.isTooCloseToStartRoom(candidate)) {
        room = candidate;
        break;
      }
    }
    if (!room) {
      return;
    }

    const allowOverlap = this.generateRandom() < 0.25;
    const overlaps = this.roomOverlapsAny(room);
    if (this.roomOverlapsCustomRoom(room) || (overlaps && !allowOverlap)) {
      return;
    }
    this.carveRoom(room);
    if (this.rooms.length > 0 && !overlaps) {
      const nearestChance = 0.7;
      const target = this.generateRandom() < nearestChance
        ? this.findNearestRoom(room)
        : this.findLastNonCustomRoom();
      this.carveCorridor(target.cx, target.cy, room.cx, room.cy);
    }
    this.rooms.push(room);
  }

  /**
   * Stamps a single cell of a RoomSpec onto the map and records any doors, entry points, or markers.
   * @param {string} tileChar
   * @param {number} localRow
   * @param {number} localColumn
   * @param {number} roomWidth
   * @param {number} roomHeight
   * @param {number} originColumn
   * @param {number} originRow
   * @param {!Object<string, !Object>} legend
   * @param {!Object<string, !Array<!Object>>} markers
   * @param {!Array<!TileObject>} doors
   * @param {!Array<{ row: number, col: number }>} gateTiles
   * @param {!Array<{ row: number, col: number }>} torchTiles
   * @param {!Array<{ col: number, row: number }>} connectivityPoints
   * @param {string} specId
   * @param {(number|undefined)} specFloorSprite
   */
  stampRoomTile(
    tileChar,
    localRow,
    localColumn,
    roomWidth,
    roomHeight,
    originColumn,
    originRow,
    legend,
    markers,
    doors,
    gateTiles,
    torchTiles,
    connectivityPoints,
    specId,
    specFloorSprite
  ) {
    const worldRow = originRow + localRow;
    const worldCol = originColumn + localColumn;
    const legendEntry = legend[tileChar] || null;
    const tileKind = legendEntry && legendEntry['tile'] ? legendEntry['tile'] : tileChar;

    if (tileKind === '#' || tileKind === 'I' || tileKind === 'G') {
      const tile = new Tile(1, false);
      tile.indestructible = tileKind === 'I' || tileKind === 'G' || Boolean(legendEntry && legendEntry['indestructible']);
      this.tiles[worldRow][worldCol] = tile;
      if (tileKind === 'G') {
        tile.lowerable = true;
        gateTiles.push({ row: worldRow, col: worldCol });
      }
    } else {
      const tile = new Tile(0, false);
      tile.indestructible = Boolean(legendEntry && legendEntry['indestructible']);
      if (legendEntry && typeof legendEntry['floorSprite'] === 'number') {
        tile.floorSprite = legendEntry['floorSprite'];
      } else if (typeof specFloorSprite === 'number') {
        tile.floorSprite = specFloorSprite;
      }
      if (legendEntry && legendEntry['impassable']) {
        tile.impassable = true;
      }
      this.tiles[worldRow][worldCol] = tile;
      if (tileKind === 'C') {
        connectivityPoints.push({ col: worldCol, row: worldRow });
      }
    }

    const px = worldCol * TILE_SIZE + TILE_SIZE / 2;
    const py = worldRow * TILE_SIZE + TILE_SIZE / 2;

    if (tileKind === 'T' || (legendEntry && legendEntry['torch'])) {
      const torchSide = (legendEntry && typeof legendEntry['torchSide'] === 'string')
        ? legendEntry['torchSide']
        : '';
      torchTiles.push({ row: worldRow, col: worldCol, torchSide });
    }

    const isDoor = tileKind === 'D' || tileKind === 'Q' ||
      (legendEntry && (legendEntry['object'] === 'door' || legendEntry['object'] === 'quest_door'));
    if (isDoor) {
      let doorAngle = 0;
      if (legendEntry && typeof legendEntry['angle'] === 'number') {
        doorAngle = legendEntry['angle'];
      } else if (localRow === 0 || localRow === roomHeight - 1) {
        doorAngle = 0;
      } else if (localColumn === 0 || localColumn === roomWidth - 1) {
        doorAngle = Math.PI / 2;
      }
      const doorObj = new TileObject('door', px, py, [[worldRow, worldCol]], doorAngle);
      if (tileKind === 'Q' || (legendEntry && legendEntry['object'] === 'quest_door')) {
        doorObj.questDoor = true;
        doorObj.locked = true;
      } else if (legendEntry && legendEntry['locked']) {
        doorObj.locked = true;
      }
      this.placeTileObject(doorObj);
      doors.push(doorObj);
    } else if (legendEntry && legendEntry['object']) {
      const angle = typeof legendEntry['angle'] === 'number' ? legendEntry['angle'] : 0;
      const obj = new TileObject(legendEntry['object'], px, py, [[worldRow, worldCol]], angle);
      if (obj.kind === 'lever') {
        obj.questRoomId = specId;
      }
      this.placeTileObject(obj);
    }

    if (legendEntry && typeof legendEntry['marker'] === 'string') {
      const markerName = legendEntry['marker'];
      if (!markers[markerName]) {
        markers[markerName] = [];
      }
      markers[markerName].push({ row: worldRow, col: worldCol, x: px, y: py });
    }
  }

  /**
   * Returns the first solid adjacent wall side ('north' | 'south' | 'west' | 'east') around `(row, col)`.
   * @param {number} row
   * @param {number} col
   * @return {string}
   */
  getAdjacentWallSide(row, col) {
    if (this.isSolidTile(row - 1, col)) {
      return 'north';
    }
    if (this.isSolidTile(row + 1, col)) {
      return 'south';
    }
    if (this.isSolidTile(row, col - 1)) {
      return 'west';
    }
    if (this.isSolidTile(row, col + 1)) {
      return 'east';
    }
    return 'north';
  }

  /**
   * Stamps an ASCII-art RoomSpec onto the map at (originColumn, originRow).
   * Only `'I'` / `'G'` tiles (or legend entries with `indestructible: true`) are marked indestructible.
   * @param {!RoomSpec} spec
   * @param {number} originColumn
   * @param {number} originRow
   * @return {!CustomRoomPlacement}
   */
  stampRoomSpec(spec, originColumn, originRow) {
    const layout = spec.layout || [];
    const h = layout.length;
    const w = h > 0 ? layout[0].length : 0;
    const room = new Room(originColumn, originRow, w, h, spec);
    this.customRooms.add(room);

    const legend = spec.legend || {};
    /** @type {!Object<string, !Array<!Object>>} */
    const markers = {};
    /** @type {!Array<!TileObject>} */
    const doors = [];
    /** @type {!Array<{ row: number, col: number }>} */
    const gateTiles = [];
    /** @type {!Array<{ row: number, col: number, torchSide: string }>} */
    const torchTiles = [];
    /** @type {!Array<{ col: number, row: number }>} */
    const connectivityPoints = [];

    for (let r = 0; r < h; r++) {
      const rowString = layout[r];
      for (let c = 0; c < w; c++) {
        this.stampRoomTile(
          /* tileChar= */ rowString[c],
          /* localRow= */ r,
          /* localColumn= */ c,
          /* roomWidth= */ w,
          /* roomHeight= */ h,
          /* originColumn= */ originColumn,
          /* originRow= */ originRow,
          /* legend= */ legend,
          /* markers= */ markers,
          /* doors= */ doors,
          /* gateTiles= */ gateTiles,
          /* torchTiles= */ torchTiles,
          /* connectivityPoints= */ connectivityPoints,
          /* specId= */ spec.id,
          /* specFloorSprite= */ spec.floorSprite
        );
      }
    }

    for (let i = 0; i < torchTiles.length; i++) {
      const { row, col, torchSide } = torchTiles[i];
      this.placeWallTorch(row, col, torchSide || this.getAdjacentWallSide(row, col));
    }

    room.connectivityPoints = connectivityPoints;
    if (connectivityPoints.length > 0) {
      room.connectivityTarget = connectivityPoints[0];
    }
    this.rooms.push(room);
    const placement = { spec, room, markers, doors, gateTiles };
    this.customRoomPlacements.push(placement);
    return placement;
  }

  /**
   * Attempts one random placement of a custom RoomSpec of size w x h.
   * @param {!RoomSpec} spec
   * @param {number} w
   * @param {number} h
   * @return {?CustomRoomPlacement}
   */
  tryPlaceCustomRoomSpecOnce(spec, w, h) {
    const originColumn = 2 + Math.floor(this.generateRandom() * (this.cols - w - 3));
    const originRow = 2 + Math.floor(this.generateRandom() * (this.rows - h - 3));
    const candidate = new Room(originColumn, originRow, w, h);
    if (this.roomOverlapsAny(candidate) || this.isTooCloseToStartRoom(candidate)) {
      return null;
    }
    const placement = this.stampRoomSpec(spec, originColumn, originRow);
    const hasDownStairs = Boolean(placement.markers['down_stairs'] && placement.markers['down_stairs'].length > 0);
    if (this.rooms.length > 1 && !hasDownStairs) {
      const nearest = this.findNearestRoom(placement.room);
      const target = placement.room.connectivityPoints.length > 0
        ? placement.room.connectivityPoints[0]
        : { row: placement.room.cy, col: placement.room.cx };
      this.carveCorridor(nearest.cx, nearest.cy, target.col, target.row);
    }
    return placement;
  }

  /**
   * Attempts to place a custom RoomSpec at a non-overlapping position on the map.
   * @param {!RoomSpec} spec
   * @return {?CustomRoomPlacement}
   */
  tryPlaceCustomRoomSpec(spec) {
    const layout = spec.layout || [];
    const h = layout.length;
    const w = h > 0 ? layout[0].length : 0;
    if (w === 0 || h === 0 || w > this.cols - 4 || h > this.rows - 4) {
      return null;
    }

    const maxAttempts = 200;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const placement = this.tryPlaceCustomRoomSpecOnce(spec, w, h);
      if (placement) {
        return placement;
      }
    }
    return null;
  }

  /**
   * Places any mandatory custom rooms defined in `levelSpec`.
   * @param {?LevelSpec} levelSpec
   */
  placeMandatoryCustomRooms(levelSpec) {
    if (!levelSpec || !Array.isArray(levelSpec.mandatoryCustomRooms)) {
      return;
    }
    for (let i = 0; i < levelSpec.mandatoryCustomRooms.length; i++) {
      this.tryPlaceCustomRoomSpec(levelSpec.mandatoryCustomRooms[i]);
    }
  }

  /**
   * Places up to `targetCount` rooms from `specs` at random non-overlapping positions.
   * @param {!Array<!RoomSpec>} specs
   * @param {number} targetCount
   */
  placeCustomRoomsFromPool(specs, targetCount) {
    const candidates = this.pseudoRandomGenerator.shuffle(specs);
    const limit = Math.min(targetCount, candidates.length);
    let placed = 0;
    for (let i = 0; i < candidates.length && placed < limit; i++) {
      if (this.tryPlaceCustomRoomSpec(candidates[i])) {
        placed++;
      }
    }
  }

  /**
   * Places optional non-quest custom rooms and 0–2 mob-overtaken rooms matching `floorNumber`.
   * @param {number} floorNumber
   */
  placeOptionalCustomRooms(floorNumber) {
    if (floorNumber <= 0) {
      return;
    }
    this.placeCustomRoomsFromPool(getOptionalCustomRoomsForFloor(floorNumber), 2);
    const overtakenCount = this.pseudoRandomGenerator.int(0, 2);
    this.placeCustomRoomsFromPool(getMobOvertakenRoomsForFloor(floorNumber), overtakenCount);
  }

  /**
   * @param {boolean=} isTown
   * @param {boolean=} isFinalFloor
   * @param {?LevelSpec=} levelSpec
   * @param {number=} floorNumber
   */
  generate(isTown = false, isFinalFloor = false, levelSpec = null, floorNumber = 0) {
    this.isTown = isTown;
    this.floorNumber = floorNumber;
    this.initWallGrid();
    this.markEdgeTilesIndestructible();
    this.rooms = [];
    this.customRoomPlacements = [];
    this.customRooms.clear();
    this.torches = [];
    this.objects = [];
    this.flatObjects = [];
    /** @type {?Array<!TileObject>} */
    this.cachedLevers = null;
    /** @type {!Array<!Array<number>>} */
    this.loweredWallCoords = [];
    /** @type {?{x: number, y: number}} */
    this.spawnPos = null;
    /** @type {?function(!Object): void} */
    this.onDoorToggle = null;
    /** @type {?function(number, number): void} */
    this.onWallDestroyed = null;
    this.houses = [];
    this.npcs = [];
    this.stairsPosition = null;
    this.upStairsPosition = null;

    if (isTown) {
      this.generateTown();
      return;
    }

    // Ensure rooms[0] (starting room) is placed first before any mandatory custom rooms.
    while (this.rooms.length === 0) {
      this.tryAddRandomRoom();
    }

    this.placeMandatoryCustomRooms(levelSpec);
    this.placeOptionalCustomRooms(floorNumber);

    const maxRooms = 60;
    for (let i = 1; i < maxRooms; i++) {
      this.tryAddRandomRoom();
    }

    const desiredRoomCount = 36;
    if (this.rooms.length <= desiredRoomCount) {
      for (let i = 0; i < 20; i++) {
        this.tryAddRandomRoom();
      }
    }

    this.placeRoomTorches();

    const firstRoom = this.rooms[0];
    let upCol = firstRoom.cx;
    const upRow = firstRoom.y;
    if (this.tiles[upRow - 1] && this.tiles[upRow - 1][upCol]?.type === 0) {
      if (upCol - 2 > firstRoom.x && this.tiles[upRow - 1][upCol - 2]?.type !== 0) {
        upCol -= 2;
      } else if (upCol + 2 < firstRoom.x + firstRoom.w - 1 && this.tiles[upRow - 1][upCol + 2]?.type !== 0) {
        upCol += 2;
      }
    }
    this.tiles[upRow][upCol] = new Tile(0, false);
    this.tiles[upRow - 1][upCol] = new Tile(1, false);
    this.tiles[upRow][upCol - 1] = new Tile(1, false);
    this.tiles[upRow][upCol + 1] = new Tile(1, false);
    this.tiles[upRow + 1][upCol] = new Tile(0, false);
    this.torches = this.torches.filter((t) => {
      const tc = Math.floor(t.x / TILE_SIZE);
      const tr = Math.floor(t.y / TILE_SIZE);
      const onStairs = (tr === upRow && tc === upCol) ||
        (tr === upRow - 1 && tc === upCol) ||
        (tr === upRow && (tc === upCol - 1 || tc === upCol + 1));
      return !onStairs;
    });
    this.upStairsPosition = {
      x: upCol * TILE_SIZE + TILE_SIZE / 2,
      y: upRow * TILE_SIZE + TILE_SIZE / 2
    };

    this.ensureAllRoomsConnected();

    if (!isFinalFloor) {
      let downStairsMarker = null;
      for (let i = 0; i < this.customRoomPlacements.length; i++) {
        const markers = this.customRoomPlacements[i].markers['down_stairs'];
        if (markers && markers.length > 0) {
          downStairsMarker = markers[0];
          break;
        }
      }
      if (downStairsMarker) {
        this.stairsPosition = {
          x: downStairsMarker['x'],
          y: downStairsMarker['y']
        };
      } else {
        const lastRoom = this.rooms[this.rooms.length - 1];
        this.stairsPosition = {
          x: lastRoom.cx * TILE_SIZE + TILE_SIZE / 2,
          y: lastRoom.cy * TILE_SIZE + TILE_SIZE / 2
        };
      }
    }
    this.markIndestructibleTiles();
    this.attachTorchesToWalls();
    this.generateRoomObjects();
    this.ensurePassableAfterObjects();
  }

  /**
   * Returns true if tile (r, c) is walkable for connectivity checks.
   * Doors, lowered tiles, and lowerable gate tiles are treated as passable.
   * @param {number} r
   * @param {number} c
   * @param {boolean} ignoreNonDoorObjects
   * @return {boolean}
   */
  isTilePassableForConnectivity(r, c, ignoreNonDoorObjects) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
      return false;
    }
    const tile = this.tiles[r][c];
    if (tile.type !== 0 && !tile.lowered && !tile.lowerable) {
      return false;
    }
    if (!ignoreNonDoorObjects) {
      const obj = tile.object;
      if (obj && obj.solid && obj.kind !== 'door') {
        return false;
      }
    }
    return true;
  }

  /**
   * Computes (or expands `existingVisited` with) all tiles reachable via 4-neighbor BFS from (startRow, startCol).
   * @param {number} startRow
   * @param {number} startCol
   * @param {boolean} ignoreNonDoorObjects
   * @param {?TileSetWithValues=} existingVisited
   * @return {!TileSetWithValues}
   */
  computeReachableTiles(startRow, startCol, ignoreNonDoorObjects, existingVisited = null) {
    const visited = existingVisited || new TileSetWithValues(this.cols);
    if (visited.hasTile(startRow, startCol) ||
      !this.isTilePassableForConnectivity(startRow, startCol, ignoreNonDoorObjects)) {
      return visited;
    }
    const queue = [startRow, startCol];
    visited.setTile(startRow, startCol);
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    let head = 0;
    while (head < queue.length) {
      const r = queue[head++];
      const c = queue[head++];
      for (let i = 0; i < directions.length; i++) {
        const nr = r + directions[i][0];
        const nc = c + directions[i][1];
        if (!visited.hasTile(nr, nc) && this.isTilePassableForConnectivity(nr, nc, ignoreNonDoorObjects)) {
          visited.setTile(nr, nc);
          queue.push(nr, nc);
        }
      }
    }
    return visited;
  }

  /**
   * Expands 4-connected floor neighbors of `(r, c)` toward any tile in `targetSet`.
   * @param {number} r
   * @param {number} c
   * @param {!TileSetWithValues} targetSet
   * @param {!TileSetWithValues} parent
   * @param {!Array<number>} queue
   * @return {?Array<number>} The first reached `[row, col]` in `targetSet`, or null.
   */
  expandPathNeighborsToSet(r, c, targetSet, parent, queue) {
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let i = 0; i < directions.length; i++) {
      const nr = r + directions[i][0];
      const nc = c + directions[i][1];
      if (!parent.hasTile(nr, nc) && this.isTilePassableForConnectivity(nr, nc, true)) {
        parent.setTile(nr, nc, [r, c]);
        if (targetSet.hasTile(nr, nc)) {
          return [nr, nc];
        }
        queue.push(nr, nc);
      }
    }
    return null;
  }

  /**
   * Finds a shortest 4-connected floor-tile path from `(startRow, startCol)`
   * to the nearest tile in `targetSet`, ignoring non-door objects.
   * @param {number} startRow
   * @param {number} startCol
   * @param {!TileSetWithValues} targetSet
   * @return {!Array<!Array<number>>} Path `[start, ..., target]` or `[]` if unreachable.
   */
  findShortestFloorPathToSet(startRow, startCol, targetSet) {
    const parent = new TileSetWithValues(this.cols);
    parent.setTile(startRow, startCol, null);
    const queue = [startRow, startCol];
    let head = 0;
    let reachedTile = targetSet.hasTile(startRow, startCol) ? [startRow, startCol] : null;
    while (head < queue.length && !reachedTile) {
      const r = queue[head++];
      const c = queue[head++];
      reachedTile = this.expandPathNeighborsToSet(r, c, targetSet, parent, queue);
    }
    if (!reachedTile) {
      return [];
    }
    const path = [];
    let current = reachedTile;
    while (current) {
      path.push(current);
      current = /** @type {?Array<number>} */ (parent.getTile(current[0], current[1]));
    }
    path.reverse();
    return path;
  }

  /**
   * Removes a non-door solid object at (r, c) if present.
   * @param {number} r
   * @param {number} c
   * @return {boolean}
   */
  removeNonDoorObjectAt(r, c) {
    const tile = this.tiles[r] && this.tiles[r][c];
    if (!tile || !tile.object || tile.object.kind === 'door' || !tile.object.solid) {
      return false;
    }
    const obj = tile.object;
    for (let i = 0; i < obj.tileIndices.length; i++) {
      const [tr, tc] = obj.tileIndices[i];
      if (this.tiles[tr] && this.tiles[tr][tc] && this.tiles[tr][tc].object === obj) {
        this.tiles[tr][tc].object = null;
      }
    }
    const idx = this.objects.indexOf(obj);
    if (idx !== -1) {
      this.objects.splice(idx, 1);
    }
    return true;
  }

  /**
   * Returns true if `(r, c)` lies inside any custom room's bounding box.
   * @param {number} r
   * @param {number} c
   * @return {boolean}
   */
  isInsideAnyCustomRoom(r, c) {
    for (const room of this.customRooms) {
      if (c >= room.x && c < room.x + room.w && r >= room.y && r < room.y + room.h) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns true if `(row, col)` is in bounds, destructible, and either already floor or outside any custom room.
   * @param {number} row
   * @param {number} col
   * @return {boolean}
   */
  canCarveTile(row, col) {
    const tile = this.tiles[row] && this.tiles[row][col];
    if (!tile || tile.indestructible) {
      return false;
    }
    return tile.type === 0 || !this.isInsideAnyCustomRoom(row, col);
  }

  /**
   * Returns true if an L-shaped corridor `(x1, y1) -> (x2, y1) -> (x2, y2)` can be carved
   * without hitting any indestructible tile or custom room interior/border.
   * @param {number} x1
   * @param {number} y1
   * @param {number} x2
   * @param {number} y2
   * @return {boolean}
   */
  canCarveCorridor(x1, y1, x2, y2) {
    // Note: x1, y1, x2, y2 are not required to be valid in-bounds map coordinates.
    let cx = x1;
    let cy = y1;
    while (cx !== x2) {
      if (!this.canCarveTile(cy, cx)) {
        return false;
      }
      cx += cx < x2 ? 1 : -1;
    }
    while (cy !== y2) {
      if (!this.canCarveTile(cy, cx)) {
        return false;
      }
      cy += cy < y2 ? 1 : -1;
    }
    return this.canCarveTile(cy, cx);
  }

  /**
   * Carves an L-shaped corridor between `(x1, y1)` and `(x2, y2)`, trying both bends,
   * and returns true if a clear path was found and carved.
   * @param {number} x1
   * @param {number} y1
   * @param {number} x2
   * @param {number} y2
   * @return {boolean}
   */
  tryCarveClearCorridor(x1, y1, x2, y2) {
    if (this.canCarveCorridor(x1, y1, x2, y2)) {
      this.carveCorridor(x1, y1, x2, y2);
      return true;
    }
    if (this.canCarveCorridor(x2, y2, x1, y1)) {
      this.carveCorridor(x2, y2, x1, y1);
      return true;
    }
    return false;
  }

  /**
   * Returns `[row, col]` of the spawn tile (directly below up-stairs, or room 0 center).
   * @return {!Array<number>}
   */
  getSpawnTile() {
    if (this.upStairsPosition) {
      return [
        Math.floor(this.upStairsPosition.y / TILE_SIZE) + 1,
        Math.floor(this.upStairsPosition.x / TILE_SIZE)
      ];
    }
    return [this.rooms[0].cy, this.rooms[0].cx];
  }

  /**
   * Returns true if `(r, c)` is an isolated passable tile outside custom rooms that should be sealed into a wall.
   * @param {number} r
   * @param {number} c
   * @param {!TileSetWithValues} reachable
   * @return {boolean}
   */
  shouldSealIsolatedFloorTile(r, c, reachable) {
    if (!this.isTilePassableForConnectivity(r, c, true)) {
      return false;
    }
    if (reachable.hasTile(r, c)) {
      return false;
    }
    return !this.isInsideAnyCustomRoom(r, c);
  }

  /**
   * Seals any isolated passable tiles outside custom rooms into walls.
   * @param {!TileSetWithValues} reachable
   */
  sealIsolatedFloorTiles(reachable) {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.shouldSealIsolatedFloorTile(r, c, reachable)) {
          this.tiles[r][c] = new Tile(1, false);
        }
      }
    }
  }

  /**
   * Attempts to carve a clear corridor from `connectedRegularRoom`'s center to any
   * connectivity point of `unconnectedRoom`. Returns the connected point, or null.
   * @param {!Room} unconnectedRoom
   * @param {!Room} connectedRegularRoom
   * @return {?{row: number, col: number}}
   */
  connectRoomToRegularRoom(unconnectedRoom, connectedRegularRoom) {
    const points = unconnectedRoom.getRoomConnectivityPoints();
    for (let i = 0; i < points.length; i++) {
      if (this.tryCarveClearCorridor(
        connectedRegularRoom.cx, connectedRegularRoom.cy, points[i].col, points[i].row)) {
        return points[i];
      }
    }
    return null;
  }

  /**
   * Ensures every room in `this.rooms` is reachable from `this.rooms[0]` via floor tiles,
   * and seals any isolated floor stubs (e.g. cut off by up-stairs framing).
   */
  ensureAllRoomsConnected() {
    if (this.rooms.length <= 1) {
      return;
    }
    const [startRow, startCol] = this.getSpawnTile();
    const reachableTiles = this.computeReachableTiles(startRow, startCol, true);
    /** @type {!Set<!Room>} */
    const connectedRegularRooms = new Set([this.rooms[0]]);
    /** @type {!Set<!Room>} */
    const remainingUnconnectedRooms = new Set();
    for (let i = 1; i < this.rooms.length; i++) {
      const room = this.rooms[i];
      const target = room.getConnectivityTarget();
      if (reachableTiles.hasTile(target.row, target.col)) {
        if (!room.isCustom) {
          connectedRegularRooms.add(room);
        }
      } else {
        remainingUnconnectedRooms.add(room);
      }
    }
    for (const room of remainingUnconnectedRooms) {
      remainingUnconnectedRooms.delete(room);
      // Note: we intentionally do not re-check `reachableTiles` 
      // here before carving a corridor,
      // even though an earlier corridor in this loop may have
      // already connected `room` incidentally.
      // This produces extra corridors (loops/alternate paths), 
      // which may or may not be a desirable game feature.
      // Should this corridor excess be undesirable, 
      // you can exclude redundant corridors as follows: check 
      // `reachableTiles.hasTile(target.row, target.col)` for
      // `room.getConnectivityTarget()` here, add non-custom 
      // rooms to `connectedRegularRooms`, and `continue`.
      const nearest = this.findNearestRoom(room, connectedRegularRooms);
      const connectedPoint = this.connectRoomToRegularRoom(room, nearest);
      if (!connectedPoint) {
        if (room.isCustom) {
          throw new Error('Failed to connect custom room to dungeon');
        }
        continue;
      }
      this.computeReachableTiles(connectedPoint.row, connectedPoint.col, true, reachableTiles);
      if (!room.isCustom) {
        connectedRegularRooms.add(room);
      }
    }
    this.sealIsolatedFloorTiles(reachableTiles);
  }

  /**
   * Returns `[r, c]` for the first passable tile not in `reachable`, or null if all are reachable.
   * @param {!TileSetWithValues} reachable
   * @return {?Array<number>}
   */
  findFirstUnreachablePassableTile(reachable) {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.isTilePassableForConnectivity(r, c, false) && !reachable.hasTile(r, c)) {
          return [r, c];
        }
      }
    }
    return null;
  }

  /**
   * Clears non-door solid objects blocking a shortest floor path from (startRow, startCol)
   * to the first unreachable passable tile.
   * @param {number} startRow
   * @param {number} startCol
   * @return {boolean} True if at least one blocking object was removed.
   */
  clearObjectsBlockingOneTile(startRow, startCol) {
    const reachable = this.computeReachableTiles(startRow, startCol, false);
    const blockedTarget = this.findFirstUnreachablePassableTile(reachable);
    if (!blockedTarget) {
      return false;
    }
    const path = this.findShortestFloorPathToSet(
      blockedTarget[0],
      blockedTarget[1],
      reachable
    );
    let removedAny = false;
    for (let i = 0; i < path.length; i++) {
      if (this.removeNonDoorObjectAt(path[i][0], path[i][1])) {
        removedAny = true;
      }
    }
    return removedAny;
  }

  /**
   * Verifies every passable tile on the map is reachable from the spawn tile
   * (below the up-stairs) after placing furniture, removing any blocking non-door
   * solid objects along a shortest floor path.
   */
  ensurePassableAfterObjects() {
    if (this.rooms.length === 0) {
      return;
    }
    const [startRow, startCol] = this.getSpawnTile();
    this.removeNonDoorObjectAt(startRow, startCol);

    while (this.clearObjectsBlockingOneTile(startRow, startCol)) {
    }
  }

  placeTileObject(obj) {
    if (obj.extrudeFactor === 0) {
      this.flatObjects.push(obj);
    } else {
      this.objects.push(obj);
    }
    if (obj.kind === 'lever') {
      this.cachedLevers = null;
    }
    for (let i = 0; i < obj.tileIndices.length; i++) {
      const [r, c] = obj.tileIndices[i];
      if (this.tiles[r] && this.tiles[r][c]) {
        this.tiles[r][c].object = obj;
      }
    }
  }

  /**
   * Returns all lever TileObjects on the map, cached after the first call.
   * @return {!Array<!TileObject>}
   */
  getLevers() {
    if (this.cachedLevers) {
      return this.cachedLevers;
    }
    this.cachedLevers = [];
    for (let i = 0; i < this.objects.length; i++) {
      if (this.objects[i].kind === 'lever') {
        this.cachedLevers.push(this.objects[i]);
      }
    }
    return this.cachedLevers;
  }

  /**
   * Places a single Diablo 1-style lore lectern for `loreId` in a non-start, non-custom room.
   * @param {string} loreId
   * @return {boolean}
   */
  placeLoreLectern(loreId) {
    if (!loreId || this.rooms.length < 2) {
      return false;
    }
    const candidates = this.getLeverCandidateRooms();
    if (candidates.length === 0) {
      return false;
    }
    const startIdx = Math.floor(this.generateRandom() * candidates.length);
    for (let offset = 0; offset < candidates.length; offset++) {
      const chosenRoom = candidates[(startIdx + offset) % candidates.length];
      for (let attempt = 0; attempt < 20; attempt++) {
        const tr = chosenRoom.y + 1 + Math.floor(this.generateRandom() * (chosenRoom.h - 2));
        const tc = chosenRoom.x + 1 + Math.floor(this.generateRandom() * (chosenRoom.w - 2));
        const tile = this.tiles[tr] && this.tiles[tr][tc];
        if (tile && !this.isSolidTile(tr, tc) && !this.isStairsOrBelow(tr, tc) && !tile.object) {
          const lectern = new TileObject('lectern', tc * TILE_SIZE + TILE_SIZE / 2, tr * TILE_SIZE + TILE_SIZE / 2, [[tr, tc]]);
          lectern.loreId = loreId;
          this.placeTileObject(lectern);
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Places a single Diablo 1-style lore lectern in a non-start, non-custom dungeon room.
   */
  placeFloorLoreLectern() {
    const loreId = pickLoreIdForFloor(this.floorNumber, this.pseudoRandomGenerator);
    if (loreId) {
      this.placeLoreLectern(loreId);
    }
  }

  /**
   * Places mandatory lore lecterns required by custom rooms' `'lore'` unlock steps.
   */
  placeCustomRoomLoreLecterns() {
    for (let p = 0; p < this.customRoomPlacements.length; p++) {
      const steps = this.customRoomPlacements[p].spec.unlockSteps || [];
      for (let s = 0; s < steps.length; s++) {
        const step = steps[s];
        if (step.type === 'lore' && step.loreId) {
          this.placeLoreLectern(step.loreId);
        }
      }
    }
  }

  /**
   * Collects non-start, non-custom rooms large enough to hold floor levers.
   * @return {!Array<!Room>}
   */
  getLeverCandidateRooms() {
    const candidates = [];
    for (let i = 1; i < this.rooms.length; i++) {
      const room = this.rooms[i];
      if (!this.customRooms.has(room) && room.w >= 4 && room.h >= 4) {
        candidates.push(room);
      }
    }
    return candidates;
  }

  /**
   * Places up to `count` levers for `questRoomId` on open tiles within `candidates`.
   * @param {!Array<!Room>} candidates
   * @param {string} questRoomId
   * @param {number} count
   */
  placeLeversInCandidateRooms(candidates, questRoomId, count) {
    let placed = 0;
    for (let attempt = 0; attempt < 60 && placed < count; attempt++) {
      const room = candidates[Math.floor(this.generateRandom() * candidates.length)];
      const tr = room.y + 1 + Math.floor(this.generateRandom() * (room.h - 2));
      const tc = room.x + 1 + Math.floor(this.generateRandom() * (room.w - 2));
      const tile = this.tiles[tr] && this.tiles[tr][tc];
      if (tile && !this.isSolidTile(tr, tc) && !this.isStairsOrBelow(tr, tc) && !tile.object) {
        const lever = new TileObject('lever', tc * TILE_SIZE + TILE_SIZE / 2, tr * TILE_SIZE + TILE_SIZE / 2, [[tr, tc]]);
        lever.questRoomId = questRoomId;
        this.placeTileObject(lever);
        placed++;
      }
    }
  }

  /**
   * Places unlock levers for all `'lever'` steps on a single custom room placement.
   * @param {!Array<!Room>} candidates
   * @param {!CustomRoomPlacement} placement
   */
  placeUnlockLeversForCustomRoom(candidates, placement) {
    const steps = placement.spec.unlockSteps || [];
    for (let s = 0; s < steps.length; s++) {
      const step = steps[s];
      if (step.type === 'lever' && step.count) {
        const existingCount = this.getLevers().filter((l) => l.questRoomId === placement.spec.id).length;
        const remaining = step.count - existingCount;
        if (remaining > 0) {
          this.placeLeversInCandidateRooms(candidates, placement.spec.id, remaining);
        }
      }
    }
  }

  /**
   * Places any floor levers required by custom rooms' `unlockSteps` in non-custom rooms.
   */
  placeUnlockLeversForCustomRooms() {
    if (this.customRoomPlacements.length === 0 || this.rooms.length < 2) {
      return;
    }
    const candidates = this.getLeverCandidateRooms();
    if (candidates.length === 0) {
      return;
    }
    for (let p = 0; p < this.customRoomPlacements.length; p++) {
      this.placeUnlockLeversForCustomRoom(candidates, this.customRoomPlacements[p]);
    }
  }

  /**
   * Returns true if (r, c) is the down-stairs tile or the tile directly below it.
   * @param {number} r
   * @param {number} c
   * @return {boolean}
   */
  isStairsOrBelow(r, c) {
    if (!this.stairsPosition) {
      return false;
    }
    const stairsCol = Math.floor(this.stairsPosition.x / TILE_SIZE);
    const stairsRow = Math.floor(this.stairsPosition.y / TILE_SIZE);
    return c === stairsCol && (r === stairsRow || r === stairsRow + 1);
  }

  /**
   * Returns true if a torch is mounted on tile (r, c).
   * @param {number} r
   * @param {number} c
   * @return {boolean}
   */
  hasTorchAt(r, c) {
    for (let i = 0; i < this.torches.length; i++) {
      const tc = Math.floor(this.torches[i].x / TILE_SIZE);
      const tr = Math.floor(this.torches[i].y / TILE_SIZE);
      if (tr === r && tc === c) {
        return true;
      }
    }
    return false;
  }

  /**
   * Marks all map edge tiles and the three wall tiles framing the up-staircase as indestructible.
   */
  markIndestructibleTiles() {
    this.markEdgeTilesIndestructible();
    this.markUpStairsFrameIndestructible();
  }

  /**
   * Marks `(row, col)` indestructible when the tile exists.
   * @param {number} row
   * @param {number} col
   */
  markTileIndestructible(row, col) {
    if (this.tiles[row] && this.tiles[row][col]) {
      this.tiles[row][col].indestructible = true;
    }
  }

  /**
   * Marks the four outer perimeter edges of the map as indestructible.
   */
  markEdgeTilesIndestructible() {
    for (let c = 0; c < this.cols; c++) {
      this.markTileIndestructible(0, c);
      this.markTileIndestructible(this.rows - 1, c);
    }
    for (let r = 0; r < this.rows; r++) {
      this.markTileIndestructible(r, 0);
      this.markTileIndestructible(r, this.cols - 1);
    }
  }

  /**
   * Marks the three wall tiles framing the up-staircase as indestructible.
   */
  markUpStairsFrameIndestructible() {
    if (!this.upStairsPosition) {
      return;
    }
    const upCol = Math.floor(this.upStairsPosition.x / TILE_SIZE);
    const upRow = Math.floor(this.upStairsPosition.y / TILE_SIZE);
    this.markTileIndestructible(upRow - 1, upCol);
    this.markTileIndestructible(upRow, upCol - 1);
    this.markTileIndestructible(upRow, upCol + 1);
  }

  /**
   * Returns true if (row, col) is indestructible (map edge, staircase frame, or flagged).
   * @param {number} row
   * @param {number} col
   * @return {boolean}
   */
  isTileIndestructible(row, col) {
    if (row <= 0 || row >= this.rows - 1 || col <= 0 || col >= this.cols - 1) {
      return true;
    }
    const tile = this.tiles[row] && this.tiles[row][col];
    return !tile || Boolean(tile.indestructible);
  }

  /**
   * Attempts to place one torch on the north or south wall of `room`.
   * @param {!Room} room
   * @param {string} side 'north' | 'south'
   * @param {?number=} candidateIndex
   */
  placeTorchOnHorizontalRoomWall(room, side, candidateIndex = null) {
    const tr = side === 'north' ? room.y : room.y + room.h - 1;
    const wr = side === 'north' ? tr - 1 : tr + 1;
    const candidateCols = room.w >= 6 ? [room.x + 1, room.x + room.w - 2] : [room.x + 1];
    const tc = candidateIndex !== null
      ? candidateCols[candidateIndex]
      : this.pseudoRandomGenerator.pick(candidateCols);
    if (tc !== undefined && !this.isSolidTile(tr, tc) && this.isSolidTile(wr, tc)) {
      this.placeWallTorch(tr, tc, side);
    }
  }

  /**
   * Attempts to place one torch on the west or east wall of `room`.
   * @param {!Room} room
   * @param {string} side 'west' | 'east'
   * @param {?number=} candidateIndex
   */
  placeTorchOnVerticalRoomWall(room, side, candidateIndex = null) {
    const tc = side === 'west' ? room.x : room.x + room.w - 1;
    const wc = side === 'west' ? tc - 1 : tc + 1;
    const candidateRows = room.h >= 6 ? [room.y + 1, room.y + room.h - 2] : [room.y + 1];
    const tr = candidateIndex !== null
      ? candidateRows[candidateIndex]
      : this.pseudoRandomGenerator.pick(candidateRows);
    if (tr !== undefined && !this.isSolidTile(tr, tc) && this.isSolidTile(tr, wc)) {
      this.placeWallTorch(tr, tc, side);
    }
  }

  /**
   * Attempts to place one torch on the given wall side ('north' | 'south' | 'west' | 'east') of `room`.
   * @param {!Room} room
   * @param {string} side
   * @param {?number=} candidateIndex Optional index into the wall's candidate positions.
   */
  placeTorchOnRoomWall(room, side, candidateIndex = null) {
    if (side === 'north' || side === 'south') {
      this.placeTorchOnHorizontalRoomWall(room, side, candidateIndex);
    } else {
      this.placeTorchOnVerticalRoomWall(room, side, candidateIndex);
    }
  }

  /**
   * Places wall-mounted torches on 0-2 random walls of a single procedural room.
   * Primary and secondary rolls can be any of the 4 walls or null; if both roll the same wall,
   * two torches are placed on that wall when there is enough space.
   * @param {!Room} room
   */
  placeTorchesInRoom(room) {
    if (this.customRooms.has(room)) {
      return;
    }
    const wallOptions = ['north', 'south', 'west', 'east', null];
    const primarySide = this.pseudoRandomGenerator.pick(wallOptions);
    const secondarySide = this.pseudoRandomGenerator.pick(wallOptions);
    if (primarySide && secondarySide && primarySide === secondarySide) {
      this.placeTorchOnRoomWall(room, primarySide, 0);
      this.placeTorchOnRoomWall(room, primarySide, 1);
      return;
    }
    if (primarySide) {
      this.placeTorchOnRoomWall(room, primarySide);
    }
    if (secondarySide) {
      this.placeTorchOnRoomWall(room, secondarySide);
    }
  }

  /**
   * Places wall-mounted torches across all procedural rooms after rooms & corridors are carved.
   */
  placeRoomTorches() {
    for (let i = 0; i < this.rooms.length; i++) {
      this.placeTorchesInRoom(this.rooms[i]);
    }
  }

  /**
   * Places a torch on `(row, col)` snapped to an adjacent wall (or corner) with its mounting angle.
   * @param {number} row
   * @param {number} col
   * @param {string} preferredSide 'north' | 'south' | 'west' | 'east'.
   */
  placeWallTorch(row, col, preferredSide) {
    const up = this.isSolidTile(row - 1, col);
    const down = this.isSolidTile(row + 1, col);
    const left = this.isSolidTile(row, col - 1);
    const right = this.isSolidTile(row, col + 1);
    let tx = col * TILE_SIZE + TILE_SIZE / 2;
    let ty = row * TILE_SIZE + TILE_SIZE / 2;
    let angle = 0;

    if (preferredSide === 'north') {
      ty = row * TILE_SIZE + ((left || right) ? 6 : 8);
      if (left) {
        tx = col * TILE_SIZE + 6;
      } else if (right) {
        tx = (col + 1) * TILE_SIZE - 6;
      }
      angle = 0;
    } else if (preferredSide === 'south') {
      ty = (row + 1) * TILE_SIZE - ((left || right) ? 6 : 8);
      if (left) {
        tx = col * TILE_SIZE + 6;
      } else if (right) {
        tx = (col + 1) * TILE_SIZE - 6;
      }
      angle = Math.PI;
    } else if (preferredSide === 'west') {
      tx = col * TILE_SIZE + ((up || down) ? 6 : 8);
      if (up) {
        ty = row * TILE_SIZE + 6;
      } else if (down) {
        ty = (row + 1) * TILE_SIZE - 6;
      }
      angle = -Math.PI / 2;
    } else if (preferredSide === 'east') {
      tx = (col + 1) * TILE_SIZE - ((up || down) ? 6 : 8);
      if (up) {
        ty = row * TILE_SIZE + 6;
      } else if (down) {
        ty = (row + 1) * TILE_SIZE - 6;
      }
      angle = Math.PI / 2;
    }
    this.addTorch(tx, ty, angle);
  }

  /**
   * Resolves the wall tile a torch is mounted on using its `angle` (north/south/west/east)
   * and attaches `torch` to that tile's `attachedTorches`.
   * @param {{ x: number, y: number, angle: number }} torch
   */
  attachTorchToWall(torch) {
    const tr = Math.floor(torch.y / TILE_SIZE);
    const tc = Math.floor(torch.x / TILE_SIZE);
    const dr = -Math.round(Math.cos(torch.angle));
    const dc = Math.round(Math.sin(torch.angle));
    const mountedWall = this.tiles[tr + dr] && this.tiles[tr + dr][tc + dc];
    if (mountedWall && mountedWall.type === 1) {
      mountedWall.attachedTorches.push(torch);
      return;
    }
    if (this.tiles[tr] && this.tiles[tr][tc] && this.tiles[tr][tc].type === 1) {
      this.tiles[tr][tc].attachedTorches.push(torch);
    }
  }

  /**
   * Adds a torch at `(x, y)` with mounting `angle` and attaches it to its mounting wall tile.
   * @param {number} x
   * @param {number} y
   * @param {number} angle
   */
  addTorch(x, y, angle) {
    const torch = { x, y, angle };
    this.torches.push(torch);
    this.attachTorchToWall(torch);
  }

  /**
   * Rebuilds `tile.attachedTorches` for every torch in `this.torches`.
   */
  attachTorchesToWalls() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.tiles[r] && this.tiles[r][c]) {
          this.tiles[r][c].attachedTorches = [];
        }
      }
    }
    for (let i = 0; i < this.torches.length; i++) {
      this.attachTorchToWall(this.torches[i]);
    }
  }

  /**
   * Lowers an indestructible gate wall tile into the floor and records it for rendering/sync.
   * @param {number} row
   * @param {number} col
   * @return {boolean}
   */
  lowerWallTile(row, col) {
    const tile = this.tiles[row] && this.tiles[row][col];
    if (!tile || tile.type !== 1 || tile.lowering || tile.lowered) {
      return false;
    }
    tile.lowering = true;
    tile.explored = true;
    this.loweredWallCoords.push([row, col]);
    return true;
  }

  /**
   * Destroys a destructible inner wall tile at (row, col), turning it into a broken floor tile,
   * removing any torches attached to it, and notifying listeners to recompute nearby torchlights.
   * @param {number} row
   * @param {number} col
   * @return {boolean}
   */
  destroyWallTile(row, col) {
    if (this.isTileIndestructible(row, col)) {
      return false;
    }
    const tile = this.tiles[row] && this.tiles[row][col];
    if (!tile || tile.type !== 1) {
      return false;
    }
    tile.type = 0;
    tile.floorSprite = FloorSprite.BROKEN;
    tile.explored = true;
    if (tile.attachedTorches.length > 0) {
      const attachedSet = new Set(tile.attachedTorches);
      this.torches = this.torches.filter((t) => !attachedSet.has(t));
      tile.attachedTorches = [];
    }
    if (this.onWallDestroyed) {
      this.onWallDestroyed(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2);
    }
    return true;
  }

  /**
   * Attempts to place a door on a corridor entrance tile if walls flank it.
   * @param {number} dr
   * @param {number} dc
   * @param {number} angle
   */
  tryPlaceDoor(dr, dc, angle) {
    if (this.isSolidTile(dr, dc) || this.hasTorchAt(dr, dc) || this.isStairsOrBelow(dr, dc)) {
      return;
    }
    const horiz = angle === 0 && this.isSolidTile(dr, dc - 1) && this.isSolidTile(dr, dc + 1);
    const vert = angle !== 0 && this.isSolidTile(dr - 1, dc) && this.isSolidTile(dr + 1, dc);
    if ((horiz || vert) && this.generateRandom() < 0.55) {
      this.placeTileObject(new TileObject('door', dc * TILE_SIZE + TILE_SIZE / 2, dr * TILE_SIZE + TILE_SIZE / 2, [[dr, dc]], angle));
    }
  }

  generateRoomObjects() {
    const objectPools = this.buildRoomObjectPools();
    for (let i = 1; i < this.rooms.length; i++) {
      this.generateObjectsForRoom(this.rooms[i], objectPools);
    }
    this.placeFloorLoreLectern();
    this.placeCustomRoomLoreLecterns();
    this.placeUnlockLeversForCustomRooms();
    this.placeWallDecorations();
  }

  /**
   * Precomputes floor-filtered object pools once per map generation.
   * @return {!ObjectPools}
   */
  buildRoomObjectPools() {
    const floor = this.floorNumber;
    return {
      wallBlocks: filterTileObjectKindsForFloor(FULL_HEIGHT_WALL_BLOCKS, floor),
      wallCrafting: [
        ['weapon_rack', isTileObjectOnFloor('weapon_rack', floor) ? WEAPON_RACK_WEIGHT : 0],
        ['coal_bin', isTileObjectOnFloor('coal_bin', floor) ? COAL_BIN_WEIGHT : 0],
        ['alchemy_table', isTileObjectOnFloor('alchemy_table', floor) ? ALCHEMY_TABLE_WEIGHT : 0]
      ],
      centerCrafting: filterTileObjectKindsForFloor(['anvil', 'brazier', 'barrel', 'alchemy_table'], floor),
      flatRegular: filterTileObjectKindsForFloor(['chalk_diagram', 'dropcloth', 'scorch_mark', 'acid_stain'], floor),
      flatBroken: filterTileObjectKindsForFloor(['scorch_mark', 'acid_stain'], floor)
    };
  }

  /**
   * Places themed wall decorations on 6% of room wall tiles and 8% of corridor wall tiles.
   */
  placeWallDecorations() {
    if (this.isTown || this.floorNumber <= 0) {
      return;
    }
    const roomPool = getWallDecorPoolForFloor(this.floorNumber, false);
    const corridorPool = getWallDecorPoolForFloor(this.floorNumber, true);
    for (let row = 1; row < this.rows - 1; row++) {
      for (let col = 1; col < this.cols - 1; col++) {
        this.tryPlaceWallDecoration(row, col, roomPool, corridorPool);
      }
    }
  }

  /**
   * Returns true if `(row, col)` belongs to a custom room that disallows wall decorations.
   * @param {number} row
   * @param {number} col
   * @return {boolean}
   */
  skipsWallDecorationsAt(row, col) {
    for (let i = 0; i < this.customRoomPlacements.length; i++) {
      const placement = this.customRoomPlacements[i];
      const room = placement.room;
      if (row >= room.y && row < room.y + room.h && col >= room.x && col < room.x + room.w) {
        return placement.spec.skipWallDecorations !== false;
      }
    }
    return false;
  }

  /**
   * Attempts to place a single themed decoration on wall tile `(row, col)`.
   * @param {number} row
   * @param {number} col
   * @param {!Array<number>} roomPool
   * @param {!Array<number>} corridorPool
   */
  tryPlaceWallDecoration(row, col, roomPool, corridorPool) {
    const tile = this.tiles[row] && this.tiles[row][col];
    if (!tile || tile.type !== 1 || tile.indestructible || tile.lowerable || this.skipsWallDecorationsAt(row, col)) {
      return;
    }
    let bordersRoom = false;
    let bordersCorridor = false;
    let hasAdjacentTorch = false;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let i = 0; i < dirs.length; i++) {
      const nr = row + dirs[i][0];
      const nc = col + dirs[i][1];
      const nb = this.tiles[nr] && this.tiles[nr][nc];
      if (nb && nb.type === 0) {
        if (this.hasTorchAt(nr, nc)) {
          hasAdjacentTorch = true;
        }
        if (nb.floorSprite === FloorSprite.CORRIDOR) {
          bordersCorridor = true;
        } else {
          bordersRoom = true;
        }
      }
    }
    if (hasAdjacentTorch || (!bordersRoom && !bordersCorridor)) {
      return;
    }
    if (bordersRoom) {
      if (roomPool.length > 0 && this.pseudoRandomGenerator.chance(ROOM_WALL_DECOR_CHANCE)) {
        tile.wallDecor = this.pseudoRandomGenerator.pick(roomPool);
      }
    } else if (corridorPool.length > 0 && this.pseudoRandomGenerator.chance(CORRIDOR_WALL_DECOR_CHANCE)) {
      tile.wallDecor = this.pseudoRandomGenerator.pick(corridorPool);
    }
  }

  /**
   * Populates a single non-starting room with wall objects, centerpiece, floor decal, and doors.
   * @param {!Room} room
   * @param {!ObjectPools} objectPools
   */
  generateObjectsForRoom(room, objectPools) {
    const placement = this.customRooms.has(room)
      ? this.customRoomPlacements.find((p) => p.room === room)
      : null;
    if (placement && placement.spec.skipRandomObjects !== false) {
      return;
    }
    this.placeRoomWallObjects(room, objectPools);
    this.placeRoomCenterObject(room, objectPools);
    this.applyUnfinishedRoomFloor(room);
    this.placeRoomFloorDecal(room, objectPools);
    this.placeRoomDoors(room);
  }

  /**
   * Returns true if `room` contains any non-flat tile object (`extrudeFactor > 0`).
   * @param {!Room} room
   * @return {boolean}
   */
  roomHasNonFlatObject(room) {
    for (let row = room.y; row < room.y + room.h; row++) {
      for (let col = room.x; col < room.x + room.w; col++) {
        const tile = this.tiles[row] && this.tiles[row][col];
        if (tile && tile.object && tile.object.extrudeFactor > 0) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Marks rooms with no wall or non-flat objects as unfinished (`BROKEN` or `DUNGEON_DIRT`).
   * @param {!Room} room
   */
  applyUnfinishedRoomFloor(room) {
    if (this.roomHasNonFlatObject(room)) {
      return;
    }
    const overlapsOtherRoom = this.roomOverlapsAny(room, 0);
    let floorSprite = FloorSprite.BROKEN;
    if (!overlapsOtherRoom && !this.pseudoRandomGenerator.chance(0.5)) {
      floorSprite = FloorSprite.DUNGEON_DIRT;
    }
    for (let row = room.y; row < room.y + room.h; row++) {
      for (let col = room.x; col < room.x + room.w; col++) {
        const tile = this.tiles[row] && this.tiles[row][col];
        if (tile && tile.type === 0 && !tile.indestructible && !this.isInsideAnyCustomRoom(row, col)) {
          tile.floorSprite = floorSprite;
        }
      }
    }
  }

  /**
   * Collects wall-edge candidate tiles along all four sides of `room`, facing inward.
   * @param {!Room} room
   * @return {!Array<!RoomWallEdge>}
   */
  collectRoomWallEdges(room) {
    const candidates = [];
    for (let tileColumn = room.x + 1; tileColumn <= room.x + room.w - 2; tileColumn++) {
      candidates.push({ tileRow: room.y, tileColumn, wallDeltaRow: -1, wallDeltaColumn: 0, angle: 0, allowCrafting: true });
      candidates.push({ tileRow: room.y + room.h - 1, tileColumn, wallDeltaRow: 1, wallDeltaColumn: 0, angle: Math.PI, allowCrafting: false });
    }
    for (let tileRow = room.y + 1; tileRow <= room.y + room.h - 2; tileRow++) {
      candidates.push({ tileRow, tileColumn: room.x, wallDeltaRow: 0, wallDeltaColumn: -1, angle: -Math.PI / 2, allowCrafting: false });
      candidates.push({ tileRow, tileColumn: room.x + room.w - 1, wallDeltaRow: 0, wallDeltaColumn: 1, angle: Math.PI / 2, allowCrafting: false });
    }
    return candidates;
  }

  /**
   * Places full-height wall blocks and crafting racks along `room`'s walls.
   * @param {!Room} room
   * @param {!ObjectPools} objectPools
   */
  placeRoomWallObjects(room, objectPools) {
    const candidates = this.collectRoomWallEdges(room);
    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
      this.tryPlaceRoomWallObject(candidates[candidateIndex], objectPools);
    }
  }

  /**
   * Attempts to place a single wall-hugging object at `edge`.
   * @param {!RoomWallEdge} edge
   * @param {!ObjectPools} objectPools
   */
  tryPlaceRoomWallObject(edge, objectPools) {
    const { tileRow, tileColumn, wallDeltaRow, wallDeltaColumn, angle, allowCrafting } = edge;
    if (this.isSolidTile(tileRow, tileColumn) || this.tiles[tileRow][tileColumn].object ||
      !this.isSolidTile(tileRow + wallDeltaRow, tileColumn + wallDeltaColumn) ||
      this.hasTorchAt(tileRow, tileColumn) || this.isStairsOrBelow(tileRow, tileColumn)) {
      return;
    }
    if (this.generateRandom() >= WALL_OBJECT_SPAWN_CHANCE) {
      return;
    }
    const wallKind = this.pickRoomWallObjectKind(allowCrafting, objectPools);
    this.placeTileObject(new TileObject(
      wallKind,
      tileColumn * TILE_SIZE + TILE_SIZE / 2,
      tileRow * TILE_SIZE + TILE_SIZE / 2,
      [[tileRow, tileColumn]],
      angle
    ));
  }

  /**
   * Selects a wall-hugging object kind for a room edge.
   * @param {boolean} allowCrafting
   * @param {!ObjectPools} objectPools
   * @return {string}
   */
  pickRoomWallObjectKind(allowCrafting, objectPools) {
    if (allowCrafting && this.pseudoRandomGenerator.chance(CRAFTING_WALL_OBJECT_CHANCE)) {
      return this.pseudoRandomGenerator.weightedPick(objectPools.wallCrafting);
    }
    return this.pseudoRandomGenerator.pick(objectPools.wallBlocks);
  }

  /**
   * Places a table with chairs or a crafting station near the center of `room`.
   * @param {!Room} room
   * @param {!ObjectPools} objectPools
   */
  placeRoomCenterObject(room, objectPools) {
    if (room.w < 5 || room.h < 5 || this.generateRandom() >= 0.55) {
      return;
    }
    const tileRow = room.y + 1 + Math.floor(this.generateRandom() * (room.h - 2));
    const tileColumn = room.x + 1 + Math.floor(this.generateRandom() * (room.w - 2));
    if (this.isSolidTile(tileRow, tileColumn) || this.isStairsOrBelow(tileRow, tileColumn)) {
      return;
    }
    if (this.generateRandom() < 0.45) {
      this.placeTileObject(new TileObject(
        'table',
        tileColumn * TILE_SIZE + TILE_SIZE / 2,
        tileRow * TILE_SIZE + TILE_SIZE / 2,
        [[tileRow, tileColumn]]
      ));
      this.placeTableChairs(tileRow, tileColumn);
    } else {
      const craftKind = this.pseudoRandomGenerator.pick(objectPools.centerCrafting);
      this.placeTileObject(new TileObject(
        craftKind,
        tileColumn * TILE_SIZE + TILE_SIZE / 2,
        tileRow * TILE_SIZE + TILE_SIZE / 2,
        [[tileRow, tileColumn]]
      ));
    }
  }

  /**
   * Places chairs around a table at `(tableRow, tableColumn)`.
   * @param {number} tableRow
   * @param {number} tableColumn
   */
  placeTableChairs(tableRow, tableColumn) {
    const chairOffsets = [[-1, 0, 0], [1, 0, Math.PI], [0, -1, -Math.PI / 2], [0, 1, Math.PI / 2]];
    for (let offsetIndex = 0; offsetIndex < chairOffsets.length; offsetIndex++) {
      const [deltaRow, deltaColumn, angle] = chairOffsets[offsetIndex];
      const chairRow = tableRow + deltaRow;
      const chairColumn = tableColumn + deltaColumn;
      if (!this.isSolidTile(chairRow, chairColumn) && !this.isStairsOrBelow(chairRow, chairColumn) && this.generateRandom() < 0.4) {
        this.placeTileObject(new TileObject(
          'chair',
          chairColumn * TILE_SIZE + TILE_SIZE / 2,
          chairRow * TILE_SIZE + TILE_SIZE / 2,
          [[chairRow, chairColumn]],
          angle
        ));
      }
    }
  }

  /**
   * Places a flat crafting or painter floor decal inside `room`.
   * @param {!Room} room
   * @param {!ObjectPools} objectPools
   */
  placeRoomFloorDecal(room, objectPools) {
    if (room.w < 4 || room.h < 4 || this.generateRandom() >= 0.65) {
      return;
    }
    const decalRow = room.y + 1 + Math.floor(this.generateRandom() * (room.h - 2));
    const decalColumn = room.x + 1 + Math.floor(this.generateRandom() * (room.w - 2));
    const tile = this.tiles[decalRow] && this.tiles[decalRow][decalColumn];
    if (tile && tile.type === 0 && !tile.object && !this.isStairsOrBelow(decalRow, decalColumn)) {
      const isBrokenOrDirt = tile.floorSprite === FloorSprite.BROKEN || tile.floorSprite === FloorSprite.DUNGEON_DIRT;
      const flatKinds = isBrokenOrDirt ? objectPools.flatBroken : objectPools.flatRegular;
      const flatKind = this.pseudoRandomGenerator.pick(flatKinds);
      this.placeTileObject(new TileObject(
        flatKind,
        decalColumn * TILE_SIZE + TILE_SIZE / 2,
        decalRow * TILE_SIZE + TILE_SIZE / 2,
        [[decalRow, decalColumn]]
      ));
    }
  }

  /**
   * Places doors at corridor entrances along all four outer edges of `room`.
   * @param {!Room} room
   */
  placeRoomDoors(room) {
    for (let tileColumn = room.x; tileColumn < room.x + room.w; tileColumn++) {
      this.tryPlaceDoor(room.y - 1, tileColumn, 0);
      this.tryPlaceDoor(room.y + room.h, tileColumn, 0);
    }
    for (let tileRow = room.y; tileRow < room.y + room.h; tileRow++) {
      this.tryPlaceDoor(tileRow, room.x - 1, Math.PI / 2);
      this.tryPlaceDoor(tileRow, room.x + room.w, Math.PI / 2);
    }
  }

  /**
   * Clears runtime-only tile adjacency for a single entity.
   * @param {!Entity} entity
   */
  clearEntityTileAdjacencies(entity) {
    if (!entity.adjacentTiles) {
      entity.adjacentTiles = [];
      return;
    }
    for (let i = 0; i < entity.adjacentTiles.length; i++) {
      const tile = entity.adjacentTiles[i];
      if (tile.adjacentEntities) {
        tile.adjacentEntities.length = 0;
      }
    }
    entity.adjacentTiles.length = 0;
  }

  /**
   * Clears runtime-only tile adjacency for an iterable collection of entities.
   * @param {!Iterable<!Entity>} entities
   */
  clearEntityCollectionTileAdjacencies(entities) {
    for (const entity of entities) {
      this.clearEntityTileAdjacencies(entity);
    }
  }

  /**
   * Populates bidirectional adjacency for a single entity's 3x3 surrounding tiles.
   * @param {!Entity} entity
   */
  updateOneEntityTileAdjacencies(entity) {
    if (!entity.adjacentTiles) {
      entity.adjacentTiles = [];
    }
    const centerCol = Math.floor(entity.x / TILE_SIZE);
    const centerRow = Math.floor(entity.y / TILE_SIZE);
    for (let dr = -1; dr <= 1; dr++) {
      const row = this.tiles[centerRow + dr];
      if (!row) {
        continue;
      }
      for (let dc = -1; dc <= 1; dc++) {
        const tile = row[centerCol + dc];
        if (!tile) {
          continue;
        }
        if (!tile.adjacentEntities) {
          tile.adjacentEntities = [];
        }
        entity.adjacentTiles.push(tile);
        tile.adjacentEntities.push(entity);
      }
    }
  }

  /**
   * Populates bidirectional tile adjacency for an iterable collection of entities without copying.
   * @param {!Iterable<!Entity>} entities
   */
  updateEntityCollectionTileAdjacencies(entities) {
    for (const entity of entities) {
      this.updateOneEntityTileAdjacencies(entity);
    }
  }

  hasClearLine(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist / 8);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = x1 + dx * t;
      const sy = y1 + dy * t;
      const r = Math.floor(sy / TILE_SIZE);
      const c = Math.floor(sx / TILE_SIZE);
      const tile = this.tiles[r] && this.tiles[r][c];
      if (!tile || tile.type !== 0 || tile.occupied || (tile.object && tile.object.solid)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Bounded Breadth-First Search pathfinding within a square of radius maxRadiusTiles around start.
   * @param {number} startX
   * @param {number} startY
   * @param {number} goalX
   * @param {number} goalY
   * @param {number} [maxRadiusTiles=8]
   * @param {boolean} [smoothLastSegment=true] Whether corner-cutting may skip to the final goal node;
   *   when false, smoothing stops at the penultimate corner so ranged mobs round corridors for line of sight
   *   without cutting directly into melee range.
   * @returns {!Array<{x: number, y: number}>}
   */
  findPath(startX, startY, goalX, goalY, maxRadiusTiles = 8, smoothLastSegment = true) {
    const sr = Math.floor(startY / TILE_SIZE);
    const sc = Math.floor(startX / TILE_SIZE);
    const gr = Math.floor(goalY / TILE_SIZE);
    const gc = Math.floor(goalX / TILE_SIZE);

    if (Math.abs(gr - sr) > maxRadiusTiles || Math.abs(gc - sc) > maxRadiusTiles) {
      return [];
    }
    if (sr === gr && sc === gc) {
      return [];
    }

    const minR = Math.max(0, sr - maxRadiusTiles);
    const maxR = Math.min(this.rows - 1, sr + maxRadiusTiles);
    const minC = Math.max(0, sc - maxRadiusTiles);
    const maxC = Math.min(this.cols - 1, sc + maxRadiusTiles);

    const key = (r, c) => r * this.cols + c;
    const startKey = key(sr, sc);
    const goalKey = key(gr, gc);
    const parent = new Map();
    parent.set(startKey, -1);
    const queue = [[sr, sc]];
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    let found = false;
    for (let head = 0; head < queue.length; head++) {
      const [r, c] = queue[head];
      if (r === gr && c === gc) {
        found = true;
        break;
      }
      for (let d = 0; d < 4; d++) {
        const nr = r + dirs[d][0];
        const nc = c + dirs[d][1];
        if (nr < minR || nr > maxR || nc < minC || nc > maxC) {
          continue;
        }
        const nKey = key(nr, nc);
        if (parent.has(nKey)) {
          continue;
        }
        const tile = this.tiles[nr][nc];
        if (!tile || tile.type !== 0 || (tile.object && tile.object.solid)) {
          continue;
        }
        if (nKey !== goalKey && tile.occupied) {
          continue;
        }
        parent.set(nKey, key(r, c));
        queue.push([nr, nc]);
      }
    }

    if (!found) {
      return [];
    }

    const waypoints = [];
    let cur = goalKey;
    while (cur !== -1 && cur !== startKey) {
      const r = Math.floor(cur / this.cols);
      const c = cur % this.cols;
      waypoints.push({
        x: c * TILE_SIZE + TILE_SIZE / 2,
        y: r * TILE_SIZE + TILE_SIZE / 2
      });
      cur = parent.get(cur);
    }
    waypoints.reverse();

    // Second phase: shorten A -> B -> C to A -> C when line of sight is clear
    const smoothed = [];
    const smoothLimit = smoothLastSegment ? waypoints.length : Math.max(0, waypoints.length - 1);
    let curX = startX;
    let curY = startY;
    let i = 0;
    while (i < smoothLimit) {
      let furthest = i;
      for (let j = i + 1; j < smoothLimit; j++) {
        if (this.hasClearLine(curX, curY, waypoints[j].x, waypoints[j].y)) {
          furthest = j;
        }
      }
      smoothed.push(waypoints[furthest]);
      curX = waypoints[furthest].x;
      curY = waypoints[furthest].y;
      i = furthest + 1;
    }
    if (!smoothLastSegment && waypoints.length > 0) {
      smoothed.push(waypoints[waypoints.length - 1]);
    }
    return smoothed;
  }

  generateTown() {
    // Large open grassy town area (40x30 tiles)
    const plaza = new Room(40, 30, 40, 30);
    this.carveRoom(plaza, FloorSprite.GRASS);
    this.rooms.push(plaza);

    const addTownObj = (c, r, kind, angle = 0) => {
      this.placeTileObject(new TileObject(kind, c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, [[r, c]], angle));
    };

    // Helper to build a house with solid walls and a 2-tile doorway on the south wall
    const buildHouse = (hx, hy, hw, hh) => {
      this.houses.push({ x: hx, y: hy, w: hw, h: hh });
      for (let r = hy; r < hy + hh; r++) {
        for (let c = hx; c < hx + hw; c++) {
          const isEdge = r === hy || r === hy + hh - 1 || c === hx || c === hx + hw - 1;
          const isDoor = r === hy + hh - 1 && (c === hx + Math.floor(hw / 2) - 1 || c === hx + Math.floor(hw / 2));
          if (isEdge && !isDoor) {
            this.tiles[r][c].type = 1;
          } else {
            this.tiles[r][c].floorSprite = FloorSprite.DIRT;
          }
        }
      }
      // Torch by the front door
      this.torches.push({
        x: (hx + Math.floor(hw / 2) - 2) * TILE_SIZE + TILE_SIZE / 2,
        y: (hy + hh) * TILE_SIZE + 8,
        angle: 0,
        col: hx + Math.floor(hw / 2) - 2,
        row: hy + hh,
        phase: Math.random() * Math.PI * 2
      });
    };

    // 1. Left House (Library / Item Shop)
    buildHouse(plaza.x + 4, plaza.y + 5, 9, 8);
    addTownObj(plaza.x + 5, plaza.y + 6, 'bookshelf');
    addTownObj(plaza.x + 6, plaza.y + 6, 'bookshelf');
    addTownObj(plaza.x + 7, plaza.y + 6, 'bookshelf');
    addTownObj(plaza.x + 9, plaza.y + 6, 'bookshelf');
    addTownObj(plaza.x + 10, plaza.y + 6, 'bookshelf');
    addTownObj(plaza.x + 11, plaza.y + 6, 'bookshelf');
    addTownObj(plaza.x + 5, plaza.y + 8, 'bookshelf', -Math.PI / 2);
    addTownObj(plaza.x + 5, plaza.y + 9, 'bookshelf', -Math.PI / 2);
    addTownObj(plaza.x + 11, plaza.y + 8, 'bookshelf', Math.PI / 2);
    addTownObj(plaza.x + 11, plaza.y + 9, 'bookshelf', Math.PI / 2);
    addTownObj(plaza.x + 9, plaza.y + 11, 'chair', 0);
    addTownObj(plaza.x + 10, plaza.y + 11, 'table');
    addTownObj(plaza.x + 11, plaza.y + 11, 'chair', Math.PI);

    // 2. Right House (Salvage Trader)
    buildHouse(plaza.x + plaza.w - 13, plaza.y + 5, 9, 8);
    addTownObj(plaza.x + plaza.w - 12, plaza.y + 6, 'tool_cabinet');
    addTownObj(plaza.x + plaza.w - 11, plaza.y + 6, 'weapon_rack');
    addTownObj(plaza.x + plaza.w - 9, plaza.y + 6, 'wardrobe');
    addTownObj(plaza.x + plaza.w - 7, plaza.y + 6, 'anvil');
    addTownObj(plaza.x + plaza.w - 6, plaza.y + 6, 'barrel');
    addTownObj(plaza.x + plaza.w - 6, plaza.y + 8, 'weapon_rack');
    addTownObj(plaza.x + plaza.w - 6, plaza.y + 10, 'coal_bin');
    addTownObj(plaza.x + plaza.w - 12, plaza.y + 11, 'barrel');
    addTownObj(plaza.x + plaza.w - 9, plaza.y + 9, 'table');
    addTownObj(plaza.x + plaza.w - 8, plaza.y + 9, 'chair', Math.PI);

    // 3. Top-Center House (Town Hall / Inn)
    buildHouse(plaza.cx - 5, plaza.y + 3, 10, 7);
    addTownObj(plaza.cx - 1, plaza.y + 4, 'cupboard');
    addTownObj(plaza.cx, plaza.y + 4, 'furnace');
    const innRows = [plaza.y + 4, plaza.y + 6, plaza.y + 8];
    for (let i = 0; i < innRows.length; i++) {
      const row = innRows[i];
      addTownObj(plaza.cx - 4, row, 'chair', 0);
      addTownObj(plaza.cx - 3, row, 'table');
      addTownObj(plaza.cx - 2, row, 'chair', Math.PI);
      addTownObj(plaza.cx + 1, row, 'chair', 0);
      addTownObj(plaza.cx + 2, row, 'table');
      addTownObj(plaza.cx + 3, row, 'chair', Math.PI);
    }
    // Extra torch on the right side of the Inn entrance by the patio table
    this.torches.push({
      x: (plaza.cx + 2) * TILE_SIZE + TILE_SIZE / 2,
      y: (plaza.y + 10) * TILE_SIZE + 8,
      angle: 0,
      col: plaza.cx + 2,
      row: plaza.y + 10,
      phase: Math.random() * Math.PI * 2
    });

    this.populateTownNpcs();

    // Outdoor Inn patio seating (to the right of Bram, oriented north-south)
    addTownObj(plaza.cx + 4, plaza.y + 11, 'table');
    addTownObj(plaza.cx + 4, plaza.y + 10, 'chair', Math.PI / 2);
    addTownObj(plaza.cx + 4, plaza.y + 12, 'chair', -Math.PI / 2);

    // Spawn player in the center of the grassy town square
    this.spawnPos = {
      x: plaza.cx * TILE_SIZE + TILE_SIZE / 2,
      y: plaza.cy * TILE_SIZE + TILE_SIZE / 2
    };

    // Portal / stairs at the south end of town to return to the dungeon
    this.stairsPosition = {
      x: plaza.cx * TILE_SIZE + TILE_SIZE / 2,
      y: (plaza.y + plaza.h - 4) * TILE_SIZE + TILE_SIZE / 2
    };
    this.upStairsPosition = null;
  }

  populateTownNpcs() {
    const plaza = {
      x: Math.floor((this.cols - 40) / 2),
      y: Math.floor((this.rows - 30) / 2),
      w: 40,
      h: 30,
      cx: Math.floor(this.cols / 2)
    };
    this.npcs = [];
    const addNpc = (kind, col, row, angle = 0) => {
      const def = NPC_TYPES[kind];
      if (!def) {
        return;
      }
      if (this.tiles[row] && this.tiles[row][col]) {
        this.tiles[row][col].impassable = true;
      }
      this.npcs.push({
        kind: def.kind,
        name: def.name,
        title: def.title,
        role: def.role,
        availableViews: Array.isArray(def.availableViews) ? def.availableViews : ['trade', 'chat'],
        sprite: def.sprite,
        color: def.color,
        greeting: def.greeting,
        angle,
        x: col * TILE_SIZE + TILE_SIZE / 2,
        y: row * TILE_SIZE + TILE_SIZE / 2
      });
    };
    addNpc('shopkeeper_buy', plaza.x + 8, plaza.y + 9, Math.PI / 2);
    addNpc('shopkeeper_sell', plaza.x + plaza.w - 10, plaza.y + 9, Math.PI / 2);
    addNpc('villager_chill', plaza.cx, plaza.y + 6, Math.PI / 2);
    addNpc('storyteller', plaza.cx + 3, plaza.y + 11, Math.PI);
  }

  /**
   * Carves `(row, col)` into a floor tile unless it is marked indestructible.
   * @param {number} row
   * @param {number} col
   * @param {number=} floorSprite
   */
  carveFloorTile(row, col, floorSprite = FloorSprite.NONE) {
    const tile = this.tiles[row] && this.tiles[row][col];
    if (tile && !tile.indestructible && !this.isInsideAnyCustomRoom(row, col)) {
      if (floorSprite === FloorSprite.CORRIDOR) {
        if (tile.type === 1) {
          tile.floorSprite = FloorSprite.CORRIDOR;
        }
      } else {
        tile.floorSprite = floorSprite;
      }
      tile.type = 0;
    }
  }

  /**
   * @param {!Room} room
   * @param {number=} floorSprite
   */
  carveRoom(room, floorSprite = FloorSprite.NONE) {
    for (let r = room.y; r < room.y + room.h; r++) {
      for (let c = room.x; c < room.x + room.w; c++) {
        this.carveFloorTile(r, c, floorSprite);
      }
    }
  }

  carveCorridor(x1, y1, x2, y2) {
    let cx = x1;
    let cy = y1;
    while (cx !== x2) {
      this.carveFloorTile(cy, cx, FloorSprite.CORRIDOR);
      cx += cx < x2 ? 1 : -1;
    }
    while (cy !== y2) {
      this.carveFloorTile(cy, cx, FloorSprite.CORRIDOR);
      cy += cy < y2 ? 1 : -1;
    }
    this.carveFloorTile(cy, cx, FloorSprite.CORRIDOR);
  }

  /**
   * @param {number} r
   * @param {number} c
   * @return {boolean}
   */
  isStairsTile(r, c) {
    if (this.stairsPosition &&
      Math.floor(this.stairsPosition.y / TILE_SIZE) === r &&
      Math.floor(this.stairsPosition.x / TILE_SIZE) === c) {
      return true;
    }
    if (this.upStairsPosition &&
      Math.floor(this.upStairsPosition.y / TILE_SIZE) === r &&
      Math.floor(this.upStairsPosition.x / TILE_SIZE) === c) {
      return true;
    }
    return false;
  }

  isSolidTile(r, c) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
      return true;
    }
    if (this.isStairsTile(r, c)) {
      return true;
    }
    return !this.tiles[r][c] || this.tiles[r][c].isSolid();
  }

  blocksLight(r, c, ignoreLowering = false) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
      return true;
    }
    const tile = this.tiles[r][c];
    if (!tile) {
      return true;
    }
    const blockedByTile = tile.type === 1 && !tile.lowered && !(ignoreLowering && tile.lowering);
    return blockedByTile || Boolean(tile.object && tile.object.blocksLight);
  }

  hasNeighborFloor(r, c) {
    return !this.isSolidTile(r - 1, c) || !this.isSolidTile(r + 1, c) ||
      !this.isSolidTile(r, c - 1) || !this.isSolidTile(r, c + 1);
  }

  isSolidAtPixel(px, py) {
    const c = Math.floor(px / TILE_SIZE);
    const r = Math.floor(py / TILE_SIZE);
    return this.isSolidTile(r, c);
  }

  /**
   * Returns true if a projectile at pixel `(px, py)` is blocked by a wall or full-height object.
   * Non-full-height furniture (tables, chairs, beds, lecterns, levers) does not block projectiles.
   * @param {number} px
   * @param {number} py
   * @return {boolean}
   */
  blocksProjectileAtPixel(px, py) {
    const c = Math.floor(px / TILE_SIZE);
    const r = Math.floor(py / TILE_SIZE);
    return this.blocksLight(r, c);
  }
}
