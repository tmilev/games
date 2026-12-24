/**
 * DRPG — Room Specs Library
 * Reusable ASCII-art RoomSpec definitions for special dungeon rooms.
 */

/**
 * @typedef {{
 *   id: string,
 *   layout: !Array<string>,
 *   legend: (!Object<string, !Object>|undefined),
 *   skipRandomObjects: (boolean|undefined),
 *   skipRandomEnemies: (boolean|undefined),
 *   remaining_mob_count_to_unlock: (number|undefined)
 * }}
 */
export let RoomSpec;

/** @type {!RoomSpec} */
export const FINAL_BOSS_ROOM_SPEC = {
  id: 'final_boss_sanctum',
  layout: [
    '#####################',
    '#T_________________T#',
    '#___________________#',
    '#_____F_______P_____#',
    '#_________M_________#',
    '#___I___________I___#',
    '#T_________________T#',
    '#___________________#',
    '#___________________#',
    '#___________________#',
    '#___I___________I___#',
    '#___________________#',
    '#___________________#',
    '#___________________#',
    '#T_________________T#',
    '##########Q##########'
  ],
  legend: {
    'M': { tile: '_', marker: 'demonic_master_craftsman' },
    'F': { tile: '_', marker: 'demonic_burning_daughter' },
    'P': { tile: '_', marker: 'demonic_poisonous_daughter' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  remaining_mob_count_to_unlock: 3
};

/** @type {!Object<string, !RoomSpec>} */
export const ROOM_SPECS = {
  'final_boss_sanctum': FINAL_BOSS_ROOM_SPEC
};
