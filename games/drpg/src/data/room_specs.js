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
    'C..........C..........C',
    '.IIIIIIIIIIIIIIIIIIIII.',
    '.IT_________________TI.',
    '.I___________________I.',
    '.I_____F_______P_____I.',
    '.I_________M_________I.',
    '.I___I___________I___I.',
    '.IT_________________TI.',
    '.I___________________I.',
    'CI___________________IC',
    '.I___________________I.',
    '.I___I___________I___I.',
    '.I___________________I.',
    '.I___________________I.',
    '.I___________________I.',
    '.IT_________________TI.',
    '.IIIIIIIIIGGGIIIIIIIII.',
    '.........L.............',
    'C..........C..........C'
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
