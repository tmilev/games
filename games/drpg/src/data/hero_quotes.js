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

  /**
   * Picks a quote string and substitutes `{key}` placeholders from `params`.
   * @param {!Object<string, *>=} params
   * @return {string}
   */
  format(params = {}) {
    const template = this.texts
      ? this.texts[Math.floor(Math.random() * this.texts.length)]
      : (this.text || '');
    return template.replace(/\{(\w+)\}/g, (match, key) =>
      Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match
    );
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
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8",
    texts: [
      "What a peaceful town, I bet there are no monsters around.",
      "Ah, fresh air! Now where is the nearest suspiciously deep staircase?",
      "Welcome to Town! Population: four townsfolk and one questionable hero."
    ]
  },
  TUTORIAL_START: {
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8",
    texts: [
      "Hold down the mouse to move. Press Space to attack while moving, and I will give you 100 gold!"
    ]
  },
  TUTORIAL_MASTERED: {
    offsetX: 0,
    offsetY: -48,
    color: "#f59e0b",
    texts: [
      "Bravo! You mastered such a difficult skill... Gold? Who said you are getting gold from me?!"
    ]
  },
  TUTORIAL_EQUIP_SWORD: {
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8",
    texts: [
      "Nice sword! Press I to open your inventory and equip it for a shiny reward!"
    ]
  },
  TUTORIAL_LEARN_SPELL: {
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8",
    texts: [
      "Ooh, a Fireball book! Open your inventory (I) and learn it for a bonus reward!"
    ]
  },
  TUTORIAL_CLOSE_INVENTORY: {
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8",
    texts: [
      "All geared up! Press I to close the inventory window!"
    ]
  },
  TUTORIAL_FIGHT_GOBLIN: {
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8",
    texts: [
      "Right-click to cast Fireball for a grand reward! Then dispatch the goblin and take the stairs up!"
    ]
  },
  TUTORIAL_CAST_SPELL: {
    offsetX: 0,
    offsetY: -48,
    color: "#f59e0b",
    texts: [
      "Boom! Your reward's waiting up those stairs—and don't forget to return that shiny blade when you're done, I need it for the next adventurer. Go get that goblin!"
    ]
  },
  STAIRS_DESCEND: {
    offsetX: 0,
    offsetY: -48,
    color: "#facc15",
    texts: [
      "Who built these stairs, a mountain goat?",
      "Why did the dungeon architect hate elevators?",
      "If I trip here, I am skipping three floors."
    ]
  },
  STAIRS_ASCEND: {
    offsetX: 0,
    offsetY: -48,
    color: "#38bdf8",
    texts: [
      "Up, up, and away from the monsters!",
      "My legs are getting a workout on these steps.",
      "Back toward daylight... hopefully."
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
      "Can't carry this {item}! My backpack is about to explode!",
      "Not enough pockets for this {item}! Do I look like a pack mule?",
      "Bag is full! Leave this {item} for the goblins!"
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
  },
  SHOP_BUY: {
    offsetX: 0,
    offsetY: -28,
    color: "#38bdf8",
    texts: [
      "One {item}! Put it on my tab... oh wait, I paid {price}g.",
      "Take my {price}g! Surely {item} will prevent embarrassing deaths!",
      "Bought {item} for {price}g! Wait, no refunds?"
    ]
  },
  SHOP_SELL: {
    offsetX: 0,
    offsetY: -28,
    color: "#fbbf24",
    texts: [
      "Sold {item} for {gold}g! One hero's junk is a merchant's retirement fund!",
      "{gold}g for {item}? Pleasure doing questionable business!",
      "Pocketed {gold}g for {item}! Don't ask where I looted it!"
    ]
  },
  INN_HEAL: {
    offsetX: 0,
    offsetY: -36,
    color: "#22c55e",
    texts: [
      "Two gold for a full heal? Best deal in the dungeon!",
      "Ah, Barnaby's mystery stew fixed every bone in my body!",
      "Back to full strength! Don't tell the goblins how cheap this was."
    ]
  },
  LEAVE_TOWN: {
    offsetX: 0,
    offsetY: -36,
    color: "#a78bfa",
    texts: [
      "Oh this town is totally different!",
      "Wait... didn't we just leave this exact town?",
      "Fresh dungeon, same Barnaby!"
    ]
  },
  TOWN_PORTAL: {
    offsetX: 0,
    offsetY: -36,
    color: "#c084fc",
    texts: [
      "Opening a portal! Please hold, monsters...",
      "Hold on, portal's still buffering!",
      "Just five seconds to town... nobody look at me!",
      "You are totally not cheesing the game with the portals!"
    ]
  },
  MAX_MANA_TOO_LOW: {
    offsetX: 0,
    offsetY: -36,
    color: "#60a5fa",
    texts: [
      "Can't cast yet! Brains vast as the ocean... head is only a buoy!",
      "My brain literally isn't big enough to hold that much mana!",
      "That spell costs more mana than my entire existence can afford.",
      "I'd need a second head just to store enough mana for that!",
      "Even at 100% mana, I'm still too broke to cast this!"
    ]
  },
  DOOR_BLOCKED_BY_PLAYER: {
    offsetX: 0,
    offsetY: -36,
    color: "#fbbf24",
    texts: [
      "Step aside, me! I'm standing in my own doorway!",
      "Bold strategy: trying to slam a door on my own toes!",
      "Can't close this—my heroic ego is blocking the hinges!",
      "Excuse me, self, could I move a foot so I can shut this?"
    ]
  },
  QUEST_DOOR_SEALED: {
    offsetX: 0,
    offsetY: -36,
    color: "#fbbf24",
    texts: [
      "Locked tight! Looks like more monsters need a polite evicting first.",
      "Sealed by ancient magic... and an overdue monster quota.",
      "Won't budge! Maybe the dungeon bouncer wants fewer mobs breathing.",
      "A golden quest door! Clearly it only opens for overachievers."
    ]
  },
  QUEST_DOOR_USE_BUTTON: {
    offsetX: 0,
    offsetY: -36,
    color: "#fbbf24",
    texts: [
      "Wait... is THIS the one time I actually have to press the Doors button (C)?",
      "Walking face-first into it didn't work. Perhaps I should try the Doors button (C)!",
      "Twelve floors of ignoring that Doors button (C), and it finally wants revenge.",
      "My forehead says no, but the Doors button (C) says maybe!"
    ]
  },
  RELIC_NOT_EQUIPPABLE: {
    offsetX: 0,
    offsetY: -36,
    color: "#c084fc",
    texts: [
      "Where am I supposed to wear a humming rock—behind my ear?",
      "Tried strapping it to my sword. The rock judged me silently.",
      "It's a priceless artifact, not a fashion accessory!",
      "Pretty sure chewing or wearing raw Emini violates basic hero safety."
    ]
  }
};

/** @type {!Object<string, !HeroQuote>} */
export const HERO_QUOTES = {};
for (const key of Object.keys(HERO_QUOTES_JSON)) {
  HERO_QUOTES[key] = new HeroQuote(HERO_QUOTES_JSON[key]);
}
