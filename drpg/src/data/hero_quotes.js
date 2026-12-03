/**
 * DRPG — Hero Quotes & Quips
 */

/**
 * @typedef {Object} HeroQuote
 * @property {string} [text] - Single quote text.
 * @property {string[]} [texts] - Pool of random quote texts.
 * @property {number} offsetX - Horizontal offset relative to player.x.
 * @property {number} offsetY - Vertical offset relative to player.y.
 * @property {string} color - Floating text CSS color.
 */

/** @type {Object<string, HeroQuote>} */
export const HERO_QUOTES = {
  SAVE_SPAM: {
    text: 'Spamming Ctrl+s? What are you, some naughty kid or what?',
    offsetX: 0,
    offsetY: -28,
    color: '#f472b6'
  },
  WELCOME_TO_TOWN: {
    text: 'Welcome to Town!',
    offsetX: 0,
    offsetY: -26,
    color: '#38bdf8'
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
    texts: [
      'Inventory full! My backpack is about to explode!',
      'Not enough pockets! Do I look like a pack mule?',
      'Bag is full! Leave some loot for the goblins!'
    ]
  }
};
