/**
 * DRPG — Test Dungeon
 * Sandbox level for testing doors, furniture, lighting, and spellbook drops.
 * Enable via USE_TEST_DUNGEON = true or ?test=1 in the URL.
 */

import { DungeonMap, MAP_COLS, MAP_ROWS, MAX_FLOOR_NUMBER, Tile } from './map.js';
import { FloorState } from './floor_state.js';
import { Room, TILE_SIZE } from './room.js';
import { TileObject } from './tile_object.js';
import { createEnemy } from './entities.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { FINAL_BOSS_ROOM_SPEC, OPTIONAL_CUSTOM_ROOMS } from './data/room_specs.js';
import { LootItem } from './loot_item.js';
import { WEAPONS } from './data/weapons.js';
import { ARMOR } from './data/armor.js';
import { SHIELDS } from './data/shields.js';
import { AMULETS } from './data/amulets.js';
import { Weapon } from './weapon.js';
import { Armor, Shield, Amulet } from './equipment.js';

const locationSearch = (typeof globalThis !== 'undefined' && globalThis.location) ? globalThis.location.search : '';
const urlParams = new URLSearchParams(locationSearch);

export const USE_TEST_DUNGEON = urlParams.get('test') === 'auto' || urlParams.get('test') === 'manual';

/**
 * Parses the optional `?lvl=<N>` URL parameter for test mode, or returns null when omitted.
 * @return {?number}
 */
function parseTestLevel() {
  const raw = urlParams.get('lvl');
  if (raw === null || raw === '') {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_FLOOR_NUMBER) {
    return null;
  }
  return parsed;
}

/** @const {?number} */
export const TEST_START_LVL = parseTestLevel();

/**
 * Creates the OP Test Sword weapon used in manual test runs.
 * @return {!Weapon}
 */
export function createOpTestSword() {
  return new Weapon({
    id: 'rare_iron_sword',
    name: 'OP Test Sword',
    icon: WEAPONS[1].icon,
    rarity: 'legendary',
    floorRange: WEAPONS[1].floorRange,
    cleaveTargets: 7,
    stats: { ...WEAPONS[1].stats, damageBonusMin: 9999, damageBonusMax: 9999, defense: 9999, hpRegen: 999, mpRegen: 999 }
  });
}

