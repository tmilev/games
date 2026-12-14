/**
 * DRPG — Dungeon Action RPG
 * Zero-dependency 2D Canvas engine using ES6 classes.
 */

import { TileObject } from './tile_object.js';
import { Room, TILE_SIZE } from './room.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
export const MAP_COLS = 120;
export const MAP_ROWS = 90;
import { WALL_EXTRUDE } from './data/render_constants.js';

export const MAP_COLORS = {
  floorEven: '#1c2230',
  floorOdd: '#181e2b',
  floorGrid: 'rgba(255,255,255,0.03)',
  wallTop: '#0d111a',
  wallTopBorder: '#161e2e',
  wallSideNS: '#1a2434',
  wallSideEW: '#141c29',
  stairsBg: '#f59e0b',
  stairsStep: '#0f172a'
};

export class Tile {
  constructor(type = 1, explored = false) {
    this.type = type; // 0 = floor, 1 = wall
    this.explored = explored;
    this.object = null;
  }

  isSolid() {
    return this.type === 1 || Boolean(this.object && this.object.solid);
  }
}

export class DungeonMap {
  constructor(cols, rows, seed) {
    this.cols = cols;
    this.rows = rows;
    this.pseudoRandomGenerator = new PseudoRandomGenerator(seed);
    this.seed = this.pseudoRandomGenerator.state;
    this.tiles = [];
    this.rooms = [];
    this.torches = [];
    this.objects = [];
    this.houses = [];
    this.isTown = false;
    this.houses = [];
    this.grassTileImage = null;
    this.houseRoofImage = null;
    if (typeof Image !== 'undefined') {
      this.grassTileImage = new Image();
      const bundledGrass = (typeof window !== 'undefined' && window.BUNDLED_ASSETS) ? window.BUNDLED_ASSETS['assets/town/grass_tile.png'] : null;
      this.grassTileImage.src = bundledGrass || 'assets/town/grass_tile.png';

      this.houseRoofImage = new Image();
      const bundledRoof = (typeof window !== 'undefined' && window.BUNDLED_ASSETS) ? window.BUNDLED_ASSETS['assets/town/house_roof.png'] : null;
      this.houseRoofImage.src = bundledRoof || 'assets/town/house_roof.png';
    }
    this.objects = [];
    this.stairsPosition = { x: 0, y: 0 };
    this.upStairsPosition = null;
    this.generate();
  }

  generateRandom() {
    return this.pseudoRandomGenerator.next();
  }

  /**
   * @param {Room} room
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
   * @param {Room} room
   * @returns {Room}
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
    /** @type {Tile[][]} */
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
    this.houses = [];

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

