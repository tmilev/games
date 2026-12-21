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
    floorRange: [1, 5],
    stats: { damageBonus: 1, defense: 0, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'ruby_ring',
    name: 'Ruby Ring',
    slot: 'ring',
    icon: 'ring_ruby.png',
    rarity: 'magic',
    floorRange: [1, 5],
    stats: { damageBonus: 2, defense: 0, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'sapphire_ring',
    name: 'Sapphire Ring',
    slot: 'ring',
    icon: 'ring_sapphire.png',
    rarity: 'magic',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 0, maxHp: 0, maxMp: 25, critChance: 0.02 }
  },
  {
    id: 'iron_signet',
    name: 'Iron Signet',
    slot: 'ring',
    icon: 'ring_iron_signet.png',
    rarity: 'magic',
    floorRange: [3, 7],
    stats: { damageBonus: 2, defense: 1, maxHp: 20, maxMp: 0, critChance: 0 }
  },
  {
    id: 'ring_of_embers',
    name: 'Ring of Embers',
    slot: 'ring',
    icon: 'ring_of_embers.png',
    rarity: 'rare',
    floorRange: [4, 8],
    stats: { damageBonus: 4, defense: 1, maxHp: 20, maxMp: 15, critChance: 0.05 }
  },
  {
    id: 'thorn_loop',
    name: 'Thorn Loop',
    slot: 'ring',
    icon: 'ring_copper_band.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    rarity: 'magic',
    floorRange: [5, 9],
    stats: { damageBonus: 3, defense: 1, maxHp: 25, maxMp: 0, critChance: 0.04 }
  },
  {
    id: 'spore_seal',
    name: 'Spore Seal',
    slot: 'ring',
    icon: 'ring_sapphire.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    rarity: 'rare',
    floorRange: [6, 10],
    stats: { damageBonus: 2, defense: 2, maxHp: 25, maxMp: 30, critChance: 0.04, mpRegen: 1 }
  },
  {
    id: 'bloodstone_band',
    name: 'Bloodstone Band',
    slot: 'ring',
    icon: 'ring_ruby.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [7, 11],
    stats: { damageBonus: 5, defense: 1, maxHp: 35, maxMp: 0, critChance: 0.06, hpRegen: 1 }
  },
  {
    id: 'silver_astrolabe',
    name: 'Silver Astrolabe',
    slot: 'ring',
    icon: 'ring_iron_signet.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    rarity: 'rare',
    floorRange: [8, 12],
    stats: { damageBonus: 4, defense: 3, maxHp: 30, maxMp: 25, critChance: 0.07 }
  },
  {
    id: 'starlight_coil',
    name: 'Starlight Coil',
    slot: 'ring',
    icon: 'ring_sapphire.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    rarity: 'unique',
    floorRange: [9, 13],
    stats: { damageBonus: 5, defense: 2, maxHp: 35, maxMp: 45, critChance: 0.08, mpRegen: 2 }
  },
  {
    id: 'corona_signet',
    name: 'Corona Signet',
    slot: 'ring',
    icon: 'ring_of_embers.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    rarity: 'unique',
    floorRange: [10, 13],
    stats: { damageBonus: 7, defense: 3, maxHp: 45, maxMp: 20, critChance: 0.1 }
  },
  {
    id: 'void_halo',
    name: 'Void Halo',
    slot: 'ring',
    icon: 'ring_of_embers.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    rarity: 'unique',
    floorRange: [11, 13],
    stats: { damageBonus: 9, defense: 4, maxHp: 55, maxMp: 35, critChance: 0.12, hpRegen: 1, mpRegen: 1 }
  }
];
