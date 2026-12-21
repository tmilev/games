/**
 * DRPG — Room
 * Represents a rectangular dungeon room in tile coordinates.
 */

export const TILE_SIZE = 48;
export const ENEMY_AGGRO_RADIUS = 320;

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
