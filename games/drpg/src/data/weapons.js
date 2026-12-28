/**
 * DRPG — Weapon Definitions (pure data)
 */

export const WEAPONS = [
  {
    id: 'rusty_dagger',
    name: 'Rusty Dagger',
    slot: 'weapon',
    icon: 'weapon_rusty_dagger.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    cleaveTargets: 1,
    stats: { damageBonusMin: 2, damageBonusMax: 4, defense: 0, maxHp: 0, maxMp: 0, critChance: 0.05 }
  },
  {
    id: 'iron_sword',
    name: 'Iron Sword',
    slot: 'weapon',
    icon: 'weapon_iron_sword.png',
    grade: 'ordinary',
    floorRange: [1, 5],
    cleaveTargets: 1,
    stats: { damageBonusMin: 4, damageBonusMax: 8, defense: 0, maxHp: 0, maxMp: 0, critChance: 0.03 }
  },
  {
    id: 'oak_staff',
    name: 'Oak Staff',
    slot: 'weapon',
    icon: 'weapon_oak_staff.png',
    grade: 'ordinary',
    floorRange: [2, 6],
    cleaveTargets: 1,
    stats: { damageBonusMin: 3, damageBonusMax: 6, defense: 0, maxHp: 0, maxMp: 20, critChance: 0.04 }
  },
  {
    id: 'battle_axe',
    name: 'Battle Axe',
    slot: 'weapon',
    icon: 'weapon_battle_axe.png',
    grade: 'ordinary',
    floorRange: [3, 7],
    cleaveTargets: 4,
    stats: { damageBonusMin: 6, damageBonusMax: 12, defense: 0, maxHp: 10, maxMp: 0, critChance: 0.05 }
  },
  {
    id: 'sunblade',
    name: 'Steel Broadsword',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    grade: 'ordinary',
    floorRange: [4, 8],
    cleaveTargets: 1,
    stats: { damageBonusMin: 9, damageBonusMax: 15, defense: 1, maxHp: 15, maxMp: 15, critChance: 0.08 }
  },
  {
    id: 'briar_fang',
    name: 'Briar Fang',
    slot: 'weapon',
    icon: 'weapon_rusty_dagger.png',
    iconFilter: 'hue-rotate(90deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [5, 9],
    cleaveTargets: 1,
    stats: { damageBonusMin: 10, damageBonusMax: 18, defense: 0, maxHp: 10, maxMp: 0, critChance: 0.1 }
  },
  {
    id: 'elder_staff',
    name: 'Elder Staff',
    slot: 'weapon',
    icon: 'weapon_oak_staff.png',
    iconFilter: 'hue-rotate(140deg) saturate(1.3)',
    grade: 'ordinary',
    floorRange: [6, 10],
    cleaveTargets: 1,
    stats: { damageBonusMin: 11, damageBonusMax: 19, defense: 1, maxHp: 15, maxMp: 35, critChance: 0.07 }
  },
  {
    id: 'hollow_cleaver',
    name: 'Hollow Cleaver',
    slot: 'weapon',
    icon: 'weapon_battle_axe.png',
    iconFilter: 'hue-rotate(200deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [7, 11],
    cleaveTargets: 4,
    stats: { damageBonusMin: 14, damageBonusMax: 24, defense: 0, maxHp: 25, maxMp: 0, critChance: 0.08 }
  },
  {
    id: 'silver_estoc',
    name: 'Silver Estoc',
    slot: 'weapon',
    icon: 'weapon_rapier.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.4)',
    grade: 'ordinary',
    floorRange: [8, 12],
    cleaveTargets: 1,
    stats: { damageBonusMin: 16, damageBonusMax: 26, defense: 2, maxHp: 20, maxMp: 15, critChance: 0.12 }
  },
  {
    id: 'void_reaver',
    name: 'Darksteel Greatsword',
    slot: 'weapon',
    icon: 'weapon_greatsword.png',
    iconFilter: 'hue-rotate(310deg) saturate(1.5)',
    grade: 'ordinary',
    floorRange: [9, 13],
    cleaveTargets: 4,
    stats: { damageBonusMin: 20, damageBonusMax: 32, defense: 1, maxHp: 30, maxMp: 15, critChance: 0.1 }
  },
  {
    id: 'astral_spire',
    name: 'Ivory Quarterstaff',
    slot: 'weapon',
    icon: 'weapon_oak_staff.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.4) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [10, 13],
    cleaveTargets: 1,
    stats: { damageBonusMin: 21, damageBonusMax: 33, defense: 2, maxHp: 25, maxMp: 50, critChance: 0.11 }
  },
  {
    id: 'eclipse_edge',
    name: 'Mithril Longsword',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    iconFilter: 'hue-rotate(285deg) saturate(1.6) brightness(1.1)',
    grade: 'ordinary',
    floorRange: [11, 13],
    cleaveTargets: 1,
    stats: { damageBonusMin: 26, damageBonusMax: 40, defense: 3, maxHp: 40, maxMp: 30, critChance: 0.15 }
  },
  // Fine weapons (6): floorRanges [1-3]..[11-13], ~a+1.5 ordinary floor
  {
    id: 'fine_bronze_falchion',
    name: 'Bronze Falchion',
    slot: 'weapon',
    icon: 'weapon_iron_sword.png',
    iconFilter: 'sepia(0.35) saturate(1.3)',
    grade: 'fine',
    floorRange: [1, 3],
    cleaveTargets: 1,
    stats: { damageBonusMin: 5, damageBonusMax: 10, defense: 0, maxHp: 5, maxMp: 0, critChance: 0.05 }
  },
  {
    id: 'fine_tempered_sabre',
    name: 'Tempered Sabre',
    slot: 'weapon',
    icon: 'weapon_rapier.png',
    iconFilter: 'hue-rotate(15deg) saturate(1.2)',
    grade: 'fine',
    floorRange: [3, 5],
    cleaveTargets: 1,
    stats: { damageBonusMin: 9, damageBonusMax: 16, defense: 1, maxHp: 12, maxMp: 10, critChance: 0.08 }
  },
  {
    id: 'fine_thornwood_glaive',
    name: 'Thornwood Glaive',
    slot: 'weapon',
    icon: 'weapon_glaive.png',
    iconFilter: 'hue-rotate(70deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [5, 7],
    cleaveTargets: 3,
    stats: { damageBonusMin: 12, damageBonusMax: 21, defense: 1, maxHp: 20, maxMp: 20, critChance: 0.09 }
  },
  {
    id: 'fine_runed_halberd',
    name: 'Runed Halberd',
    slot: 'weapon',
    icon: 'weapon_glaive.png',
    iconFilter: 'hue-rotate(175deg) saturate(1.3)',
    grade: 'fine',
    floorRange: [7, 9],
    cleaveTargets: 4,
    stats: { damageBonusMin: 17, damageBonusMax: 28, defense: 2, maxHp: 25, maxMp: 15, critChance: 0.11 }
  },
  {
    id: 'fine_astral_claymore',
    name: 'Astral Claymore',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    iconFilter: 'hue-rotate(210deg) saturate(1.4)',
    grade: 'fine',
    floorRange: [9, 11],
    cleaveTargets: 3,
    stats: { damageBonusMin: 23, damageBonusMax: 36, defense: 2, maxHp: 35, maxMp: 35, critChance: 0.13 }
  },
  {
    id: 'fine_voidforged_katana',
    name: 'Voidforged Katana',
    slot: 'weapon',
    icon: 'weapon_katana.png',
    iconFilter: 'hue-rotate(270deg) saturate(1.4) brightness(1.1)',
    grade: 'fine',
    floorRange: [11, 13],
    cleaveTargets: 1,
    stats: { damageBonusMin: 28, damageBonusMax: 44, defense: 3, maxHp: 45, maxMp: 35, critChance: 0.16 }
  },
  // Exquisite weapons (4): floorRanges [1-4]..[10-13], ~a+2.5 ordinary floor + 1 fixed stat
  {
    id: 'exquisite_duelist_rapier',
    name: 'Duelist Rapier',
    slot: 'weapon',
    icon: 'weapon_rapier.png',
    iconFilter: 'hue-rotate(190deg) saturate(1.4) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [1, 4],
    cleaveTargets: 1,
    stats: { damageBonusMin: 7, damageBonusMax: 13, defense: 1, maxHp: 12, maxMp: 0, critChance: 0.11 }
  },
  {
    id: 'exquisite_solar_scimitar',
    name: 'Solar Scimitar',
    slot: 'weapon',
    icon: 'weapon_rapier.png',
    iconFilter: 'hue-rotate(30deg) saturate(1.5) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [4, 7],
    cleaveTargets: 2,
    stats: { damageBonusMin: 13, damageBonusMax: 22, defense: 1, maxHp: 20, maxMp: 25, critChance: 0.1, mpRegen: 1 }
  },
  {
    id: 'exquisite_starlight_glaive',
    name: 'Starlight Glaive',
    slot: 'weapon',
    icon: 'weapon_glaive.png',
    iconFilter: 'hue-rotate(230deg) saturate(1.5) brightness(1.1)',
    grade: 'exquisite',
    floorRange: [7, 10],
    cleaveTargets: 3,
    stats: { damageBonusMin: 21, damageBonusMax: 33, defense: 2, maxHp: 30, maxMp: 40, critChance: 0.12, mpRegen: 1 }
  },
  {
    id: 'exquisite_oblivion_scythe',
    name: 'Oblivion Scythe',
    slot: 'weapon',
    icon: 'weapon_scythe.png',
    iconFilter: 'hue-rotate(295deg) saturate(1.6) brightness(1.05)',
    grade: 'exquisite',
    floorRange: [10, 13],
    cleaveTargets: 5,
    stats: { damageBonusMin: 29, damageBonusMax: 45, defense: 3, maxHp: 45, maxMp: 35, critChance: 0.18, hpRegen: 1 }
  },
  // Masterwork weapons (3): floorRanges [1-5], [6-9], [10-13], ~a+4.5 ordinary floor + 1 fixed stat (+1 random on drop)
  {
    id: 'masterwork_sovereign_blade',
    name: 'Sovereign Blade',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    iconFilter: 'hue-rotate(45deg) saturate(1.6) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [1, 5],
    cleaveTargets: 2,
    stats: { damageBonusMin: 11, damageBonusMax: 19, defense: 1, maxHp: 15, maxMp: 20, critChance: 0.12, hpRegen: 1 }
  },
  {
    id: 'masterwork_chronicle_reaver',
    name: 'Chronicle Reaver',
    slot: 'weapon',
    icon: 'weapon_greatsword.png',
    iconFilter: 'hue-rotate(260deg) saturate(1.6) brightness(1.15)',
    grade: 'masterwork',
    floorRange: [6, 9],
    cleaveTargets: 6,
    stats: { damageBonusMin: 21, damageBonusMax: 33, defense: 2, maxHp: 30, maxMp: 35, critChance: 0.14, hpRegen: 2 }
  },
  {
    id: 'masterwork_eternity_edge',
    name: 'Eternity Edge',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    iconFilter: 'hue-rotate(300deg) saturate(1.8) brightness(1.2)',
    grade: 'masterwork',
    floorRange: [10, 13],
    cleaveTargets: 3,
    stats: { damageBonusMin: 32, damageBonusMax: 50, defense: 4, maxHp: 55, maxMp: 45, critChance: 0.2, mpRegen: 2 }
  },
  {
    id: 'masterwork_abyssal_blade',
    name: 'Abyssal Blade',
    slot: 'weapon',
    icon: 'weapon_abyssal_blade.png',
    grade: 'masterwork',
    floorRange: [12, 13],
    cleaveTargets: 3,
    stats: { damageBonusMin: 42, damageBonusMax: 65, defense: 6, maxHp: 80, maxMp: 65, critChance: 0.24, hpRegen: 2, mpRegen: 3 }
  }
];
