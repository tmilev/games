/**
 * DRPG — Armor Definitions (pure data)
 */

export const ARMOR = [
  {
    id: 'padded_tunic',
    name: 'Padded Tunic',
    slot: 'armor',
    icon: 'armor_padded_tunic.png',
    rarity: 'common',
    floorRange: [1, 3],
    stats: { damageBonus: 0, defense: 1, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'leather_jerkin',
    name: 'Leather Jerkin',
    slot: 'armor',
    icon: 'armor_leather_jerkin.png',
    rarity: 'common',
    floorRange: [1, 3],
    stats: { damageBonus: 0, defense: 2, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'apprentice_robe',
    name: 'Apprentice Robe',
    slot: 'armor',
    icon: 'armor_apprentice_robe.png',
    rarity: 'magic',
    floorRange: [2, 4],
    stats: { damageBonus: 0, defense: 1, maxHp: 10, maxMp: 25, critChance: 0 }
  },
  {
    id: 'chainmail',
    name: 'Chainmail',
    slot: 'armor',
    icon: 'armor_chainmail.png',
    rarity: 'magic',
    floorRange: [3, 5],
    stats: { damageBonus: 0, defense: 3, maxHp: 25, maxMp: 0, critChance: 0 }
  },
  {
    id: 'obsidian_plate',
    name: 'Obsidian Plate',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    rarity: 'unique',
    floorRange: [4, null],
    stats: { damageBonus: 2, defense: 6, maxHp: 45, maxMp: 0, critChance: 0 }
  }
];
