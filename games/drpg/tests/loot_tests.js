/**
 * DRPG — Loot Unit Tests
 */

import { LootItem, rollEnemyLoot, collectLootItem, applyRarityAffixes, formatAffixSuperlative } from '../src/loot_item.js';
import { getSellPrice } from '../src/data/npcs.js';
import { InventoryData } from '../src/inventory_data.js';
import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { WEAPONS } from '../src/data/weapons.js';
import { ARMOR } from '../src/data/armor.js';
import { SHIELDS } from '../src/data/shields.js';
import { AMULETS } from '../src/data/amulets.js';
import { HELMETS } from '../src/data/helmets.js';
import { PANTS } from '../src/data/pants.js';
import { Weapon } from '../src/weapon.js';
import { Armor, isInFloorRange } from '../src/equipment.js';
import { assert } from './test_utilities.js';

function testLootRollingAndCollection() {
  let threw = false;
  try {
    rollEnemyLoot({ x: 0, y: 0, kind: 'goblin' }, null);
  } catch (e) {
    threw = true;
  }
  assert(threw, 'Expected rollEnemyLoot to throw when pseudoRandomGenerator is null');

  const rngA = new PseudoRandomGenerator(12345, 0x6D2B79F5);
  const rngB = new PseudoRandomGenerator(12345, 0x6D2B79F5);
  const dropsA = rollEnemyLoot({ x: 100, y: 200, kind: 'goblin' }, rngA);
  const dropsB = rollEnemyLoot({ x: 100, y: 200, kind: 'goblin' }, rngB);
  assert(dropsA.length === dropsB.length, 'Expected deterministic drop count');
  if (dropsA.length > 0) {
    assert(dropsA[0].kind === dropsB[0].kind && dropsA[0].amount === dropsB[0].amount, 'Expected identical drops for identical PRNG state');
  }

  const bossDrops = rollEnemyLoot({ x: 50, y: 60, kind: 'dungeon_warlord' }, new PseudoRandomGenerator(999, 0x6D2B79F5), 1);
  assert(bossDrops.some((d) => d.kind.startsWith('spellbook_')), 'Expected boss to always drop a spellbook');
  assert(bossDrops.some((d) => d.kind === 'equipment'), 'Expected boss to always drop an equipment item');

  const mockPlayer = { potions: 1, gold: 0, inventoryData: new InventoryData() };
  const potionMsg = collectLootItem(mockPlayer, new LootItem(0, 0, 'potion', 1));
  assert(mockPlayer.potions === 2 && potionMsg.text === '+1 Potion', 'Expected potion pickup');

  const goldMsg = collectLootItem(mockPlayer, new LootItem(0, 0, 'gold', 10));
  assert(mockPlayer.gold === 10 && goldMsg.text === '+10 Gold', 'Expected gold pickup');

  const bookMsg = collectLootItem(mockPlayer, new LootItem(0, 0, 'spellbook_fireball', 1));
  assert(mockPlayer.inventoryData.items.length === 1 && bookMsg.text === '+Tome of Fireball', 'Expected spellbook pickup');

  const equipDrop = new LootItem(0, 0, 'equipment', 1);
  equipDrop.equipment = { name: 'Iron Sword', slot: 'weapon' };
  const equipMsg = collectLootItem(mockPlayer, equipDrop);
  assert(mockPlayer.inventoryData.items.length === 2 && equipMsg.text === '+Iron Sword', 'Expected equipment pickup');
}

