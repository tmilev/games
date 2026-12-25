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

/** @type {!RoomSpec} */
export const VAULT_FLOOR_3_SPEC = {
  id: 'vault_floor_3',
  layout: [
    'C....C....C',
    '.IIIIIIIII.',
    '.IT_____TI.',
    '.I___R___I.',
    '.I_E___E_I.',
    'CI_R___R_IC',
    '.I_______I.',
    '.I_______I.',
    '.IT_____TI.',
    '.IIIIGIIII.',
    'C....C....C'
  ],
  legend: {
    'R': { tile: '_', marker: 'vault_loot' },
    'E': { tile: '_', marker: 'vault_guardian' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  unlockSteps: [
    { type: 'quest', questId: 'bram_vault_floor_3', blockedMessage: 'Speak with Chronicler Bram about Emini.' },
    { type: 'lever', count: 1 }
  ]
};

/** @type {!RoomSpec} */
export const VAULT_FLOOR_6_SPEC = {
  id: 'vault_floor_6',
  layout: [
    'C.....C.....C',
    '.IIIIIIIIIII.',
    '.IT_______TI.',
    '.I__R___R__I.',
    '.I__E___E__I.',
    'CI____R____IC',
    '.I_________I.',
    '.IT_______TI.',
    '.IIIIIGIIIII.',
    '......L......',
    'C.....C.....C'
  ],
  legend: {
    'R': { tile: '_', marker: 'vault_loot' },
    'E': { tile: '_', marker: 'vault_guardian' },
    'L': { tile: '.', object: 'lever' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  unlockSteps: [
    { type: 'quest', questId: 'bram_vault_floor_6', blockedMessage: 'Speak with Chronicler Bram about Emini.' },
    { type: 'lever', count: 1 }
  ]
};

/** @type {!RoomSpec} */
export const VAULT_FLOOR_9_SPEC = {
  id: 'vault_floor_9',
  layout: [
    'C.....C.....C',
    '.IIIIIIIIIII.',
    '.IT___E___TI.',
    '.I__R___R__I.',
    '.I_________I.',
    '.I___I_I___I.',
    'CI__E_R_E__IC',
    '.I___I_I___I.',
    '.I_________I.',
    '.I__R___R__I.',
    '.IT_______TI.',
    '.IIIIIGIIIII.',
    'C.....C.....C'
  ],
  legend: {
    'R': { tile: '_', marker: 'vault_loot' },
    'E': { tile: '_', marker: 'vault_guardian' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  unlockSteps: [
    { type: 'lever', count: 2 }
  ]
};

/** @type {!RoomSpec} */
export const VAULT_FLOOR_12_SPEC = {
  id: 'vault_floor_12',
  layout: [
    'C......C......C',
    '.IIIIIIIIIIIII.',
    '.IT____E____TI.',
    '.I__R__R__R__I.',
    '.I___________I.',
    '.I___I___I___I.',
    'CI__E__R__E__IC',
    '.I___I___I___I.',
    '.I___________I.',
    '.IT_________TI.',
    '.IIIIIIGIIIIII.',
    '.......L.......',
    'C......C......C'
  ],
  legend: {
    'R': { tile: '_', marker: 'vault_loot' },
    'E': { tile: '_', marker: 'vault_guardian' },
    'L': { tile: '.', object: 'lever' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  unlockSteps: [
    { type: 'quest', questId: 'bram_vault_floor_12', blockedMessage: 'Speak with Chronicler Bram about Floor 12.' },
    { type: 'remaining_mobs', maxAlive: 3, blockedMessage: 'This lever demands sacrifice.' },
    { type: 'lever', count: 1 }
  ]
};

/** @type {!Object<string, !RoomSpec>} */
export const ROOM_SPECS = {
  'vault_floor_3': VAULT_FLOOR_3_SPEC,
  'vault_floor_6': VAULT_FLOOR_6_SPEC,
  'vault_floor_9': VAULT_FLOOR_9_SPEC,
  'vault_floor_12': VAULT_FLOOR_12_SPEC,
  'final_boss_sanctum': FINAL_BOSS_ROOM_SPEC
};
