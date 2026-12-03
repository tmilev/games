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
    xpValue: 60
  },
  goblin: {
    kind: 'goblin',
    attackType: 'melee',
    radius: 13,
    baseHp: 35,
    baseDamage: 9,
    speed: 130,
    xpValue: 18
  },
  skeleton: {
    kind: 'skeleton',
    attackType: 'melee',
    radius: 13,
    baseHp: 48,
    baseDamage: 12,
    speed: 105,
    xpValue: 22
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
      atk2: 'archer_atk2.png'
    }
  }
};
