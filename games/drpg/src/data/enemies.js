/**
 * DRPG — Enemy Data Definitions
 */

/**
 * @typedef {Object} EnemySprites
 * @property {string} idle
 * @property {string} [walk1]
 * @property {string} [walk2]
 * @property {string} [atk1]
 * @property {string} [atk2]
 */

/**
 * @typedef {Object} EnemyConfig
 * @property {string} kind
 * @property {'melee' | 'ranged'} attackType
 * @property {number} radius
 * @property {number} baseHp
 * @property {number} baseDamage
 * @property {number} speed
 * @property {number} xpValue
 * @property {number} [minFloor]
 * @property {string} [spriteBase]
 * @property {string} [spriteFilter]
 * @property {number} [attackRange]
 * @property {number} [projectileSpeed]
 * @property {string} [projectileColor]
 * @property {EnemySprites} [sprites]
 */

/** @type {Object<string, EnemyConfig>} */
export const ENEMY_TYPES = {
  boss: {
    kind: 'boss',
    attackType: 'melee',
    radius: 18,
    baseHp: 130,
    baseDamage: 18,
    speed: 95,
    xpValue: 60,
    sprites: {
      idle: 'boss.png',
      walk1: 'boss_walk1.png',
      walk2: 'boss_walk2.png',
      atk1: 'boss_atk1.png',
      atk2: 'boss_atk2.png',
      corpse: 'boss_corpse.png'
    }
  },
  goblin: {
    kind: 'goblin',
    attackType: 'melee',
    radius: 13,
    baseHp: 35,
    baseDamage: 9,
    speed: 130,
    xpValue: 18,
    sprites: {
      idle: 'goblin.png',
      walk1: 'goblin_walk1.png',
      walk2: 'goblin_walk2.png',
      atk1: 'goblin_atk1.png',
      atk2: 'goblin_atk2.png',
      corpse: 'goblin_corpse.png'
    }
  },
  skeleton: {
    kind: 'skeleton',
    attackType: 'melee',
    radius: 13,
    baseHp: 48,
    baseDamage: 12,
    speed: 105,
    xpValue: 22,
    sprites: {
      idle: 'skeleton.png',
      walk1: 'skeleton_walk1.png',
      walk2: 'skeleton_walk2.png',
      atk1: 'skeleton_atk1.png',
      atk2: 'skeleton_atk2.png',
      corpse: 'skeleton_corpse.png'
    }
  },
  archer: {
    kind: 'archer',
    attackType: 'ranged',
    radius: 13,
    baseHp: 32,
    baseDamage: 10,
    speed: 95,
    xpValue: 20,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#f97316',
    sprites: {
      idle: 'archer.png',
      walk1: 'archer_walk1.png',
      walk2: 'archer_walk2.png',
      atk1: 'archer_atk1.png',
      atk2: 'archer_atk2.png',
      corpse: 'archer_corpse.png'
    }
  },
  goblin_brute: {
    kind: 'goblin_brute',
    spriteBase: 'goblin',
    spriteFilter: 'hue-rotate(300deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 2,
    radius: 15,
    baseHp: 65,
    baseDamage: 14,
    speed: 120,
    xpValue: 30
  },
  skeleton_knight: {
    kind: 'skeleton_knight',
    spriteBase: 'skeleton',
    spriteFilter: 'hue-rotate(190deg) brightness(0.9)',
    attackType: 'melee',
    minFloor: 2,
    radius: 14,
    baseHp: 85,
    baseDamage: 16,
    speed: 100,
    xpValue: 35
  },
  dark_archer: {
    kind: 'dark_archer',
    spriteBase: 'archer',
    spriteFilter: 'hue-rotate(250deg) saturate(1.4)',
    attackType: 'ranged',
    minFloor: 2,
    radius: 13,
    baseHp: 55,
    baseDamage: 15,
    speed: 105,
    xpValue: 32,
    attackRange: 240,
    projectileSpeed: 320,
    projectileColor: '#ef4444'
  },
  orc_berserker: {
    kind: 'orc_berserker',
    spriteBase: 'goblin',
    spriteFilter: 'hue-rotate(330deg) saturate(1.8) brightness(0.85)',
    attackType: 'melee',
    minFloor: 3,
    radius: 16,
    baseHp: 110,
    baseDamage: 22,
    speed: 125,
    xpValue: 45
  },
  bone_mage: {
    kind: 'bone_mage',
    spriteBase: 'archer',
    spriteFilter: 'hue-rotate(170deg) saturate(1.6)',
    attackType: 'ranged',
    minFloor: 3,
    radius: 14,
    baseHp: 75,
    baseDamage: 20,
    speed: 95,
    xpValue: 42,
    attackRange: 250,
    projectileSpeed: 300,
    projectileColor: '#a855f7'
  }
};
