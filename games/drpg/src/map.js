/**
 * DRPG — Dungeon Action RPG
 * Zero-dependency 2D Canvas engine using ES6 classes.
 */

import { TileObject } from './tile_object.js';
import { Room, TILE_SIZE } from './room.js';
import { Entity } from './entities.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { NPC_TYPES } from './data/npcs.js';
export const MAP_COLS = 120;
export const MAP_ROWS = 90;


export class Tile {
  constructor(type = 1, explored = false) {
    this.type = type; // 0 = floor, 1 = wall
    this.explored = explored;
    this.object = null;
    this.adjacentEntities = [];
    this.occupied = false;
  }

  isSolid() {
    return this.type === 1 || Boolean(this.object && this.object.solid);
  }
}

export class DungeonMap {
  /**
   * @param {number} cols
   * @param {number} rows
   * @param {number} seed
   */
  constructor(cols, rows, seed) {
    if (typeof seed !== 'number') {
      throw new Error('DungeonMap seed (number) is required');
    }
    this.cols = cols;
    this.rows = rows;
    this.pseudoRandomGenerator = new PseudoRandomGenerator(seed);
    this.seed = this.pseudoRandomGenerator.state;
    this.tiles = [];
    this.rooms = [];
    this.torches = [];
    this.objects = [];
    /** @type {boolean} */
    this.isTown = false;
    /** @type {?{x: number, y: number}} */
    this.spawnPos = null;
    /** @type {?function(!Object): void} */
    this.onDoorToggle = null;
    this.houses = [];
    /** @type {!Array<!Object>} */
    this.npcs = [];
    this.grassTileImage = null;
    this.houseRoofImage = null;
    if (typeof Image !== 'undefined') {
      this.grassTileImage = new Image();
      const bundledGrass = (typeof window !== 'undefined' && window['BUNDLED_ASSETS']) ? window['BUNDLED_ASSETS']['assets/town/grass_tile.png'] : null;
      this.grassTileImage.src = bundledGrass || 'assets/town/grass_tile.png';

      this.houseRoofImage = new Image();
      const bundledRoof = (typeof window !== 'undefined' && window['BUNDLED_ASSETS']) ? window['BUNDLED_ASSETS']['assets/town/house_roof.png'] : null;
      this.houseRoofImage.src = bundledRoof || 'assets/town/house_roof.png';
    }
    /** @type {{ x: number, y: number }} */
    this.stairsPosition = { x: 0, y: 0 };
    /** @type {{ x: number, y: number }|null} */
    this.upStairsPosition = null;
    this.generate();
  }

  generateRandom() {
    return this.pseudoRandomGenerator.next();
  }

  /**
   * @param {!Room} room
   * @returns {boolean}
   */
  roomOverlapsAny(room) {
    for (let j = 0; j < this.rooms.length; j++) {
      if (room.overlaps(this.rooms[j], 1)) {
        return true;
      }
    }
    return false;
  }

