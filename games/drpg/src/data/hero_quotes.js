/**
 * DRPG — Hero Quotes & Quips
 */

export class HeroQuote {
  /**
   * @param {*} config
   */
  constructor(config) {
    /** @type {?string} */
    this.text = config['text'] || null;
    /** @type {?Array<string>} */
    this.texts = config['texts'] || null;
    /** @type {number} */
    this.offsetX = config['offsetX'] || 0;
    /** @type {number} */
    this.offsetY = config['offsetY'] !== undefined ? config['offsetY'] : -28;
    /** @type {string} */
    this.color = config['color'];
    /** @type {number} */
    this.cooldownMs = config['cooldownMs'] || 0;
    /** @type {boolean} */
    this.requireMoveToRepeat = Boolean(config['requireMoveToRepeat']);
  }
}

/** @type {!Object<string, !HeroQuote>} */
export const HERO_QUOTES = {
  SAVE_SPAM: new HeroQuote({
    text: 'Spamming Ctrl+s? What are you, some naughty kid or what?',
    offsetX: 0,
    offsetY: -28,
    color: '#f472b6',
    cooldownMs: 500
  }),
  WELCOME_TO_TOWN: new HeroQuote({
    text: 'Welcome to Town!',
    offsetX: 0,
    offsetY: -48,
    color: '#38bdf8'
  }),
  STEEP_STAIRS: new HeroQuote({
    offsetX: 0,
    offsetY: -48,
    color: '#facc15',
    texts: [
      'Who built these stairs, a mountain goat?',
      'Why did the dungeon architect hate elevators?',
      'If I trip here, I am skipping three floors.'
    ]
  }),
  DUPLICATE_SPELLBOOK: new HeroQuote({
    offsetX: 0,
    offsetY: -28,
    color: '#fbbf24',
    texts: [
      'You already memorized that page-turner!',
      'Reading it twice will not make it twice as strong!',
      'Your brain is already full of that spell!'
    ]
  }),
  RARE_LOOT_FOUND: new HeroQuote({
    offsetX: 0,
    offsetY: -38,
    color: '#facc15',
    texts: [
      'Ooh, shiny!',
      'Now THAT is a treasure!',
      'Score! Look at that find!'
    ]
  }),
  INVENTORY_FULL: new HeroQuote({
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
  })
};
