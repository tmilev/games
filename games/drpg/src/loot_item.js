/**
 * DRPG — Items & Looting Logic
 * World loot items (gold, potions, spellbooks, equipment) and pure loot
 * generation/collection functions separated from game loop state.
 */

import { LOOT_TABLES, LootTable, SPELLBOOK_NAMES, RARITY_TIER_WEIGHTS } from './data/loot_tables.js';
import { WEAPONS } from './data/weapons.js';
import { ARMOR } from './data/armor.js';
import { RINGS } from './data/rings.js';
import { AMULETS } from './data/amulets.js';
import { Weapon } from './weapon.js';
import { Armor, Ring, Amulet, isInFloorRange } from './equipment.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { Player } from './entities.js';
import { ENEMY_TYPES } from './data/enemies.js';

export class LootItem {
  constructor(x, y, kind, amount) {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.amount = amount;
    this.bobTimer = Math.random() * Math.PI * 2;
    this.equipment = null;
    this.equipmentItem = null;
  }

  /**
   * @return {!Object}
   */
  serialize() {
    return {
      x: this.x,
      y: this.y,
      kind: this.kind,
      amount: this.amount,
      equipment: this.equipment || null
    };
  }

  /**
   * @param {*} data
   * @return {!LootItem}
   */
  static deserialize(data) {
    const item = new LootItem(data['x'], data['y'], data['kind'], data['amount']);
    if (data['equipment']) {
      item.equipment = data['equipment'];
    }
    return item;
  }
}

/**
 * Rolls a rarity tier ('common', 'uncommon', 'rare', 'legendary') from tier weights.
 * @param {!Object<string, number>} tierWeights
 * @param {!PseudoRandomGenerator} pseudoRandomGenerator
 * @return {string}
 */
export function rollRarityTier(tierWeights, pseudoRandomGenerator) {
  const tiers = Object.keys(tierWeights);
  let totalWeight = 0;
  for (let i = 0; i < tiers.length; i++) {
    totalWeight += tierWeights[tiers[i]];
  }
  const roll = pseudoRandomGenerator.int(1, totalWeight);
  let cumulative = 0;
  for (let i = 0; i < tiers.length; i++) {
    cumulative += tierWeights[tiers[i]];
    if (roll <= cumulative) {
      return tiers[i];
    }
  }
  return tiers[tiers.length - 1];
}

/**
 * Computes the per-drop gold bonus for dungeon depth:
 * +1/floor for floors 1-3, +2/floor for 4-6, +3/floor for 7-9, +4/floor for 10+.
 * @param {number} floor
 * @return {number}
 */
export function getFloorGoldBonus(floor) {
  if (floor <= 0) {
    return 0;
  }
  if (floor <= 3) {
    return floor;
  }
  if (floor <= 6) {
    return 3 + (floor - 3) * 2;
  }
  if (floor <= 9) {
    return 9 + (floor - 6) * 3;
  }
  return 18 + (floor - 9) * 4;
}

/**
 * Rolls a basic drop (potion or gold) for an enemy.
 * @param {{ x: number, y: number, kind: (string |undefined)}} enemy
 * @param {!LootTable} table
 * @param {!PseudoRandomGenerator} pseudoRandomGenerator
 * @param {number=} floor
 * @return {!LootItem}
 */
export function rollBasicDrop(enemy, table, pseudoRandomGenerator, floor = 0) {
  if (pseudoRandomGenerator.chance(table.potionChance)) {
    const kind = pseudoRandomGenerator.chance(0.45) ? 'mana_potion' : 'potion';
    return new LootItem(enemy.x, enemy.y, kind, 1);
  }
  const goldAmount =
    pseudoRandomGenerator.int(table.goldMin, table.goldMin + table.goldRange - 1) +
    getFloorGoldBonus(floor);
  return new LootItem(enemy.x, enemy.y, 'gold', goldAmount);
}

/**
 * Rolls an equipment drop for an enemy based on floor gating and rarity tier weights.
 * @param {{ x: number, y: number, kind: (string |undefined)}} enemy
 * @param {!PseudoRandomGenerator} pseudoRandomGenerator
 * @param {number} floor
 * @return {!LootItem | null}
 */
