/**
 * DRPG — Inventory Data
 * Non-singleton data model for a player's collected items and known spells.
 */

export const MAX_INVENTORY_SIZE = 12;

export class InventoryData {
  /**
   * @param {!Array=} items
   * @param {!Array<string>=} knownSpells
   * @param {?string=} activeSpell
   * @param {?Object=} equipped
   */
  constructor(items = [], knownSpells = [], activeSpell = null, equipped = null) {
    /** @type {!Array} */
    this.items = items;
    /** @type {!Array<string>} */
    this.knownSpells = knownSpells;
    /** @type {?string} */
    this.activeSpell = activeSpell;
    /** @type {!Object} */
    this.equipped = equipped || { weapon: null, armor: null, helmet: null, pants: null, shield: null, amulet: null };
  }

  clear() {
    this.items = [];
    this.knownSpells = [];
    this.activeSpell = null;
    this.equipped = { weapon: null, armor: null, helmet: null, pants: null, shield: null, amulet: null };
  }

  /**
   * @return {boolean}
   */
  isFull() {
    return this.items.length >= MAX_INVENTORY_SIZE;
  }

  /**
   * @param {*} item
   */
  add(item) {
    this.items.push(item);
  }

  /**
   * @param {number} index
   * @return {?}
   */
  removeAt(index) {
    if (index < 0 || index >= this.items.length) {
      return null;
    }
    return this.items.splice(index, 1)[0];
  }

  /**
   * Equips the item at index, returning the previously equipped item (if any) to items.
   * @param {number} index
   * @return {?} The newly equipped item, or null if invalid.
   */
  equip(index) {
    const item = this.items[index];
    if (!item || !item.slot) {
      return null;
    }
    const previous = this.equipped[item.slot] || null;
    this.equipped[item.slot] = item;
    this.items.splice(index, 1);
    if (previous) {
      this.items.push(previous);
    }
    return item;
  }

  /**
   * Unequips the item in slot and moves it to items if not full.
   * @param {string} slot
   * @return {?} The unequipped item, or null if empty or full.
   */
  unequip(slot) {
    const item = this.equipped[slot];
    if (!item || this.isFull()) {
      return null;
    }
    this.equipped[slot] = null;
    this.items.push(item);
    return item;
  }

  /**
   * Learns a spell from the spellbook item at index.
   * @param {number} index
   * @return {{ learned: boolean, spell: ?string }}
   */
  learnSpell(index) {
    const item = this.items[index];
    if (!item || !item.spell) {
      return { learned: false, spell: null };
    }
    if (this.knownSpells.includes(item.spell)) {
      return { learned: false, spell: item.spell };
    }
    this.knownSpells.push(item.spell);
    if (!this.activeSpell) {
      this.activeSpell = item.spell;
    }
    this.items.splice(index, 1);
    return { learned: true, spell: item.spell };
  }

  /**
   * Cycles activeSpell among knownSpells when at least 2 spells are known.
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
}