  /**
   * @param {!Room} room
   * @returns {!Room}
   */
  findNearestRoom(room) {
    let nearest = this.rooms[0];
    let bestDist = Infinity;
    for (let i = 0; i < this.rooms.length; i++) {
      const candidate = this.rooms[i];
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

  tryAddRandomRoom() {
    const w = 5 + Math.floor(this.generateRandom() * 5);
    const h = 5 + Math.floor(this.generateRandom() * 4);
    const x = 1 + Math.floor(this.generateRandom() * (this.cols - w - 2));
    const y = 1 + Math.floor(this.generateRandom() * (this.rows - h - 2));

    const room = new Room(x, y, w, h);

    const allowOverlap = this.generateRandom() < 0.25;
    const overlaps = this.roomOverlapsAny(room);
    if (overlaps && !allowOverlap) {
      return;
    }
    this.carveRoom(room);
    if (this.rooms.length > 0 && !overlaps) {
      const nearestChance = 0.7;
      const target = this.generateRandom() < nearestChance
        ? this.findNearestRoom(room)
        : this.rooms[this.rooms.length - 1];
      this.carveCorridor(target.cx, target.cy, room.cx, room.cy);
    }
    this.rooms.push(room);
  }

  generate(isTown = false) {
    this.isTown = isTown;
    /** @type {!Array<!Array<!Tile>>} */
    this.tiles = [];
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        row.push(new Tile(1)); // 1 = wall, 0 = floor
      }
      this.tiles.push(row);
    }
    this.rooms = [];
    this.torches = [];
    this.objects = [];
    /** @type {?{x: number, y: number}} */
    this.spawnPos = null;
    /** @type {?function(!Object): void} */
    this.onDoorToggle = null;
    this.houses = [];
    this.npcs = [];

    if (isTown) {
      this.generateTown();
      return;
    }

    const maxRooms = 60;
    for (let i = 0; i < maxRooms; i++) {
      this.tryAddRandomRoom();
    }

    // Place wall-mounted torches after all rooms & corridors are carved
    for (let i = 0; i < this.rooms.length; i++) {
      const room = this.rooms[i];
      const candidateCols = room.w >= 6 ? [room.x + 1, room.x + room.w - 2] : [room.x + 1];
      for (let k = 0; k < candidateCols.length; k++) {
        const tc = candidateCols[k];
        const tr = room.y;
        if (!this.isSolidTile(tr, tc) && this.isSolidTile(tr - 1, tc)) {
          const leftCorner = this.isSolidTile(tr, tc - 1);
          const rightCorner = this.isSolidTile(tr, tc + 1);
          let tx = tc * TILE_SIZE + TILE_SIZE / 2;
          let ty = tr * TILE_SIZE + 8;
          if (leftCorner && rightCorner) {
            tx = this.generateRandom() < 0.5 ? tc * TILE_SIZE + 6 : (tc + 1) * TILE_SIZE - 6;
            ty = tr * TILE_SIZE + 6;
          } else if (leftCorner) {
            tx = tc * TILE_SIZE + 6;
            ty = tr * TILE_SIZE + 6;
          } else if (rightCorner) {
            tx = (tc + 1) * TILE_SIZE - 6;
            ty = tr * TILE_SIZE + 6;
          }
          this.torches.push({ x: tx, y: ty });
        }
      }
    }

    const lastRoom = this.rooms[this.rooms.length - 1];
    this.stairsPosition = {
      x: lastRoom.cx * TILE_SIZE + TILE_SIZE / 2,
      y: lastRoom.cy * TILE_SIZE + TILE_SIZE / 2
    };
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
    this.generateRoomObjects();
  }

  placeTileObject(obj) {
    this.objects.push(obj);
    for (let i = 0; i < obj.tileIndices.length; i++) {
      const [r, c] = obj.tileIndices[i];
      if (this.tiles[r] && this.tiles[r][c]) {
        this.tiles[r][c].object = obj;
      }
    }
  }

