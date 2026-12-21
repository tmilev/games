/**
 * DRPG — Inventory Data
 * Non-singleton data model for a player's collected items and equipped gear.
 */

export const MAX_INVENTORY_SIZE = 12;

export class InventoryData {
  /**
   * @param {!Array=} items
   * @param {?Object=} equipped
   */
  constructor(items = [], equipped = null) {
    /** @type {!Array} */
    this.items = items;
    /** @type {!Object} */
    this.equipped = equipped || { weapon: null, armor: null, helmet: null, pants: null, shield: null, amulet: null };
  }

  clear() {
    this.items = [];
    this.equipped = { weapon: null, armor: null, helmet: null, pants: null, shield: null, amulet: null };
  }

  /**
   * Clears items and equipped gear on death.
   */
  resetInventoryForDeath() {
    this.items = [];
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
}
