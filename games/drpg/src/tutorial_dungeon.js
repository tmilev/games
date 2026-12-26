/**
 * DRPG — Tutorial Dungeon
 * 4-room tutorial level: start room -> loot room -> buffer room -> goblin + up staircase.
 */
import { DungeonMap, Tile, MAP_COLS, MAP_ROWS } from './map.js';
import { FloorState } from './floor_state.js';
import { Room, TILE_SIZE } from './room.js';
import { TileObject } from './tile_object.js';
import { createEnemy } from './entities.js';
import { LootItem } from './loot_item.js';
import { Weapon } from './weapon.js';
import { HERO_QUOTES, HeroQuote } from './data/hero_quotes.js';
import { SPELL_FIREBALL } from './data/spells.js';

/**
 * @typedef {{
 *   active: boolean,
 *   moveAttackCompleted: boolean,
 *   swordPickedUp: boolean,
 *   spellbookPickedUp: boolean,
 *   swordEquipped: boolean,
 *   spellLearned: boolean,
 *   closeInventoryPrompted: boolean,
 *   inventoryClosedAfterReady: boolean,
 *   spellCast: boolean
 * }}
 */
export let TutorialState;

/** @return {!TutorialState} */
export function createTutorialState() {
  return {
    active: false,
    moveAttackCompleted: false,
    swordPickedUp: false,
    spellbookPickedUp: false,
    swordEquipped: false,
    spellLearned: false,
    closeInventoryPrompted: false,
    inventoryClosedAfterReady: false,
    spellCast: false
  };
}

/**
 * @param {!TutorialState} tutorial
 * @param {function(!HeroQuote): void} showQuote
 */
function maybePromptCloseInventory(tutorial, showQuote) {
  if (tutorial.closeInventoryPrompted || !tutorial.swordEquipped || !tutorial.spellLearned) {
    return;
  }
  tutorial.closeInventoryPrompted = true;
  showQuote(HERO_QUOTES['TUTORIAL_CLOSE_INVENTORY']);
}

/**
 * @param {!TutorialState} tutorial
 * @param {string} itemKind
 * @param {function(!HeroQuote): void} showQuote
 */
export function onTutorialLootCollected(tutorial, itemKind, showQuote) {
  if (!tutorial.swordPickedUp && itemKind === 'equipment') {
    tutorial.swordPickedUp = true;
    showQuote(HERO_QUOTES['TUTORIAL_EQUIP_SWORD']);
  } else if (!tutorial.spellbookPickedUp && itemKind === 'spellbook_fireball') {
    tutorial.spellbookPickedUp = true;
    showQuote(HERO_QUOTES['TUTORIAL_LEARN_SPELL']);
  }
}

/**
 * @param {!TutorialState} tutorial
 * @param {string} slot
 * @param {function(!HeroQuote): void} showQuote
 */
export function onTutorialItemEquipped(tutorial, slot, showQuote) {
  if (!tutorial.swordEquipped && slot === 'weapon') {
    tutorial.swordEquipped = true;
    maybePromptCloseInventory(tutorial, showQuote);
  }
}

/**
 * @param {!TutorialState} tutorial
 * @param {?string} spellId
 * @param {function(!HeroQuote): void} showQuote
 */
export function onTutorialSpellLearned(tutorial, spellId, showQuote) {
  if (!tutorial.spellLearned && spellId === SPELL_FIREBALL) {
    tutorial.spellLearned = true;
    maybePromptCloseInventory(tutorial, showQuote);
  }
}

/**
 * @param {!TutorialState} tutorial
 * @param {boolean} isOpen
 * @param {function(!HeroQuote): void} showQuote
 */
export function onTutorialInventoryToggled(tutorial, isOpen, showQuote) {
  if (!isOpen && tutorial.closeInventoryPrompted && !tutorial.inventoryClosedAfterReady) {
    tutorial.inventoryClosedAfterReady = true;
    showQuote(HERO_QUOTES['TUTORIAL_FIGHT_GOBLIN']);
  }
}

/**
 * @param {!TutorialState} tutorial
 * @param {boolean} leftDown
 * @param {boolean} spaceDown
 * @param {function(!HeroQuote): void} showQuote
 */
