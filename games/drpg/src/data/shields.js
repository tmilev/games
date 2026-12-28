/**
 * DRPG — Shield Definitions (pure data)
 */

export const SHIELDS = [
  {
    id: 'wooden_buckler',
    name: 'Wooden Buckler',
    slot: 'shield',
    icon: 'shield_buckler.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    isLarge: false,
    stats: { damageBonus: 1, defense: 0, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'crimson_targe',
    name: 'Crimson Targe',
    slot: 'shield',
    icon: 'shield_buckler.png',
    iconFilter: 'hue-rotate(330deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [1, 5],
    isLarge: false,
    stats: { damageBonus: 2, defense: 0, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'sapphire_ward',
    name: 'Sapphire Ward',
    slot: 'shield',
    icon: 'shield_buckler.png',
    iconFilter: 'hue-rotate(195deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [2, 6],
    isLarge: false,
    stats: { damageBonus: 0, defense: 0, maxHp: 0, maxMp: 25, critChance: 0.02 }
  },
  {
    id: 'iron_kite_shield',
    name: 'Iron Kite Shield',
    slot: 'shield',
    icon: 'shield_kite.png',
    iconFilter: 'brightness(1.2) saturate(0.6)',
    grade: 'ordinary',
    floorRange: [3, 7],
    isLarge: true,
    stats: { damageBonus: 2, defense: 1, maxHp: 20, maxMp: 0, critChance: 0 }
  },
  {
    id: 'ember_bulwark',
    name: 'Ember Bulwark',
    slot: 'shield',
    icon: 'shield_aegis.png',
    iconFilter: 'hue-rotate(15deg) saturate(1.5) brightness(1.05)',
    grade: 'ordinary',
    floorRange: [4, 8],
    isLarge: true,
    stats: { damageBonus: 4, defense: 1, maxHp: 20, maxMp: 15, critChance: 0.05 }
  },
  {
    id: 'thorn_aegis',
    name: 'Spiked Heater',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [5, 9],
    isLarge: true,
    stats: { damageBonus: 3, defense: 1, maxHp: 25, maxMp: 0, critChance: 0.04 }
  },
  {
    id: 'spore_pavise',
    name: 'Spore Pavise',
    slot: 'shield',
    icon: 'shield_tower.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [6, 10],
    isLarge: true,
    stats: { damageBonus: 2, defense: 2, maxHp: 25, maxMp: 45, critChance: 0.04 }
  },
  {
    id: 'bloodstone_heater',
    name: 'Bloodstone Heater',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [7, 11],
    isLarge: true,
    stats: { damageBonus: 5, defense: 1, maxHp: 42, maxMp: 0, critChance: 0.06 }
  },
  {
    id: 'silver_astrolabe_shield',
    name: 'Silver Tower Shield',
    slot: 'shield',
    icon: 'shield_tower.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [8, 12],
    isLarge: true,
    stats: { damageBonus: 4, defense: 3, maxHp: 30, maxMp: 25, critChance: 0.07 }
  },
  {
    id: 'starlight_wall',
    name: 'Steel Tower Shield',
    slot: 'shield',
    icon: 'shield_tower.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    grade: 'ordinary',
    floorRange: [9, 13],
    isLarge: true,
    stats: { damageBonus: 5, defense: 2, maxHp: 35, maxMp: 45, critChance: 0.08, mpRegen: 2 }
  },
  {
    id: 'corona_scutum',
    name: 'Gilded Scutum',
    slot: 'shield',
    icon: 'shield_scutum.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [10, 13],
    isLarge: true,
    stats: { damageBonus: 7, defense: 3, maxHp: 45, maxMp: 20, critChance: 0.1 }
  },
  {
    id: 'void_aegis',
    name: 'Darksteel Heater',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [11, 13],
    isLarge: true,
    stats: { damageBonus: 9, defense: 4, maxHp: 65, maxMp: 35, critChance: 0.12, mpRegen: 1 }
  },
  // Fine shields (6): floorRanges [1-3]..[11-13], ~a+1.5 ordinary floor
  {
    id: 'fine_oak_roundshield',
    name: 'Oak Roundshield',
    slot: 'shield',
    icon: 'shield_buckler.png',
    iconFilter: 'brightness(1.15) saturate(1.1)',
    grade: 'fine',
    floorRange: [1, 3],
    isLarge: false,
    stats: { damageBonus: 2, defense: 0, maxHp: 15, maxMp: 15, critChance: 0.02 }
  },
  {
    id: 'fine_gilded_heater',
    name: 'Gilded Heater',
    slot: 'shield',
    icon: 'shield.png',
    iconFilter: 'hue-rotate(30deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [3, 5],
    isLarge: true,
    stats: { damageBonus: 4, defense: 1, maxHp: 22, maxMp: 10, critChance: 0.05 }
  },
  {
    id: 'fine_briar_pavise',
    name: 'Briar Pavise',
    slot: 'shield',
    icon: 'shield_tower.png',
    iconFilter: 'hue-rotate(110deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [5, 7],
    isLarge: true,
    stats: { damageBonus: 3, defense: 2, maxHp: 35, maxMp: 25, critChance: 0.05 }
  },
  {
    id: 'fine_runed_bastion',
    name: 'Runed Bastion',
    slot: 'shield',
    icon: 'shield_scutum.png',
    iconFilter: 'hue-rotate(210deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [7, 9],
    isLarge: true,
    stats: { damageBonus: 5, defense: 3, maxHp: 42, maxMp: 25, critChance: 0.07 }
  },
  {
    id: 'fine_astral_scutum',
    name: 'Astral Scutum',
    slot: 'shield',
    icon: 'shield_scutum.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    grade: 'fine',
    floorRange: [9, 11],
    isLarge: true,
    stats: { damageBonus: 7, defense: 3, maxHp: 45, maxMp: 35, critChance: 0.1 }
  },
  {
    id: 'fine_abyssal_wall',
    name: 'Abyssal Wall',
    slot: 'shield',
    icon: 'shield_tower.png',
    iconFilter: 'hue-rotate(290deg) saturate(1.5)',
    grade: 'fine',
    floorRange: [11, 13],
    isLarge: true,
    stats: { damageBonus: 10, defense: 5, maxHp: 62, maxMp: 40, critChance: 0.13, hpRegen: 1, mpRegen: 1 }
  },
  // Exquisite shields (4): floorRanges [1-4]..[10-13], ~a+2.5 ordinary floor + 1 fixed stat
  {
    id: 'exquisite_knight_kite',
    name: 'Knight Kite Shield',
    slot: 'shield',
    icon: 'shield_kite.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.4) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [1, 4],
    isLarge: true,
    stats: { damageBonus: 3, defense: 1, maxHp: 28, maxMp: 20, critChance: 0.04 }
  },
  {
    id: 'exquisite_fen_bulwark',
    name: 'Fen Bulwark',
    slot: 'shield',
    icon: 'shield_aegis.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [4, 7],
    isLarge: true,
    stats: { damageBonus: 3, defense: 2, maxHp: 30, maxMp: 30, critChance: 0.05, mpRegen: 2 }
  },
  {
    id: 'exquisite_starlight_aegis',
    name: 'Starlight Aegis',
    slot: 'shield',
    icon: 'shield_aegis.png',
    iconFilter: 'hue-rotate(235deg) saturate(1.5) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [7, 10],
    isLarge: true,
    stats: { damageBonus: 6, defense: 3, maxHp: 42, maxMp: 40, critChance: 0.09, mpRegen: 2 }
  },
  {
    id: 'exquisite_eclipse_bastion',
    name: 'Eclipse Bastion',
    slot: 'shield',
    icon: 'shield_scutum.png',
    iconFilter: 'hue-rotate(295deg) saturate(1.6) brightness(1.05)',
    grade: 'exquisite',
    floorRange: [10, 13],
    isLarge: true,
    stats: { damageBonus: 10, defense: 5, maxHp: 65, maxMp: 40, critChance: 0.14, hpRegen: 2, mpRegen: 1 }
  },
  // Masterwork shields (3): floorRanges [1-5], [6-9], [10-13], ~a+4.5 ordinary floor + 1 fixed stat (+1 random on drop)
  {
    id: 'masterwork_sunburst_targe',
    name: 'Sunburst Targe',
    slot: 'shield',
    icon: 'shield_buckler.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.5) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [1, 5],
    isLarge: true,
    stats: { damageBonus: 4, defense: 2, maxHp: 28, maxMp: 15, critChance: 0.06, hpRegen: 1 }
  },
  {
    id: 'masterwork_nebula_pavise',
    name: 'Nebula Pavise',
    slot: 'shield',
    icon: 'shield_tower.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.6) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [6, 9],
    isLarge: true,
    stats: { damageBonus: 6, defense: 3, maxHp: 45, maxMp: 45, critChance: 0.09, mpRegen: 2 }
  },
  {
    id: 'masterwork_eternity_aegis',
    name: 'Eternity Aegis',
    slot: 'shield',
    icon: 'shield_aegis.png',
    iconFilter: 'hue-rotate(300deg) saturate(1.8) brightness(1.2)',
    grade: 'masterwork',
    floorRange: [10, 13],
    isLarge: true,
    stats: { damageBonus: 11, defense: 6, maxHp: 75, maxMp: 50, critChance: 0.15, hpRegen: 2, mpRegen: 2 }
  },
  {
    id: 'masterwork_abyssal_aegis',
    name: 'Abyssal Aegis',
    slot: 'shield',
    icon: 'shield_abyssal_aegis.png',
    grade: 'masterwork',
    floorRange: [12, 13],
    isLarge: true,
    stats: { damageBonus: 15, defense: 9, maxHp: 110, maxMp: 75, critChance: 0.18, hpRegen: 3, mpRegen: 3 }
  }
];
