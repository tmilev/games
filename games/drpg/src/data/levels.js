/**
 * DRPG — Level & Custom Room Specs
 * Defines per-floor level specs including mandatory custom rooms.
 */

/**
 * @typedef {{
 *   id: string,
 *   layout: !Array<string>,
 *   legend: (!Object<string, !Object>|undefined),
 *   skipRandomObjects: (boolean|undefined),
 *   skipRandomEnemies: (boolean|undefined)
 * }}
 */
export let RoomSpec;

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
    mandatoryCustomRooms: []
  }
};

/**
 * @param {number} floorNumber
 * @return {?LevelSpec}
 */
export function getLevelSpec(floorNumber) {
  return LEVEL_SPECS[floorNumber] || null;
}
