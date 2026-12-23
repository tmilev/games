/**
 * DRPG — Game Balance & Progression Unit Tests
 */
import { assert } from './test_utilities.js';
import { Player } from '../src/entities.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { WEAPONS } from '../src/data/weapons.js';
import { ARMOR } from '../src/data/armor.js';
import { SHIELDS } from '../src/data/shields.js';
import { AMULETS } from '../src/data/amulets.js';
import { HELMETS } from '../src/data/helmets.js';
import { PANTS } from '../src/data/pants.js';
import { getEffectiveStats } from '../src/combat.js';
import { isInFloorRange } from '../src/equipment.js';
import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';
import { rollEnemyLoot } from '../src/loot_item.js';

class FloorExpectation {
  /**
   * @param {{
   *   floor: number,
   *   heroLevel: (?Array<number>|undefined),
   *   floorXp: (?Array<number>|undefined),
   *   cumulativeXp: (?Array<number>|undefined),
   *   unequippedHitsToKillHero: (?Array<number>|undefined),
   *   unequippedHitsToKillMob: (?Array<number>|undefined),
   *   equippedHitsToKillHero: (?Array<number>|undefined),
   *   equippedHitsToKillHeroTopTier: (?Array<number>|undefined),
   *   equippedHitsTo100Dmg: (?Array<number>|undefined),
   *   equippedHitsToKillMob: (?Array<number>|undefined)
   * }} spec
   */
  constructor(spec) {
    this.floor = spec.floor;
    this.heroLevel = spec.heroLevel || null;
    this.floorXp = spec.floorXp || null;
    this.cumulativeXp = spec.cumulativeXp || null;
    this.unequippedHitsToKillHero = spec.unequippedHitsToKillHero || null;
    this.unequippedHitsToKillMob = spec.unequippedHitsToKillMob || null;
    this.equippedHitsToKillHero = spec.equippedHitsToKillHero || null;
    this.equippedHitsToKillHeroTopTier = spec.equippedHitsToKillHeroTopTier || null;
    this.equippedHitsTo100Dmg = spec.equippedHitsTo100Dmg || null;
    this.equippedHitsToKillMob = spec.equippedHitsToKillMob || null;
  }

  /**
   * @param {string} name
   * @param {number} value
   * @param {?Array<number>} range
   */
  checkRange(name, value, range) {
    if (!range) {
      return;
    }
    assert(
      value >= range[0] && value <= range[1],
      `floor ${this.floor} ${name}: expected [${range[0]}, ${range[1]}], got ${value}`
    );
  }

  /**
   * @param {!FloorProgressionRecord} record
   */
  verify(record) {
    this.checkRange('heroLevel', record.heroLevel, this.heroLevel);
    this.checkRange('floorXp', record.floorXp, this.floorXp);
    this.checkRange('cumulativeXp', record.cumulativeXp, this.cumulativeXp);
    this.checkRange('unequippedHitsToKillHero', record.unequippedHitsToKillHero, this.unequippedHitsToKillHero);
    this.checkRange('unequippedHitsToKillMob', record.unequippedHitsToKillMob, this.unequippedHitsToKillMob);
    this.checkRange('equippedHitsToKillHero', record.equippedHitsToKillHero, this.equippedHitsToKillHero);
    this.checkRange('equippedHitsToKillHeroTopTier', record.equippedHitsToKillHeroTopTier, this.equippedHitsToKillHeroTopTier);
    this.checkRange('equippedHitsTo100Dmg', record.equippedHitsTo100Dmg, this.equippedHitsTo100Dmg);
    this.checkRange('equippedHitsToKillMob', record.equippedHitsToKillMob, this.equippedHitsToKillMob);
  }
}

