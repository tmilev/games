/**
 * DRPG — Loot Tables & Item Display Data
 */

export const SPELLBOOK_NAMES = {
  fireball: 'Tome of Fireball',
  frostnova: 'Tome of Frost Nova'
};

export const LOOT_TABLES = {
  default: {
    potionChance: 0.35,
    goldMin: 5,
    goldRange: 12,
    spellbookChance: 0.25,
    spellbooks: ['spellbook_fireball', 'spellbook_frostnova']
  },
  boss: {
    potionChance: 0.35,
    goldMin: 5,
    goldRange: 12,
    spellbookChance: 1.0,
    spellbooks: ['spellbook_fireball', 'spellbook_frostnova']
  }
};
