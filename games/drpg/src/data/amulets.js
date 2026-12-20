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
    floorRange: [1, 3],
    stats: { damageBonus: 0, defense: 0, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'silver_locket',
    name: 'Silver Locket',
    slot: 'amulet',
    icon: 'amulet_silver_locket.png',
    rarity: 'common',
    floorRange: [1, 3],
    stats: { damageBonus: 0, defense: 0, maxHp: 10, maxMp: 15, critChance: 0 }
  },
  {
    id: 'jade_pendant',
    name: 'Jade Pendant',
    slot: 'amulet',
    icon: 'amulet_jade_pendant.png',
    rarity: 'magic',
    floorRange: [2, 4],
    stats: { damageBonus: 1, defense: 1, maxHp: 25, maxMp: 10, critChance: 0 }
  },
  {
    id: 'arcane_talisman',
    name: 'Arcane Talisman',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    rarity: 'magic',
    floorRange: [3, 5],
    stats: { damageBonus: 2, defense: 0, maxHp: 0, maxMp: 40, critChance: 0.05 }
  },
  {
    id: 'heart_of_the_deep',
    name: 'Heart of the Deep',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    rarity: 'unique',
    floorRange: [4, null],
    stats: { damageBonus: 4, defense: 2, maxHp: 40, maxMp: 30, critChance: 0.06 }
  }
];
