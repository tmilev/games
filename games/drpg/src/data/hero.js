/**
 * DRPG — Main Hero Configuration (pure data)
 * Starting stats, progression constants, and melee reach for the player hero.
 */

/** @const {number} */
export const HERO_RADIUS = 16;

/** @const {number} */
export const HERO_BASE_MAX_HP = 100;

/** @const {number} */
export const HERO_BASE_MAX_MP = 60;

/** @const {number} */
export const HERO_BASE_DAMAGE = 1;

/** @const {number} */
export const HERO_SPEED = 210;

/** @const {number} */
export const HERO_MAX_LEVEL = 50;

/**
 * XP required to advance from each level to the next (1-indexed; level 50 is max).
 * @const {!Array<number>}
 */
export const HERO_XP_LEVELS = [
  0,       // level 0 (unused)
  50,      // level 1 -> 2
  62,      // level 2 -> 3
  77,      // level 3 -> 4
  96,      // level 4 -> 5
  120,     // level 5 -> 6
  150,     // level 6 -> 7
  187,     // level 7 -> 8
  233,     // level 8 -> 9
  291,     // level 9 -> 10
  363,     // level 10 -> 11
  453,     // level 11 -> 12
  566,     // level 12 -> 13
  707,     // level 13 -> 14
  883,     // level 14 -> 15
  1103,    // level 15 -> 16
  1378,    // level 16 -> 17
  1722,    // level 17 -> 18
  2152,    // level 18 -> 19
  2690,    // level 19 -> 20
  3362,    // level 20 -> 21
  4202,    // level 21 -> 22
  5252,    // level 22 -> 23
  6565,    // level 23 -> 24
  8206,    // level 24 -> 25
  10257,   // level 25 -> 26
  12821,   // level 26 -> 27
  16026,   // level 27 -> 28
  20032,   // level 28 -> 29
  25040,   // level 29 -> 30
  31300,   // level 30 -> 31
  39125,   // level 31 -> 32
  48906,   // level 32 -> 33
  61132,   // level 33 -> 34
  76415,   // level 34 -> 35
  95518,   // level 35 -> 36
  119397,  // level 36 -> 37
  149246,  // level 37 -> 38
  186557,  // level 38 -> 39
  233196,  // level 39 -> 40
  291495,  // level 40 -> 41
  364368,  // level 41 -> 42
  455460,  // level 42 -> 43
  569325,  // level 43 -> 44
  711656,  // level 44 -> 45
  889570,  // level 45 -> 46
  1111962, // level 46 -> 47
  1389952, // level 47 -> 48
  1737440, // level 48 -> 49
  2171800, // level 49 -> 50
  0        // level 50 (MAX)
];

/** @const {number} */
export const HERO_HP_PER_LEVEL = 10;

/** @const {number} */
export const HERO_MP_PER_LEVEL = 5;

/** @const {number} */
export const HERO_STARTING_POTIONS = 2;

/** @const {number} */
export const HERO_STARTING_MANA_POTIONS = 2;

/** @const {number} */
export const HERO_MAX_POTIONS = 30;

/** @const {number} */
export const HERO_MAX_MANA_POTIONS = 30;

/** @const {number} */
export const SWORD_REACH = 52;

/** @const {number} */
export const POINT_BLANK_REACH = 32;
