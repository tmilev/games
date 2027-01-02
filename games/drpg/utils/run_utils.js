#!/usr/bin/env node
/**
 * DRPG — Utility Runner
 * Runs all generator/helper scripts in `games/drpg/utils/`.
 */

const path = require('path');
const { execFileSync } = require('child_process');

const UTILS = [
  'generate_spell_table.js',
  'simulate_loot_table.mjs',
  'list_regen_items.mjs',
  'floor_progression_tables.mjs'
];

for (let i = 0; i < UTILS.length; i++) {
  const script = UTILS[i];
  console.log(`=== ${script} ===`);
  execFileSync(process.execPath, [path.join(__dirname, script)], { stdio: 'inherit' });
}
