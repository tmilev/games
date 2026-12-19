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
