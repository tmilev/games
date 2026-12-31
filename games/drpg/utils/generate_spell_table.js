#!/usr/bin/env node
/**
 * Utility script to generate the hard-coded 200-level `SPELL_LEVEL_STATS` table
 * for `games/drpg/src/data/spells.js`.
 *
 * Preserves Lv.1-50 rows from `spells.js` and extends Lv.51-200 linearly to
 * the Lv.200 end values. Pass `--write` to update `src/data/spells.js` in place.
 */

const fs = require('fs');
const path = require('path');

const MAX_SPELL_LEVEL = 200;
const BASE_LEVELS = 50;
const SPELLS_PATH = path.resolve(__dirname, '../src/data/spells.js');

const LV200_TARGETS = {
  fireball: { damage: 160, manaCost: 3, radius: 160, chillDuration: 0, openDuration: 0, cooldown: 0.15 },
  frostnova: { damage: 140, manaCost: 6, radius: 240, chillDuration: 10, openDuration: 0, cooldown: 0.25 },
  townportal: { damage: 0, manaCost: 10, radius: 0, chillDuration: 0, openDuration: 1.5 },
  destroywalls: { damage: 0, manaCost: 10, radius: 0, chillDuration: 0, openDuration: 0, digTiles: 6, digDelay: 0.4 }
};

/**
 * Loads the existing `SPELL_LEVEL_STATS` object from `src/data/spells.js`.
 * @param {string} source
 * @return {!Object<string, !Array<!Object>>}
 */
function parseExistingTable(source) {
  const match = source.match(/export const SPELL_LEVEL_STATS = (\{[\s\S]*?\n\});/);
  if (!match) {
    throw new Error('Could not locate SPELL_LEVEL_STATS in spells.js');
  }
  const objSrc = match[1]
    .replace(/\[SPELL_FIREBALL\]/g, '"fireball"')
    .replace(/\[SPELL_FROST_NOVA\]/g, '"frostnova"')
    .replace(/\[SPELL_TOWN_PORTAL\]/g, '"townportal"')
    .replace(/\[SPELL_DESTROY_WALLS\]/g, '"destroywalls"');
  return new Function(`return (${objSrc});`)();
}

/**
 * Builds the 200-level stats table preserving Lv.1-50 and extending Lv.51-200.
 * @param {!Object<string, !Array<!Object>>} existing
 * @return {!Object<string, !Array<!Object>>}
 */
function buildSpellLevelStats(existing) {
  const result = {};
  for (const key of ['fireball', 'frostnova', 'townportal', 'destroywalls']) {
    const baseRows = existing[key].slice(0, BASE_LEVELS);
    if (baseRows.length !== BASE_LEVELS) {
      throw new Error(`Expected at least ${BASE_LEVELS} base rows for ${key}, got ${baseRows.length}`);
    }
    const lv50 = baseRows[BASE_LEVELS - 1];
    const lv200 = LV200_TARGETS[key];
    const rows = baseRows.map((r) => Object.assign({}, r));
    for (let lvl = BASE_LEVELS + 1; lvl <= MAX_SPELL_LEVEL; lvl++) {
      const t = (lvl - BASE_LEVELS) / (MAX_SPELL_LEVEL - BASE_LEVELS);
      const roundInc = key === 'frostnova' ? Math.floor : Math.round;
      const roundDec = key === 'frostnova' ? Math.ceil : Math.round;
      const row = {
        damage: roundInc(lv50.damage + (lv200.damage - lv50.damage) * t),
        manaCost: roundDec(lv50.manaCost + (lv200.manaCost - lv50.manaCost) * t),
        radius: roundInc(lv50.radius + (lv200.radius - lv50.radius) * t),
        chillDuration: roundInc((lv50.chillDuration + (lv200.chillDuration - lv50.chillDuration) * t) * 10) / 10,
        openDuration: roundDec((lv50.openDuration + (lv200.openDuration - lv50.openDuration) * t) * 100) / 100
      };
      if (lv50.cooldown !== undefined && lv200.cooldown !== undefined) {
        row.cooldown = roundDec((lv50.cooldown + (lv200.cooldown - lv50.cooldown) * t) * 100) / 100;
      }
      if (lv50.digTiles !== undefined && lv200.digTiles !== undefined) {
        row.digTiles = roundInc(lv50.digTiles + (lv200.digTiles - lv50.digTiles) * t);
      }
      if (lv50.digDelay !== undefined && lv200.digDelay !== undefined) {
        row.digDelay = roundDec((lv50.digDelay + (lv200.digDelay - lv50.digDelay) * t) * 100) / 100;
      }
      rows.push(row);
    }
    result[key] = rows;
  }
  return result;
}

function formatSpellLevelStats(stats) {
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
      let extra = '';
      if (r.cooldown !== undefined) {
        extra += `, cooldown: ${r.cooldown}`;
      }
      if (r.digTiles !== undefined) {
        extra += `, digTiles: ${r.digTiles}, digDelay: ${r.digDelay}`;
      }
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

const source = fs.readFileSync(SPELLS_PATH, 'utf8');
const existing = parseExistingTable(source);
const stats = buildSpellLevelStats(existing);
const formatted = formatSpellLevelStats(stats);

if (process.argv.includes('--write')) {
  const updated = source.replace(
    /export const SPELL_LEVEL_STATS = \{[\s\S]*?\n\};/,
    formatted
  );
  fs.writeFileSync(SPELLS_PATH, updated, 'utf8');
  console.log(`Updated ${SPELLS_PATH} with ${MAX_SPELL_LEVEL} levels per spell.`);
} else {
  console.log(formatted);
}
