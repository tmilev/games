/**
 * DRPG — Chunked Static Floor Cache
 */
import { DungeonMap } from './map.js';
import { TILE_SIZE } from './room.js';

/** @const {number} */
export const FLOOR_CHUNK_TILES = 16;
/** @const {number} Half-diagonal of the largest (48px boss) corpse rotated 45deg. */
const MAX_CORPSE_HALF_EXTENT = 34;

export class FloorChunk {
  /**
   * @param {!HTMLCanvasElement} canvas
   * @param {boolean=} dirty
   */
  constructor(canvas, dirty = false) {
    /** @type {!HTMLCanvasElement} */
    this.canvas = canvas;
    /** @type {boolean} */
    this.dirty = dirty;
  }
}

export class FloorChunkCache {
  constructor() {
    /** @type {?DungeonMap} */
    this.map = null;
    /** @type {number} */
    this.floor = -1;
    /** @type {number} */
    this.quality = -1;
    /** @type {number} */
    this.syncedLoweredWallCount = 0;
    /** @type {number} */
    this.syncedCorpseCount = 0;
    /** @type {!Map<string, !FloorChunk>} */
    this.chunks = new Map();
  }

  /**
   * @param {number} chunkRow
   * @param {number} chunkCol
   * @return {string}
   */
  key(chunkRow, chunkCol) {
    return `${chunkRow},${chunkCol}`;
  }

  /**
   * Returns the cached `FloorChunk` for `(chunkRow, chunkCol)`, or `null` if not yet allocated.
   * @param {number} chunkRow
   * @param {number} chunkCol
   * @return {?FloorChunk}
   */
  get(chunkRow, chunkCol) {
    return this.chunks.get(this.key(chunkRow, chunkCol)) || null;
  }

  /**
   * Returns the cached `FloorChunk` for `(chunkRow, chunkCol)`, creating a dirty one if missing.
   * @param {number} chunkRow
   * @param {number} chunkCol
   * @return {!FloorChunk}
   */
  getOrCreate(chunkRow, chunkCol) {
    const key = this.key(chunkRow, chunkCol);
    const entry = this.chunks.get(key);
    if (entry) {
      return entry;
    }
    const newChunk = this.set(chunkRow, chunkCol, /** @type {!HTMLCanvasElement} */ (document.createElement('canvas')));
    newChunk.dirty = true;
    return newChunk;
  }

  /**
   * Stores a clean baked offscreen canvas for `(chunkRow, chunkCol)`.
   * @param {number} chunkRow
   * @param {number} chunkCol
   * @param {!HTMLCanvasElement} canvas
   * @return {!FloorChunk}
   */
  set(chunkRow, chunkCol, canvas) {
    const newChunk = new FloorChunk(canvas, false);
    this.chunks.set(this.key(chunkRow, chunkCol), newChunk);
    return newChunk;
  }

  /**
   * Marks the cached chunk at `(chunkRow, chunkCol)` dirty so its canvas is reused on next bake.
   * @param {number} chunkRow
   * @param {number} chunkCol
   */
  invalidate(chunkRow, chunkCol) {
    const entry = this.chunks.get(this.key(chunkRow, chunkCol));
    if (entry) {
      entry.dirty = true;
    }
  }

  /**
   * Invalidates all cached chunks overlapping `[x - radius, x + radius] × [y - radius, y + radius]`
   * in world pixel coordinates.
   * @param {number} x
   * @param {number} y
   * @param {number} radius
   */
  invalidateAtPixelCoordinates(x, y, radius) {
    const chunkPx = FLOOR_CHUNK_TILES * TILE_SIZE;
    const minCr = Math.floor((y - radius) / chunkPx);
    const maxCr = Math.floor((y + radius) / chunkPx);
    const minCc = Math.floor((x - radius) / chunkPx);
    const maxCc = Math.floor((x + radius) / chunkPx);
    for (let cr = minCr; cr <= maxCr; cr++) {
      for (let cc = minCc; cc <= maxCc; cc++) {
        this.invalidate(cr, cc);
      }
    }
  }

  /**
   * Invalidates cached chunks for any newly lowered gate wall coordinates on `map`.
   * @param {!DungeonMap} map
   */
  invalidateDueToNewlyLoweredWalls(map) {
    const lowered = map.loweredWallCoords;
    if (lowered.length <= this.syncedLoweredWallCount) {
      return;
    }
    for (let i = this.syncedLoweredWallCount; i < lowered.length; i++) {
      const coord = lowered[i];
      this.invalidate(
        Math.floor(coord[0] / FLOOR_CHUNK_TILES),
        Math.floor(coord[1] / FLOOR_CHUNK_TILES)
      );
    }
    this.syncedLoweredWallCount = lowered.length;
  }

  /**
   * Invalidates cached chunks overlapping any newly spawned corpses.
   * @param {!Array<?>} corpses
   */
  invalidateDueToNewCorpses(corpses) {
    if (corpses.length <= this.syncedCorpseCount) {
      return;
    }
    for (let i = this.syncedCorpseCount; i < corpses.length; i++) {
      const corpse = corpses[i];
      this.invalidateAtPixelCoordinates(corpse.x, corpse.y, MAX_CORPSE_HALF_EXTENT);
    }
    this.syncedCorpseCount = corpses.length;
  }

  /**
   * Synchronizes cache state against `(map, floor, quality, corpses)` and invalidates dirty chunks.
   * @param {!DungeonMap} map
   * @param {number} floor
   * @param {number} quality
   * @param {!Array<?>} corpses
   */
  sync(map, floor, quality, corpses) {
    if (this.map !== map || this.floor !== floor) {
      this.chunks.clear();
      this.map = map;
      this.floor = floor;
      this.quality = quality;
      this.syncedLoweredWallCount = 0;
      this.syncedCorpseCount = 0;
    } else if (this.quality !== quality) {
      for (const entry of this.chunks.values()) {
        entry.dirty = true;
      }
      this.quality = quality;
    }
    this.invalidateDueToNewlyLoweredWalls(map);
    this.invalidateDueToNewCorpses(corpses);
  }
}
