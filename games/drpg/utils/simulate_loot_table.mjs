#!/usr/bin/env node
/**
 * Simulates 10,000 non-boss enemy kills on each floor (1..13) with a fixed PRNG
 * and prints a table of all 16 (grade × rarity) drop counts per floor.
 */

import { rollEnemyLoot } from '../src/loot_item.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { isInFloorRange } from '../src/equipment.js';
import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';

const GRADES = ['ordinary', 'fine', 'exquisite', 'masterwork'];
const RARITIES = ['common', 'uncommon', 'rare', 'legendary'];
const KILLS_PER_FLOOR = 10000;

function shortLabel(grade, rarity) {
  const gMap = { ordinary: 'Ord', fine: 'Fine', exquisite: 'Exq', masterwork: 'MW' };
  const rMap = { common: 'C', uncommon: 'U', rare: 'R', legendary: 'L' };
  return `${gMap[grade]}-${rMap[rarity]}`;
}

function main() {
  const comboKeys = [];
  const comboHeaders = [];
  for (let g = 0; g < GRADES.length; g++) {
    for (let r = 0; r < RARITIES.length; r++) {
      comboKeys.push(`${GRADES[g]}:${RARITIES[r]}`);
      comboHeaders.push(shortLabel(GRADES[g], RARITIES[r]));
    }
  }

  console.log(`Simulating ${KILLS_PER_FLOOR.toLocaleString('en-US')} ordinary mob kills per floor (1..13), fixed PRNG:`);
  console.log('Legend: Ord=ordinary, Fine=fine, Exq=exquisite, MW=masterwork | C=common, U=uncommon, R=rare, L=legendary\n');

  const header = `| Floor | Equip | ${comboHeaders.join(' | ')} |`;
  const sep = `| --- | --- | ${comboHeaders.map(() => '---').join(' | ')} |`;
  console.log(header);
  console.log(sep);

  const rng = new PseudoRandomGenerator(314159, 0x6D2B79F5);
  for (let floor = 1; floor <= 13; floor++) {
    const mobPool = Object.values(ENEMY_TYPES).filter((e) => !e.isBoss && isInFloorRange(e.floorRange, floor));
    const counts = {};
    for (let k = 0; k < comboKeys.length; k++) {
      counts[comboKeys[k]] = 0;
    }
    let equipTotal = 0;

    for (let i = 0; i < KILLS_PER_FLOOR; i++) {
      const mob = mobPool[i % mobPool.length];
      const drops = rollEnemyLoot({ x: 0, y: 0, kind: mob.kind }, rng, floor);
      for (let d = 0; d < drops.length; d++) {
        const drop = drops[d];
        if (drop.kind === 'equipment' && drop.equipment) {
          equipTotal++;
          const key = `${drop.equipment.grade}:${drop.equipment.rarity}`;
          counts[key] = (counts[key] || 0) + 1;
        }
      }
    }

    const cells = comboKeys.map((k) => counts[k]);
    console.log(`| ${floor} | ${equipTotal} | ${cells.join(' | ')} |`);
  }
}

main();
