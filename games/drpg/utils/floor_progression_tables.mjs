#!/usr/bin/env node
/**
 * DRPG — Floor Progression & Boss Balance Table Utility
 * Computes floor 1-13 hero/mob progression metrics and prints Markdown tables
 * for `docs/README.md`.
 */

import { pathToFileURL } from 'url';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { computeFloorProgressionRecords } from '../tests/game_balance_tests.js';

/**
 * Formats `records` as a Markdown table for docs/README.md.
 * @param {!Array<!Object>} records
 * @return {string}
 */
export function formatFloorProgressionMarkdownTable(records) {
  const lines = [
    '| Floor | Enter Lvl | Floor XP | Cum XP | Floor Gold | Cum Gold | Exit Lvl | Hero HP | Hero Base Dmg | Avg Mob HP | Avg Mob Dmg | Top Mob Dmg | Unequipped (Die / 100Dmg / Kill) | Equipped TopDie | Equipped (Die / 100Dmg / Top100Dmg / Kill) | Boss (`HP / Dmg`) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  ];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const boss = r.bossKind ? `\`${r.bossKind}\` (\`${r.bossHp.toLocaleString('en-US')} / ${r.bossDamage}\`)` : '—';
    const uneq = `${r.unequippedHitsToKillHero.toFixed(1)} / ${r.unequippedHitsTo100Dmg.toFixed(1)} / ${r.unequippedHitsToKillMob.toFixed(1)}`;
    const eq = `${r.equippedHitsToKillHero.toFixed(1)} / ${r.equippedHitsTo100Dmg.toFixed(1)} / ${r.equippedHitsTo100DmgTopTier.toFixed(1)} / ${r.equippedHitsToKillMob.toFixed(1)}`;
    lines.push(
      `| ${r.floor} | ${r.enteringLevel} | ${r.floorXp.toLocaleString('en-US')} | ${r.cumulativeXp.toLocaleString('en-US')} | ${r.floorGold.toLocaleString('en-US')} | ${r.cumulativeGold.toLocaleString('en-US')} | **${r.heroLevel}** | ${r.heroMaxHp} | ${r.heroBaseDamage} | ${r.avgMobHp.toLocaleString('en-US')} | ${r.avgMobDamage.toFixed(1)} | ${r.avgTopTierMobDamage.toFixed(1)} | ${uneq} | **${r.equippedHitsToKillHeroTopTier.toFixed(1)}** | ${eq} | ${boss} |`
    );
  }
  return lines.join('\n');
}

/**
 * Formats a compact Markdown table focusing on Equipped TopDie (ETD).
 * @param {!Array<!Object>} records
 * @return {string}
 */
export function formatEquippedTopDieSummaryTable(records) {
  const lines = [
    '| Floor | Enter Lvl | Top Mob Dmg | Player HP | Equipped TopDie |',
    '| --- | --- | --- | --- | --- |'
  ];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    lines.push(
      `| ${r.floor} | ${r.enteringLevel} | ${r.avgTopTierMobDamage.toFixed(1)} | ${r.heroMaxHp} | **${r.equippedHitsToKillHeroTopTier.toFixed(1)}** |`
    );
  }
  return lines.join('\n');
}

/**
 * Formats a Markdown table of all boss enemy configs sorted by starting floor.
 * @return {string}
 */
export function formatBossStatsTable() {
  const bosses = Object.values(ENEMY_TYPES)
    .filter((c) => c.isBoss)
    .sort((a, b) => (a.floorRange[0] || 0) - (b.floorRange[0] || 0));
  const lines = [
    '| Floor | Boss (`kind`) | HP | Damage | Speed | XP | Radius | Cooldown | Presentation (`spriteBase` / `spriteFilter`) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  ];
  for (let i = 0; i < bosses.length; i++) {
    const b = bosses[i];
    const floorStr = b.floorRange[0] === b.floorRange[1]
      ? `${b.floorRange[0]}`
      : `${b.floorRange[0]}–${b.floorRange[1]}`;
    const base = b.spriteBase || b.kind;
    const filter = b.spriteFilter ? ` / \`${b.spriteFilter}\`` : '';
    lines.push(
      `| ${floorStr} | \`${b.kind}\` | ${b.baseHp.toLocaleString('en-US')} | ${b.baseDamage} | ${b.speed} | ${b.xpValue} | ${b.radius} | ${b.attackCooldown}s | \`${base}\`${filter} |`
    );
  }
  return lines.join('\n');
}

const isMain = typeof process !== 'undefined' && process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const records = computeFloorProgressionRecords();
  console.log('FLOOR_PROGRESSION_TABLE:\n' + formatFloorProgressionMarkdownTable(records));
  console.log('\nEQUIPPED_TOP_DIE_TABLE:\n' + formatEquippedTopDieSummaryTable(records));
  console.log('\nBOSS_STATS_TABLE:\n' + formatBossStatsTable());
}
