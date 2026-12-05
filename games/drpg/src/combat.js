/**
 * DRPG — Combat & Stat Formulas
 * Pure functions for computing derived stats, critical hits, and damage mitigation.
 */

/**
 * Sums an entity's base stats with any equipped item bonuses.
 * @param {import('./entities.js').Player | import('./entities.js').Enemy} entity
 * @returns {{ attack: number, defense: number, maxHp: number, maxMp: number, critChance: number }}
 */
export function getEffectiveStats(entity) {
  const totals = {
    attack: entity.attack || 0,
    defense: entity.defense || 0,
    maxHp: entity.maxHp || 0,
    maxMp: entity.maxMp || 0,
    critChance: entity.critChance || 0
  };
  if (!entity.equipped) {
    return totals;
  }
  const slots = Object.values(entity.equipped);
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
  }
  return totals;
}

/**
 * Computes final damage dealt by an attacker's hit against a defender.
 * @param {import('./entities.js').Player | import('./entities.js').Enemy} attacker
 * @param {number} attackPower - Base or skill damage before stat/crit scaling
 * @param {import('./entities.js').Player | import('./entities.js').Enemy} defender
 * @param {{ canCrit?: boolean, critMultiplier?: number }} [options]
 * @returns {{ damage: number, isCrit: boolean }}
 */
export function computeDamage(attacker, attackPower, defender, options = {}) {
  const attackStats = getEffectiveStats(attacker);
  const defenseStats = getEffectiveStats(defender);

  const canCrit = options.canCrit !== false;
  const critMultiplier = options.critMultiplier || 1.75;
  const isCrit = canCrit && Math.random() < attackStats.critChance;

  // attackPower = skill/swing power; attackStats.attack = gear + hero attack
  const levelBonus = ((attacker.level || 1) - 1) * 6;
  const raw = attackPower + attackStats.attack + levelBonus;
  const scaled = isCrit ? raw * critMultiplier : raw;
  const mitigated = Math.max(1, Math.round(scaled) - defenseStats.defense);

  return { damage: mitigated, isCrit };
}
