#!/usr/bin/env node
/**
 * Prints the Markdown table of all ranged fire/poison mobs and their DoT stats.
 */
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { PROJECTILE_EFFECTS } from '../src/combat.js';

const rows = Object.values(ENEMY_TYPES)
  .filter((e) => e.attackType === 'ranged' && (e.projectileType === 'fireball' || e.projectileType === 'slime'))
  .sort((a, b) => (a.floorRange[0] - b.floorRange[0]) || a.kind.localeCompare(b.kind));

console.log('| Mob | Starting Floor (Range) | Effect (`projectileType`) | Duration | Damage / sec | Total DoT |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const e of rows) {
  const kind = e.projectileType === 'fireball' ? 'burning' : 'poison';
  const def = PROJECTILE_EFFECTS[kind];
  const dur = e.effectDuration > 0 ? e.effectDuration : def.duration;
  const dps = e.effectDamagePerSecond > 0 ? e.effectDamagePerSecond : def.damagePerSecond;
  console.log(`| \`${e.kind}\` | **${e.floorRange[0]}** (${e.floorRange[0]}–${e.floorRange[1]}) | ${kind} (\`${e.projectileType}\`) | ${dur}s | ${dps}/s | ${dur * dps} |`);
}
