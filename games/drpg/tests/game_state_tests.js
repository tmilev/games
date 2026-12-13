/**
 * DRPG — GameState Unit Tests
 */
import { GameState } from '../src/game_state.js';
import { DungeonMap, Tile, MAP_COLS, MAP_ROWS } from '../src/map.js';
import { Player, createEnemy } from '../src/entities.js';
import { LootItem } from '../src/loot_item.js';
import { buildTestDungeon } from '../src/test_dungeon.js';
import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';
import { assert } from './test_utilities.js';

function createGoldenState() {
  const gs = new GameState();
  gs.floor = 3;
  gs.map = new DungeonMap(MAP_COLS, MAP_ROWS, 12345);
  gs.map.tiles = Array.from({ length: MAP_ROWS }, () =>
    Array.from({ length: MAP_COLS }, () => new Tile('floor', true))
  );
  gs.map.rooms = [{ x: 2, y: 2, w: 6, h: 6, cx: 5, cy: 5 }];
  gs.map.stairsPos = { x: 4, y: 4 };
  gs.map.torches = [{ x: 3, y: 3 }];

  const player = new Player(160, 160);
  player.hp = 75;
  player.gold = 250;
  player.kills = 7;
  gs.players.set('p1', player);

  const skel = createEnemy(200, 220, 'skeleton', 3);
  skel.hp = 20;
  gs.enemies = [skel];
  gs.corpses = [{ x: 180, y: 190, kind: 'goblin', facingAngle: 2.1 }];
  gs.loot = [new LootItem(140, 150, 'gold', 42)];
  gs.projectiles = [{ x: 10, y: 10 }];
  return gs;
}

function testFloorStateSaveAndRestore() {
  const gs = createGoldenState();
  const player = gs.players.get('p1');
  gs.saveCurrentFloorState();

  gs.floor = 4;
  gs.enemies = [];
  gs.corpses = [];
  gs.loot = [];
  gs.projectiles = [{ x: 99, y: 99 }];

  const restored = gs.restoreFloorState(3, player);
  assert(restored === true, 'restoreFloorState should return true for saved floor');
  assert(gs.enemies.length === 1 && gs.enemies[0].kind === 'skeleton', 'enemies restored');
  assert(gs.corpses.length === 1 && gs.corpses[0].kind === 'goblin', 'corpses restored');
  assert(gs.loot.length === 1 && gs.loot[0].amount === 42, 'loot restored');
  assert(gs.projectiles.length === 0, 'projectiles cleared on restore');
  assert(gs.restoreFloorState(99, player) === false, 'missing floor returns false');
}

function testSerializeAndLoadGoldenState() {
  const gs = createGoldenState();
  const player = gs.players.get('p1');
  const serialized = gs.serializeSaveState(player, true);
  assert(serialized.floor === 3, 'serialized floor');
  assert(serialized.inventoryOpen === true, 'serialized inventoryOpen');
  assert(serialized.corpses.length === 1, 'serialized corpses');

  const gs2 = new GameState();
  gs2.floor = serialized.floor;
  gs2.loadSaveState(serialized, 'p1', (ld) => new LootItem(ld.x, ld.y, ld.kind, ld.amount));
  const p2 = gs2.players.get('p1');
  assert(p2 && p2.hp === 75 && p2.gold === 250 && p2.kills === 7, 'player restored');
  assert(gs2.enemies.length === 1 && gs2.enemies[0].hp === 20, 'enemies restored');
  assert(gs2.corpses.length === 1 && gs2.corpses[0].facingAngle === 2.1, 'corpses restored');
  assert(gs2.loot.length === 1 && gs2.loot[0].amount === 42, 'loot restored');
  assert(gs2.map.rooms.length === 1 && gs2.map.stairsPos.x === 4, 'map restored');
}

function testFullMapJsonRoundTrip() {
  const gs = createGoldenState();
  gs.map.houses = [{ x: 10, y: 10, w: 4, h: 4 }];
  gs.map.objects = [{ type: 'chest', x: 5, y: 5 }];
  const player = gs.players.get('p1');
  const json = JSON.parse(JSON.stringify(gs.serializeSaveState(player, false)));
  const m = json.map;
  assert(typeof m.seed === 'number' && m.seed === 12345, 'map.seed preserved');
  assert(m.mapSeed && typeof m.mapSeed.state === 'number', 'map.mapSeed preserved');
  assert(Array.isArray(m.tiles) && m.tiles.length === MAP_ROWS, 'map.tiles row count');
  assert(Array.isArray(m.tiles[0]) && m.tiles[0].length === 1, 'map.tiles[0] RLE col count');
  assert(m.tiles[0][0].type === 'floor' && m.tiles[0][0].explored === true && m.tiles[0][0].repeat === MAP_COLS - 1, 'map.tiles[0][0] RLE entry');
  assert(Array.isArray(m.rooms) && m.rooms.length === 1 && m.rooms[0].cx === 5, 'map.rooms preserved');
  assert(m.stairsPos && m.stairsPos.x === 4 && m.stairsPos.y === 4, 'map.stairsPos preserved');
  assert(Array.isArray(m.houses) && m.houses.length === 1 && m.houses[0].w === 4, 'map.houses preserved');
  assert(Array.isArray(m.torches) && m.torches.length === 1 && m.torches[0].x === 3, 'map.torches preserved');
  assert(Array.isArray(m.objects) && m.objects.length === 1 && m.objects[0].type === 'chest', 'map.objects preserved');
}

