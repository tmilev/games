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
export const HERO_BASE_XP_TO_NEXT = 50;

/*
 * XP Progression Table (HERO_BASE_XP_TO_NEXT = 50, HERO_XP_SCALE_PER_LEVEL = 1.25):
 * Level | XP to Next | Total XP to Reach
 * ------+------------+------------------
 *     1 |         50 |                 0
 *     5 |        120 |               285
 *    10 |        363 |             1,266
 *    15 |      1,103 |             4,238
 *    20 |      3,362 |            13,283
 *    25 |     10,257 |            40,870
 *    30 |     31,300 |           125,046
 *    35 |     95,518 |           381,924
 *    40 |    291,495 |         1,165,838
 *    45 |    889,570 |         3,558,142
 *    50 |        MAX |        10,858,866
 */
/** @const {number} */
export const HERO_XP_SCALE_PER_LEVEL = 1.25;

/** @const {number} */
export const HERO_MAX_LEVEL = 50;

/** @const {number} */
export const HERO_HP_PER_LEVEL = 10;

/** @const {number} */
export const HERO_MP_PER_LEVEL = 5;

/** @const {number} */
export const HERO_STARTING_POTIONS = 2;

/** @const {number} */
export const HERO_STARTING_MANA_POTIONS = 2;

/** @const {number} */
export const SWORD_REACH = 52;
