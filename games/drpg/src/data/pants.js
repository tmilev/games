/**
 * DRPG — Pants Definitions (pure data)
 */

export const PANTS = [
  {
    id: 'cloth_trousers',
    name: 'Cloth Trousers',
    slot: 'pants',
    icon: 'pants_cloth.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'leather_breeches',
    name: 'Leather Breeches',
    slot: 'pants',
    icon: 'pants_leather.png',
    iconFilter: 'brightness(1.15) contrast(1.1)',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 12, maxMp: 0, critChance: 0.01 }
  },
  {
    id: 'apprentice_leggings',
    name: 'Apprentice Leggings',
    slot: 'pants',
    icon: 'pants_cloth.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.2)',
    grade: 'ordinary',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 1, maxHp: 12, maxMp: 15, critChance: 0 }
  },
  {
    id: 'chain_chausses',
    name: 'Chain Chausses',
    slot: 'pants',
    icon: 'pants_chain.png',
    iconFilter: 'brightness(1.25) saturate(0.7)',
    grade: 'ordinary',
    floorRange: [3, 7],
    stats: { damageBonus: 0, defense: 3, maxHp: 18, maxMp: 0, critChance: 0 }
  },
  {
    id: 'obsidian_greaves',
    name: 'Obsidian Greaves',
    slot: 'pants',
    icon: 'pants_legguards.png',
    iconFilter: 'hue-rotate(240deg) brightness(0.85) contrast(1.2)',
    grade: 'ordinary',
    floorRange: [4, 8],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'moss_legwraps',
    name: 'Moss Legwraps',
    slot: 'pants',
    icon: 'pants_leather.png',
    iconFilter: 'hue-rotate(85deg) saturate(1.1)',
    grade: 'ordinary',
    floorRange: [5, 9],
    stats: { damageBonus: 0, defense: 3, maxHp: 36, maxMp: 0, critChance: 0 }
  },
  {
    id: 'mire_trousers',
    name: 'Mire Trousers',
    slot: 'pants',
    icon: 'pants_cloth.png',
    iconFilter: 'hue-rotate(130deg) brightness(0.9)',
    grade: 'ordinary',
    floorRange: [6, 10],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 30, critChance: 0 }
  },
  {
    id: 'briar_greaves',
    name: 'Briar Greaves',
    slot: 'pants',
    icon: 'pants_legguards.png',
    iconFilter: 'hue-rotate(60deg) contrast(1.15)',
    grade: 'ordinary',
    floorRange: [7, 11],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'ironbark_legplates',
    name: 'Ironbark Legplates',
    slot: 'pants',
    icon: 'pants_plate.png',
    iconFilter: 'hue-rotate(40deg) brightness(0.95) contrast(1.2)',
    grade: 'ordinary',
    floorRange: [8, 12],
    stats: { damageBonus: 0, defense: 6, maxHp: 52, maxMp: 0, critChance: 0 }
  },
  {
    id: 'nebula_tassets',
    name: 'Silver Tassets',
    slot: 'pants',
    icon: 'pants_ornate.png',
    iconFilter: 'hue-rotate(270deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [9, 13],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 30, critChance: 0.03, mpRegen: 1 }
  },
  {
    id: 'marble_greaves',
    name: 'Marble Greaves',
    slot: 'pants',
    icon: 'pants_plate.png',
    iconFilter: 'brightness(1.35) saturate(0.5)',
    grade: 'ordinary',
    floorRange: [10, 13],
    stats: { damageBonus: 0, defense: 8, maxHp: 65, maxMp: 0, critChance: 0 }
  },
  {
    id: 'abyssal_legguards',
    name: 'Darksteel Legguards',
    slot: 'pants',
    icon: 'pants_plate.png',
    iconFilter: 'hue-rotate(290deg) contrast(1.3) brightness(0.9)',
    grade: 'ordinary',
    floorRange: [11, 13],
    stats: { damageBonus: 0, defense: 10, maxHp: 70, maxMp: 25, critChance: 0.03 }
  },
  // Fine pants (6): floorRanges [1-3]..[11-13], ~a+1.5 ordinary floor
  {
    id: 'fine_stitched_leggings',
    name: 'Stitched Leggings',
    slot: 'pants',
    icon: 'pants_cloth.png',
    iconFilter: 'brightness(1.15) saturate(1.1)',
    grade: 'fine',
    floorRange: [1, 3],
    stats: { damageBonus: 0, defense: 2, maxHp: 14, maxMp: 10, critChance: 0.01 }
  },
  {
    id: 'fine_tempered_cuisses',
    name: 'Tempered Cuisses',
    slot: 'pants',
    icon: 'pants_leather.png',
    iconFilter: 'hue-rotate(25deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [3, 5],
    stats: { damageBonus: 0, defense: 4, maxHp: 28, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'fine_mire_greaves',
    name: 'Mire Greaves',
    slot: 'pants',
    icon: 'pants_legguards.png',
    iconFilter: 'hue-rotate(110deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [5, 7],
    stats: { damageBonus: 0, defense: 4, maxHp: 38, maxMp: 20, critChance: 0.01 }
  },
  {
    id: 'fine_ironbark_chausses',
    name: 'Ironbark Chausses',
    slot: 'pants',
    icon: 'pants_chain.png',
    iconFilter: 'hue-rotate(60deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [7, 9],
    stats: { damageBonus: 0, defense: 6, maxHp: 52, maxMp: 10, critChance: 0.02 }
  },
  {
    id: 'fine_astral_tassets',
    name: 'Astral Tassets',
    slot: 'pants',
    icon: 'pants_ornate.png',
    iconFilter: 'hue-rotate(210deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [9, 11],
    stats: { damageBonus: 0, defense: 8, maxHp: 60, maxMp: 20, critChance: 0.03, hpRegen: 2 }
  },
  {
    id: 'fine_void_legguards',
    name: 'Void Legguards',
    slot: 'pants',
    icon: 'pants_plate.png',
    iconFilter: 'hue-rotate(265deg) saturate(1.4)',
    grade: 'fine',
    floorRange: [11, 13],
    stats: { damageBonus: 0, defense: 11, maxHp: 80, maxMp: 30, critChance: 0.04 }
  },
  // Exquisite pants (4): floorRanges [1-4]..[10-13], ~a+2.5 ordinary floor + 1 fixed stat
  {
    id: 'exquisite_knight_chausses',
    name: 'Knight Chausses',
    slot: 'pants',
    icon: 'pants_chain.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.4) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [1, 4],
    stats: { damageBonus: 0, defense: 4, maxHp: 32, maxMp: 15, critChance: 0.02 }
  },
  {
    id: 'exquisite_fen_tassets',
    name: 'Fen Tassets',
    slot: 'pants',
    icon: 'pants_legguards.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [4, 7],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 25, critChance: 0.02, mpRegen: 1 }
  },
  {
    id: 'exquisite_starlight_greaves',
    name: 'Starlight Greaves',
    slot: 'pants',
    icon: 'pants_ornate.png',
    iconFilter: 'hue-rotate(235deg) saturate(1.5) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [7, 10],
    stats: { damageBonus: 0, defense: 7, maxHp: 50, maxMp: 30, critChance: 0.04, mpRegen: 2 }
  },
  {
    id: 'exquisite_eclipse_legguards',
    name: 'Eclipse Legguards',
    slot: 'pants',
    icon: 'pants_ornate.png',
    iconFilter: 'hue-rotate(295deg) saturate(1.6) brightness(1.05)',
    grade: 'exquisite',
    floorRange: [10, 13],
    stats: { damageBonus: 1, defense: 12, maxHp: 85, maxMp: 30, critChance: 0.04, hpRegen: 2 }
  },
  // Masterwork pants (3): floorRanges [1-5], [6-9], [10-13], ~a+4.5 ordinary floor + 1 fixed stat (+1 random on drop)
  {
    id: 'masterwork_sun_greaves',
    name: 'Sun Greaves',
    slot: 'pants',
    icon: 'pants_ornate.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.5) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 5, maxHp: 32, maxMp: 15, critChance: 0.03, hpRegen: 1 }
  },
  {
    id: 'masterwork_nebula_legguards',
    name: 'Nebula Legguards',
    slot: 'pants',
    icon: 'pants_ornate.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.6) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [6, 9],
    stats: { damageBonus: 1, defense: 8, maxHp: 55, maxMp: 35, critChance: 0.04, mpRegen: 2 }
  },
  {
    id: 'masterwork_eternity_tassets',
    name: 'Eternity Tassets',
    slot: 'pants',
    icon: 'pants_ornate.png',
    iconFilter: 'hue-rotate(300deg) saturate(1.8) brightness(1.2)',
    grade: 'masterwork',
    floorRange: [10, 13],
    stats: { damageBonus: 2, defense: 13, maxHp: 95, maxMp: 40, critChance: 0.05, hpRegen: 3 }
  },
  {
    id: 'masterwork_abyssal_greaves',
    name: 'Abyssal Greaves',
    slot: 'pants',
    icon: 'pants_abyssal_greaves.png',
    grade: 'masterwork',
    floorRange: [12, 13],
    stats: { damageBonus: 4, defense: 18, maxHp: 135, maxMp: 60, critChance: 0.07, hpRegen: 4, mpRegen: 2 }
  }
];
