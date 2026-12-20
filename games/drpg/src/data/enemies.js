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
