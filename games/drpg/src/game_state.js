/**
 * DRPG — Pure Game State (decoupled from rendering and DOM)
 */
import { PseudoRandomGenerator } from './pseudo_random_generator.js';

export class GameState {
  constructor() {
    /** @type {number} */
    this.floor = 0;
    /** @type {boolean} */
    this.isGameOver = false;
    /** @type {import('./map.js').DungeonMap | null} */
    this.map = null;
    /** @type {Map<string, import('./entities.js').Player>} */
    this.players = new Map();
    /** @type {Array<import('./entities.js').Enemy>} */
    this.enemies = [];
    /** @type {Array<{ x: number, y: number, kind: string, facingAngle: number }>} */
    this.corpses = [];
    /** @type {Array<import('./loot_item.js').LootItem>} */
    this.loot = [];
    /** @type {Array<Object>} */
    this.projectiles = [];
    /** @type {PseudoRandomGenerator} */
    this.lootRng = new PseudoRandomGenerator();
    /** @type {Map<number, { map: import('./map.js').DungeonMap, enemies: Array<import('./entities.js').Enemy>, corpses: Array<{ x: number, y: number, kind: string, facingAngle: number }>, loot: Array<import('./loot_item.js').LootItem> }>} */
    this.floorStates = new Map();
  }

  clearTransient() {
    this.projectiles = [];
  }
}
