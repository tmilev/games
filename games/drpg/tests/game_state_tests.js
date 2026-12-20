/**
 * DRPG — GameState Unit Tests
 */
import { GameState, FloorState } from '../src/game_state.js';
import { DungeonMap, Tile, MAP_COLS, MAP_ROWS } from '../src/map.js';
import { Player, Enemy, createEnemy } from '../src/entities.js';
import { LootItem } from '../src/loot_item.js';
import { buildTestDungeon } from '../src/test_dungeon.js';
import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';
import { assert, assertJsonEquals } from './test_utilities.js';

function createGoldenState() {
  const gs = new GameState();
  const map = new DungeonMap(MAP_COLS, MAP_ROWS, 12345);
  map.tiles = Array.from({ length: MAP_ROWS }, () =>
    Array.from({ length: MAP_COLS }, () => new Tile('floor', true))
  );
  map.rooms = [{ x: 2, y: 2, w: 6, h: 6, cx: 5, cy: 5 }];
  map.stairsPosition = { x: 4, y: 4 };
  map.torches = [{ x: 3, y: 3 }];

  const player = new Player(160, 160, 'p1');
  player.floor = 3;
  player.hp = 75;
  player.gold = 250;
  player.kills = 7;
  gs.localPlayerId = 'p1';
  gs.players.set('p1', player);

  const skel = createEnemy(200, 220, 'skeleton', 3);
  skel.hp = 20;
  const corpses = [{ x: 180, y: 190, kind: 'goblin', facingAngle: 2.1 }];
  const loot = [new LootItem(140, 150, 'gold', 42)];
  gs.floorStates.set(3, new FloorState(map, [skel], corpses, loot));
  gs.projectiles = [{ x: 10, y: 10 }];
  return gs;
}

function testFloorStateSaveAndRestore() {
  const gs = createGoldenState();
  const player = gs.players.get('p1');

  gs.projectiles = [{ x: 99, y: 99 }];

  const restored = gs.restoreFloorState(3, player);
  assert(restored === true, 'restoreFloorState should return true for saved floor');
  const fs3 = gs.getFloorState(3);
  assert(fs3 && fs3.enemies.length === 1 && fs3.enemies[0].kind === 'skeleton', 'enemies stored on floor 3');
  assert(fs3.corpses.length === 1 && fs3.corpses[0].kind === 'goblin', 'corpses stored on floor 3');
  assert(fs3.loot.length === 1 && fs3.loot[0].amount === 42, 'loot stored on floor 3');
  assert(gs.projectiles.length === 0, 'projectiles cleared on restore');
  assert(gs.restoreFloorState(99, player) === false, 'missing floor returns false');
}

function testSerializeAndLoadGoldenState() {
  const gs = createGoldenState();
  const player = gs.players.get('p1');
  const serialized = gs.serializeSaveStateLocally(true);
  assert(serialized.localPlayerId === 'p1', 'serialized localPlayerId');
  assert(serialized.inventoryOpen === true, 'serialized inventoryOpen');
  const netSerialized = gs.serializeSaveStateForNetwork();
  assert(!('localPlayerId' in netSerialized), 'network snapshot must not include localPlayerId');
  assert(serialized.floors[3].corpses.length === 1, 'serialized corpses');

  const gs2 = new GameState();
  gs2.loadSaveState(serialized, 'p1');
  const p2 = gs2.players.get('p1');
  assert(p2 && p2.hp === 75 && p2.gold === 250 && p2.kills === 7, 'player restored');
  const fs2 = gs2.getFloorState(3);
  assert(fs2 && fs2.enemies.length === 1 && fs2.enemies[0].hp === 20, 'enemies restored');
  assert(fs2.corpses.length === 1 && fs2.corpses[0].facingAngle === 2.1, 'corpses restored');
  assert(fs2.loot.length === 1 && fs2.loot[0].amount === 42, 'loot restored');
  assert(fs2.map.rooms.length === 1 && fs2.map.stairsPosition.x === 4, 'map restored');

  const gs3 = new GameState();
  const p2Connected = new Player(30, 40, 'p2');
  const p3Disconnected = new Player(50, 60, 'p3');
  gs.players.set('p2', p2Connected);
  gs.disconnectedPlayers.set('p3', p3Disconnected);
  const multiSaved = gs.serializeSaveStateLocally(false);
  assert(multiSaved.players.length === 1 && multiSaved.players[0].id === 'p1', 'local save keeps only local player in players');
  assert(multiSaved.disconnectedPlayers.length === 2, 'local save stores non-local and disconnected players in disconnectedPlayers');
  gs3.loadSaveState(multiSaved, 'p1');
  assert(gs3.players.size === 1 && gs3.players.has('p1'), 'loaded state has only local player active');
  assert(gs3.disconnectedPlayers.size === 2 && gs3.disconnectedPlayers.has('p2') && gs3.disconnectedPlayers.has('p3'), 'loaded state restores non-local players as disconnected');
}