export function onTutorialMoveInput(tutorial, leftDown, spaceDown, showQuote) {
  if (!tutorial.moveAttackCompleted && leftDown && spaceDown) {
    tutorial.moveAttackCompleted = true;
    showQuote(HERO_QUOTES['TUTORIAL_MASTERED']);
  }
}

/**
 * @param {!TutorialState} tutorial
 * @param {string} spellId
 * @param {function(!HeroQuote): void} showQuote
 */
export function onTutorialSpellCast(tutorial, spellId, showQuote) {
  if (!tutorial.spellCast && spellId === SPELL_FIREBALL) {
    tutorial.spellCast = true;
    showQuote(HERO_QUOTES['TUTORIAL_CAST_SPELL']);
  }
}

/** @return {!FloorState} */
export function buildTutorialDungeon() {
  const map = new DungeonMap(MAP_COLS, MAP_ROWS, 1, 0x13579BDF);
  map.initWallGrid();
  map.rooms = [];
  map.torches = [];
  map.objects = [];
  map.flatObjects = [];

  const startRoom = new Room(42, 42, 7, 7);
  const lootRoom = new Room(51, 42, 7, 7);
  const bufferRoom = new Room(60, 42, 7, 7);
  const goalRoom = new Room(69, 42, 7, 7);
  const rooms = [startRoom, lootRoom, bufferRoom, goalRoom];

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    map.carveRoom(room);
    map.rooms.push(room);
    map.addTorch(room.cx * TILE_SIZE + TILE_SIZE / 2, room.y * TILE_SIZE + 8, 0);
    if (i > 0) {
      map.carveCorridor(rooms[i - 1].cx, rooms[i - 1].cy, room.cx, room.cy);
    }
  }

  const doorCols = [startRoom.x + startRoom.w, bufferRoom.x + bufferRoom.w];
  const doorRow = startRoom.cy;
  for (let i = 0; i < doorCols.length; i++) {
    const doorCol = doorCols[i];
    map.placeTileObject(new TileObject(
      'door',
      doorCol * TILE_SIZE + TILE_SIZE / 2,
      doorRow * TILE_SIZE + TILE_SIZE / 2,
      [[doorRow, doorCol]],
      Math.PI / 2
    ));
  }

  const upRow = goalRoom.y;
  const upCol = goalRoom.x + goalRoom.w - 2;
  map.tiles[upRow][upCol] = new Tile(0, false);
  map.tiles[upRow - 1][upCol] = new Tile(1, false);
  map.tiles[upRow][upCol - 1] = new Tile(1, false);
  map.tiles[upRow][upCol + 1] = new Tile(1, false);
  map.tiles[upRow + 1][upCol] = new Tile(0, false);
  map.markTileIndestructible(upRow - 1, upCol);
  map.markTileIndestructible(upRow, upCol - 1);
  map.markTileIndestructible(upRow, upCol + 1);
  map.stairsPosition = null;
  map.upStairsPosition = {
    x: upCol * TILE_SIZE + TILE_SIZE / 2,
    y: upRow * TILE_SIZE + TILE_SIZE / 2
  };

  const lootCenterX = lootRoom.cx * TILE_SIZE + TILE_SIZE / 2;
  const lootCenterY = lootRoom.cy * TILE_SIZE + TILE_SIZE / 2;
  const lootDrop = new LootItem(lootCenterX - 24, lootCenterY, 'equipment', 1);
  lootDrop.equipment = new Weapon({
    id: 'tutorial_doomblade',
    name: 'Totally Balanced Tutorial Blade',
    icon: 'weapon_sunblade.png',
    rarity: 'legendary',
    floorRange: [1, 1],
    stats: { damageBonusMin: 20, damageBonusMax: 25, defense: 10, maxHp: 0, maxMp: 0, critChance: 0.25 }
  });
  const spellbookDrop = new LootItem(lootCenterX + 24, lootCenterY, 'spellbook_fireball', 1);

  const enemies = [
    createEnemy(
      goalRoom.cx * TILE_SIZE + TILE_SIZE / 2,
      goalRoom.cy * TILE_SIZE + TILE_SIZE / 2,
      'goblin',
      1
    )
  ];
  return new FloorState(map, enemies, [], [lootDrop, spellbookDrop]);
}