  /**
   * Returns true if (r, c) is the down-stairs tile or the tile directly below it.
   * @param {number} r
   * @param {number} c
   * @return {boolean}
   */
  isStairsOrBelow(r, c) {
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
    for (let i = 1; i < this.rooms.length; i++) {
      const room = this.rooms[i];
      // Bookshelves along north wall
      for (let tc = room.x + 1; tc <= room.x + room.w - 2; tc++) {
        const tr = room.y;
        if (!this.isSolidTile(tr, tc) && this.isSolidTile(tr - 1, tc) &&
          !this.hasTorchAt(tr, tc) && !this.isStairsOrBelow(tr, tc) && this.generateRandom() < 0.3) {
          this.placeTileObject(new TileObject('bookshelf', tc * TILE_SIZE + TILE_SIZE / 2, tr * TILE_SIZE + TILE_SIZE / 2, [[tr, tc]]));
        }
      }

      // Table & chairs in room interior
      if (room.w >= 5 && room.h >= 5 && this.generateRandom() < 0.45) {
        const tr = room.y + 1 + Math.floor(this.generateRandom() * (room.h - 2));
        const tc = room.x + 1 + Math.floor(this.generateRandom() * (room.w - 2));
        if (!this.isSolidTile(tr, tc) && !this.isStairsOrBelow(tr, tc)) {
          this.placeTileObject(new TileObject('table', tc * TILE_SIZE + TILE_SIZE / 2, tr * TILE_SIZE + TILE_SIZE / 2, [[tr, tc]]));
          const chairOffsets = [[-1, 0, 0], [1, 0, Math.PI], [0, -1, -Math.PI / 2], [0, 1, Math.PI / 2]];
          for (let k = 0; k < chairOffsets.length; k++) {
            const [dr, dc, angle] = chairOffsets[k];
            const cr = tr + dr;
            const cc = tc + dc;
            if (!this.isSolidTile(cr, cc) && !this.isStairsOrBelow(cr, cc) && this.generateRandom() < 0.4) {
              this.placeTileObject(new TileObject('chair', cc * TILE_SIZE + TILE_SIZE / 2, cr * TILE_SIZE + TILE_SIZE / 2, [[cr, cc]], angle));
            }
          }
        }
      }

      // Doors at room corridor entrances
      for (let tc = room.x; tc < room.x + room.w; tc++) {
        this.tryPlaceDoor(room.y - 1, tc, 0);
        this.tryPlaceDoor(room.y + room.h, tc, 0);
      }
      for (let tr = room.y; tr < room.y + room.h; tr++) {
        this.tryPlaceDoor(tr, room.x - 1, Math.PI / 2);
        this.tryPlaceDoor(tr, room.x + room.w, Math.PI / 2);
      }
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
   * @returns {!Array<{x: number, y: number}>}
   */
  findPath(startX, startY, goalX, goalY, maxRadiusTiles = 8) {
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
    let curX = startX;
    let curY = startY;
    let i = 0;
    while (i < waypoints.length) {
      let furthest = i;
      for (let j = i + 1; j < waypoints.length; j++) {
        if (this.hasClearLine(curX, curY, waypoints[j].x, waypoints[j].y)) {
          furthest = j;
        }
      }
      smoothed.push(waypoints[furthest]);
      curX = waypoints[furthest].x;
      curY = waypoints[furthest].y;
      i = furthest + 1;
    }
    return smoothed;
  }

  generateTown() {
    // Large open grassy town area (40x30 tiles)
    const plaza = new Room(40, 30, 40, 30);
    this.carveRoom(plaza);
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
          }
        }
      }
      // Torch by the front door
      this.torches.push({
        x: (hx + Math.floor(hw / 2) - 2) * TILE_SIZE + TILE_SIZE / 2,
        y: (hy + hh) * TILE_SIZE + 8,
        col: hx + Math.floor(hw / 2) - 2,
        row: hy + hh,
        phase: Math.random() * Math.PI * 2
      });
    };

    // 1. Left House (Item Shop)
    buildHouse(plaza.x + 4, plaza.y + 5, 9, 8);
    addTownObj(plaza.x + 6, plaza.y + 7, 'bookshelf');
    addTownObj(plaza.x + 7, plaza.y + 7, 'bookshelf');
    addTownObj(plaza.x + 8, plaza.y + 9, 'table');
    addTownObj(plaza.x + 9, plaza.y + 9, 'chair', Math.PI);

    // 2. Right House (Weapon & Ability Shop)
    buildHouse(plaza.x + plaza.w - 13, plaza.y + 5, 9, 8);
    addTownObj(plaza.x + plaza.w - 11, plaza.y + 7, 'bookshelf');
    addTownObj(plaza.x + plaza.w - 10, plaza.y + 7, 'bookshelf');
    addTownObj(plaza.x + plaza.w - 9, plaza.y + 9, 'table');
    addTownObj(plaza.x + plaza.w - 8, plaza.y + 9, 'chair', Math.PI);

    // 3. Top-Center House (Town Hall / Inn)
    buildHouse(plaza.cx - 5, plaza.y + 3, 10, 7);
    addTownObj(plaza.cx - 3, plaza.y + 5, 'table');
    addTownObj(plaza.cx - 2, plaza.y + 5, 'chair', Math.PI);
    addTownObj(plaza.cx + 2, plaza.y + 5, 'bookshelf');

    this.populateTownNpcs();

    // Outdoor plaza seating
    addTownObj(plaza.cx - 4, plaza.cy + 2, 'table');
    addTownObj(plaza.cx - 5, plaza.cy + 2, 'chair', 0);
    addTownObj(plaza.cx - 3, plaza.cy + 2, 'chair', Math.PI);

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
    const addNpc = (kind, col, row) => {
      const def = NPC_TYPES[kind];
      if (!def) {
        return;
      }
      this.npcs.push({
        kind: def.kind,
        name: def.name,
        title: def.title,
        role: def.role,
        sprite: def.sprite,
        color: def.color,
        greeting: def.greeting,
        x: col * TILE_SIZE + TILE_SIZE / 2,
        y: row * TILE_SIZE + TILE_SIZE / 2
      });
    };
    addNpc('shopkeeper_buy', plaza.x + 7, plaza.y + 9);
    addNpc('shopkeeper_sell', plaza.x + plaza.w - 10, plaza.y + 9);
    addNpc('villager_chill', plaza.cx, plaza.y + 6);
  }

  carveRoom(room) {
    for (let r = room.y; r < room.y + room.h; r++) {
      for (let c = room.x; c < room.x + room.w; c++) {
        this.tiles[r][c].type = 0;
      }
    }
  }

  carveCorridor(x1, y1, x2, y2) {
    let cx = x1;
    let cy = y1;
    while (cx !== x2) {
      this.tiles[cy][cx].type = 0;
      cx += cx < x2 ? 1 : -1;
    }
    while (cy !== y2) {
      this.tiles[cy][cx].type = 0;
      cy += cy < y2 ? 1 : -1;
    }
    this.tiles[cy][cx].type = 0;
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

  blocksLight(r, c) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
      return true;
    }
    const tile = this.tiles[r][c];
    if (!tile) {
      return true;
    }
    return tile.type === 1 || Boolean(tile.object && tile.object.blocksLight);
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
}
