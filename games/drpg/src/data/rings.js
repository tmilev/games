/**
 * DRPG — Ring Definitions (pure data)
 */

export const RINGS = [
  {
    id: 'copper_band',
    name: 'Copper Band',
    slot: 'ring',
    icon: 'ring_copper_band.png',
    rarity: 'common',
    floorRange: [1, 3],
    stats: { damageBonus: 1, defense: 0, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'ruby_ring',
    name: 'Ruby Ring',
    slot: 'ring',
    icon: 'ring_ruby.png',
    rarity: 'magic',
    floorRange: [2, 4],
    stats: { damageBonus: 3, defense: 0, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'sapphire_ring',
    name: 'Sapphire Ring',
    slot: 'ring',
    icon: 'ring_sapphire.png',
    rarity: 'magic',
    floorRange: [2, 4],
    stats: { damageBonus: 0, defense: 0, maxHp: 0, maxMp: 25, critChance: 0.02 }
  },
  {
    id: 'iron_signet',
    name: 'Iron Signet',
    slot: 'ring',
    icon: 'ring_iron_signet.png',
    rarity: 'magic',
    floorRange: [3, 5],
    stats: { damageBonus: 2, defense: 1, maxHp: 20, maxMp: 0, critChance: 0 }
  },
  {
    id: 'ring_of_embers',
    name: 'Ring of Embers',
    slot: 'ring',
    icon: 'ring_of_embers.png',
    rarity: 'unique',
    floorRange: [4, null],
    stats: { damageBonus: 5, defense: 1, maxHp: 20, maxMp: 20, critChance: 0.07 }
  }
];
