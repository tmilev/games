/**
 * DRPG — FloorState (pure per-floor state)
 */
export class FloorState {
  /**
   * @param {import('./map.js').DungeonMap} map
   * @param {import('./entities.js').Enemy[]} [enemies]
   * @param {Object[]} [corpses]
   * @param {import('./loot_item.js').LootItem[]} [loot]
   */
  constructor(map, enemies = [], corpses = [], loot = []) {
    /** @type {import('./map.js').DungeonMap} */
    this.map = map;
    this.enemies = enemies;
    this.corpses = corpses;
    this.loot = loot;
    this.floatingTexts = [];
    this.novaEffects = [];
  }
}
