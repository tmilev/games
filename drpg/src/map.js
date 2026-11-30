/**
 * DRPG — Dungeon Action RPG
 * Zero-dependency 2D Canvas engine using ES6 classes.
 */

export const TILE_SIZE = 48;
export const MAP_COLS = 120;
export const MAP_ROWS = 90;

export const MAP_COLORS = {
  floorEven: '#1c2230',
  floorOdd: '#181e2b',
  floorGrid: 'rgba(255,255,255,0.03)',
  wallTop: '#334155',
  wallBase: '#1e293b',
  wallDeep: '#0f131c',
  stairsBg: '#f59e0b',
  stairsStep: '#0f172a'
};

export class DungeonMap {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.tiles = [];
    this.rooms = [];
    this.stairsPos = { x: 0, y: 0 };
    this.generate();
  }

  generate() {
    this.tiles = [];
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        row.push(1); // 1 = wall, 0 = floor
      }
      this.tiles.push(row);
    }
    this.rooms = [];

    const maxRooms = 26;
    for (let i = 0; i < maxRooms; i++) {
      const w = 5 + Math.floor(Math.random() * 5);
      const h = 5 + Math.floor(Math.random() * 4);
      const x = 1 + Math.floor(Math.random() * (this.cols - w - 2));
      const y = 1 + Math.floor(Math.random() * (this.rows - h - 2));

      const room = {
        x, y, w, h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2)
      };

      let overlaps = false;
      for (let j = 0; j < this.rooms.length; j++) {
        const other = this.rooms[j];
        if (x <= other.x + other.w + 1 && x + w + 1 >= other.x &&
            y <= other.y + other.h + 1 && y + h + 1 >= other.y) {
          overlaps = true;
          break;
        }
      }

      if (!overlaps) {
        this.carveRoom(room);
        if (this.rooms.length > 0) {
          const prev = this.rooms[this.rooms.length - 1];
          this.carveCorridor(prev.cx, prev.cy, room.cx, room.cy);
        }
        this.rooms.push(room);
      }
    }

    const lastRoom = this.rooms[this.rooms.length - 1];
    this.stairsPos = {
      x: lastRoom.cx * TILE_SIZE + TILE_SIZE / 2,
      y: lastRoom.cy * TILE_SIZE + TILE_SIZE / 2
    };
  }

  carveRoom(room) {
    for (let r = room.y; r < room.y + room.h; r++) {
      for (let c = room.x; c < room.x + room.w; c++) {
        this.tiles[r][c] = 0;
      }
    }
  }

  carveCorridor(x1, y1, x2, y2) {
    let cx = x1;
    let cy = y1;
    while (cx !== x2) {
      this.tiles[cy][cx] = 0;
      cx += cx < x2 ? 1 : -1;
    }
    while (cy !== y2) {
      this.tiles[cy][cx] = 0;
      cy += cy < y2 ? 1 : -1;
    }
    this.tiles[cy][cx] = 0;
  }

  isSolidTile(r, c) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
      return true;
    }
    return this.tiles[r][c] === 1;
  }

  isSolidAtPixel(px, py) {
    const c = Math.floor(px / TILE_SIZE);
    const r = Math.floor(py / TILE_SIZE);
    return this.isSolidTile(r, c);
  }

  renderViewport(ctx, camX, camY, viewW, viewH) {
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const maxCol = Math.min(this.cols - 1, Math.floor((camX + viewW) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const maxRow = Math.min(this.rows - 1, Math.floor((camY + viewH) / TILE_SIZE));

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        if (this.tiles[r][c] === 0) {
          ctx.fillStyle = ((r + c) % 2 === 0) ? MAP_COLORS.floorEven : MAP_COLORS.floorOdd;
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          ctx.strokeStyle = MAP_COLORS.floorGrid;
          ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
        } else {
          const hasFloorBelow = (r + 1 < this.rows && this.tiles[r + 1][c] === 0);
          if (hasFloorBelow) {
            ctx.fillStyle = MAP_COLORS.wallTop;
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            ctx.fillStyle = MAP_COLORS.wallBase;
            ctx.fillRect(x, y + TILE_SIZE - 12, TILE_SIZE, 12);
          } else {
            ctx.fillStyle = MAP_COLORS.wallDeep;
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          }
        }
      }
    }

    // Draw stairs down if visible in viewport
    const sx = this.stairsPos.x - 16;
    const sy = this.stairsPos.y - 16;
    if (sx + 32 >= camX && sx <= camX + viewW && sy + 32 >= camY && sy <= camY + viewH) {
      ctx.fillStyle = MAP_COLORS.stairsBg;
      ctx.fillRect(sx, sy, 32, 32);
      ctx.fillStyle = MAP_COLORS.stairsStep;
      for (let step = 0; step < 4; step++) {
        ctx.fillRect(sx + 4, sy + 4 + step * 7, 24 - step * 3, 4);
      }
    }
  }
}
