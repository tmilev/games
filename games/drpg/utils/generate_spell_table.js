#!/usr/bin/env node
/**
 * Utility script to generate the hard-coded 50-level `SPELL_LEVEL_STATS` table
 * for `games/drpg/src/data/spells.js`.
 */

const MAX_SPELL_LEVEL = 50;

/**
 * Builds the 50-level stats table for all spells.
 * @return {!Object<string, !Array<{ damage: number, manaCost: number, radius: number, chillDuration: number, openDuration: number }>>}
 */
function buildSpellLevelStats() {
  const fireball = [];
  const frostnova = [];
  const townportal = [];
  const destroywalls = [];
  for (let lvl = 1; lvl <= MAX_SPELL_LEVEL; lvl++) {
    fireball.push({
      damage: Math.round(7 + (73 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)),
      manaCost: Math.round(25 - (20 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)),
      radius: 24 + 2 * (lvl - 1),
      chillDuration: 0,
      openDuration: 0
    });
    frostnova.push({
      damage: Math.round(14 + (126 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)),
      manaCost: Math.round(35 - (25 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)),
      radius: Math.round(60 + (150 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)),
      chillDuration: Math.round((2.5 + 0.1 * (lvl - 1)) * 10) / 10,
      openDuration: 0
    });
    townportal.push({
      damage: 0,
      manaCost: Math.round(80 - (60 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)),
      radius: 0,
      chillDuration: 0,
      openDuration: Math.round((10 - (7 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)) * 100) / 100
    });
    destroywalls.push({
      damage: 0,
      manaCost: Math.round(80 - (60 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)),
      radius: 0,
      chillDuration: 0,
      openDuration: 0,
      digTiles: Math.min(6, 1 + Math.floor((lvl - 1) / 9)),
      digDelay: Math.round((5.0 - (4.2 * (lvl - 1)) / (MAX_SPELL_LEVEL - 1)) * 100) / 100
    });
  }
  return {
    fireball,
    frostnova,
    townportal,
    destroywalls
  };
}

function formatSpellLevelStats() {
  const stats = buildSpellLevelStats();
  const entries = [
    ['[SPELL_FIREBALL]', stats.fireball],
    ['[SPELL_FROST_NOVA]', stats.frostnova],
    ['[SPELL_TOWN_PORTAL]', stats.townportal],
    ['[SPELL_DESTROY_WALLS]', stats.destroywalls]
  ];
  const lines = ['export const SPELL_LEVEL_STATS = {'];
  for (let e = 0; e < entries.length; e++) {
    const [key, rows] = entries[e];
    lines.push(`  ${key}: [`);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const comma = i < rows.length - 1 ? ',' : '';
      const extra = r.digTiles !== undefined
        ? `, digTiles: ${r.digTiles}, digDelay: ${r.digDelay}`
        : '';
      lines.push(
        `    { damage: ${r.damage}, manaCost: ${r.manaCost}, radius: ${r.radius}, chillDuration: ${r.chillDuration}, openDuration: ${r.openDuration}${extra} }${comma} // Lv.${i + 1}`
      );
    }
    const trailing = e < entries.length - 1 ? ',' : '';
    lines.push(`  ]${trailing}`);
  }
  lines.push('};');
  return lines.join('\n');
}

console.log(formatSpellLevelStats());
