/**
 * DRPG — Loot Tables & Item Display Data
 */

import { SPELL_FIREBALL, SPELL_FROST_NOVA, SPELL_TOWN_PORTAL, SPELL_DESTROY_WALLS } from './spells.js';

/**
 * @typedef {{
 *   basicDropChance: number,
 *   potionChance: number,
 *   goldMin: number,
 *   goldRange: number,
 *   spellbookChance: number,
 *   spellbooks: !Array<string>,
 *   itemDropChance: number
 * }}
 */
let LootTableSpec;

export class LootTable {
  /**
   * @param {!LootTableSpec} config
   */
  constructor(config) {
    /** @type {number} */
    this.basicDropChance = config.basicDropChance;
    /** @type {number} */
    this.potionChance = config.potionChance;
    /** @type {number} */
    this.goldMin = config.goldMin;
    /** @type {number} */
    this.goldRange = config.goldRange;
    /** @type {number} */
    this.spellbookChance = config.spellbookChance;
    /** @type {!Array<string>} */
    this.spellbooks = config.spellbooks;
    /** @type {number} */
    this.itemDropChance = config.itemDropChance;
  }
}

/** @type {!Object<string, string>} */
export const SPELLBOOK_NAMES = {
  [SPELL_FIREBALL]: 'Tome of Fireball',
  [SPELL_FROST_NOVA]: 'Tome of Frost Nova',
  [SPELL_TOWN_PORTAL]: 'Tome of Town Portal',
  [SPELL_DESTROY_WALLS]: 'Tome of Destroy Walls'
};

// Note: Keys are quoted strings for Closure Compiler minification safety (dynamic bracket/Object.keys lookups).
/** @type {!Object<string, !Object<string, number>>} */
export const RARITY_TIER_WEIGHTS = {
  'default': { 'common': 70, 'uncommon': 22, 'rare': 7, 'legendary': 1 },
  'boss': { 'common': 20, 'uncommon': 40, 'rare': 30, 'legendary': 10 }
};

/** @type {!Object<string, !Object<string, number>>} */
export const GRADE_WEIGHTS = {
  'default': { 'ordinary': 80, 'fine': 13, 'exquisite': 6, 'masterwork': 1 },
  'boss': { 'ordinary': 20, 'fine': 35, 'exquisite': 30, 'masterwork': 15 }
};

/** @type {!Object<string, !LootTableSpec>} */
const LOOT_TABLES_JSON = {
  default: {
    basicDropChance: 0.65,
    potionChance: 0.35,
    goldMin: 5,
    goldRange: 12,
    spellbookChance: 0.05,
    spellbooks: ["spellbook_fireball", "spellbook_frostnova", "spellbook_townportal", "spellbook_destroywalls"],
    itemDropChance: 0.15
  },
  boss: {
    basicDropChance: 1.0,
    potionChance: 0.35,
    goldMin: 5,
    goldRange: 12,
    spellbookChance: 1.0,
    spellbooks: ["spellbook_fireball", "spellbook_frostnova", "spellbook_townportal", "spellbook_destroywalls"],
    itemDropChance: 1.0
  }
};

/** @type {!Object<string, !LootTable>} */
export const LOOT_TABLES = {};
for (const key of Object.keys(LOOT_TABLES_JSON)) {
  LOOT_TABLES[key] = new LootTable(LOOT_TABLES_JSON[key]);
}