function testFloorRangesValid() {
  const allEntries = [
    ...Object.values(ENEMY_TYPES),
    ...WEAPONS,
    ...ARMOR,
    ...SHIELDS,
    ...AMULETS
  ];
  for (let i = 0; i < allEntries.length; i++) {
    const range = allEntries[i].floorRange;
    assert(Array.isArray(range) && range.length === 2, 'Expected floorRange [min, max] tuple');
    assert(typeof range[0] === 'number' && range[0] >= 1, 'Expected floorRange min >= 1');
    assert(range[1] === null || (typeof range[1] === 'number' && range[1] >= range[0]), 'Expected floorRange max === null or >= min');
  }
  const allEquipment = [...WEAPONS, ...ARMOR, ...SHIELDS, ...AMULETS];
  for (let floor = 1; floor <= 13; floor++) {
    assert(Object.values(ENEMY_TYPES).some((e) => !e.isBoss && isInFloorRange(e.floorRange, floor)), `Expected non-boss enemy on floor ${floor}`);
    const bossesOnFloor = Object.values(ENEMY_TYPES).filter((e) => e.isBoss && isInFloorRange(e.floorRange, floor));
    assert(bossesOnFloor.length === 1, `Expected exactly 1 boss enemy on floor ${floor}`);
    assert(allEquipment.some((item) => isInFloorRange(item.floorRange, floor)), `Expected equipment drop on floor ${floor}`);
  }
}

function testRarityAffixesScaleByItemFloorRange() {
  const pseudoRandomGenerator = new PseudoRandomGenerator(4242, 0x6D2B79F5);
  const baseWeapon = new Weapon(WEAPONS[0]);
  const commonCopy = applyRarityAffixes(new Weapon(WEAPONS[0]), 'common', pseudoRandomGenerator);
  assert(commonCopy.rarity === 'common' && commonCopy.name === baseWeapon.name,
    'common tier should not rename or add affixes');
  assert(commonCopy.stats.damageBonusMin === baseWeapon.stats.damageBonusMin,
    'common tier should keep base stats unchanged');

  const legendaryWeapon = applyRarityAffixes(new Weapon(WEAPONS[0]), 'legendary', pseudoRandomGenerator);
  assert(legendaryWeapon.rarity === 'legendary' && legendaryWeapon.name !== baseWeapon.name,
    'legendary tier should set rarity and prepend affix prefix');
  const totalStatDelta =
    (legendaryWeapon.stats.damageBonusMin - baseWeapon.stats.damageBonusMin) +
    (legendaryWeapon.stats.defense - baseWeapon.stats.defense) +
    (legendaryWeapon.stats.maxHp - baseWeapon.stats.maxHp) +
    (legendaryWeapon.stats.maxMp - baseWeapon.stats.maxMp) +
    (legendaryWeapon.stats.critChance - baseWeapon.stats.critChance) +
    (legendaryWeapon.stats.hpRegen || 0) +
    (legendaryWeapon.stats.mpRegen || 0);
  assert(totalStatDelta > 0, 'legendary tier should add positive bonus modifiers');

  const baseArmor = new Armor(ARMOR[0]);
  const rareArmor = applyRarityAffixes(new Armor(ARMOR[0]), 'rare', pseudoRandomGenerator);
  assert(rareArmor.rarity === 'rare' && rareArmor.name.endsWith(baseArmor.name),
    'rare armor should have prefix and preserve base name');

  assert(getSellPrice(legendaryWeapon) > getSellPrice(commonCopy),
    'legendary item with affixes should sell for more than common base item');

  const level1Item = { rarity: 'common', grade: 'ordinary', floorRange: [1, 5], stats: { damageBonus: 10 } };
  const level8Item = { rarity: 'common', grade: 'ordinary', floorRange: [8, 13], stats: { damageBonus: 10 } };
  assert(getSellPrice(level1Item) === 13, `Expected level 1 item sell price 13, got ${getSellPrice(level1Item)}`);
  assert(getSellPrice(level8Item) === 100, `Expected level 8 item sell price 100, got ${getSellPrice(level8Item)}`);
}

