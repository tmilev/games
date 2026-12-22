/**
 * DRPG — Combat & Stat Formulas
 * Pure functions for computing derived stats, critical hits, and damage mitigation.
 */

import { Player, Enemy } from './entities.js';

/** @const {{ burning: { duration: number, damagePerSecond: number }, poison: { duration: number, damagePerSecond: number } }} */
export const PROJECTILE_EFFECTS = {
  burning: { duration: 3.0, damagePerSecond: 2 },
  poison: { duration: 4.0, damagePerSecond: 1 }
};

/**
 * Sums an entity's base stats with any equipped item bonuses.
 * @param {!Player|!Enemy} entity
 * @return {{ baseDamage: number, damageBonusMin: number, damageBonusMax: number, defense: number, maxHp: number, maxMp: number, critChance: number, hpRegen: number, mpRegen: number }}
 */
export function getEffectiveStats(entity) {
  const totals = {
    baseDamage: entity.damage || 0,
    damageBonusMin: 0,
    damageBonusMax: 0,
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
    if (item.stats.damageBonusMin !== undefined || item.stats.damageBonusMax !== undefined) {
      totals.damageBonusMin += item.stats.damageBonusMin || 0;
      totals.damageBonusMax += item.stats.damageBonusMax || 0;
    } else {
      const flatBonus = item.stats.damageBonus || 0;
      totals.damageBonusMin += flatBonus;
      totals.damageBonusMax += flatBonus;
    }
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
 * Applies `defender`'s effective defense to a raw hit amount (minimum 1 damage).
 * @param {number} rawDamage
 * @param {!Player|!Enemy} defender
 * @return {number}
 */
export function computeMitigatedDamage(rawDamage, defender) {
  const defenseStats = getEffectiveStats(defender);
  return Math.max(1, Math.round(rawDamage) - defenseStats.defense);
}

/**
 * Computes final melee damage dealt by an attacker's hit against a defender.
 * @param {!Player|!Enemy} attacker
 * @param {!Player|!Enemy} defender
 * @param {!DamageOptions} options
 * @return {{ damage: number, isCrit: boolean }}
 */
export function computeMeleeDamage(attacker, defender, options) {
  const attackStats = getEffectiveStats(attacker);
  const canCrit = options.canCrit !== false;
  const critMultiplier = options.critMultiplier || 1.75;
  const isCrit = canCrit && Math.random() < attackStats.critChance;
  const minBonus = attackStats.damageBonusMin;
  const maxBonus = attackStats.damageBonusMax;
  // Math.random() is in [0, 1), so + 1 makes [minBonus, maxBonus] inclusive and uniform.
  // e.g. 2-4: Math.random() * 3 is in [0, 3) -> [0, 1) => 2, [1, 2) => 3, [2, 3) => 4.
  const rolledBonus = minBonus + Math.floor(Math.random() * (maxBonus - minBonus + 1));
  const raw = attackStats.baseDamage + rolledBonus;
  const scaled = isCrit ? raw * critMultiplier : raw;
  return { damage: computeMitigatedDamage(scaled, defender), isCrit };
}
