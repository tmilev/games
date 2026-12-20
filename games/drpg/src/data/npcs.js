/**
 * DRPG — Town NPC Definitions & Shop Catalog
 */
import { WEAPONS } from './weapons.js';
import { ARMOR } from './armor.js';
import { RINGS } from './rings.js';
import { AMULETS } from './amulets.js';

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

export const SHOP_CATALOG = [
  {
    id: 'potion',
    name: 'Health Potion',
    slot: 'potion',
    price: 15,
    description: 'Restores HP when pressed with Q.',
    icon: null
  },
  {
    id: 'iron_sword',
    name: WEAPONS[1].name,
    slot: 'weapon',
    price: 45,
    power: WEAPONS[1].power,
    description: `+${WEAPONS[1].power} ATK`,
    icon: WEAPONS[1].icon
  },
  {
    id: 'battle_axe',
    name: WEAPONS[3].name,
    slot: 'weapon',
    price: 90,
    power: WEAPONS[3].power,
    description: `+${WEAPONS[3].power} ATK`,
    icon: WEAPONS[3].icon
  },
  {
    id: 'leather_jerkin',
    name: ARMOR[1].name,
    slot: 'armor',
    price: 40,
    power: ARMOR[1].power,
    description: `+${ARMOR[1].power} DEF`,
    icon: ARMOR[1].icon
  },
  {
    id: 'chainmail',
    name: ARMOR[2].name,
    slot: 'armor',
    price: 85,
    power: ARMOR[2].power,
    description: `+${ARMOR[2].power} DEF`,
    icon: ARMOR[2].icon
  },
  {
    id: 'iron_signet',
    name: RINGS[1].name,
    slot: 'ring',
    price: 55,
    power: RINGS[1].power,
    description: `+${RINGS[1].power} Power`,
    icon: RINGS[1].icon
  },
  {
    id: 'jade_pendant',
    name: AMULETS[1].name,
    slot: 'amulet',
    price: 60,
    power: AMULETS[1].power,
    description: `+${AMULETS[1].power} Power`,
    icon: AMULETS[1].icon
  }
];

/**
 * Computes the gold sell value for an inventory item.
 * @param {!Object} item
 * @return {number}
 */
export function getSellPrice(item) {
  const power = typeof item.power === 'number' ? item.power : 5;
  return Math.max(5, Math.floor(power * 3));
}
