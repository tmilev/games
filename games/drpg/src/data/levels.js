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
  3: {
    floor: 3,
    mandatoryCustomRooms: [ROOM_SPECS['vault_floor_3']]
  },
  6: {
    floor: 6,
    mandatoryCustomRooms: [ROOM_SPECS['vault_floor_6']]
  },
  9: {
    floor: 9,
    mandatoryCustomRooms: [ROOM_SPECS['vault_floor_9_burning'], ROOM_SPECS['vault_floor_9_poisonous']]
  },
  12: {
    floor: 12,
    mandatoryCustomRooms: [ROOM_SPECS['vault_floor_12']]
  },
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
