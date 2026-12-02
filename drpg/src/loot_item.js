/**
 * DRPG — Items
 * World loot items (gold, potions, spellbooks).
 */

export class LootItem {
  constructor(x, y, kind, amount) {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.amount = amount;
    this.bobTimer = Math.random() * Math.PI * 2;
  }
}
