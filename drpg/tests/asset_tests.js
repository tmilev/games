/**
 * DRPG — Asset & Icon Bundle Tests
 */

import { WEAPONS } from '../src/data/weapons.js';
import { ARMOR } from '../src/data/armor.js';
import { RINGS } from '../src/data/rings.js';
import { AMULETS } from '../src/data/amulets.js';
import { assert } from './test_utilities.js';

function testItemIconsCompiled() {
  const allItems = [...WEAPONS, ...ARMOR, ...RINGS, ...AMULETS];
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

export function runAssetTests() {
  testItemIconsCompiled();
}
