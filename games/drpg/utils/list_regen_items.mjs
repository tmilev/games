#!/usr/bin/env node
/**
 * DRPG — Regen Item Table Utility
 * Computes and prints Markdown tables of all items with base `hpRegen` and `mpRegen`.
 */

import { WEAPONS } from '../src/data/weapons.js';
import { ARMOR } from '../src/data/armor.js';
import { SHIELDS } from '../src/data/shields.js';
import { AMULETS } from '../src/data/amulets.js';
import { HELMETS } from '../src/data/helmets.js';
import { PANTS } from '../src/data/pants.js';

const ALL_ITEM_LISTS = [WEAPONS, ARMOR, SHIELDS, AMULETS, HELMETS, PANTS];

/**
 * Returns all base equipment items that have `statKey` > 0.
 * @param {string} statKey
 * @return {!Array<!Object>}
 */
function getItemsWithStat(statKey) {
  const result = [];
  for (let i = 0; i < ALL_ITEM_LISTS.length; i++) {
    const list = ALL_ITEM_LISTS[i];
    for (let j = 0; j < list.length; j++) {
      const item = list[j];
      if (item.stats && item.stats[statKey] > 0) {
        result.push(item);
      }
    }
  }
  return result;
}

/**
 * Returns all base equipment items that grant HP regeneration (`hpRegen > 0`).
 * @return {!Array<!Object>}
 */
export function getHpRegenItems() {
  return getItemsWithStat('hpRegen');
}

/**
 * Returns all base equipment items that grant MP regeneration (`mpRegen > 0`).
 * @return {!Array<!Object>}
 */
export function getMpRegenItems() {
  return getItemsWithStat('mpRegen');
}

/**
 * Prints a Markdown table of items with name, type, level range, +HP/s, and +MP/s.
 * @param {string} title
 * @param {!Array<!Object>} items
 */
export function printRegenItemsTable(title, items) {
  console.log(`\n${title} (${items.length} items)`);
  console.log('| Name | Type | Lvl Range | +HP/s | +MP/s |');
  console.log('| --- | --- | --- | --- | --- |');
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const typeLabel = `${item.slot} (${item.grade || 'ordinary'})`;
    const rangeLabel = `[${item.floorRange[0]}, ${item.floorRange[1]}]`;
    const hpRegen = item.stats.hpRegen || 0;
    const mpRegen = item.stats.mpRegen || 0;
    console.log(`| ${item.name} | ${typeLabel} | ${rangeLabel} | +${hpRegen} | +${mpRegen} |`);
  }
}

function main() {
  printRegenItemsTable('Items with HP Regen', getHpRegenItems());
  printRegenItemsTable('Items with MP Regen', getMpRegenItems());
}

main();
