/**
 * DRPG — Town NPC Definitions & Shop Catalog
 */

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
    greeting: 'Welcome! Take a look at my wares.',
    dialogue: {
      start: 'root',
      nodes: {
        'root': {
          text: 'Welcome! Fresh potions brewed this morning. What brings you by?',
          choices: [
            { label: 'Any survival tips?', next: 'tips' },
            { label: 'Where do you get these potions?', next: 'alchemy' },
            { label: 'Seen anyone interesting?', next: 'rumors' }
          ]
        },
        'tips': {
          text: 'Bind Q for Health and R for Mana! If a ranged monster ducks around a corner, try Dig or Frost Nova.',
          choices: [
            { label: 'Good to know! What about potions?', next: 'alchemy' },
            { label: 'Back', next: 'root' }
          ]
        },
        'alchemy': {
          text: 'Moonpetal moss for mana, crimson berries for health—Barnaby tries to sneak them into his stew!',
          choices: [
            { label: 'Wait, Barnaby eats potions?', next: 'stew' },
            { label: 'Back', next: 'root' }
          ]
        },
        'stew': {
          text: 'He swears it cures dungeon fatigue. Honestly, it glows a little, so I stick to bread.',
          choices: [
            { label: 'Haha, back', next: 'root' }
          ]
        },
        'rumors': {
          text: 'Word is the deeper bosses hit like runaway carts. Upgrade your shield and helm before Floor 7!',
          choices: [
            { label: 'Thanks, Pip.', next: 'root' }
          ]
        }
      }
    }
  },
  shopkeeper_sell: {
    kind: 'shopkeeper_sell',
    name: 'Garrick',
    title: 'Salvage Trader',
    role: 'sell',
    sprite: 'npc_sell',
    color: '#f59e0b',
    greeting: 'Got spare loot? I will pay good gold for it!',
    dialogue: {
      start: 'root',
      nodes: {
        'root': {
          text: 'Got spare loot? I pay fair gold for anything you haul back from the dark.',
          choices: [
            { label: 'How do you price gear?', next: 'pricing' },
            { label: 'What is the rarest thing you bought?', next: 'relic' },
            { label: 'Any advice on weapons?', next: 'weapons' }
          ]
        },
        'pricing': {
          text: 'Stats first, then rarity and grade! A Masterwork or Legendary piece fetches way more than ordinary iron.',
          choices: [
            { label: 'Should I keep Exquisite items?', next: 'keep' },
            { label: 'Back', next: 'root' }
          ]
        },
        'keep': {
          text: 'Always compare stats before selling—sometimes a fine piece with HP regen beats raw defense.',
          choices: [
            { label: 'Fair enough.', next: 'root' }
          ]
        },
        'relic': {
          text: 'An Eternity Aegis with a crack down the middle. Still hummed in the dark—gave me chills for a week.',
          choices: [
            { label: 'Whoa.', next: 'root' }
          ]
        },
        'weapons': {
          text: 'Axes cleave up to 5 monsters at once when you get swarmed. Swords are steadier for dueling.',
          choices: [
            { label: 'I will keep that in mind.', next: 'root' }
          ]
        }
      }
    }
  },
  villager_chill: {
    kind: 'villager_chill',
    name: 'Barnaby',
    title: 'Innkeeper',
    role: 'chill',
    sprite: 'npc_chill',
    color: '#a78bfa',
    greeting: 'Just taking it easy in the inn. Good luck down in the dungeon!',
    dialogue: {
      start: 'root',
      nodes: {
        'root': {
          text: 'Pull up a chair! The hearth is warm, and there is always room for another hero.',
          choices: [
            { label: 'What is in the dungeon?', next: 'dungeon' },
            { label: 'Pip mentioned your stew...', next: 'stew' },
            { label: 'Why does resetting cost 10,000g?', next: 'reset_lore' }
          ]
        },
        'dungeon': {
          text: 'Thirteen floors of trouble, each guarded by a tougher warlord. Keep your torches lit and watch for ambushes!',
          choices: [
            { label: 'Who is at the bottom?', next: 'abyss' },
            { label: 'Back', next: 'root' }
          ]
        },
        'abyss': {
          text: 'The Abyssal Overlord. Only the bravest adventurers ever make it to Floor 13 and live to brag at my bar.',
          choices: [
            { label: 'I will be back with a story.', next: 'root' }
          ]
        },
        'stew': {
          text: 'A pinch of moonpetal, a splash of red potion, and potatoes! Keeps your HP full for 2 gold a bowl.',
          choices: [
            { label: 'Sounds... magical.', next: 'root' }
          ]
        },
        'reset_lore': {
          text: 'Sealing and re-carving thirteen dungeon floors takes a whole guild of mages—and they do not work cheap!',
          choices: [
            { label: 'Makes sense!', next: 'root' }
          ]
        }
      }
    }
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
  }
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
