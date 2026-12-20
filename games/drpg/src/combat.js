/**
 * DRPG — Combat & Stat Formulas
 * Pure functions for computing derived stats, critical hits, and damage mitigation.
 */

import { Player, Enemy } from './entities.js';

/** @const {{ cleave: number, fireball: number, frostNova: number }} */
export const BASE_DAMAGE = {
  cleave: 22,
  fireball: 10,
  frostNova: 26
};

/** @const {number} */
export const SWORD_REACH = 52;

/** @const {{ burning: { duration: number, damagePerSecond: number }, poison: { duration: number, damagePerSecond: number } }} */
export const PROJECTILE_EFFECTS = {
  burning: { duration: 3.0, damagePerSecond: 5 },
  poison: { duration: 4.0, damagePerSecond: 4 }
};

/**
 * Sums an entity's base stats with any equipped item bonuses.
 * @param {!Player|!Enemy} entity
 * @return {{ attack: number, defense: number, maxHp: number, maxMp: number, critChance: number, hpRegen: number, mpRegen: number }}
 */
export function getEffectiveStats(entity) {
  const totals = {
    attack: entity.attack || 0,
    defense: entity.defense || 0,
    maxHp: entity.maxHp || 0,
    maxMp: entity.maxMp || 0,
    critChance: entity.critChance || 0,
    hpRegen: 0,
    mpRegen: 0
  };
  const equipped = entity.getEquipped();
  if (!equipped) {
    return totals;
  }
  const slots = Object.values(equipped);
  for (let i = 0; i < slots.length; i++) {
    const item = slots[i];
    if (!item || !item.stats) {
      continue;
    }
    totals.attack += item.stats.attack || 0;
    totals.defense += item.stats.defense || 0;
    totals.maxHp += item.stats.maxHp || 0;
    totals.maxMp += item.stats.maxMp || 0;
    totals.critChance += item.stats.critChance || 0;
    totals.hpRegen += item.stats.hpRegen || 0;
    totals.mpRegen += item.stats.mpRegen || 0;
  }
  return totals;
}

export class DamageOptions {
  /**
   * @param {boolean} canCrit
   * @param {number} critMultiplier
   */
  constructor(canCrit, critMultiplier) {
    /** @type {boolean} */
    this.canCrit = canCrit;
    /** @type {number} */
    this.critMultiplier = critMultiplier;
  }
}

/**
 * Computes final damage dealt by an attacker's hit against a defender.
 * @param {!Player|!Enemy} attacker
 * @param {number} attackPower - Base or skill damage before stat/crit scaling
 * @param {!Player|!Enemy} defender
 * @param {!DamageOptions} options
 * @return {{ damage: number, isCrit: boolean }}
 */
export function computeDamage(attacker, attackPower, defender, options) {
  const attackStats = getEffectiveStats(attacker);
  const defenseStats = getEffectiveStats(defender);

  const canCrit = options.canCrit !== false;
  const critMultiplier = options.critMultiplier || 1.75;
  const isCrit = canCrit && Math.random() < attackStats.critChance;

  // attackPower = skill/swing power; attackStats.attack = gear + hero attack
  const raw = attackPower + attackStats.attack;
  const scaled = isCrit ? raw * critMultiplier : raw;
  const mitigated = Math.max(1, Math.round(scaled) - defenseStats.defense);

  return { damage: mitigated, isCrit };
}
