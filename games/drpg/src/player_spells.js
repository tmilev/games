/**
 * DRPG — PlayerSpells
 * Manages a player's known spells, active spell selection, and spell levels.
 */

import { MAX_SPELL_LEVEL, penalizeSpellsOnDeath } from './data/spells.js';

export class PlayerSpells {
  /**
   * @param {!Array<string>=} knownSpells
   * @param {?string=} activeSpell
   * @param {?Object<string, number>=} spellLevels
   */
  constructor(knownSpells = [], activeSpell = null, spellLevels = null) {
    /** @type {!Array<string>} */
    this.knownSpells = knownSpells;
    /** @type {?string} */
    this.activeSpell = activeSpell;
    /** @type {!Object<string, number>} */
    this.spellLevels = spellLevels ? Object.assign({}, spellLevels) : {};
    for (let i = 0; i < this.knownSpells.length; i++) {
      const spell = this.knownSpells[i];
      if (!this.spellLevels[spell]) {
        this.spellLevels[spell] = 1;
      }
    }
  }

  clear() {
    this.knownSpells = [];
    this.activeSpell = null;
    this.spellLevels = {};
  }

  /**
   * Returns the current level of `spell` (0 if not yet learned).
   * @param {string} spell
   * @return {number}
   */
  getSpellLevel(spell) {
    if (!this.knownSpells.includes(spell)) {
      return 0;
    }
    return this.spellLevels[spell] || 1;
  }

  /**
   * Learns a new spell at Lv.1 or upgrades an already-known spell up to MAX_SPELL_LEVEL.
   * @param {?string} spell
   * @return {{ learned: boolean, upgraded: boolean, level: number, spell: ?string }}
   */
  learnSpell(spell) {
    if (!spell) {
      return { learned: false, upgraded: false, level: 0, spell: null };
    }
    if (this.knownSpells.includes(spell)) {
      const currentLevel = this.spellLevels[spell] || 1;
      if (currentLevel >= MAX_SPELL_LEVEL) {
        return { learned: false, upgraded: false, level: currentLevel, spell };
      }
      const nextLevel = currentLevel + 1;
      this.spellLevels[spell] = nextLevel;
      return { learned: false, upgraded: true, level: nextLevel, spell };
    }
    this.knownSpells.push(spell);
    this.spellLevels[spell] = 1;
    if (!this.activeSpell) {
      this.activeSpell = spell;
    }
    return { learned: true, upgraded: false, level: 1, spell };
  }

  /**
   * Cycles `activeSpell` among `knownSpells` when at least 2 spells are known.
   * @return {?string}
   */
  cycleActiveSpell() {
    if (this.knownSpells.length < 2) {
      return null;
    }
    const idx = this.activeSpell ? this.knownSpells.indexOf(this.activeSpell) : -1;
    const nextIdx = (idx + 1) % this.knownSpells.length;
    this.activeSpell = this.knownSpells[nextIdx];
    return this.activeSpell;
  }

  /**
   * Applies the spell death penalty to this spellbook.
   */
  applyDeathPenalty() {
    const updated = penalizeSpellsOnDeath(this.knownSpells, this.spellLevels, this.activeSpell);
    this.knownSpells = updated.knownSpells;
    this.spellLevels = updated.spellLevels;
    this.activeSpell = updated.activeSpell;
  }
}
