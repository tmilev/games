/**
 * DRPG — Amulet Definitions (pure data)
 */

export const AMULETS = [
  {
    id: 'bone_charm',
    name: 'Bone Charm',
    slot: 'amulet',
    icon: 'amulet_bone_charm.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 0, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'silver_locket',
    name: 'Silver Locket',
    slot: 'amulet',
    icon: 'amulet_silver_locket.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 0, maxHp: 10, maxMp: 15, critChance: 0 }
  },
  {
    id: 'jade_pendant',
    name: 'Jade Pendant',
    slot: 'amulet',
    icon: 'amulet_jade_pendant.png',
    grade: 'ordinary',
    floorRange: [2, 6],
    stats: { damageBonus: 1, defense: 1, maxHp: 25, maxMp: 10, critChance: 0 }
  },
  {
    id: 'arcane_talisman',
    name: 'Arcane Talisman',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    grade: 'ordinary',
    floorRange: [3, 7],
    stats: { damageBonus: 2, defense: 0, maxHp: 0, maxMp: 40, critChance: 0.05 }
  },
  {
    id: 'heart_of_the_deep',
    name: 'Deepwater Charm',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    grade: 'ordinary',
    floorRange: [4, 8],
    stats: { damageBonus: 3, defense: 2, maxHp: 35, maxMp: 25, critChance: 0.05 }
  },
  {
    id: 'antler_fetish',
    name: 'Antler Fetish',
    slot: 'amulet',
    icon: 'amulet_bone_charm.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [5, 9],
    stats: { damageBonus: 3, defense: 1, maxHp: 35, maxMp: 0, critChance: 0.04 }
  },
  {
    id: 'amber_tear',
    name: 'Amber Tear',
    slot: 'amulet',
    icon: 'amulet_jade_pendant.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [6, 10],
    stats: { damageBonus: 2, defense: 2, maxHp: 45, maxMp: 20, critChance: 0.03, hpRegen: 1 }
  },
  {
    id: 'lantern_brooch',
    name: 'Lantern Brooch',
    slot: 'amulet',
    icon: 'amulet_silver_locket.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [7, 11],
    stats: { damageBonus: 3, defense: 2, maxHp: 30, maxMp: 50, critChance: 0.06, mpRegen: 1 }
  },
  {
    id: 'lure_medallion',
    name: 'Lure Medallion',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [8, 12],
    stats: { damageBonus: 5, defense: 2, maxHp: 45, maxMp: 35, critChance: 0.07 }
  },
  {
    id: 'nebula_core',
    name: 'Onyx Pendant',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    grade: 'ordinary',
    floorRange: [9, 13],
    stats: { damageBonus: 5, defense: 3, maxHp: 55, maxMp: 60, critChance: 0.08, mpRegen: 2 }
  },
  {
    id: 'eclipse_crest',
    name: 'Gilded Locket',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [10, 13],
    stats: { damageBonus: 7, defense: 4, maxHp: 75, maxMp: 30, critChance: 0.09, hpRegen: 1 }
  },
  {
    id: 'eye_of_the_void',
    name: 'Obsidian Talisman',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [11, 13],
    stats: { damageBonus: 8, defense: 5, maxHp: 90, maxMp: 50, critChance: 0.11, hpRegen: 2, mpRegen: 2 }
  },
  // Fine amulets (6): floorRanges [1-3]..[11-13], ~a+1.5 ordinary floor
  {
    id: 'fine_carved_medallion',
    name: 'Carved Medallion',
    slot: 'amulet',
    icon: 'amulet_jade_pendant.png',
    iconFilter: 'brightness(1.15) saturate(1.1)',
    grade: 'fine',
    floorRange: [1, 3],
    stats: { damageBonus: 1, defense: 1, maxHp: 20, maxMp: 18, critChance: 0.02 }
  },
  {
    id: 'fine_gleaming_scarab',
    name: 'Gleaming Scarab',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(30deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [3, 5],
    stats: { damageBonus: 3, defense: 2, maxHp: 35, maxMp: 25, critChance: 0.05 }
  },
  {
    id: 'fine_briar_heart',
    name: 'Briar Heart',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(110deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [5, 7],
    stats: { damageBonus: 3, defense: 2, maxHp: 45, maxMp: 25, critChance: 0.04, hpRegen: 1 }
  },
  {
    id: 'fine_runed_astrolabe',
    name: 'Runed Astrolabe',
    slot: 'amulet',
    icon: 'amulet_silver_locket.png',
    iconFilter: 'hue-rotate(210deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [7, 9],
    stats: { damageBonus: 5, defense: 2, maxHp: 48, maxMp: 45, critChance: 0.07, mpRegen: 1 }
  },
  {
    id: 'fine_astral_sigil',
    name: 'Astral Sigil',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    grade: 'fine',
    floorRange: [9, 11],
    stats: { damageBonus: 7, defense: 4, maxHp: 75, maxMp: 45, critChance: 0.09, hpRegen: 1, mpRegen: 1 }
  },
  {
    id: 'fine_void_prism',
    name: 'Void Prism',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(290deg) saturate(1.5)',
    grade: 'fine',
    floorRange: [11, 13],
    stats: { damageBonus: 9, defense: 6, maxHp: 100, maxMp: 55, critChance: 0.12, hpRegen: 2, mpRegen: 2 }
  },
  // Exquisite amulets (4): floorRanges [1-4]..[10-13], ~a+2.5 ordinary floor + 1 fixed stat
  {
    id: 'exquisite_azure_teardrop',
    name: 'Azure Teardrop',
    slot: 'amulet',
    icon: 'amulet_jade_pendant.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.4) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [1, 4],
    stats: { damageBonus: 2, defense: 1, maxHp: 30, maxMp: 30, critChance: 0.05, mpRegen: 1 }
  },
  {
    id: 'exquisite_verdant_relic',
    name: 'Verdant Relic',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [4, 7],
    stats: { damageBonus: 3, defense: 2, maxHp: 50, maxMp: 30, critChance: 0.05, hpRegen: 2 }
  },
  {
    id: 'exquisite_starlight_choker',
    name: 'Starlight Choker',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(235deg) saturate(1.5) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [7, 10],
    stats: { damageBonus: 6, defense: 3, maxHp: 60, maxMp: 60, critChance: 0.09, mpRegen: 2 }
  },
  {
    id: 'exquisite_eclipse_heart',
    name: 'Eclipse Heart',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(295deg) saturate(1.6) brightness(1.05)',
    grade: 'exquisite',
    floorRange: [10, 13],
    stats: { damageBonus: 9, defense: 6, maxHp: 105, maxMp: 60, critChance: 0.13, hpRegen: 3, mpRegen: 2 }
  },
  // Masterwork amulets (3): floorRanges [1-5], [5-9], [9-13], ~a+4.5 ordinary floor + 1 fixed stat (+1 random on drop)
  {
    id: 'masterwork_dawn_pendant',
    name: 'Dawn Pendant',
    slot: 'amulet',
    icon: 'amulet_arcane_talisman.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.5) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [1, 5],
    stats: { damageBonus: 3, defense: 2, maxHp: 40, maxMp: 25, critChance: 0.06, hpRegen: 1 }
  },
  {
    id: 'masterwork_nebula_talisman',
    name: 'Nebula Talisman',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.6) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [5, 9],
    stats: { damageBonus: 6, defense: 3, maxHp: 65, maxMp: 60, critChance: 0.09, mpRegen: 2 }
  },
  {
    id: 'masterwork_eternity_eye',
    name: 'Eternity Eye',
    slot: 'amulet',
    icon: 'amulet_heart_of_the_deep.png',
    iconFilter: 'hue-rotate(300deg) saturate(1.8) brightness(1.2)',
    grade: 'masterwork',
    floorRange: [9, 13],
    stats: { damageBonus: 10, defense: 7, maxHp: 120, maxMp: 70, critChance: 0.14, hpRegen: 3, mpRegen: 3 }
  }
];