/** @return {!FloorState} */
export function buildTestDungeon() {
  const map = new DungeonMap(MAP_COLS, MAP_ROWS, MAX_FLOOR_NUMBER, 0x6D2B79F5);
  const enemies = [];
  const loot = [];
  map.initWallGrid();
  map.rooms = [];
  map.torches = [];
  map.objects = [];
  map.flatObjects = [];

  const r1 = new Room(46, 38, 14, 10);
  const r2 = new Room(62, 40, 8, 8);
  const r3 = new Room(36, 50, 34, 24);
  const r4 = new Room(36, 39, 8, 8);
  map.carveRoom(r1);
  map.carveRoom(r2);
  map.carveRoom(r3);
  map.carveRoom(r4);
  map.carveCorridor(r1.cx, r1.cy, r2.cx, r2.cy);
  map.carveCorridor(r1.cx, r1.cy, r3.cx, r3.cy);
  map.carveCorridor(r4.cx, r4.cy, r1.cx, r1.cy);
  map.carveCorridor(r4.cx, r4.cy, r4.x - 3, r4.cy);
  map.carveCorridor(r4.cx, r4.cy, r4.cx, r4.y - 3);
  map.carveCorridor(r4.cx, r4.cy, r4.cx, r4.y + r4.h + 2);
  map.rooms.push(r1, r2, r3, r4);

  // Torches
  map.torches.push({ x: (r1.x + 2) * TILE_SIZE + TILE_SIZE / 2, y: r1.y * TILE_SIZE + 8, angle: 0 });
  map.torches.push({ x: (r1.x + 10) * TILE_SIZE + TILE_SIZE / 2, y: r1.y * TILE_SIZE + 8, angle: 0 });
  map.torches.push({ x: (r2.x + 3) * TILE_SIZE + TILE_SIZE / 2, y: r2.y * TILE_SIZE + 8, angle: 0 });

  // Bookshelf, table, chairs, and a closed door between rooms
  map.placeTileObject(new TileObject('bookshelf', (r1.x + 4) * TILE_SIZE + TILE_SIZE / 2, r1.y * TILE_SIZE + TILE_SIZE / 2, [[r1.y, r1.x + 4]]));
  map.placeTileObject(new TileObject('bookshelf', (r1.cx - 2) * TILE_SIZE + TILE_SIZE / 2, (r1.cy - 2) * TILE_SIZE + TILE_SIZE / 2, [[r1.cy - 2, r1.cx - 2]]));
  map.placeTileObject(new TileObject('bookshelf', (r1.cx - 1) * TILE_SIZE + TILE_SIZE / 2, (r1.cy - 2) * TILE_SIZE + TILE_SIZE / 2, [[r1.cy - 2, r1.cx - 1]]));
  for (let dy = 1; dy <= 4; dy++) {
    map.tiles[r1.y - dy][r1.x + 3] = new Tile(0);
    map.tiles[r1.y - dy][r1.x] = new Tile(0);
  }
  map.placeTileObject(new TileObject('table', (r1.x + 3) * TILE_SIZE + TILE_SIZE / 2, (r1.y + 4) * TILE_SIZE + TILE_SIZE / 2, [[r1.y + 4, r1.x + 3]]));
  map.placeTileObject(new TileObject('chair', (r1.x + 2) * TILE_SIZE + TILE_SIZE / 2, (r1.y + 4) * TILE_SIZE + TILE_SIZE / 2, [[r1.y + 4, r1.x + 2]], -Math.PI / 2));
  map.placeTileObject(new TileObject('table', (r1.x + 10) * TILE_SIZE + TILE_SIZE / 2, (r1.y + 1) * TILE_SIZE + TILE_SIZE / 2, [[r1.y + 1, r1.x + 10]]));
  map.placeTileObject(new TileObject('chair', (r1.x + 9) * TILE_SIZE + TILE_SIZE / 2, (r1.y + 1) * TILE_SIZE + TILE_SIZE / 2, [[r1.y + 1, r1.x + 9]], Math.PI / 2));
  map.placeTileObject(new TileObject('chair', (r1.x + 11) * TILE_SIZE + TILE_SIZE / 2, (r1.y + 1) * TILE_SIZE + TILE_SIZE / 2, [[r1.y + 1, r1.x + 11]], -Math.PI / 2));
  const testLectern = new TileObject('lectern', (r1.x + 2) * TILE_SIZE + TILE_SIZE / 2, (r1.y + 1) * TILE_SIZE + TILE_SIZE / 2, [[r1.y + 1, r1.x + 2]]);
  testLectern.loreId = 'floor_13_sanctum_threshold';
  map.placeTileObject(testLectern);
  map.placeTileObject(new TileObject('lever', (r1.x + 7) * TILE_SIZE + TILE_SIZE / 2, (r1.y + 2) * TILE_SIZE + TILE_SIZE / 2, [[r1.y + 2, r1.x + 7]]));
  const testLecternLeft = new TileObject('lectern', r4.cx * TILE_SIZE + TILE_SIZE / 2, r4.cy * TILE_SIZE + TILE_SIZE / 2, [[r4.cy, r4.cx]]);
  testLecternLeft.loreId = 'floor_6_taming_emini';
  map.placeTileObject(testLecternLeft);
  map.placeTileObject(new TileObject('door', 60 * TILE_SIZE + TILE_SIZE / 2, r1.cy * TILE_SIZE + TILE_SIZE / 2, [[r1.cy, 60]], Math.PI / 2));
  map.placeTileObject(new TileObject('door', r1.cx * TILE_SIZE + TILE_SIZE / 2, 48 * TILE_SIZE + TILE_SIZE / 2, [[48, r1.cx]], 0));
  map.placeTileObject(new TileObject('door', (r4.x + r4.w) * TILE_SIZE + TILE_SIZE / 2, r4.cy * TILE_SIZE + TILE_SIZE / 2, [[r4.cy, r4.x + r4.w]], Math.PI / 2));
  map.placeTileObject(new TileObject('door', (r4.x - 1) * TILE_SIZE + TILE_SIZE / 2, r4.cy * TILE_SIZE + TILE_SIZE / 2, [[r4.cy, r4.x - 1]], Math.PI / 2));
  map.placeTileObject(new TileObject('door', r4.cx * TILE_SIZE + TILE_SIZE / 2, (r4.y - 1) * TILE_SIZE + TILE_SIZE / 2, [[r4.y - 1, r4.cx]], 0));
  map.placeTileObject(new TileObject('door', r4.cx * TILE_SIZE + TILE_SIZE / 2, (r4.y + r4.h) * TILE_SIZE + TILE_SIZE / 2, [[r4.y + r4.h, r4.cx]], 0));

  const sanctumPlacement = map.stampRoomSpec(FINAL_BOSS_ROOM_SPEC, 42, 17);
  if (sanctumPlacement.room.connectivityPoints.length > 0) {
    const entry = sanctumPlacement.room.connectivityPoints[Math.max(0, sanctumPlacement.room.connectivityPoints.length - 2)];
    map.carveCorridor(r1.cx, r1.y, entry.col, entry.row);
  }

  // Stamp all 4 non-quest custom workshop/alchemy/foundry rooms in manual test mode
  if (urlParams.get('test') === 'manual') {
    const optionalTestPlacements = [
      { col: 72, row: 39, linkCol: r2.x + r2.w - 1, linkRow: r2.cy },
      { col: 24, row: 39, linkCol: r4.x, linkRow: r4.cy },
      { col: 28, row: 28, linkCol: r4.cx, linkRow: r4.y },
      { col: 62, row: 28, linkCol: r2.cx, linkRow: r2.y },
      { col: 72, row: 50, linkCol: r3.x + r3.w - 1, linkRow: r3.y + 4 },
      { col: 72, row: 61, linkCol: r3.x + r3.w - 1, linkRow: r3.y + 15 },
      { col: 23, row: 50, linkCol: r3.x, linkRow: r3.y + 4 },
      { col: 21, row: 61, linkCol: r3.x, linkRow: r3.y + 15 },
      { col: 45, row: 75, linkCol: r3.cx, linkRow: r3.y + r3.h - 1 },
      { col: 58, row: 75, linkCol: r3.x + r3.w - 4, linkRow: r3.y + r3.h - 1 }
    ];
    for (let i = 0; i < OPTIONAL_CUSTOM_ROOMS.length && i < optionalTestPlacements.length; i++) {
      const pos = optionalTestPlacements[i];
      const placement = map.stampRoomSpec(OPTIONAL_CUSTOM_ROOMS[i], pos.col, pos.row);
      if (placement.room.connectivityPoints.length > 0) {
        const entry = placement.room.connectivityPoints[0];
        map.carveCorridor(pos.linkCol, pos.linkRow, entry.col, entry.row);
      }
    }
  }
  const sanctumBossKinds = ['demonic_master_craftsman', 'demonic_burning_daughter', 'demonic_poisonous_daughter'];
  for (let k = 0; k < sanctumBossKinds.length; k++) {
    const bossKind = sanctumBossKinds[k];
    const points = sanctumPlacement.markers[bossKind] || [];
    for (let i = 0; i < points.length; i++) {
      enemies.push(createEnemy(points[i]['x'], points[i]['y'], bossKind, 1));
    }
  }

  const upRow = r1.y;
  const upCol = r1.x + 12;
  map.tiles[upRow][upCol] = new Tile(0, false);
  map.tiles[upRow - 1][upCol] = new Tile(1, false);
  map.tiles[upRow][upCol - 1] = new Tile(1, false);
  map.tiles[upRow][upCol + 1] = new Tile(1, false);
  map.tiles[upRow + 1][upCol] = new Tile(0, false);
  map.stairsPosition = null;
  map.upStairsPosition = {
    x: upCol * TILE_SIZE + TILE_SIZE / 2,
    y: upRow * TILE_SIZE + TILE_SIZE / 2
  };
  map.markIndestructibleTiles();
  const spawnX = r1.cx * TILE_SIZE + TILE_SIZE / 2;
  const spawnY = r1.cy * TILE_SIZE + TILE_SIZE / 2;

  // Test spellbooks & enemies
  loot.push(new LootItem(spawnX - 48, spawnY + 32, 'spellbook_fireball', 1));
  loot.push(new LootItem(spawnX - 48, spawnY - 32, 'spellbook_fireball', 1));
  loot.push(new LootItem(spawnX + 48, spawnY + 32, 'spellbook_frostnova', 1));

  // Test starting equipment drops
  const starterEquipment = [
    new Weapon(WEAPONS[1]),
    new Armor(ARMOR[0]),
    new Shield(SHIELDS[0]),
    new Amulet(AMULETS[0]),
    createOpTestSword()
  ];
  for (let i = 0; i < starterEquipment.length; i++) {
    const eq = starterEquipment[i];
    const drop = new LootItem(spawnX - 64 + i * 42, spawnY + 72, 'equipment', 1);
    drop.equipment = eq;
    loot.push(drop);
  }
  enemies.push(createEnemy(r2.cx * TILE_SIZE + TILE_SIZE / 2, r2.cy * TILE_SIZE + TILE_SIZE / 2, 'goblin', 1));
  enemies.push(createEnemy(r2.cx * TILE_SIZE + TILE_SIZE / 2 + 48, r2.cy * TILE_SIZE + TILE_SIZE / 2, 'archer', 1));

  // One of each mob type in r3 (below the main character)
  const allKinds = Object.keys(ENEMY_TYPES);
  const mobCols = Math.max(1, Math.floor((r3.w - 2) / 2));
  for (let i = 0; i < allKinds.length; i++) {
    const col = r3.x + 1 + (i % mobCols) * 2;
    const row = r3.y + 1 + Math.floor(i / mobCols) * 2;
    enemies.push(createEnemy(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2, allKinds[i], 1));
  }

  return new FloorState(map, enemies, [], loot);
}