function testFullMapJsonRoundTrip() {
  const gs = createGoldenState();
  const fs3 = gs.getFloorState(3);
  fs3.map.houses = [{ x: 10, y: 10, w: 4, h: 4 }];
  fs3.map.objects = [{ type: 'chest', x: 5, y: 5 }];
  const player = gs.players.get('p1');
  const json = JSON.parse(JSON.stringify(gs.serializeSaveStateLocally(false)));
  const m = json.floors[3].map;
  assert(typeof m.seed === 'number' && m.seed === 12345, 'map.seed preserved');
  assert(m.mapSeed && typeof m.mapSeed.state === 'number', 'map.mapSeed preserved');
  assert(Array.isArray(m.tiles) && m.tiles.length === 1, 'map.tiles RLE row count');
  assert(m.tiles[0].repeat === MAP_ROWS - 1 && m.tiles[0].row.length === 1, 'map.tiles[0] RLE entry');
  assert(m.tiles[0].row[0].type === 'floor' && m.tiles[0].row[0].explored === true && m.tiles[0].row[0].repeat === MAP_COLS - 1, 'map.tiles[0].row[0] RLE entry');
  assert(Array.isArray(m.rooms) && m.rooms.length === 1 && m.rooms[0].cx === 5, 'map.rooms preserved');
  assert(m.stairsPosition && m.stairsPosition.x === 4 && m.stairsPosition.y === 4, 'map.stairsPosition preserved');
  assert(Array.isArray(m.houses) && m.houses.length === 1 && m.houses[0].w === 4, 'map.houses preserved');
  assert(Array.isArray(m.torches) && m.torches.length === 1 && m.torches[0].x === 3, 'map.torches preserved');
  assert(Array.isArray(m.objects) && m.objects.length === 1 && m.objects[0].type === 'chest', 'map.objects preserved');
}

function testDungeonGoldenJson() {
  const savedNextEnemyId = Enemy.nextId;
  Enemy.nextId = 1;
  const gs = new GameState();
  const fs1 = buildTestDungeon();
  Enemy.nextId = Math.max(savedNextEnemyId, Enemy.nextId);
  fs1.map.pseudoRandomGenerator = PseudoRandomGenerator.deserialize({ state: 42, increment: 1 });
  gs.floorStates.set(1, fs1);
  gs.randomGenerator = PseudoRandomGenerator.deserialize(GOLDEN_DUNGEON_STATE.lootSeed);
  const player = new Player(0, 0, 'p1');
  player.floor = 1;
  gs.localPlayerId = 'p1';
  gs.players.set('p1', player);

  const actualObject = JSON.parse(JSON.stringify(gs.serializeSaveStateLocally(false)));
  window.__actualGolden = actualObject;
  assertJsonEquals(actualObject, GOLDEN_DUNGEON_STATE, 'full test dungeon JSON matches golden snapshot');
}

export function runGameStateTests() {
  testFloorStateSaveAndRestore();
  testSerializeAndLoadGoldenState();
  testFullMapJsonRoundTrip();
  testDungeonGoldenJson();
}

