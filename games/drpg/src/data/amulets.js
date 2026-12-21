/**
 * DRPG — Amulet Definitions (pure data)
 */

export const AMULETS = [
  {
    id: 'bone_charm',
    name: 'Bone Charm',
    slot: 'amulet',
    icon: 'amulet_bone_charm.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 0, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'silver_locket',
    name: 'Silver Locket',
    slot: 'amulet',
    icon: 'amulet_silver_locket.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 0, maxHp: 10, maxMp: 15, critChance: 0 }
  },
  {
    id: 'jade_pendant',
    name: 'Jade Pendant',
    slot: 'amulet',
    icon: 'amulet_jade_pendant.png',
    rarity: 'magic',
    floorRange: [2, 6],
    stats: { damageBonus: 1, defense: 1, maxHp: 25, maxMp: 10, critChance: 0 }
  },
  {
    id: 'arcane_talisman',
    name: 'Arcane Talisman',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    rarity: 'magic',
    floorRange: [3, 7],
    stats: { damageBonus: 2, defense: 0, maxHp: 0, maxMp: 40, critChance: 0.05 }
  },
  {
    id: 'heart_of_the_deep',
    name: 'Heart of the Deep',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    rarity: 'rare',
    floorRange: [4, 8],
    stats: { damageBonus: 3, defense: 2, maxHp: 35, maxMp: 25, critChance: 0.05 }
  },
  {
    id: 'antler_fetish',
    name: 'Antler Fetish',
    slot: 'amulet',
    icon: 'amulet_bone_charm.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    rarity: 'magic',
    floorRange: [5, 9],
    stats: { damageBonus: 3, defense: 1, maxHp: 35, maxMp: 0, critChance: 0.04 }
  },
  {
    id: 'amber_tear',
    name: 'Amber Tear',
    slot: 'amulet',
    icon: 'amulet_jade_pendant.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    rarity: 'rare',
    floorRange: [6, 10],
    stats: { damageBonus: 2, defense: 2, maxHp: 45, maxMp: 20, critChance: 0.03, hpRegen: 1 }
  },
  {
    id: 'lantern_brooch',
    name: 'Lantern Brooch',
    slot: 'amulet',
    icon: 'amulet_silver_locket.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [7, 11],
    stats: { damageBonus: 3, defense: 2, maxHp: 30, maxMp: 50, critChance: 0.06, mpRegen: 1 }
  },
  {
    id: 'lure_medallion',
    name: 'Lure Medallion',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [8, 12],
    stats: { damageBonus: 5, defense: 2, maxHp: 45, maxMp: 35, critChance: 0.07 }
  },
  {
    id: 'nebula_core',
    name: 'Nebula Core',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    rarity: 'unique',
    floorRange: [9, 13],
    stats: { damageBonus: 5, defense: 3, maxHp: 55, maxMp: 60, critChance: 0.08, mpRegen: 2 }
  },
  {
    id: 'eclipse_crest',
    name: 'Eclipse Crest',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    rarity: 'unique',
    floorRange: [10, 13],
    stats: { damageBonus: 7, defense: 4, maxHp: 75, maxMp: 30, critChance: 0.09, hpRegen: 1 }
  },
  {
    id: 'eye_of_the_void',
    name: 'Eye of the Void',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    rarity: 'unique',
    floorRange: [11, 13],
    stats: { damageBonus: 8, defense: 5, maxHp: 90, maxMp: 50, critChance: 0.11, hpRegen: 2, mpRegen: 2 }
  }
];