  generateRoomObjects() {
    const stairsCol = Math.floor(this.stairsPosition.x / TILE_SIZE);
    const stairsRow = Math.floor(this.stairsPosition.y / TILE_SIZE);
    const hasTorchAt = (r, c) => {
      for (let i = 0; i < this.torches.length; i++) {
        const tc = Math.floor(this.torches[i].x / TILE_SIZE);
        const tr = Math.floor(this.torches[i].y / TILE_SIZE);
        if (tr === r && tc === c) {
          return true;
        }
      }
      return false;
    };

    for (let i = 1; i < this.rooms.length; i++) {
      const room = this.rooms[i];
      // Bookshelves along north wall
      for (let tc = room.x + 1; tc <= room.x + room.w - 2; tc++) {
        const tr = room.y;
        if (!this.isSolidTile(tr, tc) && this.isSolidTile(tr - 1, tc) &&
          !hasTorchAt(tr, tc) && (tr !== stairsRow || tc !== stairsCol) && this.generateRandom() < 0.3) {
          this.placeTileObject(new TileObject('bookshelf', tc * TILE_SIZE + TILE_SIZE / 2, tr * TILE_SIZE + TILE_SIZE / 2, [[tr, tc]]));
        }
      }

      // Table & chairs in room interior
      if (room.w >= 5 && room.h >= 5 && this.generateRandom() < 0.45) {
        const tr = room.y + 1 + Math.floor(this.generateRandom() * (room.h - 2));
        const tc = room.x + 1 + Math.floor(this.generateRandom() * (room.w - 2));
        if (!this.isSolidTile(tr, tc) && (tr !== stairsRow || tc !== stairsCol)) {
          this.placeTileObject(new TileObject('table', tc * TILE_SIZE + TILE_SIZE / 2, tr * TILE_SIZE + TILE_SIZE / 2, [[tr, tc]]));
          const chairOffsets = [[-1, 0, 0], [1, 0, Math.PI], [0, -1, -Math.PI / 2], [0, 1, Math.PI / 2]];
          for (let k = 0; k < chairOffsets.length; k++) {
            const [dr, dc, angle] = chairOffsets[k];
            const cr = tr + dr;
            const cc = tc + dc;
            if (!this.isSolidTile(cr, cc) && (cr !== stairsRow || cc !== stairsCol) && this.generateRandom() < 0.4) {
              this.placeTileObject(new TileObject('chair', cc * TILE_SIZE + TILE_SIZE / 2, cr * TILE_SIZE + TILE_SIZE / 2, [[cr, cc]], angle));
            }
          }
        }
      }

      // Doors at room corridor entrances
      const tryDoor = (dr, dc, angle) => {
        if (this.isSolidTile(dr, dc) || hasTorchAt(dr, dc) || (dr === stairsRow && dc === stairsCol)) {
          return;
        }
        const horiz = angle === 0 && this.isSolidTile(dr, dc - 1) && this.isSolidTile(dr, dc + 1);
        const vert = angle !== 0 && this.isSolidTile(dr - 1, dc) && this.isSolidTile(dr + 1, dc);
        if ((horiz || vert) && this.generateRandom() < 0.55) {
          this.placeTileObject(new TileObject('door', dc * TILE_SIZE + TILE_SIZE / 2, dr * TILE_SIZE + TILE_SIZE / 2, [[dr, dc]], angle));
        }
      };
      for (let tc = room.x; tc < room.x + room.w; tc++) {
        tryDoor(room.y - 1, tc, 0);
        tryDoor(room.y + room.h, tc, 0);
      }
      for (let tr = room.y; tr < room.y + room.h; tr++) {
        tryDoor(tr, room.x - 1, Math.PI / 2);
        tryDoor(tr, room.x + room.w, Math.PI / 2);
      }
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
   * @returns {Array<{x: number, y: number}>}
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

  renderHouseRoofs(ctx, playerCol, playerRow, extrudeFn = null) {
    if (!this.isTown || !this.houses || this.houses.length === 0) {
      return;
    }
    for (let i = 0; i < this.houses.length; i++) {
      const h = this.houses[i];
      const playerInside = playerCol >= h.x && playerCol < h.x + h.w && playerRow >= h.y && playerRow < h.y + h.h;
      if (playerInside) {
        continue;
      }
      const overhang = 6;
      const x0 = h.x * TILE_SIZE - overhang;
      const y0 = h.y * TILE_SIZE - overhang;
      const x1 = (h.x + h.w) * TILE_SIZE + overhang;
      const y1 = (h.y + h.h) * TILE_SIZE + overhang;
      const p0 = extrudeFn ? extrudeFn(x0, y0) : { x: x0, y: y0 };
      const p1 = extrudeFn ? extrudeFn(x1, y1) : { x: x1, y: y1 };
      const tileW = (p1.x - p0.x) / h.w;
      const tileH = (p1.y - p0.y) / h.h;

      for (let r = 0; r < h.h; r++) {
        for (let c = 0; c < h.w; c++) {
          const rx = p0.x + c * tileW;
          const ry = p0.y + r * tileH;
          if (this.houseRoofImage && this.houseRoofImage.complete && this.houseRoofImage.naturalWidth > 0) {
            ctx.drawImage(this.houseRoofImage, rx, ry, tileW + 0.5, tileH + 0.5);
          } else {
            ctx.fillStyle = ((r + c) % 2 === 0) ? '#94342e' : '#7d2a25';
            ctx.fillRect(rx, ry, tileW + 0.5, tileH + 0.5);
          }
        }
      }
    }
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

  isSolidTile(r, c) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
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

  renderFloorViewport(ctx, camX, camY, viewW, viewH, extrudeFn = null, sprites = null) {
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const maxCol = Math.min(this.cols - 1, Math.floor((camX + viewW) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const maxRow = Math.min(this.rows - 1, Math.floor((camY + viewH) / TILE_SIZE));

    this.renderStairsDown(ctx, camX, camY, viewW, viewH, extrudeFn, sprites);

    const stairsCol = Math.floor(this.stairsPosition.x / TILE_SIZE);
    const stairsRow = Math.floor(this.stairsPosition.y / TILE_SIZE);
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (r === stairsRow && c === stairsCol) {
          continue;
        }
        if (this.tiles[r][c] && this.tiles[r][c].type === 0) {
          const x = c * TILE_SIZE;
          const y = r * TILE_SIZE;
          if (this.isTown) {
            if (this.grassTileImage && this.grassTileImage.complete && this.grassTileImage.naturalWidth > 0) {
              ctx.drawImage(this.grassTileImage, c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
              continue;
            }
            ctx.fillStyle = ((r + c) % 2 === 0) ? '#2d5a27' : '#34682d';
          } else {
            ctx.fillStyle = ((r + c) % 2 === 0) ? MAP_COLORS.floorEven : MAP_COLORS.floorOdd;
          }
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

          // 3D beveled stone flagstone edges
          ctx.fillStyle = MAP_COLORS.floorBevelLight;
          ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 2);
          ctx.fillRect(x + 1, y + 1, 2, TILE_SIZE - 2);
          ctx.fillStyle = MAP_COLORS.floorBevelDark;
          ctx.fillRect(x + 1, y + TILE_SIZE - 3, TILE_SIZE - 2, 2);
          ctx.fillRect(x + TILE_SIZE - 3, y + 1, 2, TILE_SIZE - 2);

          // Soft ambient-occlusion shadow where walls meet the floor
          if (r - 1 >= 0 && this.isSolidTile(r - 1, c)) {
            ctx.fillStyle = MAP_COLORS.floorShadow;
            ctx.fillRect(x, y, TILE_SIZE, 8);
          }
          if (c - 1 >= 0 && this.isSolidTile(r, c - 1)) {
            ctx.fillStyle = MAP_COLORS.floorShadow;
            ctx.fillRect(x, y, 6, TILE_SIZE);
          }
        }
      }
    }

  }

  renderStairsUp(ctx, camX, camY, viewW, viewH, extrudeFn = null) {
    if (!this.upStairsPosition) {
      return;
    }
    const ux = Math.floor(this.upStairsPosition.x / TILE_SIZE) * TILE_SIZE;
    const uy = Math.floor(this.upStairsPosition.y / TILE_SIZE) * TILE_SIZE;
    if (ux + TILE_SIZE < camX || ux > camX + viewW || uy + TILE_SIZE < camY || uy > camY + viewH) {
      return;
    }
    const stepColors = ['#101622', '#1a2230', '#252e3e', '#303b4d', '#3b485c', '#475569'];
    for (let step = 5; step >= 0; step--) {
      const factor = (5 - step) * (WALL_EXTRUDE / 5);
      const syStep = uy + step * 8;
      const p = extrudeFn ? extrudeFn(ux, syStep, factor) : { x: ux, y: syStep };
      ctx.fillStyle = stepColors[step];
      ctx.fillRect(p.x, p.y, TILE_SIZE, 9);
    }
  }

  renderStairsDown(ctx, camX, camY, viewW, viewH, extrudeFn = null) {
    const sx = Math.floor(this.stairsPosition.x / TILE_SIZE) * TILE_SIZE;
    const sy = Math.floor(this.stairsPosition.y / TILE_SIZE) * TILE_SIZE;
    if (sx + TILE_SIZE < camX || sx > camX + viewW || sy + TILE_SIZE < camY || sy > camY + viewH) {
      return;
    }
    ctx.fillStyle = '#000000';
    ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
    const stepColors = ['#475569', '#334155', '#1e293b', '#131b2b', '#0b101b', '#06090f'];
    for (let step = 5; step >= 0; step--) {
      const factor = -step * (WALL_EXTRUDE / 5);
      const syStep = sy + step * 8;
      const p = extrudeFn ? extrudeFn(sx, syStep, factor) : { x: sx, y: syStep };
      ctx.fillStyle = stepColors[step];
      ctx.fillRect(p.x, p.y, TILE_SIZE, 9);
    }
  }

  drawQuad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  renderWallSidesTile(ctx, r, c, centerX, centerY, extrude) {
    if (!this.tiles[r][c] || this.tiles[r][c].type !== 1) {
      return;
    }
    const x = c * TILE_SIZE;
    const y = r * TILE_SIZE;
    const rx = x + (x - centerX) * extrude;
    const ry = y + (y - centerY) * extrude;
    const rw = TILE_SIZE * (1 + extrude);
    const rh = TILE_SIZE * (1 + extrude);

    if (r + 1 < this.rows && this.tiles[r + 1][c] && this.tiles[r + 1][c].type === 0 && y + TILE_SIZE < centerY) {
      this.drawQuad(ctx, x, y + TILE_SIZE, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx, ry + rh, MAP_COLORS.wallSideNS);
    }
    if (r - 1 >= 0 && this.tiles[r - 1][c] && this.tiles[r - 1][c].type === 0 && y > centerY) {
      this.drawQuad(ctx, x, y, x + TILE_SIZE, y, rx + rw, ry, rx, ry, MAP_COLORS.wallSideNS);
    }
    if (c - 1 >= 0 && this.tiles[r][c - 1] && this.tiles[r][c - 1].type === 0 && x > centerX) {
      this.drawQuad(ctx, x, y, x, y + TILE_SIZE, rx, ry + rh, rx, ry, MAP_COLORS.wallSideEW);
    }
    if (c + 1 < this.cols && this.tiles[r][c + 1] && this.tiles[r][c + 1].type === 0 && x + TILE_SIZE < centerX) {
      this.drawQuad(ctx, x + TILE_SIZE, y, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx + rw, ry, MAP_COLORS.wallSideEW);
    }
  }

  renderWallSidesViewport(ctx, camX, camY, viewW, viewH, onTile = null, extrudeFn = null) {
    const pad = 2;
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - pad);
    const maxCol = Math.min(this.cols - 1, Math.floor((camX + viewW) / TILE_SIZE) + pad);
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - pad);
    const maxRow = Math.min(this.rows - 1, Math.floor((camY + viewH) / TILE_SIZE) + pad);

    const centerX = camX + viewW / 2;
    const centerY = camY + viewH / 2;
    const extrude = WALL_EXTRUDE;
    ctx.lineWidth = 1;
    const camCol = Math.max(minCol, Math.min(maxCol, Math.floor(centerX / TILE_SIZE)));
    const camRow = Math.max(minRow, Math.min(maxRow, Math.floor(centerY / TILE_SIZE)));
    const upCol = this.upStairsPosition ? Math.floor(this.upStairsPosition.x / TILE_SIZE) : -1;
    const upRow = this.upStairsPosition ? Math.floor(this.upStairsPosition.y / TILE_SIZE) : -1;

    const renderRow = (r) => {
      for (let c = minCol; c < camCol; c++) {
        this.renderWallSidesTile(ctx, r, c, centerX, centerY, extrude);
        if (r === upRow && c === upCol) {
          this.renderStairsUp(ctx, camX, camY, viewW, viewH, extrudeFn);
        }
        if (onTile) {
          onTile(r, c);
        }
      }
      for (let c = maxCol; c >= camCol; c--) {
        this.renderWallSidesTile(ctx, r, c, centerX, centerY, extrude);
        if (r === upRow && c === upCol) {
          this.renderStairsUp(ctx, camX, camY, viewW, viewH, extrudeFn);
        }
        if (onTile) {
          onTile(r, c);
        }
      }
    };

    for (let r = minRow; r < camRow; r++) {
      renderRow(r);
    }
    for (let r = maxRow; r >= camRow; r--) {
      renderRow(r);
    }
  }

  renderRoofsViewport(ctx, camX, camY, viewW, viewH, extrudeFn = null, sprites = null) {
    const pad = 2;
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - pad);
    const maxCol = Math.min(this.cols - 1, Math.floor((camX + viewW) / TILE_SIZE) + pad);
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - pad);
    const maxRow = Math.min(this.rows - 1, Math.floor((camY + viewH) / TILE_SIZE) + pad);

    const centerX = camX + viewW / 2;
    const centerY = camY + viewH / 2;
    const extrude = WALL_EXTRUDE;
    ctx.lineWidth = 0.5;

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (!this.tiles[r][c] || this.tiles[r][c].type !== 1) {
          continue;
        }
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const rx = x + (x - centerX) * extrude;
        const ry = y + (y - centerY) * extrude;
        const rw = TILE_SIZE * (1 + extrude);
        const rh = TILE_SIZE * (1 + extrude);

        ctx.fillStyle = MAP_COLORS.wallTop;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = MAP_COLORS.wallTopBorder;
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }
  }
}
