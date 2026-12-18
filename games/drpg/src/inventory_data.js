/**
 * DRPG — Inventory Data
 * Non-singleton data model for a player's collected items and known spells.
 */

export const MAX_INVENTORY_SIZE = 12;

export class InventoryData {
  /**
   * @param {!Array<!Object>=} items
   * @param {!Array<string>=} knownSpells
   */
  constructor(items = [], knownSpells = []) {
    /** @type {!Array<!Object>} */
    this.items = items;
    /** @type {!Array<string>} */
    this.knownSpells = knownSpells;
  }

  /**
   * @param {!Object} item
   */
  add(item) {
    this.items.push(item);
  }

  /**
   * @param {number} index
   * @return {!Object|null}
   */
  removeAt(index) {
    if (index < 0 || index >= this.items.length) {
      return null;
    }
    return this.items.splice(index, 1)[0];
  }
}
