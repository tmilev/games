/**
 * DRPG — Room Specs Library
 * Reusable ASCII-art RoomSpec definitions for special dungeon rooms.
 */

/**
 * @typedef {{
 *   type: string,
 *   questId: (string|undefined),
 *   count: (number|undefined),
 *   enemyKind: (string|undefined),
 *   maxAlive: (number|undefined),
 *   blockedMessage: (string|undefined)
 * }}
 */
export let UnlockStep;

/**
 * @typedef {{
 *   id: string,
 *   layout: !Array<string>,
 *   legend: (!Object<string, !Object>|undefined),
 *   skipRandomObjects: (boolean|undefined),
 *   skipRandomEnemies: (boolean|undefined),
 *   remaining_mob_count_to_unlock: (number|undefined),
 *   unlockSteps: (!Array<!UnlockStep>|undefined)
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
    'IIIIIIIIIGGGIIIIIIIII',
    '........L............'
  ],
  legend: {
    'M': { tile: '_', marker: 'demonic_master_craftsman' },
    'F': { tile: '_', marker: 'demonic_burning_daughter' },
    'P': { tile: '_', marker: 'demonic_poisonous_daughter' },
    'L': { tile: '.', object: 'lever' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  unlockSteps: [
    { type: 'remaining_mobs', maxAlive: 3, blockedMessage: 'This lever demands sacrifice.' },
    { type: 'lever', count: 1 }
  ]
};

/** @type {!Object<string, !RoomSpec>} */
export const ROOM_SPECS = {
  'final_boss_sanctum': FINAL_BOSS_ROOM_SPEC
};
