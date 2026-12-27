/**
 * DRPG — Frame & Render Profiler
 */
import { USE_TEST_DUNGEON } from './test_dungeon.js';

export class Profiler {
  constructor() {
    /** @type {number} */
    this.tickStart = 0;
    /** @type {number} */
    this.afterUpdate = 0;
    /** @type {number} */
    this.lastUpdateMs = 0;
    /** @type {number} */
    this.lastRenderMs = 0;
    /** @type {number} */
    this.lastFloorMs = 0;
    /** @type {number} */
    this.lastRaycastMs = 0;
    /** @type {number} */
    this.lastCorpsesMs = 0;
    /** @type {number} */
    this.lastObjectsMs = 0;
    /** @type {number} */
    this.lastTickMs = 0;
    /** @type {number} */
    this.fpsFrames = 0;
    /** @type {number} */
    this.fpsLastTime = 0;
    /** @type {number} */
    this.fps = 0;
  }

  recordStart() {
    if (!USE_TEST_DUNGEON) {
      return;
    }
    this.tickStart = performance.now();
  }

  recordAfterUpdate() {
    if (!USE_TEST_DUNGEON) {
      return;
    }
    this.afterUpdate = performance.now();
  }

  /**
   * Resets per-frame render sub-timings at the start of a render pass.
   */
  resetRenderTimings() {
    this.lastFloorMs = 0;
    this.lastRaycastMs = 0;
    this.lastCorpsesMs = 0;
    this.lastObjectsMs = 0;
  }

  /**
   * Finishes timing the current frame and updates `fpsLabel` every 500ms.
   * @param {number} timestamp
   * @param {?Element} fpsLabel
   */
  recordEnd(timestamp, fpsLabel) {
    if (!USE_TEST_DUNGEON) {
      return;
    }
    const tickEnd = performance.now();
    this.lastUpdateMs = this.afterUpdate - this.tickStart;
    this.lastRenderMs = tickEnd - this.afterUpdate;
    this.lastTickMs = tickEnd - this.tickStart;
    this.fpsFrames += 1;
    if (!this.fpsLastTime) {
      this.fpsLastTime = timestamp;
      this.fps = 0;
      return;
    }
    if (timestamp - this.fpsLastTime < 500) {
      return;
    }
    this.fps = Math.round((this.fpsFrames * 1000) / (timestamp - this.fpsLastTime));
    this.fpsFrames = 0;
    this.fpsLastTime = timestamp;
    if (fpsLabel) {
      fpsLabel.textContent =
        `FPS: ${this.fps} | upd: ${this.lastUpdateMs.toFixed(1)}ms | rnd: ${this.lastRenderMs.toFixed(1)}ms | flr: ${this.lastFloorMs.toFixed(1)}ms | ray: ${this.lastRaycastMs.toFixed(1)}ms | crp: ${this.lastCorpsesMs.toFixed(1)}ms | obj: ${this.lastObjectsMs.toFixed(1)}ms | tick: ${this.lastTickMs.toFixed(1)}ms`;
    }
  }
}
