/**
 * DRPG — Armor Definitions (pure data)
 */

export const ARMOR = [
  {
    id: 'padded_tunic',
    name: 'Padded Tunic',
    slot: 'armor',
    icon: 'armor_padded_tunic.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 1, maxHp: 10, maxMp: 0, critChance: 0 }
  },
  {
    id: 'leather_jerkin',
    name: 'Leather Jerkin',
    slot: 'armor',
    icon: 'armor_leather_jerkin.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    stats: { damageBonus: 0, defense: 2, maxHp: 15, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'apprentice_robe',
    name: 'Apprentice Robe',
    slot: 'armor',
    icon: 'armor_apprentice_robe.png',
    grade: 'ordinary',
    floorRange: [2, 6],
    stats: { damageBonus: 0, defense: 2, maxHp: 15, maxMp: 25, critChance: 0 }
  },
  {
    id: 'chainmail',
    name: 'Chainmail',
    slot: 'armor',
    icon: 'armor_chainmail.png',
    grade: 'ordinary',
    floorRange: [3, 7],
    stats: { damageBonus: 0, defense: 4, maxHp: 25, maxMp: 0, critChance: 0 }
  },
  {
    id: 'obsidian_plate',
    name: 'Obsidian Plate',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    grade: 'ordinary',
    floorRange: [4, 8],
    stats: { damageBonus: 1, defense: 6, maxHp: 40, maxMp: 0, critChance: 0 }
  },
  {
    id: 'moss_hide',
    name: 'Moss-Woven Hide',
    slot: 'armor',
    icon: 'armor_leather_jerkin.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [5, 9],
    stats: { damageBonus: 1, defense: 5, maxHp: 45, maxMp: 10, critChance: 0.03 }
  },
  {
    id: 'mire_shroud',
    name: 'Mire Shroud',
    slot: 'armor',
    icon: 'armor_apprentice_robe.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [6, 10],
    stats: { damageBonus: 2, defense: 5, maxHp: 35, maxMp: 55, critChance: 0.03 }
  },
  {
    id: 'briar_mail',
    name: 'Briar Scale Mail',
    slot: 'armor',
    icon: 'armor_scale_mail.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [7, 11],
    stats: { damageBonus: 2, defense: 8, maxHp: 55, maxMp: 0, critChance: 0.02 }
  },
  {
    id: 'bark_cuirass',
    name: 'Ironbark Cuirass',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [8, 12],
    stats: { damageBonus: 2, defense: 10, maxHp: 80, maxMp: 0, critChance: 0 }
  },
  {
    id: 'nebula_vestments',
    name: 'Silverweave Vestments',
    slot: 'armor',
    icon: 'armor_vestments.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    grade: 'ordinary',
    floorRange: [9, 13],
    stats: { damageBonus: 3, defense: 8, maxHp: 55, maxMp: 60, critChance: 0.05, mpRegen: 2 }
  },
  {
    id: 'marble_aegis',
    name: 'Marble Breastplate',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [10, 13],
    stats: { damageBonus: 3, defense: 13, maxHp: 100, maxMp: 15, critChance: 0.02 }
  },
  {
    id: 'abyssal_carapace',
    name: 'Darksteel Plate',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [11, 13],
    stats: { damageBonus: 5, defense: 16, maxHp: 130, maxMp: 25, critChance: 0.05 }
  },
  // Fine armor (6): floorRanges [1-3]..[11-13], ~a+1.5 ordinary floor
  {
    id: 'fine_quilted_hauberk',
    name: 'Quilted Hauberk',
    slot: 'armor',
    icon: 'armor_quilted_hauberk.png',
    iconFilter: 'brightness(1.15) saturate(1.2)',
    grade: 'fine',
    floorRange: [1, 3],
    stats: { damageBonus: 0, defense: 3, maxHp: 20, maxMp: 10, critChance: 0.01 }
  },
  {
    id: 'fine_tempered_brigandine',
    name: 'Tempered Brigandine',
    slot: 'armor',
    icon: 'armor_chainmail.png',
    iconFilter: 'hue-rotate(25deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [3, 5],
    stats: { damageBonus: 1, defense: 6, maxHp: 42, maxMp: 5, critChance: 0.02 }
  },
  {
    id: 'fine_marsh_carapace',
    name: 'Marsh Carapace',
    slot: 'armor',
    icon: 'armor_leather_jerkin.png',
    iconFilter: 'hue-rotate(110deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [5, 7],
    stats: { damageBonus: 2, defense: 7, maxHp: 45, maxMp: 25, critChance: 0.03 }
  },
  {
    id: 'fine_ironwood_plate',
    name: 'Ironwood Plate',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(60deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [7, 9],
    stats: { damageBonus: 2, defense: 10, maxHp: 80, maxMp: 10, critChance: 0.02 }
  },
  {
    id: 'fine_starweave_cuirass',
    name: 'Starweave Cuirass',
    slot: 'armor',
    icon: 'armor_scale_mail.png',
    iconFilter: 'hue-rotate(210deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [9, 11],
    stats: { damageBonus: 4, defense: 14, maxHp: 95, maxMp: 30, critChance: 0.04, hpRegen: 1 }
  },
  {
    id: 'fine_voidplate_harness',
    name: 'Voidplate Harness',
    slot: 'armor',
    icon: 'armor_royal_plate.png',
    iconFilter: 'hue-rotate(265deg) saturate(1.4)',
    grade: 'fine',
    floorRange: [11, 13],
    stats: { damageBonus: 6, defense: 18, maxHp: 130, maxMp: 30, critChance: 0.05, hpRegen: 2 }
  },
  // Exquisite armor (4): floorRanges [1-4]..[10-13], ~a+2.5 ordinary floor + 1 fixed stat
  {
    id: 'exquisite_warden_mail',
    name: 'Warden Mail',
    slot: 'armor',
    icon: 'armor_chainmail.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.4) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [1, 4],
    stats: { damageBonus: 1, defense: 5, maxHp: 45, maxMp: 15, critChance: 0.02 }
  },
  {
    id: 'exquisite_verdigris_plate',
    name: 'Verdigris Plate',
    slot: 'armor',
    icon: 'armor_obsidian_plate.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [4, 7],
    stats: { damageBonus: 2, defense: 8, maxHp: 55, maxMp: 30, critChance: 0.03, mpRegen: 1 }
  },
  {
    id: 'exquisite_astral_vestments',
    name: 'Astral Vestments',
    slot: 'armor',
    icon: 'armor_vestments.png',
    iconFilter: 'hue-rotate(235deg) saturate(1.5) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [7, 10],
    stats: { damageBonus: 3, defense: 11, maxHp: 80, maxMp: 45, critChance: 0.05, mpRegen: 2 }
  },
  {
    id: 'exquisite_eclipse_plate',
    name: 'Eclipse Plate',
    slot: 'armor',
    icon: 'armor_royal_plate.png',
    iconFilter: 'hue-rotate(295deg) saturate(1.6) brightness(1.05)',
    grade: 'exquisite',
    floorRange: [10, 13],
    stats: { damageBonus: 6, defense: 19, maxHp: 135, maxMp: 35, critChance: 0.06, hpRegen: 3 }
  },
  // Masterwork armor (3): floorRanges [1-5], [6-9], [10-13], ~a+4.5 ordinary floor + 1 fixed stat (+1 random on drop)
  {
    id: 'masterwork_imperial_cuirass',
    name: 'Imperial Cuirass',
    slot: 'armor',
    icon: 'armor_royal_plate.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.5) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [1, 5],
    stats: { damageBonus: 2, defense: 7, maxHp: 50, maxMp: 20, critChance: 0.04, hpRegen: 1 }
  },
  {
    id: 'masterwork_celestial_aegis',
    name: 'Celestial Aegis',
    slot: 'armor',
    icon: 'armor_scale_mail.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.6) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [6, 9],
    stats: { damageBonus: 4, defense: 12, maxHp: 85, maxMp: 40, critChance: 0.05, hpRegen: 2 }
  },
  {
    id: 'masterwork_eternal_bulwark',
    name: 'Eternal Bulwark',
    slot: 'armor',
    icon: 'armor_royal_plate.png',
    iconFilter: 'hue-rotate(300deg) saturate(1.8) brightness(1.2)',
    grade: 'masterwork',
    floorRange: [10, 13],
    stats: { damageBonus: 7, defense: 21, maxHp: 150, maxMp: 45, critChance: 0.07, hpRegen: 3 }
  },
  {
    id: 'masterwork_abyssal_plate',
    name: 'Abyssal Plate',
    slot: 'armor',
    icon: 'armor_abyssal_plate.png',
    grade: 'masterwork',
    floorRange: [12, 13],
    stats: { damageBonus: 10, defense: 28, maxHp: 210, maxMp: 65, critChance: 0.09, hpRegen: 4, mpRegen: 2 }
  }
];
