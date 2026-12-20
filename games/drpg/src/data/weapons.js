/**
 * DRPG — Weapon Definitions (pure data)
 */

export const WEAPONS = [
  {
    id: 'rusty_dagger',
    name: 'Rusty Dagger',
    slot: 'weapon',
    icon: 'weapon_rusty_dagger.png',
    rarity: 'common',
    floorRange: [1, 3],
    stats: { damageBonusMin: 2, damageBonusMax: 4, defense: 0, maxHp: 0, maxMp: 0, critChance: 0.05 }
  },
  {
    id: 'iron_sword',
    name: 'Iron Sword',
    slot: 'weapon',
    icon: 'weapon_iron_sword.png',
    rarity: 'common',
    floorRange: [1, 3],
    stats: { damageBonusMin: 4, damageBonusMax: 8, defense: 0, maxHp: 0, maxMp: 0, critChance: 0.03 }
  },
  {
    id: 'oak_staff',
    name: 'Oak Staff',
    slot: 'weapon',
    icon: 'weapon_oak_staff.png',
    rarity: 'magic',
    floorRange: [2, 4],
    stats: { damageBonusMin: 3, damageBonusMax: 5, defense: 0, maxHp: 0, maxMp: 20, critChance: 0.04 }
  },
  {
    id: 'battle_axe',
    name: 'Battle Axe',
    slot: 'weapon',
    icon: 'weapon_battle_axe.png',
    rarity: 'magic',
    floorRange: [3, 5],
    stats: { damageBonusMin: 7, damageBonusMax: 15, defense: 0, maxHp: 10, maxMp: 0, critChance: 0.06 }
  },
  {
    id: 'sunblade',
    name: 'Sunblade',
    slot: 'weapon',
    icon: 'weapon_sunblade.png',
    rarity: 'unique',
    floorRange: [4, null],
    stats: { damageBonusMin: 12, damageBonusMax: 20, defense: 1, maxHp: 15, maxMp: 15, critChance: 0.1 }
  }
];
