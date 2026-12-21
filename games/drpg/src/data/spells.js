/**
 * DRPG — Spell Constants & Display Names
 */

/** @const {string} */
export const SPELL_FIREBALL = 'fireball';

/** @const {string} */
export const SPELL_FROST_NOVA = 'frostnova';

/** @const {string} */
export const SPELL_TOWN_PORTAL = 'townportal';

/**
 * Returns the UI display name for a spell identifier.
 * @param {?string} spell
 * @return {string}
 */
export function getSpellDisplayName(spell) {
  if (spell === SPELL_FROST_NOVA) {
    return 'Frost Nova';
  }
  if (spell === SPELL_TOWN_PORTAL) {
    return 'Town Portal';
  }
  return 'Fireball';
}

/** @const {!Object<string, number>} */
export const SPELL_BASE_DAMAGE = {
  [SPELL_FIREBALL]: 7,
  [SPELL_FROST_NOVA]: 14,
  [SPELL_TOWN_PORTAL]: 0
};

/** @const {!Object<string, number>} */
export const SPELL_MANA_COST = {
  [SPELL_FIREBALL]: 15,
  [SPELL_FROST_NOVA]: 25,
  [SPELL_TOWN_PORTAL]: 60
};

/**
 * Returns the mana cost for a spell identifier.
 * @param {string} spell
 * @return {number}
 */
export function getSpellManaCost(spell) {
  if (!spell || SPELL_MANA_COST[spell] === undefined) {
    throw new Error(`Unknown spell: ${spell}`);
  }
  return SPELL_MANA_COST[spell];
}
