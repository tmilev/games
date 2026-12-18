/**
 * DRPG — Loot Tables & Item Display Data
 */

/**
 * @typedef {!Object} LootTable
 * @property {number} basicDropChance
 * @property {number} potionChance
 * @property {number} goldMin
 * @property {number} goldRange
 * @property {number} spellbookChance
 * @property {string[]} spellbooks
 * @property {number} itemDropChance
 */

/** @type {!Object<string, string>} */
export const SPELLBOOK_NAMES = {
  fireball: 'Tome of Fireball',
  frostnova: 'Tome of Frost Nova'
};

/** @type {!Object<string, !Object<string, number>>} */
export const RARITY_TIER_WEIGHTS = {
  default: { common: 70, uncommon: 22, rare: 7, legendary: 1 },
  boss: { common: 20, uncommon: 40, rare: 30, legendary: 10 }
};

/** @type {!Object<string, LootTable>} */
export const LOOT_TABLES = {
  default: {
    basicDropChance: 0.65,
    potionChance: 0.35,
    goldMin: 5,
    goldRange: 12,
    spellbookChance: 0.05,
    spellbooks: ['spellbook_fireball', 'spellbook_frostnova'],
    itemDropChance: 0.15
  },
  boss: {
    basicDropChance: 1.0,
    potionChance: 0.35,
    goldMin: 5,
    goldRange: 12,
    spellbookChance: 1.0,
    spellbooks: ['spellbook_fireball', 'spellbook_frostnova'],
    itemDropChance: 0.85
  }
};
