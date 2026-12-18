/**
 * DRPG — FloorState (pure per-floor state)
 */
import { DungeonMap } from './map.js';
import { Enemy } from './entities.js';
import { LootItem } from './loot_item.js';

export class FloorState {
  /**
   * @param {!DungeonMap} map
   * @param {!Array<!Enemy>=} enemies
   * @param {!Array<!Object>=} corpses
   * @param {!Array<!LootItem>=} loot
   */
  constructor(map, enemies = [], corpses = [], loot = []) {
    /** @type {!DungeonMap} */
    this.map = map;
    this.enemies = enemies;
    this.corpses = corpses;
    this.loot = loot;
    this.floatingTexts = [];
    this.novaEffects = [];
  }
}
