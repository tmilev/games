/**
 * DRPG — Hero Quotes & Quips
 */

/**
 * @typedef {{
 *   text: (string|undefined),
 *   texts: (!Array<string>|undefined),
 *   offsetX: (number|undefined),
 *   offsetY: (number|undefined),
 *   color: string,
 *   cooldownMs: (number|undefined),
 *   requireMoveToRepeat: (boolean|undefined)
 * }}
 */
let HeroQuoteSpec;

export class HeroQuote {
  /**
   * @param {!HeroQuoteSpec} config
   */
  constructor(config) {
    /** @type {?string} */
    this.text = config.text || null;
    /** @type {?Array<string>} */
    this.texts = config.texts || null;
    /** @type {number} */
    this.offsetX = config.offsetX || 0;
    /** @type {number} */
    this.offsetY = config.offsetY !== undefined ? config.offsetY : -28;
    /** @type {string} */
    this.color = config.color;
    /** @type {number} */
    this.cooldownMs = config.cooldownMs || 0;
    /** @type {boolean} */
    this.requireMoveToRepeat = Boolean(config.requireMoveToRepeat);
  }
}

/** @type {!Object<string, !HeroQuoteSpec>} */
const HERO_QUOTES_JSON = {
  SAVE_SPAM: {
    text: "Spamming Ctrl+s? What are you, some naughty kid or what?",
    offsetX: 0,
    offsetY: -28,
    color: "#f472b6",
    cooldownMs: 500
  },
  GUEST_CANNOT_SAVE: {
    offsetX: 0,
    offsetY: -28,
    color: "#f472b6",
    cooldownMs: 500,
    texts: [
      "Nice try, freeloader! Only the host holds the quill!",
      "Guests don't get to save — go ask the host nicely!",
      "Trying to save someone else's dungeon? Bold move!"
    ]
  },
  WELCOME_TO_TOWN: {
    text: "Welcome to Town!",
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8"
  },
  STEEP_STAIRS: {
    offsetX: 0,
    offsetY: -48,
    color: "#facc15",
    texts: [
      "Who built these stairs, a mountain goat?",
      "Why did the dungeon architect hate elevators?",
      "If I trip here, I am skipping three floors."
    ]
  },
  DUPLICATE_SPELLBOOK: {
    offsetX: 0,
    offsetY: -28,
    color: "#fbbf24",
    texts: [
      "You already memorized that page-turner!",
      "Reading it twice will not make it twice as strong!",
      "Your brain is already full of that spell!"
    ]
  },
  RARE_LOOT_FOUND: {
    offsetX: 0,
    offsetY: -38,
    color: "#facc15",
    texts: [
      "Ooh, shiny!",
      "Now THAT is a treasure!",
      "Score! Look at that find!"
    ]
  },
  INVENTORY_FULL: {
    offsetX: 0,
    offsetY: -24,
    color: "#f87171",
    cooldownMs: 2000,
    requireMoveToRepeat: true,
    texts: [
      "Inventory full! My backpack is about to explode!",
      "Not enough pockets! Do I look like a pack mule?",
      "Bag is full! Leave some loot for the goblins!"
    ]
  },
  RESPAWN_IN_TOWN: {
    offsetX: 0,
    offsetY: -36,
    color: "#f87171",
    texts: [
      "Okay, who moved the floor into my face?",
      "I meant to do a tactical retreat to Town!",
      "Good news: I lived. Bad news: the goblins kept my lunch money."
    ]
  }
};

/** @type {!Object<string, !HeroQuote>} */
export const HERO_QUOTES = {};
for (const key of Object.keys(HERO_QUOTES_JSON)) {
  HERO_QUOTES[key] = new HeroQuote(HERO_QUOTES_JSON[key]);
}
