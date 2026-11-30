/**
 * DRPG — Dungeon Action RPG
 * Zero-dependency 2D Canvas engine using ES6 classes.
 */

export const TILE_SIZE = 48;
export const MAP_COLS = 120;
export const MAP_ROWS = 90;
export const WALL_EXTRUDE = 0.09;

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

export class Room {
  constructor(x, y, w, h = w) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.cx = Math.floor(x + w / 2);
    this.cy = Math.floor(y + h / 2);
  }

  overlaps(other, padding = 1) {
    return this.x <= other.x + other.w + padding &&
           this.x + this.w + padding >= other.x &&
           this.y <= other.y + other.h + padding &&
           this.y + this.h + padding >= other.y;
  }

  centerPixel() {
    return {
      x: this.cx * TILE_SIZE + TILE_SIZE / 2,
      y: this.cy * TILE_SIZE + TILE_SIZE / 2
    };
  }

  randomFloorPixel() {
    return {
      x: (this.x + 1 + Math.random() * (this.w - 2)) * TILE_SIZE,
      y: (this.y + 1 + Math.random() * (this.h - 2)) * TILE_SIZE
    };
  }
}

export class DungeonMap {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.tiles = [];
    this.rooms = [];
    this.torches = [];
    this.torches = [];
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
    this.torches = [];

    const maxRooms = 26;
    for (let i = 0; i < maxRooms; i++) {
      const w = 5 + Math.floor(Math.random() * 5);
      const h = 5 + Math.floor(Math.random() * 4);
      const x = 1 + Math.floor(Math.random() * (this.cols - w - 2));
      const y = 1 + Math.floor(Math.random() * (this.rows - h - 2));

      const room = new Room(x, y, w, h);

      let overlaps = false;
      for (let j = 0; j < this.rooms.length; j++) {
        if (room.overlaps(this.rooms[j], 1)) {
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
        // Place wall-mounted torches on non-wall floor tiles that have an adjacent north wall
        const candidateCols = room.w >= 6 ? [room.x + 1, room.x + room.w - 2] : [room.x + 1];
        for (let k = 0; k < candidateCols.length; k++) {
          const tc = candidateCols[k];
          const tr = room.y;
          if (!this.isSolidTile(tr, tc) && this.isSolidTile(tr - 1, tc)) {
            this.torches.push({
              x: tc * TILE_SIZE + TILE_SIZE / 2,
              y: tr * TILE_SIZE + 8
            });
          }
        }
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

  hasNeighborFloor(r, c) {
    return !this.isSolidTile(r - 1, c) || !this.isSolidTile(r + 1, c) ||
           !this.isSolidTile(r, c - 1) || !this.isSolidTile(r, c + 1);
  }

  isSolidAtPixel(px, py) {
    const c = Math.floor(px / TILE_SIZE);
    const r = Math.floor(py / TILE_SIZE);
    return this.isSolidTile(r, c);
  }

  renderFloorViewport(ctx, camX, camY, viewW, viewH) {
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const maxCol = Math.min(this.cols - 1, Math.floor((camX + viewW) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const maxRow = Math.min(this.rows - 1, Math.floor((camY + viewH) / TILE_SIZE));

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (this.tiles[r][c] === 0) {
          const x = c * TILE_SIZE;
          const y = r * TILE_SIZE;
          ctx.fillStyle = ((r + c) % 2 === 0) ? MAP_COLORS.floorEven : MAP_COLORS.floorOdd;
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

          // 3D beveled stone flagstone edges
          ctx.fillStyle = MAP_COLORS.floorBevelLight;
          ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 2);
          ctx.fillRect(x + 1, y + 1, 2, TILE_SIZE - 2);
          ctx.fillStyle = MAP_COLORS.floorBevelDark;
          ctx.fillRect(x + 1, y + TILE_SIZE - 3, TILE_SIZE - 2, 2);
          ctx.fillRect(x + TILE_SIZE - 3, y + 1, 2, TILE_SIZE - 2);

          // Soft ambient-occlusion shadow where walls meet the floor
          if (r - 1 >= 0 && this.tiles[r - 1][c] === 1) {
            ctx.fillStyle = MAP_COLORS.floorShadow;
            ctx.fillRect(x, y, TILE_SIZE, 8);
          }
          if (c - 1 >= 0 && this.tiles[r][c - 1] === 1) {
            ctx.fillStyle = MAP_COLORS.floorShadow;
            ctx.fillRect(x, y, 6, TILE_SIZE);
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

  renderWallSidesViewport(ctx, camX, camY, viewW, viewH) {
    const pad = 2;
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - pad);
    const maxCol = Math.min(this.cols - 1, Math.floor((camX + viewW) / TILE_SIZE) + pad);
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - pad);
    const maxRow = Math.min(this.rows - 1, Math.floor((camY + viewH) / TILE_SIZE) + pad);

    const centerX = camX + viewW / 2;
    const centerY = camY + viewH / 2;
    const extrude = WALL_EXTRUDE;

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (this.tiles[r][c] !== 1) {
          continue;
        }
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const rx = x + (x - centerX) * extrude;
        const ry = y + (y - centerY) * extrude;
        const rw = TILE_SIZE * (1 + extrude);
        const rh = TILE_SIZE * (1 + extrude);

        if (r + 1 < this.rows && this.tiles[r + 1][c] === 0) {
          this.drawQuad(ctx, x, y + TILE_SIZE, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx, ry + rh, MAP_COLORS.wallSideNS);
        }
        if (r - 1 >= 0 && this.tiles[r - 1][c] === 0) {
          this.drawQuad(ctx, x, y, x + TILE_SIZE, y, rx + rw, ry, rx, ry, MAP_COLORS.wallSideNS);
        }
        if (c - 1 >= 0 && this.tiles[r][c - 1] === 0) {
          this.drawQuad(ctx, x, y, x, y + TILE_SIZE, rx, ry + rh, rx, ry, MAP_COLORS.wallSideEW);
        }
        if (c + 1 < this.cols && this.tiles[r][c + 1] === 0) {
          this.drawQuad(ctx, x + TILE_SIZE, y, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx + rw, ry, MAP_COLORS.wallSideEW);
        }
      }
    }
  }

  renderWallRoofsViewport(ctx, camX, camY, viewW, viewH) {
    const pad = 2;
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - pad);
    const maxCol = Math.min(this.cols - 1, Math.floor((camX + viewW) / TILE_SIZE) + pad);
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - pad);
    const maxRow = Math.min(this.rows - 1, Math.floor((camY + viewH) / TILE_SIZE) + pad);

    const centerX = camX + viewW / 2;
    const centerY = camY + viewH / 2;
    const extrude = WALL_EXTRUDE;

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (this.tiles[r][c] !== 1) {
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
