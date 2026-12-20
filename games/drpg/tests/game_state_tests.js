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
          "kind": "goblin_brute",
          "hp": 65,
          "maxHp": 65,
          "damage": 14,
          "speed": 120,
          "xpValue": 30
        },
        {
          "id": 14,
          "x": 2616,
          "y": 2568,
          "kind": "skeleton_knight",
          "hp": 85,
          "maxHp": 85,
          "damage": 16,
          "speed": 100,
          "xpValue": 35
        },
        {
          "id": 15,
          "x": 2664,
          "y": 2568,
          "kind": "dark_archer",
          "hp": 55,
          "maxHp": 55,
          "damage": 15,
          "speed": 105,
          "xpValue": 32
        },
        {
          "id": 16,
          "x": 2712,
          "y": 2568,
          "kind": "charging_beast",
          "hp": 80,
          "maxHp": 80,
          "damage": 18,
          "speed": 175,
          "xpValue": 34
        },
        {
          "id": 17,
          "x": 2760,
          "y": 2568,
          "kind": "azure_poison_slime",
          "hp": 54,
          "maxHp": 54,
          "damage": 13,
          "speed": 108,
          "xpValue": 28
        },
        {
          "id": 18,
          "x": 2808,
          "y": 2568,
          "kind": "azure_bat",
          "hp": 33,
          "maxHp": 33,
          "damage": 9,
          "speed": 173,
          "xpValue": 19
        },
        {
          "id": 19,
          "x": 2472,
          "y": 2664,
          "kind": "ghost",
          "hp": 52,
          "maxHp": 52,
          "damage": 13,
          "speed": 120,
          "xpValue": 26
        },
        {
          "id": 20,
          "x": 2520,
          "y": 2664,
          "kind": "orc",
          "hp": 78,
          "maxHp": 78,
          "damage": 15,
          "speed": 115,
          "xpValue": 30
        },
        {
          "id": 21,
          "x": 2568,
          "y": 2664,
          "kind": "azure_imp",
          "hp": 45,
          "maxHp": 45,
          "damage": 14,
          "speed": 148,
          "xpValue": 26
        },
        {
          "id": 22,
          "x": 2616,
          "y": 2664,
          "kind": "witch",
          "hp": 55,
          "maxHp": 55,
          "damage": 16,
          "speed": 105,
          "xpValue": 30
        },
        {
          "id": 23,
          "x": 2664,
          "y": 2664,
          "kind": "mimic",
          "hp": 70,
          "maxHp": 70,
          "damage": 17,
          "speed": 110,
          "xpValue": 35
        },
        {
          "id": 24,
          "x": 2712,
          "y": 2664,
          "kind": "azure_rat",
          "hp": 28,
          "maxHp": 28,
          "damage": 8,
          "speed": 163,
          "xpValue": 16
        },
        {
          "id": 25,
          "x": 2760,
          "y": 2664,
          "kind": "azure_wolf",
          "hp": 64,
          "maxHp": 64,
          "damage": 15,
          "speed": 168,
          "xpValue": 28
        },
        {
          "id": 26,
          "x": 2808,
          "y": 2664,
          "kind": "cultist",
          "hp": 50,
          "maxHp": 50,
          "damage": 14,
          "speed": 110,
          "xpValue": 26
        },
        {
          "id": 27,
          "x": 2472,
          "y": 2760,
          "kind": "azure_bandit",
          "hp": 69,
          "maxHp": 69,
          "damage": 15,
          "speed": 143,
          "xpValue": 30
        },
        {
          "id": 28,
          "x": 2520,
          "y": 2760,
          "kind": "lizardman",
          "hp": 68,
          "maxHp": 68,
          "damage": 15,
          "speed": 125,
          "xpValue": 28
        },
        {
          "id": 29,
          "x": 2568,
          "y": 2760,
          "kind": "azure_goblin",
          "hp": 45,
          "maxHp": 45,
          "damage": 12,
          "speed": 140,
          "xpValue": 24
        },
        {
          "id": 30,
          "x": 2616,
          "y": 2760,
          "kind": "tentacle",
          "hp": 65,
          "maxHp": 65,
          "damage": 14,
          "speed": 95,
          "xpValue": 28
        },
        {
          "id": 31,
          "x": 2664,
          "y": 2760,
          "kind": "orc_berserker",
          "hp": 110,
          "maxHp": 110,
          "damage": 22,
          "speed": 125,
          "xpValue": 45
        },
        {
          "id": 32,
          "x": 2712,
          "y": 2760,
          "kind": "bone_mage",
          "hp": 75,
          "maxHp": 75,
          "damage": 20,
          "speed": 95,
          "xpValue": 42
        },
        {
          "id": 33,
          "x": 2760,
          "y": 2760,
          "kind": "azure_tentacle",
          "hp": 78,
          "maxHp": 78,
          "damage": 16,
          "speed": 103,
          "xpValue": 33
        },
        {
          "id": 34,
          "x": 2808,
          "y": 2760,
          "kind": "azure_charging_beast",
          "hp": 96,
          "maxHp": 96,
          "damage": 21,
          "speed": 183,
          "xpValue": 40
        },
        {
          "id": 35,
          "x": 2472,
          "y": 2856,
          "kind": "crimson_poison_slime",
          "hp": 62,
          "maxHp": 62,
          "damage": 15,
          "speed": 116,
          "xpValue": 33
        },
        {
          "id": 36,
          "x": 2520,
          "y": 2856,
          "kind": "knight",
          "hp": 95,
          "maxHp": 95,
          "damage": 16,
          "speed": 105,
          "xpValue": 36
        },
        {
          "id": 37,
          "x": 2568,
          "y": 2856,
          "kind": "crimson_bat",
          "hp": 39,
          "maxHp": 39,
          "damage": 11,
          "speed": 181,
          "xpValue": 22
        },
        {
          "id": 38,
          "x": 2616,
          "y": 2856,
          "kind": "azure_ghost",
          "hp": 62,
          "maxHp": 62,
          "damage": 15,
          "speed": 128,
          "xpValue": 31
        },
        {
          "id": 39,
          "x": 2664,
          "y": 2856,
          "kind": "azure_orc",
          "hp": 93,
          "maxHp": 93,
          "damage": 18,
          "speed": 123,
          "xpValue": 36
        },
        {
          "id": 40,
          "x": 2712,
          "y": 2856,
          "kind": "crimson_imp",
          "hp": 53,
          "maxHp": 53,
          "damage": 16,
          "speed": 156,
          "xpValue": 30
        },
        {
          "id": 41,
          "x": 2760,
          "y": 2856,
          "kind": "golem",
          "hp": 120,
          "maxHp": 120,
          "damage": 20,
          "speed": 75,
          "xpValue": 42
        },
        {
          "id": 42,
          "x": 2808,
          "y": 2856,
          "kind": "azure_witch",
          "hp": 66,
          "maxHp": 66,
          "damage": 19,
          "speed": 113,
          "xpValue": 36
        },
        {
          "id": 43,
          "x": 2472,
          "y": 2952,
          "kind": "azure_mimic",
          "hp": 84,
          "maxHp": 84,
          "damage": 20,
          "speed": 118,
          "xpValue": 42
        },
        {
          "id": 44,
          "x": 2520,
          "y": 2952,
          "kind": "crimson_rat",
          "hp": 33,
          "maxHp": 33,
          "damage": 9,
          "speed": 171,
          "xpValue": 19
        },
        {
          "id": 45,
          "x": 2568,
          "y": 2952,
          "kind": "crimson_wolf",
          "hp": 75,
          "maxHp": 75,
          "damage": 18,
          "speed": 176,
          "xpValue": 33
        },
        {
          "id": 46,
          "x": 2616,
          "y": 2952,
          "kind": "azure_cultist",
          "hp": 60,
          "maxHp": 60,
          "damage": 16,
          "speed": 118,
          "xpValue": 31
        },
        {
          "id": 47,
          "x": 2664,
          "y": 2952,
          "kind": "crimson_bandit",
          "hp": 81,
          "maxHp": 81,
          "damage": 18,
          "speed": 151,
          "xpValue": 35
        },
        {
          "id": 48,
          "x": 2712,
          "y": 2952,
          "kind": "azure_lizardman",
          "hp": 81,
          "maxHp": 81,
          "damage": 18,
          "speed": 133,
          "xpValue": 33
        },
        {
          "id": 49,
          "x": 2760,
          "y": 2952,
          "kind": "wraith",
          "hp": 72,
          "maxHp": 72,
          "damage": 18,
          "speed": 130,
          "xpValue": 34
        },
        {
          "id": 50,
          "x": 2808,
          "y": 2952,
          "kind": "azure_goblin_brute",
          "hp": 102,
          "maxHp": 102,
          "damage": 20,
          "speed": 113,
          "xpValue": 41
        },
        {
          "id": 51,
          "x": 2472,
          "y": 3048,
          "kind": "crypt_overlord",
          "hp": 190,
          "maxHp": 190,
          "damage": 24,
          "speed": 98,
          "xpValue": 90
        },
        {
          "id": 52,
          "x": 2520,
          "y": 3048,
          "kind": "crimson_tentacle",
          "hp": 91,
          "maxHp": 91,
          "damage": 19,
          "speed": 111,
          "xpValue": 39
        },
        {
          "id": 53,
          "x": 2568,
          "y": 3048,
          "kind": "crimson_charging_beast",
          "hp": 112,
          "maxHp": 112,
          "damage": 25,
          "speed": 191,
          "xpValue": 47
        },
        {
          "id": 54,
          "x": 2616,
          "y": 3048,
          "kind": "azure_knight",
          "hp": 114,
          "maxHp": 114,
          "damage": 19,
          "speed": 113,
          "xpValue": 43
        },
        {
          "id": 55,
          "x": 2664,
          "y": 3048,
          "kind": "crimson_ghost",
          "hp": 72,
          "maxHp": 72,
          "damage": 18,
          "speed": 136,
          "xpValue": 36
        },
        {
          "id": 56,
          "x": 2712,
          "y": 3048,
          "kind": "crimson_orc",
          "hp": 109,
          "maxHp": 109,
          "damage": 21,
          "speed": 131,
          "xpValue": 42
        },
        {
          "id": 57,
          "x": 2760,
          "y": 3048,
          "kind": "azure_golem",
          "hp": 144,
          "maxHp": 144,
          "damage": 24,
          "speed": 83,
          "xpValue": 50
        },
        {
          "id": 58,
          "x": 2808,
          "y": 3048,
          "kind": "crimson_witch",
          "hp": 77,
          "maxHp": 77,
          "damage": 22,
          "speed": 121,
          "xpValue": 42
        },
        {
          "id": 59,
          "x": 2472,
          "y": 3144,
          "kind": "crimson_mimic",
          "hp": 98,
          "maxHp": 98,
          "damage": 23,
          "speed": 126,
          "xpValue": 49
        },
        {
          "id": 60,
          "x": 2520,
          "y": 3144,
          "kind": "crimson_cultist",
          "hp": 70,
          "maxHp": 70,
          "damage": 19,
          "speed": 126,
          "xpValue": 36
        },
        {
          "id": 61,
          "x": 2568,
          "y": 3144,
          "kind": "crimson_lizardman",
          "hp": 95,
          "maxHp": 95,
          "damage": 21,
          "speed": 141,
          "xpValue": 39
        },
        {
          "id": 62,
          "x": 2616,
          "y": 3144,
          "kind": "azure_wraith",
          "hp": 86,
          "maxHp": 86,
          "damage": 21,
          "speed": 138,
          "xpValue": 40
        },
        {
          "id": 63,
          "x": 2664,
          "y": 3144,
          "kind": "iron_golem",
          "hp": 150,
          "maxHp": 150,
          "damage": 24,
          "speed": 80,
          "xpValue": 52
        },
        {
          "id": 64,
          "x": 2712,
          "y": 3144,
          "kind": "crimson_goblin_brute",
          "hp": 119,
          "maxHp": 119,
          "damage": 24,
          "speed": 121,
          "xpValue": 48
        },
        {
          "id": 65,
          "x": 2760,
          "y": 3144,
          "kind": "crimson_knight",
          "hp": 133,
          "maxHp": 133,
          "damage": 22,
          "speed": 121,
          "xpValue": 50
        },
        {
          "id": 66,
          "x": 2808,
          "y": 3144,
          "kind": "crimson_golem",
          "hp": 168,
          "maxHp": 168,
          "damage": 28,
          "speed": 91,
          "xpValue": 58
        },
        {
          "id": 67,
          "x": 2472,
          "y": 3240,
          "kind": "crimson_wraith",
          "hp": 100,
          "maxHp": 100,
          "damage": 25,
          "speed": 146,
          "xpValue": 47
        },
        {
          "id": 68,
          "x": 2520,
          "y": 3240,
          "kind": "cavern_warlord",
          "hp": 260,
          "maxHp": 260,
          "damage": 30,
          "speed": 102,
          "xpValue": 125
        },
        {
          "id": 69,
          "x": 2568,
          "y": 3240,
          "kind": "obsidian_archon",
          "hp": 340,
          "maxHp": 340,
          "damage": 36,
          "speed": 106,
          "xpValue": 165
        },
        {
          "id": 70,
          "x": 2616,
          "y": 3240,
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