class FloorProgressionRecord {
  /**
   * @param {{
   *   floor: number,
   *   enteringLevel: number,
   *   floorXp: number,
   *   cumulativeXp: number,
   *   floorGold: number,
   *   cumulativeGold: number,
   *   heroLevel: number,
   *   heroMaxHp: number,
   *   heroBaseDamage: number,
   *   avgMobHp: number,
   *   avgMobDamage: number,
   *   avgTopTierMobDamage: number,
   *   unequippedHitsToKillHero: number,
   *   unequippedHitsTo100Dmg: number,
   *   unequippedHitsToKillMob: number,
   *   equippedHitsToKillHero: number,
   *   equippedHitsToKillHeroTopTier: number,
   *   equippedHitsTo100Dmg: number,
   *   equippedHitsTo100DmgTopTier: number,
   *   equippedHitsToKillMob: number,
   *   bossKind: ?string,
   *   bossHp: number,
   *   bossDamage: number
   * }} data
   */
  constructor(data) {
    this.floor = data.floor;
    this.enteringLevel = data.enteringLevel;
    this.floorXp = data.floorXp;
    this.cumulativeXp = data.cumulativeXp;
    this.floorGold = data.floorGold;
    this.cumulativeGold = data.cumulativeGold;
    this.heroLevel = data.heroLevel;
    this.heroMaxHp = data.heroMaxHp;
    this.heroBaseDamage = data.heroBaseDamage;
    this.avgMobHp = data.avgMobHp;
    this.avgMobDamage = data.avgMobDamage;
    this.avgTopTierMobDamage = data.avgTopTierMobDamage;
    this.unequippedHitsToKillHero = data.unequippedHitsToKillHero;
    this.unequippedHitsTo100Dmg = data.unequippedHitsTo100Dmg;
    this.unequippedHitsToKillMob = data.unequippedHitsToKillMob;
    this.equippedHitsToKillHero = data.equippedHitsToKillHero;
    this.equippedHitsToKillHeroTopTier = data.equippedHitsToKillHeroTopTier;
    this.equippedHitsTo100Dmg = data.equippedHitsTo100Dmg;
    this.equippedHitsTo100DmgTopTier = data.equippedHitsTo100DmgTopTier;
    this.equippedHitsToKillMob = data.equippedHitsToKillMob;
    this.bossKind = data.bossKind;
    this.bossHp = data.bossHp;
    this.bossDamage = data.bossDamage;
  }
}

/**
 * Picks the base (lowest-tier) item whose floorRange starts at `targetFloor`,
 * falling back to the highest-tier item with `floorRange[0] <= targetFloor`.
 * @param {!Array<!Object>} list
 * @param {number} targetFloor
 * @return {?Object}
 */
function pickBaseItemForFloor(list, targetFloor) {
  const ordinaryItems = list.filter((item) => !item.grade || item.grade === 'ordinary');
  const exact = ordinaryItems.find((item) => item.floorRange && item.floorRange[0] === targetFloor);
  if (exact) {
    return exact;
  }
  let best = null;
  for (let i = 0; i < ordinaryItems.length; i++) {
    const item = ordinaryItems[i];
    if (item.floorRange && item.floorRange[0] <= targetFloor) {
      best = item;
    }
  }
  return best;
}

/**
 * Builds a Player at `enteringLevel` equipped with starter gear on floor 1,
 * or the base gear of `floor - 1` on deeper floors.
 * @param {number} enteringLevel
 * @param {number} floor
 * @return {!Player}
 */
function buildEquippedHeroForFloor(enteringLevel, floor) {
  const equippedHero = new Player(0, 0, 'equipped_probe');
  equippedHero.applyLevelStats(enteringLevel);
  if (floor === 1) {
    equippedHero.inventoryData.equipped = {
      weapon: WEAPONS[0],
      armor: null,
      helmet: null,
      pants: null,
      shield: null,
      amulet: null
    };
  } else {
    const gearFloor = floor - 1;
    equippedHero.inventoryData.equipped = {
      weapon: pickBaseItemForFloor(WEAPONS, gearFloor),
      armor: pickBaseItemForFloor(ARMOR, gearFloor),
      helmet: pickBaseItemForFloor(HELMETS, gearFloor),
      pants: pickBaseItemForFloor(PANTS, gearFloor),
      shield: pickBaseItemForFloor(SHIELDS, gearFloor),
      amulet: pickBaseItemForFloor(AMULETS, gearFloor)
    };
  }
  return equippedHero;
}

/**
 * Rolls loot for one enemy on `floor` and returns the total gold dropped.
 * @param {string} kind
 * @param {!PseudoRandomGenerator} lootRng
 * @param {number} floor
 * @return {number}
 */
function rollFloorGoldForEnemy(kind, lootRng, floor) {
  let gold = 0;
  const drops = rollEnemyLoot({ x: 0, y: 0, kind }, lootRng, floor);
  for (let d = 0; d < drops.length; d++) {
    if (drops[d].kind === 'gold') {
      gold += drops[d].amount;
    }
  }
  return gold;
}

/**
 * Formats `records` as a Markdown table for docs/README.md.
 * @param {!Array<!FloorProgressionRecord>} records
 * @return {string}
 */
