/**
 * DRPG — Items & Looting Logic
 * World loot items (gold, potions, spellbooks, equipment) and pure loot
 * generation/collection functions separated from game loop state.
 */

import { LOOT_TABLES, SPELLBOOK_NAMES } from './data/loot_tables.js';

export class LootItem {
  constructor(x, y, kind, amount) {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.amount = amount;
    this.bobTimer = Math.random() * Math.PI * 2;
  }
}

/**
 * Rolls loot drops for a defeated enemy using LOOT_TABLES.
 * @param {{ x: number, y: number, kind?: string }} enemy
 * @param {!import('./pseudo_random_generator.js').PseudoRandomGenerator} pseudoRandomGenerator
 * @returns {LootItem[]}
 */
export function rollEnemyLoot(enemy, pseudoRandomGenerator) {
  if (!pseudoRandomGenerator) {
    throw new Error('pseudoRandomGenerator is required');
  }
  const table = LOOT_TABLES[enemy.kind] || LOOT_TABLES.default;
  const drops = [];

  if (pseudoRandomGenerator.chance(table.potionChance)) {
    drops.push(new LootItem(enemy.x, enemy.y, 'potion', 1));
  } else {
    const goldAmount = pseudoRandomGenerator.int(table.goldMin, table.goldMin + table.goldRange - 1);
    drops.push(new LootItem(enemy.x, enemy.y, 'gold', goldAmount));
  }

  if (pseudoRandomGenerator.chance(table.spellbookChance) && table.spellbooks.length > 0) {
    const bookKind = pseudoRandomGenerator.pick(table.spellbooks);
    drops.push(new LootItem(enemy.x + 10, enemy.y + 6, bookKind, 1));
  }

  return drops;
}

/**
 * Applies a collected LootItem to the player and returns floating text info.
 * @param {import('./entities.js').Player} player
 * @param {LootItem} item
 * @returns {{ text: string, color: string }}
 */
export function collectLootItem(player, item) {
  if (item.kind === 'potion') {
    player.potions += item.amount;
    return { text: `+${item.amount} Potion`, color: '#f87171' };
  }

  if (item.kind.startsWith('spellbook_')) {
    const spell = item.kind.replace('spellbook_', '');
    const name = SPELLBOOK_NAMES[spell] || spell;
    player.inventory.push({ kind: item.kind, spell: spell, name: name });
    return { text: `+${name}`, color: '#38bdf8' };
  }

  const equipment = item.equipment || item.equipmentItem;
  if (item.kind === 'equipment' && equipment) {
    player.inventory.push(equipment);
    return { text: `+${equipment.name}`, color: '#a78bfa' };
  }

  player.gold += item.amount;
  return { text: `+${item.amount} Gold`, color: '#fbbf24' };
}
