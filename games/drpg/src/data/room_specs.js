/**
 * DRPG — Room Specs Library
 * Reusable ASCII-art RoomSpec definitions for special dungeon rooms.
 */
import { FloorSprite } from './render_constants.js';

/**
 * @typedef {{
 *   type: string,
 *   questId: (string|undefined),
 *   loreId: (string|undefined),
 *   lorePrefix: (string|undefined),
 *   dropItem: (string|undefined),
 *   toastText: (string|undefined),
 *   npcKind: (string|undefined),
 *   requiresQuest: (string|undefined),
 *   requiredArtifact: (string|undefined),
 *   requiredArtifacts: (!Array<string>|undefined),
 *   artifactId: (string|undefined),
 *   consumeArtifact: (boolean|undefined),
 *   keepArtifacts: (boolean|undefined),
 *   unlocksFeatures: (!Array<string>|undefined),
 *   postUnlock: (boolean|undefined),
 *   choiceLabel: (string|undefined),
 *   responseText: (string|undefined),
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
 *   floorSprite: (number|undefined),
 *   skipRandomObjects: (boolean|undefined),
 *   skipRandomEnemies: (boolean|undefined),
 *   skipWallDecorations: (boolean|undefined),
 *   enemyCount: (number|undefined),
 *   guardianFloor: (number|undefined),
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
    '.IT_BBB_TI.',
    '.I__R_R__I.',
    '.IBE___EBI.',
    'CI___E___IC',
    '.IB1___2BI.',
    '.I_3___4_I.',
    '.IT_____TI.',
    '.IIIIGIIII.',
    'C...LC....C'
  ],
  legend: {
    'B': { tile: '_', object: 'bookshelf' },
    'R': { tile: '_', marker: 'vault_loot' },
    'E': { tile: '_', marker: 'vault_guardian' },
    'L': { tile: '.', object: 'lever' },
    '1': { tile: '_', marker: 'spellbook_fireball' },
    '2': { tile: '_', marker: 'spellbook_frostnova' },
    '3': { tile: '_', marker: 'spellbook_townportal' },
    '4': { tile: '_', marker: 'spellbook_destroywalls' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  guardianFloor: 5,
  unlockSteps: [
    {
      type: 'lore',
      loreId: 'quest_floor_3_vault_cipher',
      questId: 'floor_3_clue_found',
      toastText: 'Clue found! Ask Chronicler Bram.',
      blockedMessage: 'The ward is unreadable. Seek a clue on this floor.'
    },
    {
      type: 'npc_dialogue',
      npcKind: 'storyteller',
      questId: 'bram_vault_floor_3',
      requiresQuest: 'floor_3_clue_found',
      choiceLabel: 'I found the Craftsman\'s notes on Floor 3...',
      responseText:
        'Wait—that counter-spiral mark... That is the Master Craftsman\'s ' +
        'own hand! I haven\'t seen a scrap of his writing since he went ' +
        'down the shaft. His strokes are half-frantic here, but I still ' +
        'keep his old apprentice\'s ledgers behind the ' +
        'bar. Look—that reversed spiral is his earliest vault-seal; pull ' +
        'the counterweight lever by the gate and it will give. If you do ' +
        'find him down there, tread gently... the man I knew never had ' +
        'hands that shook like that.',
      blockedMessage: 'Ask Chronicler Bram about the Floor 3 notes.'
    },
    { type: 'lever', count: 1 }
  ]
};

/** @type {!RoomSpec} */
export const VAULT_FLOOR_6_SPEC = {
  id: 'vault_floor_6',
  layout: [
    'C.....C.....C',
    '.IIIIIIIIIII.',
    '.IT___W___TI.',
    '.I_________I.',
    '.I__E___E__I.',
    'CI_________IC',
    '.I_________I.',
    '.IT_______TI.',
    '.IIIIIGIIIII.',
    '.....L.......',
    'C.....C.....C'
  ],
  legend: {
    'W': { tile: '_', marker: 'grand_kiln_warden' },
    'E': { tile: '_', marker: 'vault_guardian' },
    'L': { tile: '.', object: 'lever' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  guardianFloor: 8,
  unlockSteps: [
    {
      type: 'enemy_kill',
      enemyKind: 'obsidian_kiln_warden',
      questId: 'floor_6_warden_killed',
      dropItem: 'emini_crystal',
      toastText: 'Obsidian Kiln Warden defeated! Speak with Chronicler Bram.',
      blockedMessage: 'The Obsidian Kiln Warden still sustains the seal.'
    },
    {
      type: 'npc_dialogue',
      npcKind: 'storyteller',
      questId: 'bram_vault_floor_6',
      requiresQuest: 'floor_6_warden_killed',
      requiredArtifact: 'emini_crystal',
      choiceLabel: 'Look at this crystal I took from the Obsidian Kiln Warden...',
      responseText:
        'It\'s... humming in time with the anvil marks in his old ' +
        'ledgers. He actually found a way to tune that stone, didn\'t ' +
        'he? I\'ll keep this crystal here to break the resonance—the ' +
        'sixth-floor vault gate should yield to you now. Just stay sharp ' +
        'inside; a seal this heavy was built to lock something fierce ' +
        'away.',
      blockedMessage: 'Bring the Emini Resonance Crystal to Chronicler Bram.'
    },
    { type: 'lever', count: 1 },
    {
      type: 'enemy_kill',
      enemyKind: 'grand_kiln_warden',
      questId: 'grand_kiln_warden_killed',
      postUnlock: true,
      toastText: 'Grand Kiln Warden defeated! Speak with Chronicler Bram.'
    },
    {
      type: 'npc_dialogue',
      npcKind: 'storyteller',
      questId: 'bram_floor_6_reward',
      requiresQuest: 'grand_kiln_warden_killed',
      postUnlock: true,
      unlocksFeatures: ['leave_town'],
      choiceLabel: 'The Grand Kiln Warden inside the Floor 6 vault is dead.',
      responseText:
        'Splendid! With the Grand Kiln Warden fallen, Emini’s tether to ' +
        'the depths is broken. Barnaby can now reset the dungeon whenever ' +
        'you wish via Leave town!'
    }
  ]
};

/** @type {!RoomSpec} */
export const VAULT_FLOOR_9_BURNING_SPEC = {
  id: 'vault_floor_9_burning',
  layout: [
    'C.....C.....C',
    '.IIIIIIIIIII.',
    '.IT_______TI.',
    '.I__E___E__I.',
    '.I_________I.',
    'CI__E_A_E__IC',
    '.I_________I.',
    '.I__E___E__I.',
    '.IT_______TI.',
    '.IIIIIGIIIII.',
    '.....L.......',
    'C.....C.....C'
  ],
  legend: {
    'A': { tile: '_', marker: 'ember_core' },
    'E': { tile: '_', marker: 'vault_guardian' },
    'L': { tile: '.', object: 'lever' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  guardianFloor: 11,
  unlockSteps: [
    {
      type: 'lore',
      loreId: 'quest_floor_9_burning_daughter',
      questId: 'floor_9_burning_clue',
      toastText: 'Ashen note read! Ask Chronicler Bram.',
      blockedMessage: 'The lock blisters to the touch. Seek the eldest daughter’s ledger nearby.'
    },
    {
      type: 'npc_dialogue',
      npcKind: 'storyteller',
      questId: 'bram_vault_floor_9_burning',
      requiresQuest: 'floor_9_burning_clue',
      choiceLabel: 'I found a scorched ledger from the Craftsman’s eldest daughter...',
      responseText:
        'So the eldest girl really has given herself over to the kiln... ' +
        'If she forged a Cinderheart Core down there—heat fierce enough ' +
        'to soften even Emini-forged alloy—unseal her vault and claim it. ' +
        'And if her younger sister keeps anything similar, bring both ' +
        'back to me.',
      blockedMessage: 'Ask Chronicler Bram about the eldest daughter’s ledger.'
    },
    { type: 'lever', count: 1 }
  ]
};

/** @type {!RoomSpec} */
export const VAULT_FLOOR_9_POISONOUS_SPEC = {
  id: 'vault_floor_9_poisonous',
  layout: [
    'C.....C.....C',
    '.IIIIIIIIIII.',
    '.IT_______TI.',
    '.I__E___E__I.',
    '.I_________I.',
    'CI__E_A_E__IC',
    '.I_________I.',
    '.I__E___E__I.',
    '.IT_______TI.',
    '.IIIIIGIIIII.',
    '.....L.......',
    'C.....C.....C'
  ],
  legend: {
    'A': { tile: '_', marker: 'venom_vial' },
    'E': { tile: '_', marker: 'vault_guardian' },
    'L': { tile: '.', object: 'lever' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  guardianFloor: 11,
  unlockSteps: [
    {
      type: 'lore',
      loreId: 'quest_floor_9_poisonous_daughter',
      questId: 'floor_9_poisonous_clue',
      toastText: 'Venomous note read! Ask Chronicler Bram.',
      blockedMessage: 'Foul fumes bind the lever. Seek the younger daughter’s apothecary note nearby.'
    },
    {
      type: 'npc_dialogue',
      npcKind: 'storyteller',
      questId: 'bram_vault_floor_9_poisonous',
      requiresQuest: 'floor_9_poisonous_clue',
      choiceLabel: 'I found an acid-etched note from the Craftsman’s younger daughter...',
      responseText:
        'The younger one always loved bright pigments, and now she brews ' +
        'a Blighted Alembic... If that acid is sharp enough to etch Emini ' +
        'runes into steel, claim it from her vault. Once you hold both ' +
        'sisters’ relics, bring them to me.',
      blockedMessage: 'Ask Chronicler Bram about the younger daughter’s note.'
    },
    { type: 'lever', count: 1 },
    {
      type: 'npc_dialogue',
      npcKind: 'storyteller',
      questId: 'bram_floor_9_redirect_garrick',
      requiredArtifacts: ['ember_core', 'venom_vial'],
      keepArtifacts: true,
      postUnlock: true,
      choiceLabel: 'I have both the Cinderheart Core and Blighted Alembic.',
      responseText:
        'Remarkable! With both sisters’ catalysts in hand, take them to ' +
        'Garrick the Salvager—he knows how to bind that fire and acid to ' +
        'his anvil to upgrade your gear!'
    },
    {
      type: 'npc_dialogue',
      npcKind: 'shopkeeper_sell',
      questId: 'garrick_upgrade_ready',
      requiresQuest: 'bram_floor_9_redirect_garrick',
      requiredArtifacts: ['ember_core', 'venom_vial'],
      postUnlock: true,
      unlocksFeatures: ['upgrade_items'],
      choiceLabel: 'Bram sent me with the daughters’ relics for your anvil...',
      responseText:
        'By the forge! A Cinderheart Core and a Blighted Alembic—heat to ' +
        'soften any alloy and acid to etch Emini runes! My anvil is ' +
        'finally ready to upgrade your gear.'
    }
  ]
};

/** @type {!RoomSpec} */
export const VAULT_FLOOR_12_SPEC = {
  id: 'vault_floor_12',
  layout: [
    'C....C....C',
    '.IIIIIIIII.',
    '.IT_E_E_TI.',
    '.I___S___I.',
    '.I_E___E_I.',
    '.I_E___E_I.',
    '.IIIIQIIII.',
    '..#######..',
    '..#######..',
    '.B##Btc##..',
    '.D##bA+##..',
    '..#######..',
    '..#######..',
    'C....C....C'
  ],
  legend: {
    'S': { tile: '_', marker: 'down_stairs' },
    'E': { tile: '_', marker: 'vault_guardian' },
    'A': { tile: '_', marker: 'corrupt_apprentice' },
    'B': { tile: '_', object: 'bookshelf' },
    'D': { tile: '.', marker: 'spellbook_destroywalls' },
    't': { tile: '_', object: 'table' },
    'c': { tile: '_', object: 'chair', angle: Math.PI },
    'b': { tile: '_', object: 'bed' },
    '+': { tile: '_', torch: true, torchSide: 'east' },
    'Q': { tile: '_', object: 'quest_door' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: true,
  guardianFloor: 13,
  unlockSteps: [
    {
      type: 'enemy_kill',
      enemyKind: 'corrupt_apprentice',
      questId: 'floor_12_apprentice_killed',
      dropItem: 'sanctum_key',
      toastText: 'Corrupt Apprentice defeated! Claim the Sanctum Vault Key.',
      blockedMessage: 'The Corrupt Apprentice still holds the Sanctum Vault Key.'
    },
    {
      type: 'artifact',
      artifactId: 'sanctum_key',
      consumeArtifact: true,
      questId: 'vault_floor_12_key_used',
      toastText: 'Sanctum Vault Key turned in the lock!',
      blockedMessage: 'The vault door is sealed. You need the Sanctum Vault Key.'
    },
    {
      type: 'npc_dialogue',
      npcKind: 'storyteller',
      questId: 'bram_vault_floor_12',
      requiresQuest: 'vault_floor_12_key_used',
      postUnlock: true,
      choiceLabel: 'I unlocked the Floor 12 vault with the Corrupt Apprentice’s key...',
      responseText:
        'Then the stair to the Final Sanctum lies open before you. Below ' +
        'Floor 12, the Master Craftsman and both his daughters await. Purge ' +
        'the Sanctum, and end Emini’s hold on our town.'
    }
  ]
};

/** @type {!RoomSpec} */
export const WORKSHOP_SMITHY_SPEC = {
  id: 'workshop_smithy',
  floorRange: [1, 12],
  layout: [
    'C...C...C',
    '.###.###.',
    '.#w+_+c#.',
    '.#_s_a_#.',
    '.#_a_b_#.',
    '.#_d_k_#.',
    '.###.###.',
    'C...C...C'
  ],
  legend: {
    'w': { tile: '_', object: 'weapon_rack' },
    'c': { tile: '_', object: 'coal_bin' },
    's': { tile: '_', object: 'scorch_mark' },
    'a': { tile: '_', object: 'anvil' },
    'b': { tile: '_', object: 'brazier' },
    'd': { tile: '_', object: 'chalk_diagram' },
    'k': { tile: '_', object: 'barrel' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const PAINTER_ALCOVE_SPEC = {
  id: 'painter_alcove',
  floorRange: [1, 10],
  layout: [
    'C...C...C',
    '.#######.',
    '.#B_+_B#.',
    '.#_p_p_#.',
    '.._t_c_..',
    '.#_d_k_#.',
    '.#######.',
    'C...C...C'
  ],
  legend: {
    'B': { tile: '_', object: 'bookshelf' },
    'p': { tile: '_', object: 'dropcloth' },
    't': { tile: '_', object: 'table' },
    'c': { tile: '_', object: 'chair', angle: Math.PI },
    'd': { tile: '_', object: 'chalk_diagram' },
    'k': { tile: '_', object: 'barrel' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const ALCHEMY_PARLOR_SPEC = {
  id: 'alchemy_parlor',
  floorRange: [4, 12],
  layout: [
    'C...C...C',
    '.###.###.',
    '.#B+_+B#.',
    '.#_l_g_#.',
    '.#_g_l_#.',
    '.#_k_d_#.',
    '.###.###.',
    'C...C...C'
  ],
  legend: {
    'B': { tile: '_', object: 'apothecary_cabinet' },
    'l': { tile: '_', object: 'alchemy_table' },
    'g': { tile: '_', object: 'acid_stain' },
    'k': { tile: '_', object: 'barrel' },
    'd': { tile: '_', object: 'chalk_diagram' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const EMBER_FOUNDRY_SPEC = {
  id: 'ember_foundry',
  floorRange: [5, 13],
  layout: [
    'C...C...C',
    '.#######.',
    '.#c_+_c#.',
    '.#_b_s_#.',
    '.._s_a_..',
    '.#_w_b_#.',
    '.#######.',
    'C...C...C'
  ],
  legend: {
    'c': { tile: '_', object: 'coal_bin' },
    'b': { tile: '_', object: 'brazier' },
    's': { tile: '_', object: 'scorch_mark' },
    'a': { tile: '_', object: 'anvil' },
    'w': { tile: '_', object: 'weapon_rack' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const DAUGHTERS_BEDROOM_SPEC = {
  id: 'daughters_bedroom',
  floorRange: [1, 10],
  layout: [
    'C....C....C',
    '.####.####.',
    '.#B_+_+_B#.',
    '.#__t_t__#.',
    '.#Z_c_c_Z#.',
    '.#__p_p__#.',
    '.#_s___g_#.',
    '.####.####.',
    'C....C....C'
  ],
  legend: {
    'Z': { tile: '_', object: 'bed' },
    't': { tile: '_', object: 'table' },
    'c': { tile: '_', object: 'chair', angle: Math.PI },
    'B': { tile: '_', object: 'wardrobe' },
    'p': { tile: '_', object: 'dropcloth' },
    's': { tile: '_', object: 'scorch_mark' },
    'g': { tile: '_', object: 'acid_stain' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const CRAFTSMAN_QUARTERS_SPEC = {
  id: 'craftsman_quarters',
  floorRange: [2, 12],
  layout: [
    'C....C....C',
    '.####.####.',
    '.#Z_+_+_B#.',
    '.#__t_c__#.',
    '.#B_d_d_b#.',
    '.#__a_k__#.',
    '.####.####.',
    'C....C....C'
  ],
  legend: {
    'Z': { tile: '_', object: 'bed' },
    'B': { tile: '_', object: 'bookshelf' },
    't': { tile: '_', object: 'table' },
    'c': { tile: '_', object: 'chair', angle: Math.PI },
    'd': { tile: '_', object: 'chalk_diagram' },
    'b': { tile: '_', object: 'brazier' },
    'a': { tile: '_', object: 'anvil' },
    'k': { tile: '_', object: 'barrel' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const APPRENTICE_QUARTERS_SPEC = {
  id: 'apprentice_quarters',
  floorRange: [3, 12],
  layout: [
    'C...C...C',
    '.###.###.',
    '.#Z+_+B#.',
    '.#_t_c_#.',
    '.#_w_b_#.',
    '.#_k_d_#.',
    '.###.###.',
    'C...C...C'
  ],
  legend: {
    'Z': { tile: '_', object: 'bed' },
    'B': { tile: '_', object: 'bookshelf' },
    't': { tile: '_', object: 'table' },
    'c': { tile: '_', object: 'chair', angle: Math.PI },
    'w': { tile: '_', object: 'weapon_rack' },
    'b': { tile: '_', object: 'brazier' },
    'k': { tile: '_', object: 'barrel' },
    'd': { tile: '_', object: 'chalk_diagram' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const MESS_HALL_SPEC = {
  id: 'mess_hall',
  floorRange: [1, 12],
  layout: [
    'C.....C.....C',
    '.#####.#####.',
    '.#k_+_b_+_k#.',
    '.#__c___c__#.',
    '.._ctc_ctc_..',
    '.#__c___c__#.',
    '.#b_T_k_T_b#.',
    '.#####.#####.',
    'C.....C.....C'
  ],
  legend: {
    'k': { tile: '_', object: 'barrel' },
    'b': { tile: '_', object: 'brazier' },
    't': { tile: '_', object: 'table' },
    'c': { tile: '_', object: 'chair', angle: Math.PI / 2 },
    '+': { tile: '_', torch: true, torchSide: 'north' },
    'T': { tile: '_', torch: true, torchSide: 'south' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const STORAGE_ROOM_SPEC = {
  id: 'storage_room',
  floorRange: [1, 12],
  layout: [
    'C...C...C',
    '.###.###.',
    '.#AU_WT#.',
    '.#_____#.',
    '..__P___.',
    '.#_____#.',
    '.#ua_tw#.',
    '.###.###.',
    'C...C...C'
  ],
  legend: {
    'A': { tile: '_', object: 'apothecary_cabinet' },
    'T': { tile: '_', object: 'tool_cabinet' },
    'U': { tile: '_', object: 'cupboard' },
    'W': { tile: '_', object: 'wardrobe' },
    'u': { tile: '_', object: 'cupboard_empty', angle: Math.PI },
    'w': { tile: '_', object: 'wardrobe_empty', angle: Math.PI },
    'a': { tile: '_', object: 'apothecary_cabinet_empty', angle: Math.PI },
    't': { tile: '_', object: 'tool_cabinet_empty', angle: Math.PI },
    'P': { tile: '_', object: 'pillar' },
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const STORAGE_ROOM_2_SPEC = {
  id: 'storage_room_2',
  floorRange: [1, 12],
  layout: [
    'C...C...C',
    '.###.###.',
    '.#A___T#.',
    '.#U___W#.',
    '..__P___.',
    '.#a___t#.',
    '.#u___w#.',
    '.###.###.',
    'C...C...C'
  ],
  legend: {
    'A': { tile: '_', object: 'apothecary_cabinet', angle: - Math.PI / 2 },
    'U': { tile: '_', object: 'cupboard', angle: - Math.PI / 2 },
    'T': { tile: '_', object: 'tool_cabinet', angle: Math.PI / 2 },
    'W': { tile: '_', object: 'wardrobe', angle: Math.PI / 2 },
    'a': { tile: '_', object: 'apothecary_cabinet_empty', angle: -Math.PI / 2 },
    'u': { tile: '_', object: 'cupboard_empty', angle: -Math.PI / 2 },
    'w': { tile: '_', object: 'wardrobe_empty', angle: Math.PI / 2 },
    't': { tile: '_', object: 'tool_cabinet_empty', angle: Math.PI / 2 },
    'P': { tile: '_', object: 'pillar' },
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: true
};

/** @type {!RoomSpec} */
export const MOB_DEN_RANSACKED_SPEC = {
  id: 'mob_den_ransacked',
  floorRange: [1, 12],
  floorSprite: FloorSprite.BROKEN,
  layout: [
    '##C###C##',
    '#w_+_u_a#',
    '#_s_____#',
    'C___b___C',
    '#_k___s_#',
    '#e_____a#',
    '##C###C##'
  ],
  legend: {
    'w': { tile: '_', object: 'weapon_rack' },
    'u': { tile: '_', object: 'cupboard_empty' },
    'a': { tile: '_', object: 'wardrobe_empty' },
    'e': { tile: '_', object: 'bookshelf_empty' },
    'b': { tile: '_', object: 'brazier' },
    'k': { tile: '_', object: 'barrel' },
    's': { tile: '_', object: 'scorch_mark' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: false,
  enemyCount: 6
};

/** @type {!RoomSpec} */
export const MOB_WAR_CAMP_SPEC = {
  id: 'mob_war_camp',
  floorRange: [1, 12],
  floorSprite: FloorSprite.DUNGEON_DIRT,
  layout: [
    '###C#C###',
    '#w_+___w#',
    '#___k___#',
    'C_s_b_s_C',
    '#___c___#',
    '#k_____k#',
    '###C#C###'
  ],
  legend: {
    'w': { tile: '_', object: 'weapon_rack' },
    'b': { tile: '_', object: 'brazier' },
    'k': { tile: '_', object: 'barrel' },
    'c': { tile: '_', object: 'coal_bin' },
    's': { tile: '_', object: 'scorch_mark' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: false,
  enemyCount: 6
};

/** @type {!RoomSpec} */
export const MOB_BLIGHTED_LAB_SPEC = {
  id: 'mob_blighted_lab',
  floorRange: [4, 12],
  floorSprite: FloorSprite.BROKEN,
  layout: [
    '##C###C##',
    '#a_+_t_k#',
    '#_x_____#',
    'C___P___C',
    '#_____x_#',
    '#f_s___k#',
    '##C###C##'
  ],
  legend: {
    'a': { tile: '_', object: 'apothecary_cabinet_empty' },
    't': { tile: '_', object: 'tool_cabinet_empty' },
    'f': { tile: '_', object: 'furnace_empty' },
    'x': { tile: '_', object: 'acid_stain' },
    's': { tile: '_', object: 'scorch_mark' },
    'k': { tile: '_', object: 'barrel' },
    'P': { tile: '_', object: 'pillar_dark' },
    '+': { tile: '_', torch: true, torchSide: 'north' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: false,
  enemyCount: 6
};

/** @type {!RoomSpec} */
export const MOB_COMFORT_ROOM_SPEC = {
  id: 'mob_comfort_room',
  floorRange: [1, 6],
  floorSprite: FloorSprite.DUNGEON_DIRT,
  layout: [
    '###C#C###',
    '#k+_+_+k#',
    '#_b_s_b_#',
    'C__ltn__C',
    '#[_ltn_]#',
    '#k-_u_-k#',
    '###C#C###'
  ],
  legend: {
    'b': { tile: '_', object: 'brazier' },
    't': { tile: '_', object: 'table' },
    'l': { tile: '_', object: 'chair', angle: -Math.PI / 2 },
    'n': { tile: '_', object: 'chair', angle: Math.PI / 2 },
    'u': { tile: '_', object: 'chair', angle: Math.PI },
    'k': { tile: '_', object: 'barrel' },
    's': { tile: '_', object: 'scorch_mark' },
    '+': { tile: '_', torch: true, torchSide: 'north' },
    '-': { tile: '_', torch: true, torchSide: 'south' },
    '[': { tile: '_', torch: true, torchSide: 'west' },
    ']': { tile: '_', torch: true, torchSide: 'east' }
  },
  skipRandomObjects: true,
  skipRandomEnemies: false,
  skipWallDecorations: false,
  enemyCount: 6
};

/** @type {!Array<!RoomSpec>} */
export const MOB_OVERTAKEN_ROOMS = [
  MOB_DEN_RANSACKED_SPEC,
  MOB_WAR_CAMP_SPEC,
  MOB_BLIGHTED_LAB_SPEC,
  MOB_COMFORT_ROOM_SPEC
];

/** @type {!Array<!RoomSpec>} */
export const OPTIONAL_CUSTOM_ROOMS = [
  WORKSHOP_SMITHY_SPEC,
  PAINTER_ALCOVE_SPEC,
  ALCHEMY_PARLOR_SPEC,
  EMBER_FOUNDRY_SPEC,
  DAUGHTERS_BEDROOM_SPEC,
  CRAFTSMAN_QUARTERS_SPEC,
  APPRENTICE_QUARTERS_SPEC,
  MESS_HALL_SPEC,
  STORAGE_ROOM_SPEC,
  STORAGE_ROOM_2_SPEC
];

/**
 * Filters `specs` to those whose `floorRange` includes `floorNumber`.
 * @param {!Array<!RoomSpec>} specs
 * @param {number} floorNumber
 * @return {!Array<!RoomSpec>}
 */
function filterRoomSpecsByFloor(specs, floorNumber) {
  const candidates = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const range = spec['floorRange'];
    if (!range || (floorNumber >= range[0] && floorNumber <= range[1])) {
      candidates.push(spec);
    }
  }
  return candidates;
}

/**
 * Returns all optional non-quest RoomSpecs eligible for `floorNumber`.
 * @param {number} floorNumber
 * @return {!Array<!RoomSpec>}
 */
export function getOptionalCustomRoomsForFloor(floorNumber) {
  return filterRoomSpecsByFloor(OPTIONAL_CUSTOM_ROOMS, floorNumber);
}

/**
 * Returns all mob-overtaken RoomSpecs eligible for `floorNumber`.
 * @param {number} floorNumber
 * @return {!Array<!RoomSpec>}
 */
export function getMobOvertakenRoomsForFloor(floorNumber) {
  return filterRoomSpecsByFloor(MOB_OVERTAKEN_ROOMS, floorNumber);
}

/** @type {!Object<string, !RoomSpec>} */
export const ROOM_SPECS = {
  'vault_floor_3': VAULT_FLOOR_3_SPEC,
  'vault_floor_6': VAULT_FLOOR_6_SPEC,
  'vault_floor_9_burning': VAULT_FLOOR_9_BURNING_SPEC,
  'vault_floor_9_poisonous': VAULT_FLOOR_9_POISONOUS_SPEC,
  'vault_floor_12': VAULT_FLOOR_12_SPEC,
  'final_boss_sanctum': FINAL_BOSS_ROOM_SPEC
};

/**
 * Returns true if any unlocked RoomSpec step grants `featureId`.
 * @param {string} featureId
 * @param {!Array<string>} unlockedQuests
 * @return {boolean}
 */
export function isFeatureUnlockedByQuest(featureId, unlockedQuests) {
  for (const spec of Object.values(ROOM_SPECS)) {
    const steps = spec.unlockSteps;
    if (!steps) {
      continue;
    }
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (step.questId && Array.isArray(step.unlocksFeatures) &&
        step.unlocksFeatures.includes(featureId) &&
        unlockedQuests.includes(step.questId)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns true if `items` contains an item matching `artifactId` by `id` or `kind`.
 * @param {!Array<!Object>} items
 * @param {string} artifactId
 * @return {boolean}
 */
export function hasArtifactInItems(items, artifactId) {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item && (item['id'] === artifactId || item['kind'] === artifactId)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true if `items` contains every artifact in `artifactIds`.
 * @param {!Array<!Object>} items
 * @param {!Array<string>} artifactIds
 * @return {boolean}
 */
export function hasAllArtifactsInItems(items, artifactIds) {
  for (let i = 0; i < artifactIds.length; i++) {
    if (!hasArtifactInItems(items, artifactIds[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Returns the first pending `'npc_dialogue'` unlock step for `npcKind` given `unlockedQuests` and `partyItems`, or null.
 * @param {string} npcKind
 * @param {!Array<string>} unlockedQuests
 * @param {!Array<!Object>=} partyItems
 * @return {?UnlockStep}
 */
export function findPendingNpcDialogueStep(npcKind, unlockedQuests, partyItems = []) {
  for (const spec of Object.values(ROOM_SPECS)) {
    const steps = spec.unlockSteps;
    if (!steps) {
      continue;
    }
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (step.type !== 'npc_dialogue' || step.npcKind !== npcKind || !step.questId) {
        continue;
      }
      const reqOk = !step.requiresQuest || unlockedQuests.includes(step.requiresQuest);
      const singleOk = !step.requiredArtifact || hasArtifactInItems(partyItems, step.requiredArtifact);
      const multiOk = !step.requiredArtifacts || hasAllArtifactsInItems(partyItems, step.requiredArtifacts);
      const notDone = !unlockedQuests.includes(step.questId);
      if (reqOk && singleOk && multiOk && notDone) {
        return step;
      }
    }
  }
  return null;
}
