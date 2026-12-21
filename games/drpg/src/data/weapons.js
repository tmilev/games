/**
 * DRPG — Weapon Definitions (pure data)
 */

export const WEAPONS = [
  {
    id: 'rusty_dagger',
    name: 'Rusty Dagger',
    slot: 'weapon',
    icon: 'weapon_rusty_dagger.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonusMin: 2, damageBonusMax: 4, defense: 0, maxHp: 0, maxMp: 0, critChance: 0.05 }
  },
  {
    id: 'iron_sword',
    name: 'Iron Sword',
    slot: 'weapon',
    icon: 'weapon_iron_sword.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonusMin: 4, damageBonusMax: 8, defense: 0, maxHp: 0, maxMp: 0, critChance: 0.03 }
  },
  {
    id: 'oak_staff',
    name: 'Oak Staff',
    slot: 'weapon',
    icon: 'weapon_oak_staff.png',
    rarity: 'magic',
    floorRange: [2, 6],
    stats: { damageBonusMin: 3, damageBonusMax: 6, defense: 0, maxHp: 0, maxMp: 20, critChance: 0.04 }
  },
  {
    id: 'battle_axe',
    name: 'Battle Axe',
    slot: 'weapon',
    icon: 'weapon_battle_axe.png',
    rarity: 'magic',
    floorRange: [3, 7],
    stats: { damageBonusMin: 6, damageBonusMax: 12, defense: 0, maxHp: 10, maxMp: 0, critChance: 0.05 }
  },
  {
    id: 'sunblade',
    name: 'Sunblade',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    rarity: 'rare',
    floorRange: [4, 8],
    stats: { damageBonusMin: 9, damageBonusMax: 15, defense: 1, maxHp: 15, maxMp: 15, critChance: 0.08 }
  },
  {
    id: 'briar_fang',
    name: 'Briar Fang',
    slot: 'weapon',
    icon: 'weapon_rusty_dagger.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    rarity: 'magic',
    floorRange: [5, 9],
    stats: { damageBonusMin: 10, damageBonusMax: 18, defense: 0, maxHp: 10, maxMp: 0, critChance: 0.1 }
  },
  {
    id: 'elder_staff',
    name: 'Elder Staff',
    slot: 'weapon',
    icon: 'weapon_oak_staff.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    rarity: 'rare',
    floorRange: [6, 10],
    stats: { damageBonusMin: 11, damageBonusMax: 19, defense: 1, maxHp: 15, maxMp: 35, critChance: 0.07 }
  },
  {
    id: 'hollow_cleaver',
    name: 'Hollow Cleaver',
    slot: 'weapon',
    icon: 'weapon_battle_axe.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [7, 11],
    stats: { damageBonusMin: 14, damageBonusMax: 24, defense: 0, maxHp: 25, maxMp: 0, critChance: 0.08 }
  },
  {
    id: 'silver_estoc',
    name: 'Silver Estoc',
    slot: 'weapon',
    icon: 'weapon_iron_sword.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [8, 12],
    stats: { damageBonusMin: 16, damageBonusMax: 26, defense: 2, maxHp: 20, maxMp: 15, critChance: 0.12 }
  },
  {
    id: 'void_reaver',
    name: 'Void Reaver',
    slot: 'weapon',
    icon: 'weapon_battle_axe.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    rarity: 'unique',
    floorRange: [9, 13],
    stats: { damageBonusMin: 20, damageBonusMax: 32, defense: 1, maxHp: 30, maxMp: 15, critChance: 0.1 }
  },
  {
    id: 'astral_spire',
    name: 'Astral Spire',
    slot: 'weapon',
    icon: 'weapon_oak_staff.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    rarity: 'unique',
    floorRange: [10, 13],
    stats: { damageBonusMin: 21, damageBonusMax: 33, defense: 2, maxHp: 25, maxMp: 50, critChance: 0.11 }
  },
  {
    id: 'eclipse_edge',
    name: 'Eclipse Edge',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    rarity: 'unique',
    floorRange: [11, 13],
    stats: { damageBonusMin: 26, damageBonusMax: 40, defense: 3, maxHp: 40, maxMp: 30, critChance: 0.15 }
  }
];
