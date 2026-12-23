/**
 * DRPG — Tutorial Dungeon
 * 4-room tutorial level: start room -> loot room -> buffer room -> goblin + up staircase.
 */
import { DungeonMap, MAP_COLS, MAP_ROWS } from './map.js';
import { FloorState } from './floor_state.js';
import { Room, TILE_SIZE } from './room.js';
import { TileObject } from './tile_object.js';
import { createEnemy } from './entities.js';
import { LootItem } from './loot_item.js';
import { WEAPONS } from './data/weapons.js';
import { Weapon } from './weapon.js';

/** @return {!FloorState} */
export function buildTutorialDungeon() {
  const map = new DungeonMap(MAP_COLS, MAP_ROWS, 1, 0x13579BDF);
  map.initWallGrid();
  map.rooms = [];
  map.torches = [];
  map.objects = [];

  const startRoom = new Room(42, 42, 7, 7);
  const lootRoom = new Room(51, 42, 7, 7);
  const bufferRoom = new Room(60, 42, 7, 7);
  const goalRoom = new Room(69, 42, 7, 7);
  const rooms = [startRoom, lootRoom, bufferRoom, goalRoom];

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    map.carveRoom(room);
    map.rooms.push(room);
    map.addTorch(room.cx * TILE_SIZE + TILE_SIZE / 2, room.y * TILE_SIZE + 8);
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

  map.stairsPosition = null;
  map.upStairsPosition = {
    x: (goalRoom.x + goalRoom.w - 2) * TILE_SIZE + TILE_SIZE / 2,
    y: goalRoom.cy * TILE_SIZE + TILE_SIZE / 2
  };
  map.markTileIndestructible(goalRoom.y - 1, goalRoom.x + goalRoom.w - 2);

  const lootDrop = new LootItem(
    lootRoom.cx * TILE_SIZE + TILE_SIZE / 2,
    lootRoom.cy * TILE_SIZE + TILE_SIZE / 2,
    'equipment',
    1
  );
  lootDrop.equipment = new Weapon(WEAPONS[1]);

  const enemies = [
    createEnemy(
      goalRoom.cx * TILE_SIZE + TILE_SIZE / 2,
      goalRoom.cy * TILE_SIZE + TILE_SIZE / 2,
      'goblin',
      1
    )
  ];
  return new FloorState(map, enemies, [], [lootDrop]);
}
