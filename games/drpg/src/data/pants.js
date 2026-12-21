/**
 * DRPG — Pants Definitions (pure data)
 */

export const PANTS = [
  {
    id: 'cloth_trousers',
    name: 'Cloth Trousers',
    slot: 'pants',
    icon: 'pants.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'leather_breeches',
    name: 'Leather Breeches',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'brightness(1.15) contrast(1.1)',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 12, maxMp: 0, critChance: 0.01 }
  },
  {
    id: 'apprentice_leggings',
    name: 'Apprentice Leggings',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.2)',
    rarity: 'magic',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 1, maxHp: 12, maxMp: 15, critChance: 0 }
  },
  {
    id: 'chain_chausses',
    name: 'Chain Chausses',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'brightness(1.25) saturate(0.7)',
    rarity: 'magic',
    floorRange: [3, 7],
    stats: { damageBonus: 0, defense: 3, maxHp: 18, maxMp: 0, critChance: 0 }
  },
  {
    id: 'obsidian_greaves',
    name: 'Obsidian Greaves',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(240deg) brightness(0.85) contrast(1.2)',
    rarity: 'rare',
    floorRange: [4, 8],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'moss_legwraps',
    name: 'Moss Legwraps',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(85deg) saturate(1.1)',
    rarity: 'rare',
    floorRange: [5, 9],
    stats: { damageBonus: 0, defense: 3, maxHp: 30, maxMp: 0, critChance: 0, hpRegen: 1 }
  },
  {
    id: 'mire_trousers',
    name: 'Mire Trousers',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(130deg) brightness(0.9)',
    rarity: 'rare',
    floorRange: [6, 10],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 20, critChance: 0, mpRegen: 1 }
  },
  {
    id: 'briar_greaves',
    name: 'Briar Greaves',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(60deg) contrast(1.15)',
    rarity: 'rare',
    floorRange: [7, 11],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'ironbark_legplates',
    name: 'Ironbark Legplates',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(40deg) brightness(0.95) contrast(1.2)',
    rarity: 'rare',
    floorRange: [8, 12],
    stats: { damageBonus: 0, defense: 6, maxHp: 45, maxMp: 0, critChance: 0, hpRegen: 1 }
  },
  {
    id: 'nebula_tassets',
    name: 'Nebula Tassets',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(270deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [9, 13],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 30, critChance: 0.03, mpRegen: 1 }
  },
  {
    id: 'marble_greaves',
    name: 'Marble Greaves',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'brightness(1.35) saturate(0.5)',
    rarity: 'legendary',
    floorRange: [10, 13],
    stats: { damageBonus: 0, defense: 8, maxHp: 55, maxMp: 0, critChance: 0, hpRegen: 2 }
  },
  {
    id: 'abyssal_legguards',
    name: 'Abyssal Legguards',
    slot: 'pants',
    icon: 'pants.png',
    iconFilter: 'hue-rotate(290deg) contrast(1.3) brightness(0.9)',
    rarity: 'legendary',
    floorRange: [11, 13],
    stats: { damageBonus: 0, defense: 10, maxHp: 70, maxMp: 25, critChance: 0.03 }
  }
];
