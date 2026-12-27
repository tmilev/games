/**
 * DRPG — Items & Looting Logic
 * World loot items (gold, potions, spellbooks, equipment) and pure loot
 * generation/collection functions separated from game loop state.
 */

import { LOOT_TABLES, LootTable, SPELLBOOK_NAMES, RARITY_TIER_WEIGHTS, GRADE_WEIGHTS } from './data/loot_tables.js';
import { getUpgradeCost } from './data/npcs.js';
import { WEAPONS } from './data/weapons.js';
import { ARMOR } from './data/armor.js';
import { SHIELDS } from './data/shields.js';
import { AMULETS } from './data/amulets.js';
import { QUEST_ARTIFACTS } from './data/quest_artifacts.js';
import { HELMETS } from './data/helmets.js';
import { PANTS } from './data/pants.js';
import { Weapon } from './weapon.js';
import { Armor, Shield, Amulet, Helmet, Pants, isInFloorRange } from './equipment.js';
import { refreshEquipmentFromCatalog } from './data/item_lookup.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { Player } from './entities.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { HERO_MAX_POTIONS, HERO_MAX_MANA_POTIONS } from './data/hero.js';
import { HERO_QUOTES } from './data/hero_quotes.js';

export class LootItem {
  constructor(x, y, kind, amount) {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.amount = amount;
    // Deterministic phase from world position so deserializing loot per tick never resets bobbing.
    this.bobTimer = Math.abs(Math.sin(x * 12.9898 + y * 78.233)) * Math.PI * 2;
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
      item.equipment = refreshEquipmentFromCatalog(data['equipment']);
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

/** @const {!Object<string, number>} */
const RARITY_AFFIX_COUNT = {
  common: 0,
  uncommon: 1,
  rare: 2,
  legendary: 3
};

/**
 * Scales a rolled affix bonus upward for legendary items.
 * @param {number} value
 * @param {string} rarity
 * @return {number}
 */
function scaleAffixByRarity(value, rarity) {
  return rarity === 'legendary' ? Math.ceil(value * 1.5) : value;
}

/**
 * @type {!Array<{
 *   prefix: string,
 *   apply: function(!Object, number, !PseudoRandomGenerator, string): void
 * }>}
 */
const ITEM_AFFIX_SPECS = [
  {
    prefix: 'Sharp',
    apply: (stats, itemFloor, pseudoRandomGenerator, rarity) => {
      const bonus = scaleAffixByRarity(
        pseudoRandomGenerator.int(1, Math.max(2, Math.ceil(itemFloor / 2))),
        rarity
      );
      if (stats['damageBonusMin'] !== undefined && stats['damageBonusMax'] !== undefined) {
        stats['damageBonusMin'] += bonus;
        stats['damageBonusMax'] += bonus;
      } else {
        stats['damageBonus'] = (stats['damageBonus'] || 0) + bonus;
      }
    }
  },
  {
    prefix: 'Sturdy',
    apply: (stats, itemFloor, pseudoRandomGenerator, rarity) => {
      const bonus = scaleAffixByRarity(
        pseudoRandomGenerator.int(1, Math.max(1, Math.ceil(itemFloor / 4))),
        rarity
      );
      stats['defense'] = (stats['defense'] || 0) + bonus;
    }
  },
  {
    prefix: 'Vital',
    apply: (stats, itemFloor, pseudoRandomGenerator, rarity) => {
      const step = Math.ceil(itemFloor / 2);
      const bonus = scaleAffixByRarity(pseudoRandomGenerator.int(5 * step, 10 * step), rarity);
      stats['maxHp'] = (stats['maxHp'] || 0) + bonus;
    }
  },
  {
    prefix: 'Arcane',
    apply: (stats, itemFloor, pseudoRandomGenerator, rarity) => {
      const step = Math.ceil(itemFloor / 2);
      const bonus = scaleAffixByRarity(pseudoRandomGenerator.int(5 * step, 10 * step), rarity);
      stats['maxMp'] = (stats['maxMp'] || 0) + bonus;
    }
  },
  {
    prefix: 'Keen',
    apply: (stats, itemFloor, pseudoRandomGenerator, rarity) => {
      const bonusPct = scaleAffixByRarity(
        pseudoRandomGenerator.int(1, Math.min(8, 2 + Math.floor(itemFloor / 2))),
        rarity
      );
      stats['critChance'] = Math.round(((stats['critChance'] || 0) + bonusPct / 100) * 100) / 100;
    }
  },
  {
    prefix: 'Mending',
    apply: (stats, itemFloor, pseudoRandomGenerator, rarity) => {
      const bonus = scaleAffixByRarity(pseudoRandomGenerator.int(1, itemFloor >= 8 ? 2 : 1), rarity);
      stats['hpRegen'] = (stats['hpRegen'] || 0) + bonus;
    }
  },
  {
    prefix: 'Flowing',
    apply: (stats, itemFloor, pseudoRandomGenerator, rarity) => {
      const bonus = scaleAffixByRarity(pseudoRandomGenerator.int(1, itemFloor >= 8 ? 2 : 1), rarity);
      stats['mpRegen'] = (stats['mpRegen'] || 0) + bonus;
    }
  }
];

/** @const {!Array<string>} */
const AFFIX_SUPERLATIVES = ['', 'Extra ', 'Ultra ', 'Supreme '];

/**
 * Formats an affix prefix with a superlative based on how many times it rolled (1..4+).
 * @param {string} prefix
 * @param {number} hitCount
 * @return {string}
 */
export function formatAffixSuperlative(prefix, hitCount) {
  if (!prefix || hitCount <= 0) {
    return '';
  }
  const idx = Math.min(hitCount, AFFIX_SUPERLATIVES.length) - 1;
  return `${AFFIX_SUPERLATIVES[idx]}${prefix}`;
}

/** @const {!Array<string>} */
const RARITY_LADDER = ['common', 'uncommon', 'rare', 'legendary'];

/**
 * Computes the stat deltas between `beforeStats` and `afterStats`.
 * @param {!Object} beforeStats
 * @param {!Object} afterStats
 * @return {!Object<string, number>}
 */
function computeStatDeltas(beforeStats, afterStats) {
  const deltas = {};
  for (const key of Object.keys(afterStats)) {
    const afterVal = Number(afterStats[key] || 0);
    const beforeVal = Number(beforeStats[key] || 0);
    const diff = key === 'critChance'
      ? Math.round((afterVal - beforeVal) * 100) / 100
      : (afterVal - beforeVal);
    if (diff !== 0) {
      deltas[key] = diff;
    }
  }
  return deltas;
}

/**
 * Sets `equipment.rarity` to `tier`, rolls bonus affixes scaled by `equipment.floorRange[0]`,
 * and records each rolled affix in `equipment.upgradeHistory` so any affix can be undone.
 * @param {!Object} equipment
 * @param {string} tier
 * @param {!PseudoRandomGenerator} pseudoRandomGenerator
 * @param {!Object<string, number>=} initialAffixCounts
 * @return {!Object}
 */
export function applyRarityAffixes(equipment, tier, pseudoRandomGenerator, initialAffixCounts = {}) {
  equipment['rarity'] = tier;
  const count = RARITY_AFFIX_COUNT[tier] || 0;
  if (count <= 0) {
    return equipment;
  }
  const itemFloor = (equipment['floorRange'] && equipment['floorRange'][0]) ? equipment['floorRange'][0] : 1;
  const affixCounts = Object.assign({}, initialAffixCounts);
  const baseName = equipment['name'] || '';
  if (!Array.isArray(equipment['upgradeHistory'])) {
    equipment['upgradeHistory'] = [];
  }
  let bestPrefix = '';
  let bestCount = 0;
  let currentName = baseName;
  for (let i = 0; i < count; i++) {
    const spec = pseudoRandomGenerator.pick(ITEM_AFFIX_SPECS);
    if (!spec) {
      continue;
    }
    const prevRarity = RARITY_LADDER[i] || 'common';
    const beforeStats = Object.assign({}, equipment['stats']);
    const nextCount = (affixCounts[spec.prefix] || 0) + 1;
    affixCounts[spec.prefix] = nextCount;
    if (nextCount > bestCount) {
      bestCount = nextCount;
      bestPrefix = spec.prefix;
    }
    spec.apply(equipment['stats'], itemFloor, pseudoRandomGenerator, tier);
    const deltas = computeStatDeltas(beforeStats, equipment['stats']);
    const stepCost = getUpgradeCost({
      'slot': equipment['slot'] || 'weapon',
      'grade': equipment['grade'],
      'floorRange': equipment['floorRange'],
      'rarity': prevRarity
    });
    equipment['upgradeHistory'].push({
      'prefix': spec.prefix,
      'previousRarity': prevRarity,
      'previousName': currentName,
      'cost': stepCost,
      'deltas': deltas
    });
    if (bestPrefix && baseName) {
      currentName = `${formatAffixSuperlative(bestPrefix, bestCount)} ${baseName}`;
    }
  }
  if (bestPrefix && baseName) {
    equipment['name'] = currentName;
  }
  return equipment;
}

/** @const {!Object<string, string>} */
export const NEXT_RARITY = {
  'common': 'uncommon',
  'uncommon': 'rare',
  'rare': 'legendary'
};

/**
 * Upgrades `equipment` by one rarity tier, rolls 1 additional affix from `ITEM_AFFIX_SPECS`,
 * and appends the ordered upgrade entry (including stat deltas and `cost`) to `equipment.upgradeHistory`.
 * @param {?Object} equipment
 * @param {!PseudoRandomGenerator} pseudoRandomGenerator
 * @param {number=} cost
 * @return {boolean}
 */
export function upgradeEquipmentRarity(equipment, pseudoRandomGenerator, cost = 0) {
  if (!equipment || !equipment['slot']) {
    return false;
  }
  const currentRarity = equipment['rarity'] || 'common';
  const nextRarity = NEXT_RARITY[currentRarity];
  if (!nextRarity) {
    return false;
  }
  const previousName = equipment['name'] || '';
  equipment['rarity'] = nextRarity;
  if (!equipment['stats']) {
    equipment['stats'] = {};
  }
  const beforeStats = Object.assign({}, equipment['stats']);
  const itemFloor = (equipment['floorRange'] && equipment['floorRange'][0]) ? equipment['floorRange'][0] : 1;
  const spec = pseudoRandomGenerator.pick(ITEM_AFFIX_SPECS);
  if (spec) {
    spec.apply(equipment['stats'], itemFloor, pseudoRandomGenerator, nextRarity);
    if (currentRarity === 'common' && equipment['name']) {
      equipment['name'] = `${spec.prefix} ${equipment['name']}`;
    }
  }
  const deltas = computeStatDeltas(beforeStats, equipment['stats']);
  if (!Array.isArray(equipment['upgradeHistory'])) {
    equipment['upgradeHistory'] = [];
  }
  equipment['upgradeHistory'].push({
    'prefix': spec ? spec.prefix : '',
    'previousRarity': currentRarity,
    'previousName': previousName,
    'cost': cost,
    'deltas': deltas
  });
  return true;
}

/**
 * Reverts the most recent upgrade recorded in `equipment.upgradeHistory`.
 * @param {?Object} equipment
 * @return {boolean}
 */
export function undoEquipmentUpgrade(equipment) {
  if (!equipment || !Array.isArray(equipment['upgradeHistory']) || equipment['upgradeHistory'].length === 0) {
    return false;
  }
  const last = equipment['upgradeHistory'].pop();
  equipment['rarity'] = last['previousRarity'] || 'common';
  if (last['previousName']) {
    equipment['name'] = last['previousName'];
  }
  const stats = equipment['stats'] || {};
  const deltas = last['deltas'] || {};
  for (const key of Object.keys(deltas)) {
    const updated = Number(stats[key] || 0) - Number(deltas[key] || 0);
    stats[key] = key === 'critChance' ? Math.round(updated * 100) / 100 : updated;
  }
  if (equipment['upgradeHistory'].length === 0) {
    delete equipment['upgradeHistory'];
  }
  return true;
}

/**
 * Returns the loot table lookup key for an enemy ('boss' for bosses, else enemy.kind).
 * @param {{ kind: (string|undefined) }} enemy
 * @return {string}
 */
function getEnemyLootTableKey(enemy) {
  if (enemy.kind && ENEMY_TYPES[enemy.kind] && ENEMY_TYPES[enemy.kind].isBoss) {
    return 'boss';
  }
  return enemy.kind || '';
}

/**
 * Filters floor-eligible equipment to the rolled `grade` and throws if empty.
 * @param {!Array<{ config: !Object, Constructor: !Function }>} allEquipment
 * @param {number} floor
 * @param {string} grade
 * @return {!Array<{ config: !Object, Constructor: !Function }>}
 */
function getGradeEquipmentPool(allEquipment, floor, grade) {
  const gradePool = allEquipment.filter(
    (entry) => (entry.config['grade'] || 'ordinary') === grade
  );
  if (gradePool.length === 0) {
    throw new Error(`No equipment found for floor ${floor} and grade ${grade}`);
  }
  return gradePool;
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
    ...SHIELDS.map((config) => ({ config, Constructor: Shield })),
    ...AMULETS.map((config) => ({ config, Constructor: Amulet })),
    ...HELMETS.map((config) => ({ config, Constructor: Helmet })),
    ...PANTS.map((config) => ({ config, Constructor: Pants }))
  ].filter((entry) => isInFloorRange(entry.config.floorRange, floor));

  if (allEquipment.length === 0) {
    return null;
  }

  const lootTableKey = getEnemyLootTableKey(enemy);
  const gradeWeights = GRADE_WEIGHTS[lootTableKey] || GRADE_WEIGHTS['default'];
  const grade = rollRarityTier(gradeWeights, pseudoRandomGenerator);
  const gradePool = getGradeEquipmentPool(allEquipment, floor, grade);

  const tierWeights = RARITY_TIER_WEIGHTS[lootTableKey] || RARITY_TIER_WEIGHTS['default'];
  const tier = rollRarityTier(tierWeights, pseudoRandomGenerator);
  const picked = pseudoRandomGenerator.pick(gradePool);
  if (!picked) {
    return null;
  }

  const equipment = new picked.Constructor(picked.config);
  const initialAffixCounts = {};
  if (equipment.grade === 'masterwork') {
    const itemFloor = (equipment.floorRange && equipment.floorRange[0]) ? equipment.floorRange[0] : 1;
    const bonusSpec = pseudoRandomGenerator.pick(ITEM_AFFIX_SPECS);
    if (bonusSpec) {
      bonusSpec.apply(equipment.stats, itemFloor, pseudoRandomGenerator, 'common');
      initialAffixCounts[bonusSpec.prefix] = 1;
    }
  }
  applyRarityAffixes(equipment, tier, pseudoRandomGenerator, initialAffixCounts);
  const equipmentDrop = new LootItem(enemy.x - 10, enemy.y + 6, 'equipment', 1);
  equipmentDrop.equipment = equipment;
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
  const lootTableKey = getEnemyLootTableKey(enemy);
  /** @type {!LootTable} */
  const table = LOOT_TABLES[lootTableKey] || LOOT_TABLES['default'];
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
 * Applies a collected LootItem to the player and returns floating text info and whether it was collected.
 * @param {!Player} player
 * @param {!LootItem} item
 * @return {{ text: string, color: string, collected: boolean }}
 */
export function collectLootItem(player, item) {
  if (item.kind === 'potion') {
    if (player.potions >= HERO_MAX_POTIONS) {
      const fullQuote = HERO_QUOTES['INVENTORY_FULL'];
      return { text: fullQuote.format({ item: 'health potion' }), color: fullQuote.color, collected: false };
    }
    const added = Math.min(item.amount, HERO_MAX_POTIONS - player.potions);
    player.potions += added;
    return { text: `+${added} Potion`, color: '#f87171', collected: true };
  }
  if (item.kind === 'mana_potion') {
    if (player.manaPotions >= HERO_MAX_MANA_POTIONS) {
      const fullQuote = HERO_QUOTES['INVENTORY_FULL'];
      return { text: fullQuote.format({ item: 'mana potion' }), color: fullQuote.color, collected: false };
    }
    const added = Math.min(item.amount, HERO_MAX_MANA_POTIONS - player.manaPotions);
    player.manaPotions += added;
    return { text: `+${added} Mana Potion`, color: '#60a5fa', collected: true };
  }

  const artifactSpec = QUEST_ARTIFACTS[item.kind];
  if (artifactSpec) {
    if (player.inventoryData.isFull()) {
      const fullQuote = HERO_QUOTES['INVENTORY_FULL'];
      return { text: fullQuote.format({ item: artifactSpec.name }), color: fullQuote.color, collected: false };
    }
    player.inventoryData.add({ ...artifactSpec });
    return { text: `+${artifactSpec.name}`, color: '#c084fc', collected: true };
  }

  if (item.kind.startsWith('spellbook_')) {
    const spell = item.kind.replace('spellbook_', '');
    const name = SPELLBOOK_NAMES[spell] || spell;
    if (player.inventoryData.isFull()) {
      const fullQuote = HERO_QUOTES['INVENTORY_FULL'];
      return { text: fullQuote.format({ item: name }), color: fullQuote.color, collected: false };
    }
    player.inventoryData.add({ kind: item.kind, spell: spell, name: name });
    return { text: `+${name}`, color: '#38bdf8', collected: true };
  }

  const equipment = item.equipment || item.equipmentItem;
  if (item.kind === 'equipment' && equipment) {
    if (player.inventoryData.isFull()) {
      const fullQuote = HERO_QUOTES['INVENTORY_FULL'];
      return { text: fullQuote.format({ item: equipment.name }), color: fullQuote.color, collected: false };
    }
    player.inventoryData.add(equipment);
    return { text: `+${equipment.name}`, color: '#a78bfa', collected: true };
  }

  player.gold += item.amount;
  return { text: `+${item.amount} Gold`, color: '#fbbf24', collected: true };
}

/**
 * Rolls guaranteed boss-grade equipment at a vault loot marker `(x, y)`.
 * @param {number} x
 * @param {number} y
 * @param {!PseudoRandomGenerator} pseudoRandomGenerator
 * @param {number} floor
 * @return {!Array<!LootItem>}
 */
export function rollVaultLoot(x, y, pseudoRandomGenerator, floor) {
  const drops = [];
  const equipmentDrop = rollEquipmentDrop({ x, y, kind: 'boss' }, pseudoRandomGenerator, floor);
  if (equipmentDrop) {
    equipmentDrop.x = x;
    equipmentDrop.y = y;
    drops.push(equipmentDrop);
  }
  return drops;
}
