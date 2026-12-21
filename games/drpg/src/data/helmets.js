/**
 * DRPG — Helmet Definitions (pure data)
 */

export const HELMETS = [
  {
    id: 'leather_cap',
    name: 'Leather Cap',
    slot: 'helmet',
    icon: 'helmet.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'iron_helm',
    name: 'Iron Helm',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'brightness(1.15) contrast(1.1)',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 2, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'scholar_hood',
    name: 'Scholar Hood',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.2)',
    rarity: 'magic',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 1, maxHp: 10, maxMp: 15, critChance: 0, mpRegen: 1 }
  },
  {
    id: 'steel_sallet',
    name: 'Steel Sallet',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'brightness(1.25) saturate(0.7)',
    rarity: 'magic',
    floorRange: [3, 7],
    stats: { damageBonus: 0, defense: 3, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'obsidian_greathelm',
    name: 'Obsidian Greathelm',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(240deg) brightness(0.85) contrast(1.2)',
    rarity: 'rare',
    floorRange: [4, 8],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'bark_crown',
    name: 'Bark Crown',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(85deg) saturate(1.1)',
    rarity: 'rare',
    floorRange: [5, 9],
    stats: { damageBonus: 0, defense: 3, maxHp: 30, maxMp: 0, critChance: 0, hpRegen: 1 }
  },
  {
    id: 'mire_cowl',
    name: 'Mire Cowl',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(130deg) brightness(0.9)',
    rarity: 'rare',
    floorRange: [6, 10],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 20, critChance: 0, mpRegen: 1 }
  },
  {
    id: 'briar_visor',
    name: 'Briar Visor',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(60deg) contrast(1.15)',
    rarity: 'rare',
    floorRange: [7, 11],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 0, critChance: 0.03 }
  },
  {
    id: 'ironbark_helm',
    name: 'Ironbark Helm',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(40deg) brightness(0.95) contrast(1.2)',
    rarity: 'rare',
    floorRange: [8, 12],
    stats: { damageBonus: 0, defense: 6, maxHp: 45, maxMp: 0, critChance: 0, hpRegen: 2 }
  },
  {
    id: 'nebula_circlet',
    name: 'Nebula Circlet',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(270deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [9, 13],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 35, critChance: 0.03, mpRegen: 2 }
  },
  {
    id: 'marble_crown',
    name: 'Marble Crown',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'brightness(1.35) saturate(0.5)',
    rarity: 'legendary',
    floorRange: [10, 13],
    stats: { damageBonus: 0, defense: 8, maxHp: 55, maxMp: 0, critChance: 0, hpRegen: 2 }
  },
  {
    id: 'abyssal_helm',
    name: 'Abyssal Helm',
    slot: 'helmet',
    icon: 'helmet.png',
    iconFilter: 'hue-rotate(290deg) contrast(1.3) brightness(0.9)',
    rarity: 'legendary',
    floorRange: [11, 13],
    stats: { damageBonus: 0, defense: 10, maxHp: 70, maxMp: 25, critChance: 0.04 }
  }
];
