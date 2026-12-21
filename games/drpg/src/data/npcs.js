/**
 * DRPG — Town NPC Definitions & Shop Catalog
 */
import { WEAPONS } from './weapons.js';
import { ARMOR } from './armor.js';
import { SHIELDS } from './shields.js';
import { AMULETS } from './amulets.js';
import { HELMETS } from './helmets.js';
import { PANTS } from './pants.js';

export const RESET_DUNGEON_COST_GOLD = 10000;
export const INN_HEAL_COST_GOLD = 2;

export const NPC_TYPES = {
  shopkeeper_buy: {
    kind: 'shopkeeper_buy',
    name: 'Pip',
    title: 'Item Shopkeeper',
    role: 'buy',
    sprite: 'npc_buy',
    color: '#38bdf8',
    greeting: 'Welcome! Take a look at my wares.'
  },
  shopkeeper_sell: {
    kind: 'shopkeeper_sell',
    name: 'Garrick',
    title: 'Salvage Trader',
    role: 'sell',
    sprite: 'npc_sell',
    color: '#f59e0b',
    greeting: 'Got spare loot? I will pay good gold for it!'
  },
  villager_chill: {
    kind: 'villager_chill',
    name: 'Barnaby',
    title: 'Innkeeper',
    role: 'chill',
    sprite: 'npc_chill',
    color: '#a78bfa',
    greeting: 'Just taking it easy in the inn. Good luck down in the dungeon!'
  }
};

/**
 * Formats an item's `stats` object into a readable summary string.
 * @param {?Object} stats
 * @return {string}
 */
export function formatItemStats(stats) {
  if (!stats) {
    return '';
  }
  const parts = [];
  if (stats['damageBonusMin'] !== undefined && stats['damageBonusMax'] !== undefined) {
    parts.push(`+${stats['damageBonusMin']}-${stats['damageBonusMax']} DMG`);
  } else if (stats['damageBonus']) {
    parts.push(`+${stats['damageBonus']} DMG`);
  }
  if (stats['defense']) {
    parts.push(`+${stats['defense']} DEF`);
  }
  if (stats['maxHp']) {
    parts.push(`+${stats['maxHp']} HP`);
  }
  if (stats['maxMp']) {
    parts.push(`+${stats['maxMp']} MP`);
  }
  if (stats['critChance']) {
    parts.push(`+${Math.round(stats['critChance'] * 100)}% Crit`);
  }
  if (stats['hpRegen']) {
    parts.push(`+${stats['hpRegen']} HP/s`);
  }
  if (stats['mpRegen']) {
    parts.push(`+${stats['mpRegen']} MP/s`);
  }
  return parts.join(', ');
}

/**
 * @param {!Object} item
 * @param {number} price
 * @return {!Object}
 */
function makeGearEntry(item, price) {
  return {
    id: item['id'],
    name: item['name'],
    slot: item['slot'],
    price,
    description: formatItemStats(item['stats']),
    item
  };
}

export const SHOP_CATALOG = [
  {
    id: 'potion',
    name: 'Health Potion',
    slot: 'potion',
    price: 15,
    description: 'Restores HP when pressed with Q.',
    item: null
  },
  {
    id: 'mana_potion',
    name: 'Mana Potion',
    slot: 'mana_potion',
    price: 15,
    description: 'Restores MP when pressed with R.',
    item: null
  },
  makeGearEntry(WEAPONS[0], 25),
  makeGearEntry(ARMOR[0], 20),
  makeGearEntry(SHIELDS[0], 25),
  makeGearEntry(AMULETS[0], 25),
  makeGearEntry(HELMETS[0], 20),
  makeGearEntry(PANTS[0], 20),
];

// Note: Keys are quoted strings for Closure Compiler minification safety (dynamic bracket lookups).
/** @const {!Object<string, number>} */
const SELL_RARITY_MULTIPLIER = {
  'common': 1,
  'uncommon': 1.25,
  'rare': 1.5,
  'legendary': 2
};

/** @const {!Object<string, number>} */
const SELL_GRADE_MULTIPLIER = {
  'ordinary': 1,
  'fine': 1.2,
  'exquisite': 1.5,
  'masterwork': 2
};

/**
 * Computes the gold sell value for an inventory item.
 * @param {!Object} item
 * @return {number}
 */
export function getSellPrice(item) {
  const s = item && item['stats'] ? item['stats'] : null;
  if (!s) {
    return 10;
  }
  const avgDmgBonus = (s['damageBonusMin'] !== undefined && s['damageBonusMax'] !== undefined)
    ? ((s['damageBonusMin'] || 0) + (s['damageBonusMax'] || 0)) / 2
    : (s['damageBonus'] || 0);
  const score = avgDmgBonus * 5 + (s['defense'] || 0) * 6 +
    Math.floor((s['maxHp'] || 0) / 2) + Math.floor((s['maxMp'] || 0) / 3) +
    Math.round((s['critChance'] || 0) * 100) * 2 +
    (s['hpRegen'] || 0) * 10 + (s['mpRegen'] || 0) * 8;
  const rarityMultiplier = SELL_RARITY_MULTIPLIER[item['rarity'] || 'common'] || 1;
  const gradeMultiplier = SELL_GRADE_MULTIPLIER[item['grade'] || 'ordinary'] || 1;
  return Math.max(8, Math.round(score * rarityMultiplier * gradeMultiplier));
}
