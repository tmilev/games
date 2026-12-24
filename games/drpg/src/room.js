/**
 * DRPG — Room
 * Represents a rectangular dungeon room in tile coordinates.
 */

import { RoomSpec } from './data/room_specs.js';

export const TILE_SIZE = 48;
export const ENEMY_AGGRO_RADIUS = 320;

export class Room {
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number=} h
   * @param {?RoomSpec=} customSpec
   */
  constructor(x, y, w, h = w, customSpec = null) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.cx = Math.floor(x + w / 2);
    this.cy = Math.floor(y + h / 2);
    /** @type {?RoomSpec} */
    this.customSpec = customSpec;
    /** @type {boolean} */
    this.isCustom = Boolean(customSpec);
    /** @type {?{ col: number, row: number }} */
    this.connectivityTarget = null;
    /** @type {!Array<{ col: number, row: number }>} */
    this.connectivityPoints = [];
  }

  /**
   * Returns `{ col, row }` to connect this room to (entry point if set, otherwise room center).
   * @return {{ col: number, row: number }}
   */
  getConnectivityTarget() {
    return this.connectivityTarget || { col: this.cx, row: this.cy };
  }

  /**
   * Returns candidate corridor connection points for this room:
   * - For custom rooms: `connectivityTarget` (if set) followed by `connectivityPoints` stamped from `'C'` tiles.
   * - For regular rooms: the room center `{ col: this.cx, row: this.cy }`.
   * @return {!Array<{ col: number, row: number }>}
   */
  getRoomConnectivityPoints() {
    if (!this.isCustom) {
      return [{ col: this.cx, row: this.cy }];
    }
    const points = [];
    if (this.connectivityTarget) {
      points.push(this.connectivityTarget);
    }
    for (let i = 0; i < this.connectivityPoints.length; i++) {
      points.push(this.connectivityPoints[i]);
    }
    return points;
  }

  /**
   * Serializes core geometric fields without duplicating `customSpec` in save JSON.
   * @override
   * @return {{ x: number, y: number, w: number, h: number, cx: number, cy: number }}
   */
  toJSON() {
    return { x: this.x, y: this.y, w: this.w, h: this.h, cx: this.cx, cy: this.cy };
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
