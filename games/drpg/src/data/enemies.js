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
,
  tentacle: {
    kind: 'tentacle',
    attackType: 'melee',
    minFloor: 2,
    radius: 15,
    baseHp: 65,
    baseDamage: 14,
    speed: 95,
    xpValue: 28,
    sprites: {
      idle: 'tentacle.png',
      walk1: 'tentacle_walk1.png',
      walk2: 'tentacle_walk2.png',
      atk1: 'tentacle_atk1.png',
      atk2: 'tentacle_atk2.png',
      corpse: 'tentacle_corpse.png'
    }
  },
  tentacle_azure: {
    kind: 'tentacle_azure',
    spriteBase: 'tentacle',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 3,
    radius: 15,
    baseHp: 78,
    baseDamage: 16,
    speed: 103,
    xpValue: 33
  },
  tentacle_crimson: {
    kind: 'tentacle_crimson',
    spriteBase: 'tentacle',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 4,
    radius: 15,
    baseHp: 91,
    baseDamage: 19,
    speed: 111,
    xpValue: 39
  },
  charging_beast: {
    kind: 'charging_beast',
    attackType: 'melee',
    minFloor: 2,
    radius: 16,
    baseHp: 80,
    baseDamage: 18,
    speed: 175,
    xpValue: 34,
    sprites: {
      idle: 'charging_beast.png',
      walk1: 'charging_beast_walk1.png',
      walk2: 'charging_beast_walk2.png',
      atk1: 'charging_beast_atk1.png',
      atk2: 'charging_beast_atk2.png',
      corpse: 'charging_beast_corpse.png'
    }
  },
  charging_beast_azure: {
    kind: 'charging_beast_azure',
    spriteBase: 'charging_beast',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 3,
    radius: 16,
    baseHp: 96,
    baseDamage: 21,
    speed: 183,
    xpValue: 40
  },
  charging_beast_crimson: {
    kind: 'charging_beast_crimson',
    spriteBase: 'charging_beast',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 4,
    radius: 16,
    baseHp: 112,
    baseDamage: 25,
    speed: 191,
    xpValue: 47
  },
  poison_slime: {
    kind: 'poison_slime',
    attackType: 'ranged',
    minFloor: 1,
    radius: 13,
    baseHp: 45,
    baseDamage: 11,
    speed: 100,
    xpValue: 24,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e',
    sprites: {
      idle: 'poison_slime.png',
      walk1: 'poison_slime_walk1.png',
      walk2: 'poison_slime_walk2.png',
      atk1: 'poison_slime_atk1.png',
      atk2: 'poison_slime_atk2.png',
      corpse: 'poison_slime_corpse.png'
    }
  },
  poison_slime_azure: {
    kind: 'poison_slime_azure',
    spriteBase: 'poison_slime',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'ranged',
    minFloor: 2,
    radius: 13,
    baseHp: 54,
    baseDamage: 13,
    speed: 108,
    xpValue: 28,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  poison_slime_crimson: {
    kind: 'poison_slime_crimson',
    spriteBase: 'poison_slime',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'ranged',
    minFloor: 3,
    radius: 13,
    baseHp: 62,
    baseDamage: 15,
    speed: 116,
    xpValue: 33,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  knight: {
    kind: 'knight',
    attackType: 'melee',
    minFloor: 3,
    radius: 15,
    baseHp: 95,
    baseDamage: 16,
    speed: 105,
    xpValue: 36,
    sprites: {
      idle: 'knight.png',
      walk1: 'knight_walk1.png',
      walk2: 'knight_walk2.png',
      atk1: 'knight_atk1.png',
      atk2: 'knight_atk2.png',
      corpse: 'knight_corpse.png'
    }
  },
  knight_azure: {
    kind: 'knight_azure',
    spriteBase: 'knight',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 4,
    radius: 15,
    baseHp: 114,
    baseDamage: 19,
    speed: 113,
    xpValue: 43
  },
  knight_crimson: {
    kind: 'knight_crimson',
    spriteBase: 'knight',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 5,
    radius: 15,
    baseHp: 133,
    baseDamage: 22,
    speed: 121,
    xpValue: 50
  },
  bat: {
    kind: 'bat',
    attackType: 'melee',
    minFloor: 1,
    radius: 11,
    baseHp: 28,
    baseDamage: 8,
    speed: 165,
    xpValue: 16,
    sprites: {
      idle: 'bat.png',
      walk1: 'bat_walk1.png',
      walk2: 'bat_walk2.png',
      atk1: 'bat_atk1.png',
      atk2: 'bat_atk2.png',
      corpse: 'bat_corpse.png'
    }
  },
  bat_azure: {
    kind: 'bat_azure',
    spriteBase: 'bat',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 2,
    radius: 11,
    baseHp: 33,
    baseDamage: 9,
    speed: 173,
    xpValue: 19
  },
  bat_crimson: {
    kind: 'bat_crimson',
    spriteBase: 'bat',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 3,
    radius: 11,
    baseHp: 39,
    baseDamage: 11,
    speed: 181,
    xpValue: 22
  },
  ghost: {
    kind: 'ghost',
    attackType: 'ranged',
    minFloor: 2,
    radius: 13,
    baseHp: 52,
    baseDamage: 13,
    speed: 120,
    xpValue: 26,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e',
    sprites: {
      idle: 'ghost.png',
      walk1: 'ghost_walk1.png',
      walk2: 'ghost_walk2.png',
      atk1: 'ghost_atk1.png',
      atk2: 'ghost_atk2.png',
      corpse: 'ghost_corpse.png'
    }
  },
  ghost_azure: {
    kind: 'ghost_azure',
    spriteBase: 'ghost',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'ranged',
    minFloor: 3,
    radius: 13,
    baseHp: 62,
    baseDamage: 15,
    speed: 128,
    xpValue: 31,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  ghost_crimson: {
    kind: 'ghost_crimson',
    spriteBase: 'ghost',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'ranged',
    minFloor: 4,
    radius: 13,
    baseHp: 72,
    baseDamage: 18,
    speed: 136,
    xpValue: 36,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  orc: {
    kind: 'orc',
    attackType: 'melee',
    minFloor: 2,
    radius: 15,
    baseHp: 78,
    baseDamage: 15,
    speed: 115,
    xpValue: 30,
    sprites: {
      idle: 'orc.png',
      walk1: 'orc_walk1.png',
      walk2: 'orc_walk2.png',
      atk1: 'orc_atk1.png',
      atk2: 'orc_atk2.png',
      corpse: 'orc_corpse.png'
    }
  },
  orc_azure: {
    kind: 'orc_azure',
    spriteBase: 'orc',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 3,
    radius: 15,
    baseHp: 93,
    baseDamage: 18,
    speed: 123,
    xpValue: 36
  },
  orc_crimson: {
    kind: 'orc_crimson',
    spriteBase: 'orc',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 4,
    radius: 15,
    baseHp: 109,
    baseDamage: 21,
    speed: 131,
    xpValue: 42
  },
  imp: {
    kind: 'imp',
    attackType: 'ranged',
    minFloor: 1,
    radius: 12,
    baseHp: 38,
    baseDamage: 12,
    speed: 140,
    xpValue: 22,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e',
    sprites: {
      idle: 'imp.png',
      walk1: 'imp_walk1.png',
      walk2: 'imp_walk2.png',
      atk1: 'imp_atk1.png',
      atk2: 'imp_atk2.png',
      corpse: 'imp_corpse.png'
    }
  },
  imp_azure: {
    kind: 'imp_azure',
    spriteBase: 'imp',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'ranged',
    minFloor: 2,
    radius: 12,
    baseHp: 45,
    baseDamage: 14,
    speed: 148,
    xpValue: 26,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  imp_crimson: {
    kind: 'imp_crimson',
    spriteBase: 'imp',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'ranged',
    minFloor: 3,
    radius: 12,
    baseHp: 53,
    baseDamage: 16,
    speed: 156,
    xpValue: 30,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  golem: {
    kind: 'golem',
    attackType: 'melee',
    minFloor: 3,
    radius: 17,
    baseHp: 120,
    baseDamage: 20,
    speed: 75,
    xpValue: 42,
    sprites: {
      idle: 'golem.png',
      walk1: 'golem_walk1.png',
      walk2: 'golem_walk2.png',
      atk1: 'golem_atk1.png',
      atk2: 'golem_atk2.png',
      corpse: 'golem_corpse.png'
    }
  },
  golem_azure: {
    kind: 'golem_azure',
    spriteBase: 'golem',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 4,
    radius: 17,
    baseHp: 144,
    baseDamage: 24,
    speed: 83,
    xpValue: 50
  },
  golem_crimson: {
    kind: 'golem_crimson',
    spriteBase: 'golem',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 5,
    radius: 17,
    baseHp: 168,
    baseDamage: 28,
    speed: 91,
    xpValue: 58
  },
  witch: {
    kind: 'witch',
    attackType: 'ranged',
    minFloor: 2,
    radius: 13,
    baseHp: 55,
    baseDamage: 16,
    speed: 105,
    xpValue: 30,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e',
    sprites: {
      idle: 'witch.png',
      walk1: 'witch_walk1.png',
      walk2: 'witch_walk2.png',
      atk1: 'witch_atk1.png',
      atk2: 'witch_atk2.png',
      corpse: 'witch_corpse.png'
    }
  },
  witch_azure: {
    kind: 'witch_azure',
    spriteBase: 'witch',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'ranged',
    minFloor: 3,
    radius: 13,
    baseHp: 66,
    baseDamage: 19,
    speed: 113,
    xpValue: 36,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  witch_crimson: {
    kind: 'witch_crimson',
    spriteBase: 'witch',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'ranged',
    minFloor: 4,
    radius: 13,
    baseHp: 77,
    baseDamage: 22,
    speed: 121,
    xpValue: 42,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  mimic: {
    kind: 'mimic',
    attackType: 'melee',
    minFloor: 2,
    radius: 14,
    baseHp: 70,
    baseDamage: 17,
    speed: 110,
    xpValue: 35,
    sprites: {
      idle: 'mimic.png',
      walk1: 'mimic_walk1.png',
      walk2: 'mimic_walk2.png',
      atk1: 'mimic_atk1.png',
      atk2: 'mimic_atk2.png',
      corpse: 'mimic_corpse.png'
    }
  },
  mimic_azure: {
    kind: 'mimic_azure',
    spriteBase: 'mimic',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 3,
    radius: 14,
    baseHp: 84,
    baseDamage: 20,
    speed: 118,
    xpValue: 42
  },
  mimic_crimson: {
    kind: 'mimic_crimson',
    spriteBase: 'mimic',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 4,
    radius: 14,
    baseHp: 98,
    baseDamage: 23,
    speed: 126,
    xpValue: 49
  },
  rat: {
    kind: 'rat',
    attackType: 'melee',
    minFloor: 1,
    radius: 10,
    baseHp: 24,
    baseDamage: 7,
    speed: 155,
    xpValue: 14,
    sprites: {
      idle: 'rat.png',
      walk1: 'rat_walk1.png',
      walk2: 'rat_walk2.png',
      atk1: 'rat_atk1.png',
      atk2: 'rat_atk2.png',
      corpse: 'rat_corpse.png'
    }
  },
  rat_azure: {
    kind: 'rat_azure',
    spriteBase: 'rat',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 2,
    radius: 10,
    baseHp: 28,
    baseDamage: 8,
    speed: 163,
    xpValue: 16
  },
  rat_crimson: {
    kind: 'rat_crimson',
    spriteBase: 'rat',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 3,
    radius: 10,
    baseHp: 33,
    baseDamage: 9,
    speed: 171,
    xpValue: 19
  },
  wolf: {
    kind: 'wolf',
    attackType: 'melee',
    minFloor: 1,
    radius: 14,
    baseHp: 54,
    baseDamage: 13,
    speed: 160,
    xpValue: 24,
    sprites: {
      idle: 'wolf.png',
      walk1: 'wolf_walk1.png',
      walk2: 'wolf_walk2.png',
      atk1: 'wolf_atk1.png',
      atk2: 'wolf_atk2.png',
      corpse: 'wolf_corpse.png'
    }
  },
  wolf_azure: {
    kind: 'wolf_azure',
    spriteBase: 'wolf',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 2,
    radius: 14,
    baseHp: 64,
    baseDamage: 15,
    speed: 168,
    xpValue: 28
  },
  wolf_crimson: {
    kind: 'wolf_crimson',
    spriteBase: 'wolf',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 3,
    radius: 14,
    baseHp: 75,
    baseDamage: 18,
    speed: 176,
    xpValue: 33
  },
  cultist: {
    kind: 'cultist',
    attackType: 'ranged',
    minFloor: 2,
    radius: 13,
    baseHp: 50,
    baseDamage: 14,
    speed: 110,
    xpValue: 26,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e',
    sprites: {
      idle: 'cultist.png',
      walk1: 'cultist_walk1.png',
      walk2: 'cultist_walk2.png',
      atk1: 'cultist_atk1.png',
      atk2: 'cultist_atk2.png',
      corpse: 'cultist_corpse.png'
    }
  },
  cultist_azure: {
    kind: 'cultist_azure',
    spriteBase: 'cultist',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'ranged',
    minFloor: 3,
    radius: 13,
    baseHp: 60,
    baseDamage: 16,
    speed: 118,
    xpValue: 31,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  cultist_crimson: {
    kind: 'cultist_crimson',
    spriteBase: 'cultist',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'ranged',
    minFloor: 4,
    radius: 13,
    baseHp: 70,
    baseDamage: 19,
    speed: 126,
    xpValue: 36,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  bandit: {
    kind: 'bandit',
    attackType: 'melee',
    minFloor: 1,
    radius: 13,
    baseHp: 58,
    baseDamage: 13,
    speed: 135,
    xpValue: 25,
    sprites: {
      idle: 'bandit.png',
      walk1: 'bandit_walk1.png',
      walk2: 'bandit_walk2.png',
      atk1: 'bandit_atk1.png',
      atk2: 'bandit_atk2.png',
      corpse: 'bandit_corpse.png'
    }
  },
  bandit_azure: {
    kind: 'bandit_azure',
    spriteBase: 'bandit',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 2,
    radius: 13,
    baseHp: 69,
    baseDamage: 15,
    speed: 143,
    xpValue: 30
  },
  bandit_crimson: {
    kind: 'bandit_crimson',
    spriteBase: 'bandit',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 3,
    radius: 13,
    baseHp: 81,
    baseDamage: 18,
    speed: 151,
    xpValue: 35
  },
  lizardman: {
    kind: 'lizardman',
    attackType: 'melee',
    minFloor: 2,
    radius: 14,
    baseHp: 68,
    baseDamage: 15,
    speed: 125,
    xpValue: 28,
    sprites: {
      idle: 'lizardman.png',
      walk1: 'lizardman_walk1.png',
      walk2: 'lizardman_walk2.png',
      atk1: 'lizardman_atk1.png',
      atk2: 'lizardman_atk2.png',
      corpse: 'lizardman_corpse.png'
    }
  },
  lizardman_azure: {
    kind: 'lizardman_azure',
    spriteBase: 'lizardman',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'melee',
    minFloor: 3,
    radius: 14,
    baseHp: 81,
    baseDamage: 18,
    speed: 133,
    xpValue: 33
  },
  lizardman_crimson: {
    kind: 'lizardman_crimson',
    spriteBase: 'lizardman',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'melee',
    minFloor: 4,
    radius: 14,
    baseHp: 95,
    baseDamage: 21,
    speed: 141,
    xpValue: 39
  },
  wraith: {
    kind: 'wraith',
    attackType: 'ranged',
    minFloor: 3,
    radius: 14,
    baseHp: 72,
    baseDamage: 18,
    speed: 130,
    xpValue: 34,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e',
    sprites: {
      idle: 'wraith.png',
      walk1: 'wraith_walk1.png',
      walk2: 'wraith_walk2.png',
      atk1: 'wraith_atk1.png',
      atk2: 'wraith_atk2.png',
      corpse: 'wraith_corpse.png'
    }
  },
  wraith_azure: {
    kind: 'wraith_azure',
    spriteBase: 'wraith',
    spriteFilter: 'hue-rotate(120deg) saturate(1.4)',
    attackType: 'ranged',
    minFloor: 4,
    radius: 14,
    baseHp: 86,
    baseDamage: 21,
    speed: 138,
    xpValue: 40,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  wraith_crimson: {
    kind: 'wraith_crimson',
    spriteBase: 'wraith',
    spriteFilter: 'hue-rotate(240deg) saturate(1.5)',
    attackType: 'ranged',
    minFloor: 5,
    radius: 14,
    baseHp: 100,
    baseDamage: 25,
    speed: 146,
    xpValue: 47,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: '#22c55e'
  },
  iron_golem: {
    kind: 'iron_golem',
    spriteBase: 'golem',
    spriteFilter: 'saturate(0.3) brightness(1.2)',
    attackType: 'melee',
    minFloor: 4,
    radius: 17,
    baseHp: 150,
    baseDamage: 24,
    speed: 80,
    xpValue: 52
  }
};
