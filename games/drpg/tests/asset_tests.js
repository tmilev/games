/**
 * DRPG — Asset & Icon Bundle Tests
 */

import { WEAPONS } from '../src/data/weapons.js';
import { ARMOR } from '../src/data/armor.js';
import { SHIELDS } from '../src/data/shields.js';
import { AMULETS } from '../src/data/amulets.js';
import { HELMETS } from '../src/data/helmets.js';
import { PANTS } from '../src/data/pants.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { assert } from './test_utilities.js';

function testItemIconsCompiled() {
  const allItems = [...WEAPONS, ...ARMOR, ...SHIELDS, ...AMULETS, ...HELMETS, ...PANTS];
  for (let i = 0; i < allItems.length; i++) {
    const item = allItems[i];
    if (!item.icon) {
      continue;
    }
    let resolved = null;
    try {
      resolved = require(item.icon).default;
    } catch (e) {
      resolved = null;
    }
    assert(Boolean(resolved), `Missing compiled icon in bundle for ${item.id}: ${item.icon}`);
  }
}

function testEnemySpriteBasesValid() {
  for (const enemy of Object.values(ENEMY_TYPES)) {
    if (enemy.spriteBase) {
      const base = ENEMY_TYPES[enemy.spriteBase];
      assert(Boolean(base && base.sprites), `Invalid spriteBase "${enemy.spriteBase}" on enemy "${enemy.kind}"`);
    } else {
      assert(Boolean(enemy.sprites), `Enemy "${enemy.kind}" has neither sprites nor spriteBase`);
    }
  }
}

export function runAssetTests() {
  testItemIconsCompiled();
  testEnemySpriteBasesValid();
}