function testGradePoolsAndOrthogonalDrops() {
  const slots = [WEAPONS, ARMOR, SHIELDS, AMULETS, HELMETS, PANTS];
  for (let s = 0; s < slots.length; s++) {
    const list = slots[s];
    assert(list.filter((i) => i.grade === 'ordinary').length === 12, 'Expected 12 ordinary items per slot');
    assert(list.filter((i) => i.grade === 'fine').length === 6, 'Expected 6 fine items per slot');
    assert(list.filter((i) => i.grade === 'exquisite').length === 4, 'Expected 4 exquisite items per slot');
    assert(list.filter((i) => i.grade === 'masterwork').length === 4, 'Expected 4 masterwork items per slot');
    for (let floor = 1; floor <= 13; floor++) {
      for (const grade of ['ordinary', 'fine', 'exquisite', 'masterwork']) {
        assert(
          list.some((i) => i.grade === grade && isInFloorRange(i.floorRange, floor)),
          `Expected ${grade} item on floor ${floor}`
        );
      }
    }
  }

  const rng = new PseudoRandomGenerator(7777, 0x6D2B79F5);
  const gradesSeen = new Set();
  const raritiesSeen = new Set();
  for (let i = 0; i < 300; i++) {
    const drops = rollEnemyLoot({ x: 0, y: 0, kind: 'dungeon_warlord' }, rng, 5);
    const eq = drops.find((d) => d.kind === 'equipment' && d.equipment);
    if (eq && eq.equipment) {
      gradesSeen.add(eq.equipment.grade);
      raritiesSeen.add(eq.equipment.rarity);
    }
  }
  assert(gradesSeen.has('ordinary') && gradesSeen.has('fine') && gradesSeen.has('exquisite') && gradesSeen.has('masterwork'),
    'Expected all 4 grades to drop from bosses');
  assert(raritiesSeen.has('common') && raritiesSeen.has('uncommon') && raritiesSeen.has('rare') && raritiesSeen.has('legendary'),
    'Expected all 4 rarities to drop orthogonally from bosses');
  assert(formatAffixSuperlative('Sharp', 1) === 'Sharp', '1x affix should have base prefix');
  assert(formatAffixSuperlative('Sharp', 2) === 'Extra Sharp', '2x affix should be Extra Sharp');
  assert(formatAffixSuperlative('Sharp', 3) === 'Ultra Sharp', '3x affix should be Ultra Sharp');
  assert(formatAffixSuperlative('Sharp', 4) === 'Supreme Sharp', '4x affix should be Supreme Sharp');
}

function testLootDropDistributionOver10000Kills() {
  const rng = new PseudoRandomGenerator(314159, 0x6D2B79F5);
  const kills = 10000;
  let equipmentCount = 0;
  let ordinaryCount = 0;
  let masterworkCount = 0;
  let legendaryCount = 0;
  let legendaryMasterworkCount = 0;

  for (let i = 0; i < kills; i++) {
    const drops = rollEnemyLoot({ x: 0, y: 0, kind: 'goblin' }, rng, 5);
    for (let d = 0; d < drops.length; d++) {
      if (drops[d].kind === 'equipment' && drops[d].equipment) {
        equipmentCount++;
        const eq = drops[d].equipment;
        if (eq.grade === 'ordinary') {
          ordinaryCount++;
        } else if (eq.grade === 'masterwork') {
          masterworkCount++;
        }
        if (eq.rarity === 'legendary') {
          legendaryCount++;
          if (eq.grade === 'masterwork') {
            legendaryMasterworkCount++;
          }
        }
      }
    }
  }

  console.log(
    `10000_KILL_LOOT_TEST: equipment=${equipmentCount} (exp ~1500), ordinary=${ordinaryCount} (exp ~1200), ` +
    `masterwork=${masterworkCount} (exp ~15), legendary=${legendaryCount} (exp ~15), ` +
    `legendaryMasterwork=${legendaryMasterworkCount} (exp ~0.15)`
  );

  assert(equipmentCount >= 1350 && equipmentCount <= 1650,
    `Expected ~1500 equipment drops in 10000 kills, got ${equipmentCount}`);
  assert(ordinaryCount >= 1080 && ordinaryCount <= 1320,
    `Expected ~1200 ordinary drops in 10000 kills, got ${ordinaryCount}`);
  assert(legendaryMasterworkCount <= 3,
    `Expected ~0.15 legendary masterworks in 10000 kills, got ${legendaryMasterworkCount}`);
}

export function runLootTests() {
  testLootRollingAndCollection();
  testFloorRangesValid();
  testRarityAffixesScaleByItemFloorRange();
  testGradePoolsAndOrthogonalDrops();
  testLootDropDistributionOver10000Kills();
}
