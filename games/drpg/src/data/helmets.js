/**
 * DRPG — Helmet Definitions (pure data)
 */

export const HELMETS = [
  {
    id: 'leather_cap',
    name: 'Leather Cap',
    slot: 'helmet',
    icon: 'helmet_cap.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 5, maxMp: 0, critChance: 0 }
  },
  {
    id: 'iron_helm',
    name: 'Iron Helm',
    slot: 'helmet',
    icon: 'helmet_basic.png',
    iconFilter: 'brightness(1.15) contrast(1.1)',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 2, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'scholar_hood',
    name: 'Scholar Hood',
    slot: 'helmet',
    icon: 'helmet_hood.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.2)',
    grade: 'ordinary',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 1, maxHp: 10, maxMp: 25, critChance: 0 }
  },
  {
    id: 'steel_sallet',
    name: 'Steel Sallet',
    slot: 'helmet',
    icon: 'helmet_basic.png',
    iconFilter: 'brightness(1.25) saturate(0.7)',
    grade: 'ordinary',
    floorRange: [3, 7],
    stats: { damageBonus: 0, defense: 3, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'obsidian_greathelm',
    name: 'Obsidian Greathelm',
    slot: 'helmet',
    icon: 'helmet_greathelm.png',
    iconFilter: 'hue-rotate(240deg) brightness(0.85) contrast(1.2)',
    grade: 'ordinary',
    floorRange: [4, 8],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'bark_crown',
    name: 'Bark Helm',
    slot: 'helmet',
    icon: 'helmet_basic.png',
    iconFilter: 'hue-rotate(85deg) saturate(1.1)',
    grade: 'ordinary',
    floorRange: [5, 9],
    stats: { damageBonus: 0, defense: 3, maxHp: 36, maxMp: 0, critChance: 0 }
  },
  {
    id: 'mire_cowl',
    name: 'Mire Cowl',
    slot: 'helmet',
    icon: 'helmet_hood.png',
    iconFilter: 'hue-rotate(130deg) brightness(0.9)',
    grade: 'ordinary',
    floorRange: [6, 10],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 30, critChance: 0 }
  },
  {
    id: 'briar_visor',
    name: 'Briar Visor',
    slot: 'helmet',
    icon: 'helmet_greathelm.png',
    iconFilter: 'hue-rotate(60deg) contrast(1.15)',
    grade: 'ordinary',
    floorRange: [7, 11],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 0, critChance: 0.03 }
  },
  {
    id: 'ironbark_helm',
    name: 'Ironbark Helm',
    slot: 'helmet',
    icon: 'helmet_basic.png',
    iconFilter: 'hue-rotate(40deg) brightness(0.95) contrast(1.2)',
    grade: 'ordinary',
    floorRange: [8, 12],
    stats: { damageBonus: 0, defense: 6, maxHp: 55, maxMp: 0, critChance: 0 }
  },
  {
    id: 'nebula_circlet',
    name: 'Silver Circlet',
    slot: 'helmet',
    icon: 'helmet_circlet.png',
    iconFilter: 'hue-rotate(270deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [9, 13],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 35, critChance: 0.03, mpRegen: 2 }
  },
  {
    id: 'marble_crown',
    name: 'Gilded Greathelm',
    slot: 'helmet',
    icon: 'helmet_greathelm.png',
    iconFilter: 'brightness(1.35) saturate(0.5)',
    grade: 'ordinary',
    floorRange: [10, 13],
    stats: { damageBonus: 0, defense: 8, maxHp: 65, maxMp: 0, critChance: 0 }
  },
  {
    id: 'abyssal_helm',
    name: 'Darksteel Helm',
    slot: 'helmet',
    icon: 'helmet_greathelm.png',
    iconFilter: 'hue-rotate(290deg) contrast(1.3) brightness(0.9)',
    grade: 'ordinary',
    floorRange: [11, 13],
    stats: { damageBonus: 0, defense: 10, maxHp: 70, maxMp: 25, critChance: 0.04 }
  },
  // Fine helmets (6): floorRanges [1-3]..[11-13], ~a+1.5 ordinary floor
  {
    id: 'fine_reinforced_cap',
    name: 'Reinforced Cap',
    slot: 'helmet',
    icon: 'helmet_cap.png',
    iconFilter: 'brightness(1.15) saturate(1.1)',
    grade: 'fine',
    floorRange: [1, 3],
    stats: { damageBonus: 0, defense: 2, maxHp: 12, maxMp: 10, critChance: 0.01 }
  },
  {
    id: 'fine_crested_basinet',
    name: 'Crested Basinet',
    slot: 'helmet',
    icon: 'helmet_ornate.png',
    iconFilter: 'hue-rotate(25deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [3, 5],
    stats: { damageBonus: 0, defense: 4, maxHp: 28, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'fine_willow_diadem',
    name: 'Willow Diadem',
    slot: 'helmet',
    icon: 'helmet_circlet.png',
    iconFilter: 'hue-rotate(110deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [5, 7],
    stats: { damageBonus: 0, defense: 4, maxHp: 38, maxMp: 20, critChance: 0.01 }
  },
  {
    id: 'fine_ironbark_casque',
    name: 'Ironbark Casque',
    slot: 'helmet',
    icon: 'helmet_ornate.png',
    iconFilter: 'hue-rotate(60deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [7, 9],
    stats: { damageBonus: 0, defense: 6, maxHp: 52, maxMp: 10, critChance: 0.02 }
  },
  {
    id: 'fine_astral_helm',
    name: 'Astral Helm',
    slot: 'helmet',
    icon: 'helmet_ornate.png',
    iconFilter: 'hue-rotate(210deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [9, 11],
    stats: { damageBonus: 0, defense: 8, maxHp: 60, maxMp: 20, critChance: 0.03, hpRegen: 2 }
  },
  {
    id: 'fine_void_armet',
    name: 'Void Armet',
    slot: 'helmet',
    icon: 'helmet_greathelm.png',
    iconFilter: 'hue-rotate(265deg) saturate(1.4)',
    grade: 'fine',
    floorRange: [11, 13],
    stats: { damageBonus: 0, defense: 11, maxHp: 80, maxMp: 30, critChance: 0.05 }
  },
  // Exquisite helmets (4): floorRanges [1-4]..[10-13], ~a+2.5 ordinary floor + 1 fixed stat
  {
    id: 'exquisite_knight_barbute',
    name: 'Knight Barbute',
    slot: 'helmet',
    icon: 'helmet_ornate.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.4) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [1, 4],
    stats: { damageBonus: 0, defense: 4, maxHp: 32, maxMp: 15, critChance: 0.03 }
  },
  {
    id: 'exquisite_fen_coronet',
    name: 'Fen Coronet',
    slot: 'helmet',
    icon: 'helmet_circlet.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [4, 7],
    stats: { damageBonus: 0, defense: 5, maxHp: 35, maxMp: 25, critChance: 0.03, mpRegen: 1 }
  },
  {
    id: 'exquisite_starlight_helm',
    name: 'Starlight Helm',
    slot: 'helmet',
    icon: 'helmet_royal_helm.png',
    iconFilter: 'hue-rotate(235deg) saturate(1.5) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [7, 10],
    stats: { damageBonus: 0, defense: 7, maxHp: 50, maxMp: 35, critChance: 0.04, mpRegen: 2 }
  },
  {
    id: 'exquisite_eclipse_crown',
    name: 'Eclipse Crown',
    slot: 'helmet',
    icon: 'helmet_circlet.png',
    iconFilter: 'hue-rotate(295deg) saturate(1.6) brightness(1.05)',
    grade: 'exquisite',
    floorRange: [10, 13],
    stats: { damageBonus: 1, defense: 12, maxHp: 85, maxMp: 30, critChance: 0.05, hpRegen: 2 }
  },
  // Masterwork helmets (3): floorRanges [1-5], [6-9], [10-13], ~a+4.5 ordinary floor + 1 fixed stat (+1 random on drop)
  {
    id: 'masterwork_sun_visor',
    name: 'Sun Visor',
    slot: 'helmet',
    icon: 'helmet_royal_helm.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.5) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 5, maxHp: 32, maxMp: 15, critChance: 0.04, hpRegen: 1 }
  },
  {
    id: 'masterwork_nebula_crest',
    name: 'Nebula Crest',
    slot: 'helmet',
    icon: 'helmet_royal_helm.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.6) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [6, 9],
    stats: { damageBonus: 1, defense: 8, maxHp: 55, maxMp: 35, critChance: 0.05, mpRegen: 2 }
  },
  {
    id: 'masterwork_eternity_helm',
    name: 'Eternity Helm',
    slot: 'helmet',
    icon: 'helmet_royal_helm.png',
    iconFilter: 'hue-rotate(300deg) saturate(1.8) brightness(1.2)',
    grade: 'masterwork',
    floorRange: [10, 13],
    stats: { damageBonus: 2, defense: 13, maxHp: 95, maxMp: 40, critChance: 0.06, hpRegen: 3 }
  },
  {
    id: 'masterwork_abyssal_crown',
    name: 'Abyssal Crown',
    slot: 'helmet',
    icon: 'helmet_abyssal_crown.png',
    grade: 'masterwork',
    floorRange: [12, 13],
    stats: { damageBonus: 4, defense: 18, maxHp: 135, maxMp: 60, critChance: 0.08, hpRegen: 4, mpRegen: 2 }
  }
];