function testDungeonGoldenJson() {
  const gs = new GameState();
  gs.floor = 1;
  gs.map = new DungeonMap(MAP_COLS, MAP_ROWS, 42);
  gs.lootRng = new PseudoRandomGenerator(999);
  const player = new Player(0, 0);
  gs.players.set('p1', player);
  buildTestDungeon(gs.map, player, gs.enemies, gs.loot);

  const actualObj = JSON.parse(JSON.stringify(gs.serializeSaveState(player, false)));
  const expectedObj = GOLDEN_DUNGEON_STATE;
  assert(actualObj.map && actualObj.map.mapSeed && typeof actualObj.map.mapSeed.state === 'number', 'mapSeed present');
  actualObj.map.mapSeed = expectedObj.map.mapSeed;
  actualObj.lootSeed = expectedObj.lootSeed;
  assert(JSON.stringify(actualObj) === JSON.stringify(expectedObj), 'full test dungeon JSON matches golden snapshot');
}

export function runGameStateTests() {
  testFloorStateSaveAndRestore();
  testSerializeAndLoadGoldenState();
  testFullMapJsonRoundTrip();
  testDungeonGoldenJson();
}

const GOLDEN_DUNGEON_STATE = {
  "floor": 1,
  "inventoryOpen": false,
  "player": {
    "x": 2568,
    "y": 2088,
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
    "knownSpells": [],
    "activeSpell": null,
    "inventory": [],
    "equipped": {
      "weapon": null,
      "armor": null,
      "ring": null,
      "amulet": null
    }
  },
  "map": {
    "seed": 42,
    "mapSeed": {
      "state": 3861314817,
      "increment": 1900701923
    },
    "tiles": [
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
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
      [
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
      [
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
      [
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
      [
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
      [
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
      [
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
      [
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
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ],
      [
        {
          "type": 1,
          "explored": false,
          "repeat": 119
        }
      ]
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
        "h": 6,
        "cx": 55,
        "cy": 53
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
    "stairsPos": {
      "x": 3192,
      "y": 2136
    },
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
  "lootSeed": {
    "state": 999,
    "increment": 2368228343
  },
  "enemies": [
    {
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
      "x": 2472,
      "y": 2472,
      "kind": "boss",
      "hp": 130,
      "maxHp": 130,
      "damage": 18,
      "speed": 95,
      "xpValue": 60
    },
    {
      "x": 2520,
      "y": 2472,
      "kind": "goblin",
      "hp": 35,
      "maxHp": 35,
      "damage": 9,
      "speed": 130,
      "xpValue": 18
    },
    {
      "x": 2568,
      "y": 2472,
      "kind": "skeleton",
      "hp": 48,
      "maxHp": 48,
      "damage": 12,
      "speed": 105,
      "xpValue": 22
    },
    {
      "x": 2616,
      "y": 2472,
      "kind": "archer",
      "hp": 32,
      "maxHp": 32,
      "damage": 10,
      "speed": 95,
      "xpValue": 20
    },
    {
      "x": 2664,
      "y": 2472,
      "kind": "goblin_brute",
      "hp": 65,
      "maxHp": 65,
      "damage": 14,
      "speed": 120,
      "xpValue": 30
    },
    {
      "x": 2712,
      "y": 2472,
      "kind": "skeleton_knight",
      "hp": 85,
      "maxHp": 85,
      "damage": 16,
      "speed": 100,
      "xpValue": 35
    },
    {
      "x": 2760,
      "y": 2472,
      "kind": "dark_archer",
      "hp": 55,
      "maxHp": 55,
      "damage": 15,
      "speed": 105,
      "xpValue": 32
    },
    {
      "x": 2808,
      "y": 2472,
      "kind": "orc_berserker",
      "hp": 110,
      "maxHp": 110,
      "damage": 22,
      "speed": 125,
      "xpValue": 45
    },
    {
      "x": 2472,
      "y": 2568,
      "kind": "bone_mage",
      "hp": 75,
      "maxHp": 75,
      "damage": 20,
      "speed": 95,
      "xpValue": 42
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
        "minFloor": 1,
        "stats": {
          "attack": 6,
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
        "minFloor": 1,
        "stats": {
          "attack": 0,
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
        "minFloor": 1,
        "stats": {
          "attack": 1,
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
        "minFloor": 1,
        "stats": {
          "attack": 0,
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
        "minFloor": 1,
        "stats": {
          "attack": 10,
          "defense": 0,
          "maxHp": 0,
          "maxMp": 0,
          "critChance": 0.03
        }
      }
    }
  ]
};