/**
 * DRPG — Shield Definitions (pure data)
 */

export const SHIELDS = [
  {
    id: 'wooden_buckler',
    name: 'Wooden Buckler',
    slot: 'shield',
    icon: 'shield.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 1, defense: 0, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'crimson_targe',
    name: 'Crimson Targe',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(330deg) saturate(1.4)',
    rarity: 'magic',
    floorRange: [1, 5],
    stats: { damageBonus: 2, defense: 0, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'sapphire_ward',
    name: 'Sapphire Ward',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(195deg) saturate(1.4)',
    rarity: 'magic',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 0, maxHp: 0, maxMp: 25, critChance: 0.02 }
  },
  {
    id: 'iron_kite_shield',
    name: 'Iron Kite Shield',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'brightness(1.2) saturate(0.6)',
    rarity: 'magic',
    floorRange: [3, 7],
    stats: { damageBonus: 2, defense: 1, maxHp: 20, maxMp: 0, critChance: 0 }
  },
  {
    id: 'ember_bulwark',
    name: 'Ember Bulwark',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(15deg) saturate(1.5) brightness(1.05)',
    rarity: 'rare',
    floorRange: [4, 8],
    stats: { damageBonus: 4, defense: 1, maxHp: 20, maxMp: 15, critChance: 0.05 }
  },
  {
    id: 'thorn_aegis',
    name: 'Thorn Aegis',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    rarity: 'magic',
    floorRange: [5, 9],
    stats: { damageBonus: 3, defense: 1, maxHp: 25, maxMp: 0, critChance: 0.04 }
  },
  {
    id: 'spore_pavise',
    name: 'Spore Pavise',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    rarity: 'rare',
    floorRange: [6, 10],
    stats: { damageBonus: 2, defense: 2, maxHp: 25, maxMp: 30, critChance: 0.04, mpRegen: 1 }
  },
  {
    id: 'bloodstone_heater',
    name: 'Bloodstone Heater',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [7, 11],
    stats: { damageBonus: 5, defense: 1, maxHp: 35, maxMp: 0, critChance: 0.06, hpRegen: 1 }
  },
  {
    id: 'silver_astrolabe_shield',
    name: 'Silver Bastion',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [8, 12],
    stats: { damageBonus: 4, defense: 3, maxHp: 30, maxMp: 25, critChance: 0.07 }
  },
  {
    id: 'starlight_wall',
    name: 'Starlight Wall',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    rarity: 'unique',
    floorRange: [9, 13],
    stats: { damageBonus: 5, defense: 2, maxHp: 35, maxMp: 45, critChance: 0.08, mpRegen: 2 }
  },
  {
    id: 'corona_scutum',
    name: 'Corona Scutum',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    rarity: 'unique',
    floorRange: [10, 13],
    stats: { damageBonus: 7, defense: 3, maxHp: 45, maxMp: 20, critChance: 0.1 }
  },
  {
    id: 'void_aegis',
    name: 'Void Aegis',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    rarity: 'unique',
    floorRange: [11, 13],
    stats: { damageBonus: 9, defense: 4, maxHp: 55, maxMp: 35, critChance: 0.12, hpRegen: 1, mpRegen: 1 }
  }
];
