/**
 * DRPG — Enemy Data Definitions
 */

/**
 * @typedef {{
 *   kind: string,
 *   isBoss: (boolean|undefined),
 *   canOpenDoors: (boolean|undefined),
 *   attackType: string,
 *   radius: number,
 *   baseHp: number,
 *   baseDamage: number,
 *   speed: number,
 *   xpValue: number,
 *   maxActionCounter: (number|undefined),
 *   floorRange: !Array<?number>,
 *   spriteBase: (string|undefined),
 *   spriteFilter: (string|undefined),
 *   attackRange: (number|undefined),
 *   projectileSpeed: (number|undefined),
 *   projectileColor: (string|undefined),
 *   projectileType: (string|undefined),
 *   effectDuration: (number|undefined),
 *   effectDamagePerSecond: (number|undefined),
 *   sprites: (!Object<string, string>|undefined)
 * }}
 */
let EnemyConfigSpec;

export class EnemyConfig {
  /**
   * @param {!EnemyConfigSpec} config
   */
  constructor(config) {
    /** @type {string} */
    this.kind = config.kind;
    /** @type {boolean} */
    this.isBoss = Boolean(config.isBoss);
    /** @type {boolean} */
    this.canOpenDoors = Boolean(config.canOpenDoors);
    /** @type {string} */
    this.attackType = config.attackType;
    /** @type {number} */
    this.radius = config.radius;
    /** @type {number} */
    this.baseHp = config.baseHp;
    /** @type {number} */
    this.baseDamage = config.baseDamage;
    /** @type {number} */
    this.speed = config.speed;
    /** @type {number} */
    this.xpValue = config.xpValue;
    /** @type {number} */
    this.maxActionCounter = config.maxActionCounter || 15;
    /** @type {!Array<?number>} */
    this.floorRange = config.floorRange.slice();
    /** @type {?string} */
    this.spriteBase = config.spriteBase || null;
    /** @type {?string} */
    this.spriteFilter = config.spriteFilter || null;
    /** @type {number} */
    this.attackRange = config.attackRange || 0;
    /** @type {number} */
    this.projectileSpeed = config.projectileSpeed || 0;
    /** @type {?string} */
    this.projectileColor = config.projectileColor || null;
    /** @type {?string} */
    this.projectileType = config.projectileType || null;
    /** @type {number} */
    this.effectDuration = config.effectDuration || 0;
    /** @type {number} */
    this.effectDamagePerSecond = config.effectDamagePerSecond || 0;
    /** @type {?Object} */
    this.sprites = config.sprites || null;
  }
}