const GOLDEN_DUNGEON_STATE = {
  "inventoryOpen": false,
  "localPlayerId": "p1",
  "players": [
    {
      "id": "p1",
      "floor": 1,
      "x": 0,
      "y": 0,
      "hp": 100,
      "maxHp": 100,
      "mp": 60,
      "maxMp": 60,
      "level": 1,
      "xp": 0,
      "xpToNext": 50,
      "gold": 0,
      "kills": 0,
      "potions": 2,
      "manaPotions": 2,
      "knownSpells": [],
      "activeSpell": null,
      "inventory": [],
      "equipped": {
        "weapon": null,
        "armor": null,
        "ring": null,
        "amulet": null
      }
    }
  ],
  "disconnectedPlayers": [],
  "lootSeed": {
    "state": 999,
    "increment": 2368228343
  },
  "floors": {
    "1": {
      "map": {
        "seed": 1,
        "mapSeed": {
          "state": 42,
          "increment": 1
        },
        "tiles": [
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 119
              }
            ],
            "repeat": 33
          },
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 45
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 1
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 69
              }
            ],
            "repeat": 1
          },
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 39
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 4
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 1
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 69
              }
            ],
            "repeat": 1
          },
          [
            {
              "type": 1,
              "explored": false,
              "repeat": 39
            },
            {
              "type": 0,
              "explored": false
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 4
            },
            {
              "type": 0,
              "explored": false,
              "repeat": 13
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 59
            }
          ],
          [
            {
              "type": 1,
              "explored": false,
              "repeat": 35
            },
            {
              "type": 0,
              "explored": false,
              "repeat": 7
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 1
            },
            {
              "type": 0,
              "explored": false,
              "repeat": 13
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 59
            }
          ],
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 35
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 7
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 1
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 13
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 1
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 7
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 49
              }
            ],
            "repeat": 2
          },
          [
            {
              "type": 1,
              "explored": false,
              "repeat": 32
            },
            {
              "type": 0,
              "explored": false,
              "repeat": 36
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 49
            }
          ],
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 35
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 7
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 1
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 13
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 1
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 7
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 49
              }
            ],
            "repeat": 2
          },
          [
            {
              "type": 1,
              "explored": false,
              "repeat": 39
            },
            {
              "type": 0,
              "explored": false
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 4
            },
            {
              "type": 0,
              "explored": false,
              "repeat": 13
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 1
            },
            {
              "type": 0,
              "explored": false,
              "repeat": 7
            },
            {
              "type": 1,
              "explored": false,
              "repeat": 49
            }
          ],
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 39
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 13
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 63
              }
            ],
            "repeat": 1
          },
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 49
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 9
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 59
              }
            ],
            "repeat": 15
          },
          {
            "row": [
              {
                "type": 1,
                "explored": false,
                "repeat": 119
              }
            ],
            "repeat": 23
          }
        ],
        "rooms": [
          {
            "x": 46,
            "y": 38,
            "w": 14,
            "h": 10,
            "cx": 53,
            "cy": 43
          },
          {
            "x": 62,
            "y": 40,
            "w": 8,
            "h": 8,
            "cx": 66,
            "cy": 44
          },
          {
            "x": 50,
            "y": 50,
            "w": 10,
            "h": 16,
            "cx": 55,
            "cy": 58
          },
          {
            "x": 36,
            "y": 39,
            "w": 8,
            "h": 8,
            "cx": 40,
            "cy": 43
          }
        ],
        "stairsPosition": {
          "x": 3192,
          "y": 2136
        },
        "upStairsPosition": null,
        "houses": [],
        "torches": [
          {
            "x": 2328,
            "y": 1832
          },
          {
            "x": 2568,
            "y": 1832
          },
          {
            "x": 3144,
            "y": 1928
          }
        ],
        "objects": [
          {
            "kind": "bookshelf",
            "x": 2424,
            "y": 1848,
            "tileIndices": [
              [
                38,
                50
              ]
            ],
            "angle": 0,
            "w": 42,
            "h": 22,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "bookshelf",
            "x": 2472,
            "y": 1992,
            "tileIndices": [
              [
                41,
                51
              ]
            ],
            "angle": 0,
            "w": 42,
            "h": 22,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "bookshelf",
            "x": 2520,
            "y": 1992,
            "tileIndices": [
              [
                41,
                52
              ]
            ],
            "angle": 0,
            "w": 42,
            "h": 22,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "table",
            "x": 2376,
            "y": 2040,
            "tileIndices": [
              [
                42,
                49
              ]
            ],
            "angle": 0,
            "w": 36,
            "h": 28,
            "solid": true,
            "blocksLight": false,
            "destructible": true,
            "hp": 20,
            "maxHp": 20,
            "extrudeFactor": 0.15,
            "isOpen": false
          },
          {
            "kind": "chair",
            "x": 2328,
            "y": 2040,
            "tileIndices": [
              [
                42,
                48
              ]
            ],
            "angle": -1.5707963267948966,
            "w": 20,
            "h": 20,
            "solid": true,
            "blocksLight": false,
            "destructible": true,
            "hp": 10,
            "maxHp": 10,
            "extrudeFactor": 0.1,
            "isOpen": false
          },
          {
            "kind": "door",
            "x": 2904,
            "y": 2088,
            "tileIndices": [
              [
                43,
                60
              ]
            ],
            "angle": 1.5707963267948966,
            "w": 48,
            "h": 12,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "door",
            "x": 2664,
            "y": 2328,
            "tileIndices": [
              [
                48,
                55
              ]
            ],
            "angle": 0,
            "w": 48,
            "h": 12,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "door",
            "x": 2136,
            "y": 2088,
            "tileIndices": [
              [
                43,
                44
              ]
            ],
            "angle": 1.5707963267948966,
            "w": 48,
            "h": 12,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "door",
            "x": 1704,
            "y": 2088,
            "tileIndices": [
              [
                43,
                35
              ]
            ],
            "angle": 1.5707963267948966,
            "w": 48,
            "h": 12,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "door",
            "x": 1944,
            "y": 1848,
            "tileIndices": [
              [
                38,
                40
              ]
            ],
            "angle": 0,
            "w": 48,
            "h": 12,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          },
          {
            "kind": "door",
            "x": 1944,
            "y": 2280,
            "tileIndices": [
              [
                47,
                40
              ]
            ],
            "angle": 0,
            "w": 48,
            "h": 12,
            "solid": true,
            "blocksLight": true,
            "destructible": false,
            "hp": 0,
            "maxHp": 0,
            "extrudeFactor": 1,
            "isOpen": false
          }
        ]
      },
      "enemies": [
        {
          "id": 1,
          "x": 3192,
          "y": 2136,
          "kind": "goblin",
          "hp": 35,
          "maxHp": 35,
          "damage": 9,
          "speed": 130,
          "xpValue": 18
        },
        {
          "id": 2,
          "x": 3240,
          "y": 2136,
          "kind": "archer",
          "hp": 32,
          "maxHp": 32,
          "damage": 10,
          "speed": 95,
          "xpValue": 20
        },
        {
          "id": 3,
          "x": 2472,
          "y": 2472,
          "kind": "goblin",
          "hp": 35,
          "maxHp": 35,
          "damage": 9,
          "speed": 130,
          "xpValue": 18
        },
        {
          "id": 4,
          "x": 2520,
          "y": 2472,
          "kind": "skeleton",
          "hp": 48,
          "maxHp": 48,
          "damage": 12,
          "speed": 105,
          "xpValue": 22
        },
        {
          "id": 5,
          "x": 2568,
          "y": 2472,
          "kind": "archer",
          "hp": 32,
          "maxHp": 32,
          "damage": 10,
          "speed": 95,
          "xpValue": 20
        },
        {
          "id": 6,
          "x": 2616,
          "y": 2472,
          "kind": "poison_slime",
          "hp": 45,
          "maxHp": 45,
          "damage": 11,
          "speed": 100,
          "xpValue": 24
        },
        {
          "id": 7,
          "x": 2664,
          "y": 2472,
          "kind": "bat",
          "hp": 28,
          "maxHp": 28,
          "damage": 8,
          "speed": 165,
          "xpValue": 16
        },
        {
          "id": 8,
          "x": 2712,
          "y": 2472,
          "kind": "imp",
          "hp": 38,
          "maxHp": 38,
          "damage": 12,
          "speed": 140,
          "xpValue": 22
        },
        {
          "id": 9,
          "x": 2760,
          "y": 2472,
          "kind": "rat",
          "hp": 24,
          "maxHp": 24,
          "damage": 7,
          "speed": 155,
          "xpValue": 14
        },
        {
          "id": 10,
          "x": 2808,
          "y": 2472,
          "kind": "wolf",
          "hp": 68,
          "maxHp": 68,
          "damage": 15,
          "speed": 160,
          "xpValue": 30
        },
        {
          "id": 11,
          "x": 2472,
          "y": 2568,
          "kind": "bandit",
          "hp": 58,
          "maxHp": 58,
          "damage": 13,
          "speed": 135,
          "xpValue": 25
        },
        {
          "id": 12,
          "x": 2520,
          "y": 2568,
          "kind": "boss",
          "hp": 130,
          "maxHp": 130,
          "damage": 18,
          "speed": 95,
          "xpValue": 60
        },
        {
          "id": 13,
          "x": 2568,
          "y": 2568,
          "kind": "charging_beast",
          "hp": 80,
          "maxHp": 80,
          "damage": 18,
          "speed": 175,
          "xpValue": 34
        },
        {
          "id": 14,
          "x": 2616,
          "y": 2568,
          "kind": "ghost",
          "hp": 52,
          "maxHp": 52,
          "damage": 13,
          "speed": 120,
          "xpValue": 26
        },
        {
          "id": 15,
          "x": 2664,
          "y": 2568,
          "kind": "orc",
          "hp": 78,
          "maxHp": 78,
          "damage": 15,
          "speed": 115,
          "xpValue": 30
        },
        {
          "id": 16,
          "x": 2712,
          "y": 2568,
          "kind": "witch",
          "hp": 55,
          "maxHp": 55,
          "damage": 16,
          "speed": 105,
          "xpValue": 30
        },
        {
          "id": 17,
          "x": 2760,
          "y": 2568,
          "kind": "mimic",
          "hp": 70,
          "maxHp": 70,
          "damage": 17,
          "speed": 110,
          "xpValue": 35
        },
        {
          "id": 18,
          "x": 2808,
          "y": 2568,
          "kind": "cultist",
          "hp": 50,
          "maxHp": 50,
          "damage": 14,
          "speed": 110,
          "xpValue": 26
        },
        {
          "id": 19,
          "x": 2472,
          "y": 2664,
          "kind": "lizardman",
          "hp": 68,
          "maxHp": 68,
          "damage": 15,
          "speed": 125,
          "xpValue": 28
        },
        {
          "id": 20,
          "x": 2520,
          "y": 2664,
          "kind": "tentacle",
          "hp": 65,
          "maxHp": 65,
          "damage": 14,
          "speed": 95,
          "xpValue": 28
        },
        {
          "id": 21,
          "x": 2568,
          "y": 2664,
          "kind": "knight",
          "hp": 95,
          "maxHp": 95,
          "damage": 16,
          "speed": 105,
          "xpValue": 36
        },
        {
          "id": 22,
          "x": 2616,
          "y": 2664,
          "kind": "golem",
          "hp": 120,
          "maxHp": 120,
          "damage": 20,
          "speed": 75,
          "xpValue": 42
        },
        {
          "id": 23,
          "x": 2664,
          "y": 2664,
          "kind": "wraith",
          "hp": 72,
          "maxHp": 72,
          "damage": 18,
          "speed": 130,
          "xpValue": 34
        },
        {
          "id": 24,
          "x": 2712,
          "y": 2664,
          "kind": "crypt_overlord",
          "hp": 190,
          "maxHp": 190,
          "damage": 24,
          "speed": 98,
          "xpValue": 90
        },
        {
          "id": 25,
          "x": 2760,
          "y": 2664,
          "kind": "cavern_warlord",
          "hp": 260,
          "maxHp": 260,
          "damage": 30,
          "speed": 102,
          "xpValue": 125
        },
        {
          "id": 26,
          "x": 2808,
          "y": 2664,
          "kind": "obsidian_archon",
          "hp": 340,
          "maxHp": 340,
          "damage": 36,
          "speed": 106,
          "xpValue": 165
        },
        {
          "id": 27,
          "x": 2472,
          "y": 2760,
          "kind": "hell_overlord",
          "hp": 440,
          "maxHp": 440,
          "damage": 44,
          "speed": 110,
          "xpValue": 220
        }
      ],
      "corpses": [],
      "loot": [
        {
          "x": 2520,
          "y": 2120,
          "kind": "spellbook_fireball",
          "amount": 1,
          "equipment": null
        },
        {
          "x": 2520,
          "y": 2056,
          "kind": "spellbook_fireball",
          "amount": 1,
          "equipment": null
        },
        {
          "x": 2616,
          "y": 2120,
          "kind": "spellbook_frostnova",
          "amount": 1,
          "equipment": null
        },
        {
          "x": 2504,
          "y": 2160,
          "kind": "equipment",
          "amount": 1,
          "equipment": {
            "id": "iron_sword",
            "name": "Iron Sword",
            "slot": "weapon",
            "icon": "weapon_iron_sword.png",
            "rarity": "common",
            "floorRange": [1, 3],
            "stats": {
              "damageBonus": 0,
              "damageBonusMin": 4,
              "damageBonusMax": 8,
              "defense": 0,
              "maxHp": 0,
              "maxMp": 0,
              "critChance": 0.03
            }
          }
        },
        {
          "x": 2546,
          "y": 2160,
          "kind": "equipment",
          "amount": 1,
          "equipment": {
            "id": "padded_tunic",
            "name": "Padded Tunic",
            "slot": "armor",
            "icon": "armor_padded_tunic.png",
            "rarity": "common",
            "floorRange": [1, 3],
            "stats": {
              "damageBonus": 0,
              "defense": 1,
              "maxHp": 10,
              "maxMp": 0,
              "critChance": 0
            }
          }
        },
        {
          "x": 2588,
          "y": 2160,
          "kind": "equipment",
          "amount": 1,
          "equipment": {
            "id": "copper_band",
            "name": "Copper Band",
            "slot": "ring",
            "icon": "ring_copper_band.png",
            "rarity": "common",
            "floorRange": [1, 3],
            "stats": {
              "damageBonus": 1,
              "defense": 0,
              "maxHp": 5,
              "maxMp": 0,
              "critChance": 0
            }
          }
        },
        {
          "x": 2630,
          "y": 2160,
          "kind": "equipment",
          "amount": 1,
          "equipment": {
            "id": "bone_charm",
            "name": "Bone Charm",
            "slot": "amulet",
            "icon": "amulet_bone_charm.png",
            "rarity": "common",
            "floorRange": [1, 3],
            "stats": {
              "damageBonus": 0,
              "defense": 0,
              "maxHp": 10,
              "maxMp": 0,
              "critChance": 0
            }
          }
        },
        {
          "x": 2672,
          "y": 2160,
          "kind": "equipment",
          "amount": 1,
          "equipment": {
            "id": "rare_iron_sword",
            "name": "Fine Iron Sword",
            "slot": "weapon",
            "icon": "weapon_iron_sword.png",
            "rarity": "rare",
            "floorRange": [1, 3],
            "stats": {
              "damageBonus": 0,
              "damageBonusMin": 8,
              "damageBonusMax": 12,
              "defense": 0,
              "maxHp": 0,
              "maxMp": 0,
              "critChance": 0.03
            }
          }
        }
      ]
    }
  }
};
