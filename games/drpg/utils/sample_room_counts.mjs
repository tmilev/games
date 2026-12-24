#!/usr/bin/env node
/**
 * Samples DungeonMap room generation across N seeds and prints min, max, and average room counts.
 * Usage: node games/drpg/utils/sample_room_counts.mjs [--seeds=100] [--floor=1]
 */

import { DungeonMap, MAP_COLS, MAP_ROWS } from '../src/map.js';
import { getLevelSpec } from '../src/data/levels.js';

/**
 * Samples generated room counts across `numSeeds` deterministic seeds on `floor`.
 *
 * @param {number} numSeeds
 * @param {number} floor
 * @return {{ numSeeds: number, floor: number, avg: number, min: number, max: number }}
 */
export function sampleRoomCounts(numSeeds = 100, floor = 1) {
  let total = 0;
  let min = Infinity;
  let max = -Infinity;
  const levelSpec = getLevelSpec(floor);
  for (let i = 1; i <= numSeeds; i++) {
    const map = new DungeonMap(MAP_COLS, MAP_ROWS, i * 1337, 1);
    map.generate(false, false, levelSpec, floor);
    const count = map.rooms.length;
    total += count;
    if (count < min) {
      min = count;
    }
    if (count > max) {
      max = count;
    }
  }
  return { numSeeds, floor, avg: total / numSeeds, min, max };
}

/**
 * Samples generated room counts on floor 13 (which includes its mandatory large custom room).
 *
 * @param {number} numSeeds
 * @return {{ numSeeds: number, floor: number, avg: number, min: number, max: number }}
 */
export function sampleFloor13RoomCounts(numSeeds = 100) {
  return sampleRoomCounts(numSeeds, 13);
}

function parseIntArg(prefix, fallback) {
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg.startsWith(prefix)) {
      const parsed = Number.parseInt(arg.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return fallback;
}

function main() {
  const numSeeds = parseIntArg('--seeds=', 100);
  const floor = parseIntArg('--floor=', 1);
  const stats = sampleRoomCounts(numSeeds, floor);
  console.log(`Sampled ${stats.numSeeds} seeds on floor ${stats.floor} (${MAP_COLS}x${MAP_ROWS}):`);
  console.log(`  avg=${stats.avg.toFixed(2)}, min=${stats.min}, max=${stats.max}`);

  const floor13Stats = sampleFloor13RoomCounts(numSeeds);
  console.log(`Sampled ${floor13Stats.numSeeds} seeds on floor 13 with levelSpec (${MAP_COLS}x${MAP_ROWS}):`);
  console.log(`  avg=${floor13Stats.avg.toFixed(2)}, min=${floor13Stats.min}, max=${floor13Stats.max}`);
}

main();