export function rollEquipmentDrop(enemy, pseudoRandomGenerator, floor) {
  const allEquipment = [
    ...WEAPONS.map((config) => ({ config, Constructor: Weapon })),
    ...ARMOR.map((config) => ({ config, Constructor: Armor })),
    ...RINGS.map((config) => ({ config, Constructor: Ring })),
    ...AMULETS.map((config) => ({ config, Constructor: Amulet }))
  ].filter((entry) => isInFloorRange(entry.config.floorRange, floor));

  if (allEquipment.length === 0) {
    return null;
  }

  const lootKey = (enemy.kind && ENEMY_TYPES[enemy.kind] && ENEMY_TYPES[enemy.kind].isBoss) ? 'boss' : (enemy.kind || '');
  const tierWeights = RARITY_TIER_WEIGHTS[lootKey] || RARITY_TIER_WEIGHTS['default'];
  const tier = rollRarityTier(tierWeights, pseudoRandomGenerator);
  const tierPool = allEquipment.filter((entry) => (entry.config.rarity || 'common') === tier);
  const picked = pseudoRandomGenerator.pick(tierPool.length > 0 ? tierPool : allEquipment);
  if (!picked) {
    return null;
  }

  const equipmentDrop = new LootItem(enemy.x - 10, enemy.y + 6, 'equipment', 1);
  equipmentDrop.equipment = new picked.Constructor(picked.config);
  return equipmentDrop;
}

/**
 * Rolls loot drops for a defeated enemy using LOOT_TABLES.
 * @param {{ x: number, y: number, kind: (string |undefined)}} enemy
 * @param {!PseudoRandomGenerator} pseudoRandomGenerator
 * @param {number} [floor]
 * @return {!Array<!LootItem>}
 */
export function rollEnemyLoot(enemy, pseudoRandomGenerator, floor = 1) {
  if (!pseudoRandomGenerator) {
    throw new Error('pseudoRandomGenerator is required');
  }
  const lootKey = (enemy.kind && ENEMY_TYPES[enemy.kind] && ENEMY_TYPES[enemy.kind].isBoss) ? 'boss' : (enemy.kind || '');
  /** @type {!LootTable} */
  const table = LOOT_TABLES[lootKey] || LOOT_TABLES['default'];
  const drops = [];

  if (pseudoRandomGenerator.chance(table.basicDropChance)) {
    drops.push(rollBasicDrop(enemy, table, pseudoRandomGenerator, floor));
  }

  if (
    pseudoRandomGenerator.chance(
      table.spellbookChance
    ) && table.spellbooks.length > 0
  ) {
    const bookKind = pseudoRandomGenerator.pick(table.spellbooks);
    drops.push(new LootItem(enemy.x + 10, enemy.y + 6, bookKind, 1));
  }

  if (table.itemDropChance && pseudoRandomGenerator.chance(table.itemDropChance)) {
    const equipmentDrop = rollEquipmentDrop(enemy, pseudoRandomGenerator, floor);
    if (equipmentDrop) {
      drops.push(equipmentDrop);
    }
  }

  return drops;
}

/**
 * Applies a collected LootItem to the player and returns floating text info.
 * @param {!Player} player
 * @param {!LootItem} item
 * @return {{ text: string, color: string }}
 */
export function collectLootItem(player, item) {
  if (item.kind === 'potion') {
    player.potions += item.amount;
    return { text: `+${item.amount} Potion`, color: '#f87171' };
  }
  if (item.kind === 'mana_potion') {
    player.manaPotions += item.amount;
    return { text: `+${item.amount} Mana Potion`, color: '#60a5fa' };
  }

  if (item.kind.startsWith('spellbook_')) {
    const spell = item.kind.replace('spellbook_', '');
    const name = SPELLBOOK_NAMES[spell] || spell;
    player.inventoryData.add({ kind: item.kind, spell: spell, name: name });
    return { text: `+${name}`, color: '#38bdf8' };
  }

  const equipment = item.equipment || item.equipmentItem;
  if (item.kind === 'equipment' && equipment) {
    player.inventoryData.add(equipment);
    return { text: `+${equipment.name}`, color: '#a78bfa' };
  }

  player.gold += item.amount;
  return { text: `+${item.amount} Gold`, color: '#fbbf24' };
}