function formatFloorProgressionMarkdownTable(records) {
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
 * @param {!Array<!FloorProgressionRecord>} records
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

function testHeroXpProgressionFloors1To13() {
  const rng = new PseudoRandomGenerator(12345, 0x6D2B79F5);
  const lootRng = new PseudoRandomGenerator(12345, 0x6D2B79F5);
  const mobsPerFloor = Math.round(29.4 * 4);
  const hero = new Player(0, 0, 'hero');
  const expectations = [
    { floor: 1, equippedHitsToKillHeroTopTier: [12.0, 14.0], equippedHitsToKillMob: [8.0, 10.0] },
    { floor: 2, equippedHitsToKillHeroTopTier: [14.0, 22.0], equippedHitsToKillMob: [7.0, 9.0] },
    { floor: 3, equippedHitsToKillHeroTopTier: [14.0, 22.0], equippedHitsToKillMob: [6.5, 9.0] },
    { floor: 4, equippedHitsToKillHeroTopTier: [16.0, 22.0], equippedHitsToKillMob: [7.0, 9.0] },
    { floor: 5, equippedHitsToKillHeroTopTier: [16.0, 22.0], equippedHitsToKillMob: [7.5, 9.5] },
    { floor: 6, equippedHitsToKillHeroTopTier: [16.0, 22.0], equippedHitsToKillMob: [8.0, 10.0] },
    { floor: 7, equippedHitsToKillHeroTopTier: [15.0, 21.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 8, equippedHitsToKillHeroTopTier: [14.0, 20.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 9, equippedHitsToKillHeroTopTier: [13.0, 19.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 10, equippedHitsToKillHeroTopTier: [10.0, 16.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 11, equippedHitsToKillHeroTopTier: [12.0, 18.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 12, equippedHitsToKillHeroTopTier: [12.0, 18.0], equippedHitsToKillMob: [8.5, 12.0] },
    { floor: 13, equippedHitsToKillHeroTopTier: [12.0, 18.0], equippedHitsToKillMob: [9.0, 15.0] }
  ].map((spec) => new FloorExpectation(spec));
  let cumulativeXp = 0;
  let cumulativeGold = 0;
  /** @type {!Array<!FloorProgressionRecord>} */
  const records = [];
  for (let floor = 1; floor <= 13; floor++) {
    const enteringLevel = hero.level;
    const enteringMaxHp = hero.maxHp;
    const enteringBaseDamage = hero.damage;

    const equippedHero = buildEquippedHeroForFloor(enteringLevel, floor);
    const eqStats = getEffectiveStats(equippedHero);

    const pool = Object.values(ENEMY_TYPES).filter((c) => !c.isBoss && isInFloorRange(c.floorRange, floor));
    const bossConfig = Object.values(ENEMY_TYPES).find((c) => c.isBoss && isInFloorRange(c.floorRange, floor)) || null;
    let floorXp = 0;
    let floorGold = 0;
    let totalMobHp = 0;
    let totalMobDamage = 0;
    for (let i = 0; i < mobsPerFloor; i++) {
      const mob = pool[rng.int(0, pool.length - 1)];
      floorXp += mob.xpValue;
      totalMobHp += mob.baseHp;
      totalMobDamage += mob.baseDamage;
      hero.gainXp(mob.xpValue);
      floorGold += rollFloorGoldForEnemy(mob.kind, lootRng, floor);
    }
    if (bossConfig) {
      floorXp += bossConfig.xpValue;
      hero.gainXp(bossConfig.xpValue);
      floorGold += rollFloorGoldForEnemy(bossConfig.kind, lootRng, floor);
    }
    cumulativeXp += floorXp;
    cumulativeGold += floorGold;

    const avgMobHp = totalMobHp / mobsPerFloor;
    const avgMobDamage = totalMobDamage / mobsPerFloor;
    const heroTtkBaselineHp = 100;
    const unequippedHitsToKillHero = Math.round((enteringMaxHp / avgMobDamage) * 10) / 10;
    const unequippedHitsTo100Dmg = Math.round((heroTtkBaselineHp / avgMobDamage) * 10) / 10;
    const unequippedHitsToKillMob = Math.round((avgMobHp / enteringBaseDamage) * 10) / 10;

    const eqMobDmgTaken = Math.max(1, avgMobDamage - eqStats.defense);
    const eqAvgHeroDmg = (eqStats.baseDamage + (eqStats.damageBonusMin + eqStats.damageBonusMax) / 2) *
      (1 + (eqStats.critChance || 0) * 0.75);
    const equippedHitsToKillHero = Math.round((eqStats.maxHp / eqMobDmgTaken) * 10) / 10;
    const equippedHitsTo100Dmg = Math.round((heroTtkBaselineHp / eqMobDmgTaken) * 10) / 10;
    const maxTierStart = Math.max(...pool.map((c) => c.floorRange[0]));
    const topTierMobs = pool.filter((c) => c.floorRange[0] === maxTierStart);
    const avgTopTierMobDamage = topTierMobs.reduce((sum, c) => sum + c.baseDamage, 0) / topTierMobs.length;
    const eqTopTierMobDmgTaken = Math.max(1, avgTopTierMobDamage - eqStats.defense);
    const equippedHitsToKillHeroTopTier = Math.round((eqStats.maxHp / eqTopTierMobDmgTaken) * 10) / 10;
    const equippedHitsTo100DmgTopTier = Math.round((heroTtkBaselineHp / eqTopTierMobDmgTaken) * 10) / 10;
    const equippedHitsToKillMob = Math.round((avgMobHp / eqAvgHeroDmg) * 10) / 10;

    const record = new FloorProgressionRecord({
      floor,
      enteringLevel,
      floorXp,
      cumulativeXp,
      floorGold,
      cumulativeGold,
      heroLevel: hero.level,
      heroMaxHp: hero.maxHp,
      heroBaseDamage: hero.damage,
      avgMobHp: Math.round(avgMobHp),
      avgMobDamage: Math.round(avgMobDamage * 10) / 10,
      avgTopTierMobDamage: Math.round(avgTopTierMobDamage * 10) / 10,
      unequippedHitsToKillHero,
      unequippedHitsTo100Dmg,
      unequippedHitsToKillMob,
      equippedHitsToKillHero,
      equippedHitsToKillHeroTopTier,
      equippedHitsTo100Dmg,
      equippedHitsTo100DmgTopTier,
      equippedHitsToKillMob,
      bossKind: bossConfig ? bossConfig.kind : null,
      bossHp: bossConfig ? bossConfig.baseHp : 0,
      bossDamage: bossConfig ? bossConfig.baseDamage : 0
    });
    records.push(record);
  }
  console.log('FLOOR_PROGRESSION_RECORDS:', JSON.stringify(records));
  console.log('FLOOR_PROGRESSION_TABLE:\n' + formatFloorProgressionMarkdownTable(records));
  console.log('EQUIPPED_TOP_DIE_TABLE:\n' + formatEquippedTopDieSummaryTable(records));
  console.log('BOSS_STATS_TABLE:\n' + formatBossStatsTable());
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const floor = record.floor;
    expectations[floor - 1].verify(record);
    assert(record.avgMobHp > 0 && record.avgMobDamage > 0, `floor ${floor} should have positive mob stats`);
    if (floor > 1) {
      assert(
        record.avgMobDamage > records[floor - 2].avgMobDamage,
        `floor ${floor} avgMobDamage (${record.avgMobDamage}) should exceed floor ${floor - 1} (${records[floor - 2].avgMobDamage})`
      );
    }
  }
}

/**
 * Computes a deterministic base stat score for monotonicity checks.
 * @param {!Object} item
 * @return {number}
 */
function scoreItemForBalance(item) {
  const s = item['stats'] || {};
  const avgDmg = (s['damageBonusMin'] !== undefined && s['damageBonusMax'] !== undefined)
    ? ((s['damageBonusMin'] || 0) + (s['damageBonusMax'] || 0)) / 2
    : (s['damageBonus'] || 0);
  return avgDmg * 5 + (s['defense'] || 0) * 6 + Math.floor((s['maxHp'] || 0) / 2) +
    Math.floor((s['maxMp'] || 0) / 3) + Math.round((s['critChance'] || 0) * 100) * 2 +
    (s['hpRegen'] || 0) * 10 + (s['mpRegen'] || 0) * 8;
}

function testGradeItemMonotonicity() {
  const slots = [WEAPONS, ARMOR, HELMETS, PANTS, SHIELDS, AMULETS];
  for (let s = 0; s < slots.length; s++) {
    const list = slots[s];
    for (const grade of ['fine', 'exquisite', 'masterwork']) {
      const items = list.filter((item) => item['grade'] === grade);
      for (let i = 1; i < items.length; i++) {
        const prevScore = scoreItemForBalance(items[i - 1]);
        const currScore = scoreItemForBalance(items[i]);
        assert(
          currScore > prevScore,
          `Expected ${grade} ${items[i].name} (${currScore}) > ${items[i - 1].name} (${prevScore})`
        );
      }
    }
  }
}

function testOrdinaryWeaponMonotonicity() {
  const weapons = WEAPONS.filter((item) => item['grade'] === 'ordinary');
  for (let i = 1; i < weapons.length; i++) {
    const prevScore = scoreItemForBalance(weapons[i - 1]);
    const currScore = scoreItemForBalance(weapons[i]);
    assert(
      currScore > prevScore,
      `Expected ordinary weapon ${weapons[i].name} (${currScore}) > ${weapons[i - 1].name} (${prevScore})`
    );
  }
}

export function runGameBalanceTests() {
  testHeroXpProgressionFloors1To13();
  testGradeItemMonotonicity();
  testOrdinaryWeaponMonotonicity();
}