/** @type {!Object<string, !EnemyConfigSpec>} */
const ENEMY_TYPES_JSON = {
  rat: {
    kind: "rat",
    attackType: "melee",
    floorRange: [1, 3],
    radius: 10,
    baseHp: 24,
    baseDamage: 7,
    speed: 155,
    xpValue: 14,
    sprites: {
      idle: "rat.png",
      walk1: "rat_walk1.png",
      walk2: "rat_walk2.png",
      atk1: "rat_atk1.png",
      atk2: "rat_atk2.png",
      corpse: "rat_corpse.png"
    }
  },
  bat: {
    kind: "bat",
    attackType: "melee",
    floorRange: [1, 3],
    radius: 11,
    baseHp: 28,
    baseDamage: 8,
    speed: 165,
    xpValue: 16,
    sprites: {
      idle: "bat.png",
      walk1: "bat_walk1.png",
      walk2: "bat_walk2.png",
      atk1: "bat_atk1.png",
      atk2: "bat_atk2.png",
      corpse: "bat_corpse.png"
    }
  },
  goblin: {
    kind: "goblin",
    canOpenDoors: true,
    attackType: "melee",
    radius: 13,
    baseHp: 35,
    baseDamage: 9,
    speed: 130,
    xpValue: 18,
    floorRange: [1, 3],
    sprites: {
      idle: "goblin.png",
      walk1: "goblin_walk1.png",
      walk2: "goblin_walk2.png",
      atk1: "goblin_atk1.png",
      atk2: "goblin_atk2.png",
      corpse: "goblin_corpse.png"
    }
  },
  wolf: {
    kind: "wolf",
    attackType: "melee",
    floorRange: [1, 3],
    radius: 14,
    baseHp: 68,
    baseDamage: 15,
    projectileColor: "#a855f7",
    projectileType: "arrow",
    speed: 160,
    xpValue: 30,
    sprites: {
      idle: "wolf.png",
      walk1: "wolf_walk1.png",
      walk2: "wolf_walk2.png",
      atk1: "wolf_atk1.png",
      atk2: "wolf_atk2.png",
      corpse: "wolf_corpse.png"
    }
  },
  bandit: {
    kind: "bandit",
    canOpenDoors: true,
    attackType: "melee",
    floorRange: [1, 3],
    radius: 13,
    baseHp: 58,
    baseDamage: 13,
    speed: 135,
    xpValue: 25,
    sprites: {
      idle: "bandit.png",
      walk1: "bandit_walk1.png",
      walk2: "bandit_walk2.png",
      atk1: "bandit_atk1.png",
      atk2: "bandit_atk2.png",
      corpse: "bandit_corpse.png"
    }
  },
  archer: {
    kind: "archer",
    canOpenDoors: true,
    attackType: "ranged",
    radius: 13,
    baseHp: 32,
    baseDamage: 10,
    speed: 95,
    xpValue: 20,
    floorRange: [1, 3],
    attackRange: 220,
    projectileColor: "#d97706",
    projectileType: "arrow",
    projectileSpeed: 280,
    sprites: {
      idle: "archer.png",
      walk1: "archer_walk1.png",
      walk2: "archer_walk2.png",
      atk1: "archer_atk1.png",
      atk2: "archer_atk2.png",
      corpse: "archer_corpse.png"
    }
  },
  skeleton: {
    kind: "skeleton",
    attackType: "melee",
    radius: 13,
    baseHp: 48,
    baseDamage: 12,
    speed: 105,
    xpValue: 22,
    floorRange: [1, 3],
    sprites: {
      idle: "skeleton.png",
      walk1: "skeleton_walk1.png",
      walk2: "skeleton_walk2.png",
      atk1: "skeleton_atk1.png",
      atk2: "skeleton_atk2.png",
      corpse: "skeleton_corpse.png"
    }
  },
  imp: {
    kind: "imp",
    canOpenDoors: true,
    attackType: "ranged",
    floorRange: [1, 3],
    radius: 12,
    baseHp: 38,
    baseDamage: 12,
    speed: 140,
    xpValue: 22,
    attackRange: 220,
    projectileColor: "#f97316",
    projectileType: "fireball",
    projectileSpeed: 280,
    sprites: {
      idle: "imp.png",
      walk1: "imp_walk1.png",
      walk2: "imp_walk2.png",
      atk1: "imp_atk1.png",
      atk2: "imp_atk2.png",
      corpse: "imp_corpse.png"
    }
  },
  poison_slime: {
    kind: "poison_slime",
    attackType: "ranged",
    floorRange: [1, 3],
    radius: 13,
    baseHp: 45,
    baseDamage: 11,
    speed: 100,
    xpValue: 24,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#22c55e",
    projectileType: "slime",
    sprites: {
      idle: "poison_slime.png",
      walk1: "poison_slime_walk1.png",
      walk2: "poison_slime_walk2.png",
      atk1: "poison_slime_atk1.png",
      atk2: "poison_slime_atk2.png",
      corpse: "poison_slime_corpse.png"
    }
  },
  charging_beast: {
    kind: "charging_beast",
    attackType: "melee",
    floorRange: [1, 3],
    radius: 16,
    baseHp: 80,
    baseDamage: 18,
    speed: 175,
    xpValue: 34,
    sprites: {
      idle: "charging_beast.png",
      walk1: "charging_beast_walk1.png",
      walk2: "charging_beast_walk2.png",
      atk1: "charging_beast_atk1.png",
      atk2: "charging_beast_atk2.png",
      corpse: "charging_beast_corpse.png"
    }
  },
  boss: {
    kind: "boss",
    isBoss: true,
    attackType: "melee",
    radius: 18,
    baseHp: 130,
    baseDamage: 18,
    speed: 95,
    xpValue: 60,
    floorRange: [1, 3],
    sprites: {
      idle: "boss.png",
      walk1: "boss_walk1.png",
      walk2: "boss_walk2.png",
      atk1: "boss_atk1.png",
      atk2: "boss_atk2.png",
      corpse: "boss_corpse.png"
    }
  },
  azure_rat: {
    kind: "azure_rat",
    spriteBase: "rat",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [2, 4],
    radius: 10,
    baseHp: 32,
    baseDamage: 8,
    speed: 163,
    xpValue: 20
  },
  azure_bat: {
    kind: "azure_bat",
    spriteBase: "bat",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [2, 4],
    radius: 11,
    baseHp: 38,
    baseDamage: 10,
    speed: 173,
    xpValue: 22
  },
  azure_goblin: {
    kind: "azure_goblin",
    canOpenDoors: true,
    spriteBase: "goblin",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [2, 4],
    radius: 13,
    baseHp: 47,
    baseDamage: 11,
    speed: 136,
    xpValue: 25
  },
  azure_wolf: {
    kind: "azure_wolf",
    spriteBase: "wolf",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [2, 4],
    radius: 14,
    baseHp: 92,
    baseDamage: 18,
    speed: 168,
    xpValue: 42,
    projectileColor: "#a855f7",
    projectileType: "arrow"
  },
  azure_bandit: {
    kind: "azure_bandit",
    canOpenDoors: true,
    spriteBase: "bandit",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [2, 4],
    radius: 13,
    baseHp: 78,
    baseDamage: 16,
    speed: 142,
    xpValue: 35
  },
  azure_archer: {
    kind: "azure_archer",
    canOpenDoors: true,
    spriteBase: "archer",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [2, 4],
    radius: 13,
    baseHp: 43,
    baseDamage: 12,
    speed: 100,
    xpValue: 28,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#d97706",
    projectileType: "arrow"
  },
  azure_skeleton: {
    kind: "azure_skeleton",
    spriteBase: "skeleton",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [2, 4],
    radius: 13,
    baseHp: 65,
    baseDamage: 14,
    speed: 110,
    xpValue: 31
  },
  azure_imp: {
    kind: "azure_imp",
    canOpenDoors: true,
    spriteBase: "imp",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [2, 4],
    radius: 12,
    baseHp: 51,
    baseDamage: 14,
    speed: 147,
    xpValue: 31,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  azure_poison_slime: {
    kind: "azure_poison_slime",
    spriteBase: "poison_slime",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [2, 4],
    radius: 13,
    baseHp: 61,
    baseDamage: 13,
    speed: 105,
    xpValue: 34,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#22c55e",
    projectileType: "slime"
  },
  azure_charging_beast: {
    kind: "azure_charging_beast",
    spriteBase: "charging_beast",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [2, 4],
    radius: 16,
    baseHp: 108,
    baseDamage: 22,
    speed: 184,
    xpValue: 48
  },
  crimson_rat: {
    kind: "crimson_rat",
    spriteBase: "rat",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [3, 5],
    radius: 10,
    baseHp: 42,
    baseDamage: 10,
    speed: 170,
    xpValue: 27
  },
  crimson_bat: {
    kind: "crimson_bat",
    spriteBase: "bat",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [3, 5],
    radius: 11,
    baseHp: 49,
    baseDamage: 12,
    speed: 182,
    xpValue: 30
  },
  crimson_goblin: {
    kind: "crimson_goblin",
    canOpenDoors: true,
    spriteBase: "goblin",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [3, 5],
    radius: 13,
    baseHp: 61,
    baseDamage: 13,
    speed: 143,
    xpValue: 34
  },
  crimson_wolf: {
    kind: "crimson_wolf",
    spriteBase: "wolf",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [3, 5],
    radius: 14,
    baseHp: 119,
    baseDamage: 22,
    speed: 176,
    xpValue: 57,
    projectileColor: "#a855f7",
    projectileType: "arrow"
  },
  crimson_bandit: {
    kind: "crimson_bandit",
    canOpenDoors: true,
    spriteBase: "bandit",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [3, 5],
    radius: 13,
    baseHp: 102,
    baseDamage: 19,
    speed: 148,
    xpValue: 48
  },
  crimson_archer: {
    kind: "crimson_archer",
    canOpenDoors: true,
    spriteBase: "archer",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [3, 5],
    radius: 13,
    baseHp: 56,
    baseDamage: 14,
    speed: 105,
    xpValue: 38,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#d97706",
    projectileType: "arrow"
  },
  crimson_skeleton: {
    kind: "crimson_skeleton",
    spriteBase: "skeleton",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [3, 5],
    radius: 13,
    baseHp: 84,
    baseDamage: 17,
    speed: 116,
    xpValue: 42
  },
  crimson_imp: {
    kind: "crimson_imp",
    canOpenDoors: true,
    spriteBase: "imp",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [3, 5],
    radius: 12,
    baseHp: 66,
    baseDamage: 17,
    speed: 154,
    xpValue: 42,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  crimson_poison_slime: {
    kind: "crimson_poison_slime",
    spriteBase: "poison_slime",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [3, 5],
    radius: 13,
    baseHp: 79,
    baseDamage: 16,
    speed: 110,
    xpValue: 46,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#22c55e",
    projectileType: "slime"
  },
  crimson_charging_beast: {
    kind: "crimson_charging_beast",
    spriteBase: "charging_beast",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [3, 5],
    radius: 16,
    baseHp: 140,
    baseDamage: 26,
    speed: 193,
    xpValue: 65
  },
  orc: {
    kind: "orc",
    canOpenDoors: true,
    attackType: "melee",
    floorRange: [4, 6],
    radius: 15,
    baseHp: 78,
    baseDamage: 15,
    projectileColor: "#a855f7",
    projectileType: "arrow",
    speed: 115,
    xpValue: 30,
    sprites: {
      idle: "orc.png",
      walk1: "orc_walk1.png",
      walk2: "orc_walk2.png",
      atk1: "orc_atk1.png",
      atk2: "orc_atk2.png",
      corpse: "orc_corpse.png"
    }
  },
  lizardman: {
    kind: "lizardman",
    canOpenDoors: true,
    attackType: "melee",
    floorRange: [4, 6],
    radius: 14,
    baseHp: 68,
    baseDamage: 15,
    projectileColor: "#a855f7",
    projectileType: "arrow",
    speed: 125,
    xpValue: 28,
    sprites: {
      idle: "lizardman.png",
      walk1: "lizardman_walk1.png",
      walk2: "lizardman_walk2.png",
      atk1: "lizardman_atk1.png",
      atk2: "lizardman_atk2.png",
      corpse: "lizardman_corpse.png"
    }
  },
  ghost: {
    kind: "ghost",
    attackType: "ranged",
    floorRange: [4, 6],
    radius: 13,
    baseHp: 52,
    baseDamage: 13,
    speed: 120,
    xpValue: 26,
    attackRange: 220,
    projectileColor: "#f97316",
    projectileType: "fireball",
    projectileSpeed: 280,
    sprites: {
      idle: "ghost.png",
      walk1: "ghost_walk1.png",
      walk2: "ghost_walk2.png",
      atk1: "ghost_atk1.png",
      atk2: "ghost_atk2.png",
      corpse: "ghost_corpse.png"
    }
  },
  wraith: {
    kind: "wraith",
    attackType: "ranged",
    floorRange: [4, 6],
    radius: 14,
    baseHp: 72,
    baseDamage: 18,
    speed: 130,
    xpValue: 34,
    attackRange: 220,
    projectileColor: "#f97316",
    projectileType: "fireball",
    projectileSpeed: 280,
    sprites: {
      idle: "wraith.png",
      walk1: "wraith_walk1.png",
      walk2: "wraith_walk2.png",
      atk1: "wraith_atk1.png",
      atk2: "wraith_atk2.png",
      corpse: "wraith_corpse.png"
    }
  },
  cultist: {
    kind: "cultist",
    canOpenDoors: true,
    attackType: "ranged",
    floorRange: [4, 6],
    radius: 13,
    baseHp: 50,
    baseDamage: 14,
    speed: 110,
    xpValue: 26,
    attackRange: 220,
    projectileColor: "#f97316",
    projectileType: "fireball",
    projectileSpeed: 280,
    sprites: {
      idle: "cultist.png",
      walk1: "cultist_walk1.png",
      walk2: "cultist_walk2.png",
      atk1: "cultist_atk1.png",
      atk2: "cultist_atk2.png",
      corpse: "cultist_corpse.png"
    }
  },
  witch: {
    kind: "witch",
    canOpenDoors: true,
    attackType: "ranged",
    floorRange: [4, 6],
    radius: 13,
    baseHp: 55,
    baseDamage: 16,
    speed: 105,
    xpValue: 30,
    attackRange: 220,
    projectileColor: "#f97316",
    projectileType: "fireball",
    projectileSpeed: 280,
    sprites: {
      idle: "witch.png",
      walk1: "witch_walk1.png",
      walk2: "witch_walk2.png",
      atk1: "witch_atk1.png",
      atk2: "witch_atk2.png",
      corpse: "witch_corpse.png"
    }
  },
  mimic: {
    kind: "mimic",
    attackType: "melee",
    floorRange: [4, 6],
    radius: 14,
    baseHp: 70,
    baseDamage: 17,
    speed: 110,
    xpValue: 35,
    sprites: {
      idle: "mimic.png",
      walk1: "mimic_walk1.png",
      walk2: "mimic_walk2.png",
      atk1: "mimic_atk1.png",
      atk2: "mimic_atk2.png",
      corpse: "mimic_corpse.png"
    }
  },
  tentacle: {
    kind: "tentacle",
    attackType: "melee",
    floorRange: [4, 6],
    radius: 15,
    baseHp: 65,
    baseDamage: 14,
    speed: 95,
    xpValue: 28,
    sprites: {
      idle: "tentacle.png",
      walk1: "tentacle_walk1.png",
      walk2: "tentacle_walk2.png",
      atk1: "tentacle_atk1.png",
      atk2: "tentacle_atk2.png",
      corpse: "tentacle_corpse.png"
    }
  },
  knight: {
    kind: "knight",
    canOpenDoors: true,
    attackType: "melee",
    floorRange: [4, 6],
    radius: 15,
    baseHp: 95,
    baseDamage: 16,
    speed: 105,
    xpValue: 36,
    sprites: {
      idle: "knight.png",
      walk1: "knight_walk1.png",
      walk2: "knight_walk2.png",
      atk1: "knight_atk1.png",
      atk2: "knight_atk2.png",
      corpse: "knight_corpse.png"
    }
  },
  golem: {
    kind: "golem",
    attackType: "melee",
    floorRange: [4, 6],
    radius: 17,
    baseHp: 120,
    baseDamage: 20,
    speed: 75,
    xpValue: 42,
    sprites: {
      idle: "golem.png",
      walk1: "golem_walk1.png",
      walk2: "golem_walk2.png",
      atk1: "golem_atk1.png",
      atk2: "golem_atk2.png",
      corpse: "golem_corpse.png"
    }
  },
  crypt_overlord: {
    kind: "crypt_overlord",
    isBoss: true,
    spriteBase: "boss",
    spriteFilter: "hue-rotate(110deg) saturate(1.2)",
    attackType: "melee",
    radius: 18,
    baseHp: 190,
    baseDamage: 24,
    speed: 98,
    xpValue: 90,
    floorRange: [4, 6]
  },
  azure_orc: {
    kind: "azure_orc",
    canOpenDoors: true,
    spriteBase: "orc",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [5, 7],
    radius: 15,
    baseHp: 105,
    baseDamage: 18,
    speed: 121,
    xpValue: 42,
    projectileColor: "#a855f7",
    projectileType: "arrow"
  },
  azure_lizardman: {
    kind: "azure_lizardman",
    canOpenDoors: true,
    spriteBase: "lizardman",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [5, 7],
    radius: 14,
    baseHp: 92,
    baseDamage: 18,
    speed: 131,
    xpValue: 39,
    projectileColor: "#a855f7",
    projectileType: "arrow"
  },
  azure_ghost: {
    kind: "azure_ghost",
    spriteBase: "ghost",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [5, 7],
    radius: 13,
    baseHp: 70,
    baseDamage: 16,
    speed: 126,
    xpValue: 36,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  azure_wraith: {
    kind: "azure_wraith",
    spriteBase: "wraith",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [5, 7],
    radius: 14,
    baseHp: 97,
    baseDamage: 22,
    speed: 136,
    xpValue: 48,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  azure_cultist: {
    kind: "azure_cultist",
    canOpenDoors: true,
    spriteBase: "cultist",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [5, 7],
    radius: 13,
    baseHp: 68,
    baseDamage: 17,
    speed: 116,
    xpValue: 36,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  azure_witch: {
    kind: "azure_witch",
    canOpenDoors: true,
    spriteBase: "witch",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [5, 7],
    radius: 13,
    baseHp: 74,
    baseDamage: 19,
    speed: 110,
    xpValue: 42,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  azure_mimic: {
    kind: "azure_mimic",
    spriteBase: "mimic",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [5, 7],
    radius: 14,
    baseHp: 94,
    baseDamage: 20,
    speed: 116,
    xpValue: 49
  },
  azure_tentacle: {
    kind: "azure_tentacle",
    spriteBase: "tentacle",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [5, 7],
    radius: 15,
    baseHp: 88,
    baseDamage: 17,
    speed: 100,
    xpValue: 39
  },
  azure_knight: {
    kind: "azure_knight",
    canOpenDoors: true,
    spriteBase: "knight",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [5, 7],
    radius: 15,
    baseHp: 128,
    baseDamage: 19,
    speed: 110,
    xpValue: 50
  },
  azure_golem: {
    kind: "azure_golem",
    spriteBase: "golem",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [5, 7],
    radius: 17,
    baseHp: 162,
    baseDamage: 24,
    speed: 79,
    xpValue: 59
  },
  crimson_orc: {
    kind: "crimson_orc",
    canOpenDoors: true,
    spriteBase: "orc",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [6, 8],
    radius: 15,
    baseHp: 136,
    baseDamage: 22,
    speed: 127,
    xpValue: 57,
    projectileColor: "#a855f7",
    projectileType: "arrow"
  },
  crimson_lizardman: {
    kind: "crimson_lizardman",
    canOpenDoors: true,
    spriteBase: "lizardman",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [6, 8],
    radius: 14,
    baseHp: 119,
    baseDamage: 22,
    speed: 138,
    xpValue: 53,
    projectileColor: "#a855f7",
    projectileType: "arrow"
  },
  crimson_ghost: {
    kind: "crimson_ghost",
    spriteBase: "ghost",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [6, 8],
    radius: 13,
    baseHp: 91,
    baseDamage: 19,
    speed: 132,
    xpValue: 49,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  crimson_wraith: {
    kind: "crimson_wraith",
    spriteBase: "wraith",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [6, 8],
    radius: 14,
    baseHp: 126,
    baseDamage: 26,
    speed: 143,
    xpValue: 65,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  crimson_cultist: {
    kind: "crimson_cultist",
    canOpenDoors: true,
    spriteBase: "cultist",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [6, 8],
    radius: 13,
    baseHp: 88,
    baseDamage: 20,
    speed: 121,
    xpValue: 49,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  crimson_witch: {
    kind: "crimson_witch",
    canOpenDoors: true,
    spriteBase: "witch",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [6, 8],
    radius: 13,
    baseHp: 96,
    baseDamage: 23,
    speed: 116,
    xpValue: 57,
    attackRange: 220,
    projectileSpeed: 280,
    projectileColor: "#f97316",
    projectileType: "fireball"
  },
  crimson_mimic: {
    kind: "crimson_mimic",
    spriteBase: "mimic",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [6, 8],
    radius: 14,
    baseHp: 122,
    baseDamage: 25,
    speed: 121,
    xpValue: 66
  },
  crimson_tentacle: {
    kind: "crimson_tentacle",
    spriteBase: "tentacle",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [6, 8],
    radius: 15,
    baseHp: 114,
    baseDamage: 20,
    speed: 105,
    xpValue: 53
  },
  crimson_knight: {
    kind: "crimson_knight",
    canOpenDoors: true,
    spriteBase: "knight",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [6, 8],
    radius: 15,
    baseHp: 166,
    baseDamage: 23,
    speed: 116,
    xpValue: 68
  },
  crimson_golem: {
    kind: "crimson_golem",
    spriteBase: "golem",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [6, 8],
    radius: 17,
    baseHp: 210,
    baseDamage: 29,
    speed: 82,
    xpValue: 80
  },
  cavern_warlord: {
    kind: "cavern_warlord",
    isBoss: true,
    spriteBase: "boss",
    spriteFilter: "hue-rotate(40deg) saturate(1.4)",
    attackType: "melee",
    radius: 18,
    baseHp: 260,
    baseDamage: 30,
    speed: 102,
    xpValue: 125,
    floorRange: [7, 9]
  },
  wendigo: {
    kind: "wendigo",
    canOpenDoors: true,
    attackType: "melee",
    floorRange: [7, 9],
    radius: 14,
    baseHp: 115,
    baseDamage: 22,
    speed: 145,
    xpValue: 48,
    sprites: {
      idle: "wendigo.png",
      walk1: "wendigo_walk1.png",
      walk2: "wendigo_walk2.png",
      atk1: "wendigo_atk1.png",
      atk2: "wendigo_atk2.png",
      corpse: "wendigo_corpse.png"
    }
  },
  canopy_watcher: {
    kind: "canopy_watcher",
    attackType: "ranged",
    floorRange: [7, 9],
    radius: 14,
    baseHp: 95,
    baseDamage: 21,
    speed: 85,
    xpValue: 44,
    attackRange: 240,
    projectileColor: "#dc2626",
    projectileType: "fireball",
    projectileSpeed: 290,
    sprites: {
      idle: "canopy_watcher.png",
      walk1: "canopy_watcher_walk1.png",
      walk2: "canopy_watcher_walk2.png",
      atk1: "canopy_watcher_atk1.png",
      atk2: "canopy_watcher_atk2.png",
      corpse: "canopy_watcher_corpse.png"
    }
  },
  land_angler: {
    kind: "land_angler",
    attackType: "melee",
    floorRange: [7, 9],
    radius: 16,
    baseHp: 145,
    baseDamage: 26,
    speed: 95,
    xpValue: 54,
    sprites: {
      idle: "land_angler.png",
      walk1: "land_angler_walk1.png",
      walk2: "land_angler_walk2.png",
      atk1: "land_angler_atk1.png",
      atk2: "land_angler_atk2.png",
      corpse: "land_angler_corpse.png"
    }
  },
  husk_oak: {
    kind: "husk_oak",
    attackType: "melee",
    floorRange: [7, 9],
    radius: 16,
    baseHp: 170,
    baseDamage: 25,
    speed: 80,
    xpValue: 58,
    sprites: {
      idle: "husk_oak.png",
      walk1: "husk_oak_walk1.png",
      walk2: "husk_oak_walk2.png",
      atk1: "husk_oak_atk1.png",
      atk2: "husk_oak_atk2.png",
      corpse: "husk_oak_corpse.png"
    }
  },
  spore_fiend: {
    kind: "spore_fiend",
    canOpenDoors: true,
    attackType: "melee",
    floorRange: [7, 9],
    radius: 13,
    baseHp: 110,
    baseDamage: 20,
    speed: 110,
    xpValue: 46,
    effectDuration: 4.0,
    effectDamagePerSecond: 2,
    sprites: {
      idle: "spore_fiend.png",
      walk1: "spore_fiend_walk1.png",
      walk2: "spore_fiend_walk2.png",
      atk1: "spore_fiend_atk1.png",
      atk2: "spore_fiend_atk2.png",
      corpse: "spore_fiend_corpse.png"
    }
  },
  briar_stalker: {
    kind: "briar_stalker",
    attackType: "melee",
    floorRange: [7, 9],
    radius: 13,
    baseHp: 105,
    baseDamage: 23,
    speed: 155,
    xpValue: 48,
    sprites: {
      idle: "briar_stalker.png",
      walk1: "briar_stalker_walk1.png",
      walk2: "briar_stalker_walk2.png",
      atk1: "briar_stalker_atk1.png",
      atk2: "briar_stalker_atk2.png",
      corpse: "briar_stalker_corpse.png"
    }
  },
  gloom_moth: {
    kind: "gloom_moth",
    attackType: "ranged",
    floorRange: [7, 9],
    radius: 13,
    baseHp: 90,
    baseDamage: 20,
    speed: 120,
    xpValue: 45,
    attackRange: 220,
    projectileColor: "#fbbf24",
    projectileType: "fireball",
    projectileSpeed: 270,
    sprites: {
      idle: "gloom_moth.png",
      walk1: "gloom_moth_walk1.png",
      walk2: "gloom_moth_walk2.png",
      atk1: "gloom_moth_atk1.png",
      atk2: "gloom_moth_atk2.png",
      corpse: "gloom_moth_corpse.png"
    }
  },
  mire_toad: {
    kind: "mire_toad",
    attackType: "melee",
    floorRange: [7, 9],
    radius: 15,
    baseHp: 135,
    baseDamage: 22,
    speed: 105,
    xpValue: 50,
    sprites: {
      idle: "mire_toad.png",
      walk1: "mire_toad_walk1.png",
      walk2: "mire_toad_walk2.png",
      atk1: "mire_toad_atk1.png",
      atk2: "mire_toad_atk2.png",
      corpse: "mire_toad_corpse.png"
    }
  },
  hollow_stag: {
    kind: "hollow_stag",
    attackType: "melee",
    floorRange: [7, 9],
    radius: 15,
    baseHp: 130,
    baseDamage: 24,
    speed: 150,
    xpValue: 52,
    sprites: {
      idle: "hollow_stag.png",
      walk1: "hollow_stag_walk1.png",
      walk2: "hollow_stag_walk2.png",
      atk1: "hollow_stag_atk1.png",
      atk2: "hollow_stag_atk2.png",
      corpse: "hollow_stag_corpse.png"
    }
  },
  root_crawler: {
    kind: "root_crawler",
    attackType: "melee",
    floorRange: [7, 9],
    radius: 13,
    baseHp: 115,
    baseDamage: 21,
    speed: 125,
    xpValue: 46,
    sprites: {
      idle: "root_crawler.png",
      walk1: "root_crawler_walk1.png",
      walk2: "root_crawler_walk2.png",
      atk1: "root_crawler_atk1.png",
      atk2: "root_crawler_atk2.png",
      corpse: "root_crawler_corpse.png"
    }
  },
  azure_wendigo: {
    kind: "azure_wendigo",
    canOpenDoors: true,
    spriteBase: "wendigo",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 14,
    baseHp: 155,
    baseDamage: 26,
    speed: 152,
    xpValue: 67
  },
  azure_canopy_watcher: {
    kind: "azure_canopy_watcher",
    spriteBase: "canopy_watcher",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [8, 10],
    radius: 14,
    baseHp: 128,
    baseDamage: 25,
    speed: 89,
    xpValue: 62,
    attackRange: 240,
    projectileColor: "#dc2626",
    projectileType: "fireball",
    projectileSpeed: 290
  },
  azure_land_angler: {
    kind: "azure_land_angler",
    spriteBase: "land_angler",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 16,
    baseHp: 196,
    baseDamage: 31,
    speed: 100,
    xpValue: 76
  },
  azure_husk_oak: {
    kind: "azure_husk_oak",
    spriteBase: "husk_oak",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 16,
    baseHp: 230,
    baseDamage: 30,
    speed: 84,
    xpValue: 81
  },
  azure_spore_fiend: {
    kind: "azure_spore_fiend",
    canOpenDoors: true,
    spriteBase: "spore_fiend",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 13,
    baseHp: 148,
    baseDamage: 24,
    speed: 116,
    xpValue: 64,
    effectDuration: 4.0,
    effectDamagePerSecond: 2
  },
  azure_briar_stalker: {
    kind: "azure_briar_stalker",
    spriteBase: "briar_stalker",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 13,
    baseHp: 142,
    baseDamage: 28,
    speed: 163,
    xpValue: 67
  },
  azure_gloom_moth: {
    kind: "azure_gloom_moth",
    spriteBase: "gloom_moth",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "ranged",
    floorRange: [8, 10],
    radius: 13,
    baseHp: 122,
    baseDamage: 24,
    speed: 126,
    xpValue: 63,
    attackRange: 220,
    projectileColor: "#fbbf24",
    projectileType: "fireball",
    projectileSpeed: 270
  },
  azure_mire_toad: {
    kind: "azure_mire_toad",
    spriteBase: "mire_toad",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 15,
    baseHp: 182,
    baseDamage: 26,
    speed: 110,
    xpValue: 70
  },
  azure_hollow_stag: {
    kind: "azure_hollow_stag",
    spriteBase: "hollow_stag",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 15,
    baseHp: 176,
    baseDamage: 29,
    speed: 158,
    xpValue: 73
  },
  azure_root_crawler: {
    kind: "azure_root_crawler",
    spriteBase: "root_crawler",
    spriteFilter: "hue-rotate(180deg) saturate(1.4)",
    attackType: "melee",
    floorRange: [8, 10],
    radius: 13,
    baseHp: 155,
    baseDamage: 25,
    speed: 131,
    xpValue: 64
  },
  crimson_wendigo: {
    kind: "crimson_wendigo",
    canOpenDoors: true,
    spriteBase: "wendigo",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 14,
    baseHp: 201,
    baseDamage: 32,
    speed: 160,
    xpValue: 91
  },
  crimson_canopy_watcher: {
    kind: "crimson_canopy_watcher",
    spriteBase: "canopy_watcher",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [9, 11],
    radius: 14,
    baseHp: 166,
    baseDamage: 30,
    speed: 94,
    xpValue: 84,
    attackRange: 240,
    projectileColor: "#dc2626",
    projectileType: "fireball",
    projectileSpeed: 290
  },
  crimson_land_angler: {
    kind: "crimson_land_angler",
    spriteBase: "land_angler",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 16,
    baseHp: 254,
    baseDamage: 38,
    speed: 105,
    xpValue: 103
  },
  crimson_husk_oak: {
    kind: "crimson_husk_oak",
    spriteBase: "husk_oak",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 16,
    baseHp: 298,
    baseDamage: 36,
    speed: 88,
    xpValue: 110
  },
  crimson_spore_fiend: {
    kind: "crimson_spore_fiend",
    canOpenDoors: true,
    spriteBase: "spore_fiend",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 13,
    baseHp: 192,
    baseDamage: 29,
    speed: 121,
    xpValue: 87,
    effectDuration: 4.0,
    effectDamagePerSecond: 2
  },
  crimson_briar_stalker: {
    kind: "crimson_briar_stalker",
    spriteBase: "briar_stalker",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 13,
    baseHp: 184,
    baseDamage: 33,
    speed: 170,
    xpValue: 91
  },
  crimson_gloom_moth: {
    kind: "crimson_gloom_moth",
    spriteBase: "gloom_moth",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "ranged",
    floorRange: [9, 11],
    radius: 13,
    baseHp: 158,
    baseDamage: 29,
    speed: 132,
    xpValue: 86,
    attackRange: 220,
    projectileColor: "#fbbf24",
    projectileType: "fireball",
    projectileSpeed: 270
  },
  crimson_mire_toad: {
    kind: "crimson_mire_toad",
    spriteBase: "mire_toad",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 15,
    baseHp: 236,
    baseDamage: 32,
    speed: 116,
    xpValue: 95
  },
  crimson_hollow_stag: {
    kind: "crimson_hollow_stag",
    spriteBase: "hollow_stag",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 15,
    baseHp: 228,
    baseDamage: 35,
    speed: 165,
    xpValue: 99
  },
  crimson_root_crawler: {
    kind: "crimson_root_crawler",
    spriteBase: "root_crawler",
    spriteFilter: "hue-rotate(300deg) saturate(1.6)",
    attackType: "melee",
    floorRange: [9, 11],
    radius: 13,
    baseHp: 201,
    baseDamage: 30,
    speed: 138,
    xpValue: 87
  },
  obsidian_archon: {
    kind: "obsidian_archon",
    isBoss: true,
    spriteBase: "boss",
    spriteFilter: "hue-rotate(250deg) saturate(1.3)",
    attackType: "melee",
    radius: 18,
    baseHp: 340,
    baseDamage: 36,
    speed: 106,
    xpValue: 165,
    floorRange: [10, 12]
  },
  hell_overlord: {
    kind: "hell_overlord",
    isBoss: true,
    spriteBase: "boss",
    spriteFilter: "hue-rotate(330deg) saturate(1.6) brightness(0.95)",
    attackType: "melee",
    radius: 20,
    baseHp: 440,
    baseDamage: 44,
    speed: 110,
    xpValue: 220,
    floorRange: [13, 13]
  }
};

/** @type {!Object<string, !EnemyConfig>} */
export const ENEMY_TYPES = {};
for (const key of Object.keys(ENEMY_TYPES_JSON)) {
  ENEMY_TYPES[key] = new EnemyConfig(ENEMY_TYPES_JSON[key]);
}
