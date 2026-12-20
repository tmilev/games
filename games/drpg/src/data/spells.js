/**
 * DRPG — Spell Constants & Display Names
 */

/** @const {string} */
export const SPELL_FIREBALL = 'fireball';

/** @const {string} */
export const SPELL_FROST_NOVA = 'frostnova';

/**
 * Returns the UI display name for a spell identifier.
 * @param {?string} spell
 * @return {string}
 */
export function getSpellDisplayName(spell) {
  if (spell === SPELL_FROST_NOVA) {
    return 'Frost Nova';
  }
  return 'Fireball';
}

/**
 * Returns the mana cost for a spell identifier.
 * @param {?string} spell
 * @return {number}
 */
export function getSpellManaCost(spell) {
  if (spell === SPELL_FROST_NOVA) {
    return 25;
  }
  if (spell === SPELL_FIREBALL) {
    return 15;
  }
  return 0;
}
