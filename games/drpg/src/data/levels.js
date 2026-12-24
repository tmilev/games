/**
 * DRPG — Level & Custom Room Specs
 * Defines per-floor level specs including mandatory custom rooms.
 */

import { RoomSpec, ROOM_SPECS } from './room_specs.js';

/**
 * @typedef {{
 *   floor: number,
 *   isFinalFloor: (boolean|undefined),
 *   mandatoryCustomRooms: (!Array<!RoomSpec>|undefined)
 * }}
 */
export let LevelSpec;

/** @type {!Object<number, !LevelSpec>} */
export const LEVEL_SPECS = {
  13: {
    floor: 13,
    isFinalFloor: true,
    mandatoryCustomRooms: [ROOM_SPECS['final_boss_sanctum']]
  }
};

/**
 * @param {number} floorNumber
 * @return {?LevelSpec}
 */
export function getLevelSpec(floorNumber) {
  return LEVEL_SPECS[floorNumber] || null;
}
