/**
 * DRPG — Hero Quotes & Quips
 */

/**
 * @typedef {!Object} HeroQuote
 * @property {string} [text] - Single quote text.
 * @property {string[]} [texts] - Pool of random quote texts.
 * @property {number} [offsetX] - Optional horizontal offset relative to player.x (default 0).
 * @property {number} [offsetY] - Optional vertical offset relative to player.y (default -28).
 * @property {string} color - Floating text CSS color.
 * @property {number} [cooldownMs] - Optional minimum ms between triggers.
 * @property {boolean} [requireMoveToRepeat] - Optional; if true, won't repeat until the hero moves.
 */

/** @type {!Object<string, HeroQuote>} */
export const HERO_QUOTES = {
  SAVE_SPAM: {
    text: 'Spamming Ctrl+s? What are you, some naughty kid or what?',
    offsetX: 0,
    offsetY: -28,
    color: '#f472b6',
    cooldownMs: 500
  },
  WELCOME_TO_TOWN: {
    text: 'Welcome to Town!',
    offsetX: 0,
    offsetY: -48,
    color: '#38bdf8'
  },
  STEEP_STAIRS: {
    offsetX: 0,
    offsetY: -48,
    color: '#facc15',
    texts: [
      'Who built these stairs, a mountain goat?',
      'Why did the dungeon architect hate elevators?',
      'If I trip here, I am skipping three floors.'
    ]
  },
  DUPLICATE_SPELLBOOK: {
    offsetX: 0,
    offsetY: -28,
    color: '#fbbf24',
    texts: [
      'You already memorized that page-turner!',
      'Reading it twice will not make it twice as strong!',
      'Your brain is already full of that spell!'
    ]
  },
  RARE_LOOT_FOUND: {
    offsetX: 0,
    offsetY: -38,
    color: '#facc15',
    texts: [
      'Ooh, shiny!',
      'Now THAT is a treasure!',
      'Score! Look at that find!'
    ]
  },
  INVENTORY_FULL: {
    offsetX: 0,
    offsetY: -24,
    color: '#f87171',
    cooldownMs: 2000,
    requireMoveToRepeat: true,
    texts: [
      'Inventory full! My backpack is about to explode!',
      'Not enough pockets! Do I look like a pack mule?',
      'Bag is full! Leave some loot for the goblins!'
    ]
  }
};
