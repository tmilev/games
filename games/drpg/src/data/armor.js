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
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'leather_jerkin',
    name: 'Leather Jerkin',
    slot: 'armor',
    icon: 'armor_leather_jerkin.png',
    rarity: 'common',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 2, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'apprentice_robe',
    name: 'Apprentice Robe',
    slot: 'armor',
    icon: 'armor_apprentice_robe.png',
    rarity: 'magic',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 2, maxHp: 15, maxMp: 25, critChance: 0 }
  },
  {
    id: 'chainmail',
    name: 'Chainmail',
    slot: 'armor',
    icon: 'armor_chainmail.png',
    rarity: 'magic',
    floorRange: [3, 7],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 0, critChance: 0 }
  },
  {
    id: 'obsidian_plate',
    name: 'Obsidian Plate',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    rarity: 'rare',
    floorRange: [4, 8],
    stats: { damageBonus: 1, defense: 6, maxHp: 40, maxMp: 0, critChance: 0 }
  },
  {
    id: 'moss_hide',
    name: 'Moss-Woven Hide',
    slot: 'armor',
    icon: 'armor_leather_jerkin.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    rarity: 'magic',
    floorRange: [5, 9],
    stats: { damageBonus: 1, defense: 5, maxHp: 45, maxMp: 10, critChance: 0.03 }
  },
  {
    id: 'mire_shroud',
    name: 'Mire Shroud',
    slot: 'armor',
    icon: 'armor_apprentice_robe.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    rarity: 'rare',
    floorRange: [6, 10],
    stats: { damageBonus: 2, defense: 5, maxHp: 35, maxMp: 40, critChance: 0.03, mpRegen: 1 }
  },
  {
    id: 'briar_mail',
    name: 'Briar Scale Mail',
    slot: 'armor',
    icon: 'armor_chainmail.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [7, 11],
    stats: { damageBonus: 2, defense: 8, maxHp: 55, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'bark_cuirass',
    name: 'Ironbark Cuirass',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [8, 12],
    stats: { damageBonus: 2, defense: 10, maxHp: 70, maxMp: 0, critChance: 0, hpRegen: 1 }
  },
  {
    id: 'nebula_vestments',
    name: 'Nebula Vestments',
    slot: 'armor',
    icon: 'armor_apprentice_robe.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    rarity: 'unique',
    floorRange: [9, 13],
    stats: { damageBonus: 3, defense: 8, maxHp: 55, maxMp: 60, critChance: 0.05, mpRegen: 2 }
  },
  {
    id: 'marble_aegis',
    name: 'Cracked Marble Aegis',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    rarity: 'unique',
    floorRange: [10, 13],
    stats: { damageBonus: 3, defense: 13, maxHp: 90, maxMp: 15, critChance: 0.02, hpRegen: 1 }
  },
  {
    id: 'abyssal_carapace',
    name: 'Abyssal Carapace',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    rarity: 'unique',
    floorRange: [11, 13],
    stats: { damageBonus: 5, defense: 16, maxHp: 115, maxMp: 25, critChance: 0.05, hpRegen: 2 }
  }
];
