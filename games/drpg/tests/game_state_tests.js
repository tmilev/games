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
  const map = new DungeonMap(MAP_COLS, MAP_ROWS, 12345, 0x6D2B79F5);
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
        "weapon": {
          "id": "rusty_dagger",
          "name": "Rusty Dagger",
          "slot": "weapon",
          "rarity": "common",
          "grade": "ordinary",
          "floorRange": [
            1,
            5
          ],
          "cleaveTargets": 2,
          "stats": {
            "damageBonus": 0,
            "damageBonusMin": 2,
            "damageBonusMax": 4,
            "defense": 0,
            "maxHp": 0,
            "maxMp": 0,
            "critChance": 0.05
          }
        },
        "armor": null,
        "helmet": null,
        "pants": null,
        "shield": null,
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
          "seed": 13,
          "mapSeed": {
            "state": 42,
            "increment": 1
          },
          "tiles": [
            [
              {
                "type": 1,
                "explored": false,
                "repeat": 119,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 117
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 16
            },
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 41
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 20,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 54
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 41
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 16,
                "isIndoor": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 54
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 41
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 0,
                  "explored": false,
                  "repeat": 18,
                  "isIndoor": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 54
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 2
            },
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 41
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 2,
                "isIndoor": true
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 10,
                "isIndoor": true
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 2,
                "isIndoor": true
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 54
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 41
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 16,
                "isIndoor": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 54
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 41
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 0,
                  "explored": false,
                  "repeat": 18,
                  "isIndoor": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 54
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 2
            },
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 41
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 2,
                "isIndoor": true
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 10,
                "isIndoor": true
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 2,
                "isIndoor": true
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 54
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 41
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 0,
                  "explored": false,
                  "repeat": 18,
                  "isIndoor": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 54
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 2
            },
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 41
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 16,
                "isIndoor": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 54
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 41
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 9,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 9,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 54
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 44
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
                  "repeat": 2
                },
                {
                  "type": 0,
                  "explored": false
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 64
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 1
            },
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 38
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
                "repeat": 2
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 64
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 38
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
                "repeat": 2
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 3
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 59
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 38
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
                "repeat": 10
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 0,
                "explored": false
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 58
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 34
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
                "repeat": 58
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 34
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
                  "repeat": 48
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 2
            },
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 31
              },
              {
                "type": 0,
                "explored": false,
                "repeat": 36
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 48
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 34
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
                  "repeat": 48
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 2
            },
            [
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              },
              {
                "type": 1,
                "explored": false,
                "repeat": 38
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
                "repeat": 48
              },
              {
                "type": 1,
                "explored": false,
                "indestructible": true
              }
            ],
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 38
                },
                {
                  "type": 0,
                  "explored": false
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 11
                },
                {
                  "type": 0,
                  "explored": false
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 64
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 1
            },
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 34
                },
                {
                  "type": 0,
                  "explored": false,
                  "repeat": 33
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 48
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 23
            },
            {
              "row": [
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                },
                {
                  "type": 1,
                  "explored": false,
                  "repeat": 117
                },
                {
                  "type": 1,
                  "explored": false,
                  "indestructible": true
                }
              ],
              "repeat": 14
            },
            [
              {
                "type": 1,
                "explored": false,
                "repeat": 119,
                "indestructible": true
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
              "x": 36,
              "y": 50,
              "w": 34,
              "h": 24,
              "cx": 53,
              "cy": 62
            },
            {
              "x": 36,
              "y": 39,
              "w": 8,
              "h": 8,
              "cx": 40,
              "cy": 43
            },
            {
              "x": 43,
              "y": 18,
              "w": 21,
              "h": 16,
              "cx": 53,
              "cy": 26
            }
          ],
          "stairsPosition": null,
          "upStairsPosition": {
            "x": 2808,
            "y": 1848
          },
          "houses": [],
          "torches": [
            {
              "x": 2328,
              "y": 1832,
              "angle": 0
            },
            {
              "x": 2712,
              "y": 1832,
              "angle": 0
            },
            {
              "x": 3144,
              "y": 1928,
              "angle": 0
            },
            {
              "x": 2118,
              "y": 918,
              "angle": 0
            },
            {
              "x": 3018,
              "y": 918,
              "angle": 0
            },
            {
              "x": 2120,
              "y": 1176,
              "angle": -1.5707963267948966
            },
            {
              "x": 3016,
              "y": 1176,
              "angle": 1.5707963267948966
            },
            {
              "x": 2118,
              "y": 1578,
              "angle": 3.141592653589793
            },
            {
              "x": 3018,
              "y": 1578,
              "angle": 3.141592653589793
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
              "kind": "lectern",
              "x": 2472,
              "y": 1944,
              "tileIndices": [
                [
                  40,
                  51
                ]
              ],
              "angle": 0,
              "w": 28,
              "h": 28,
              "solid": true,
              "blocksLight": false,
              "destructible": false,
              "hp": 0,
              "maxHp": 0,
              "extrudeFactor": 0.5,
              "isOpen": false,
              "loreId": "floor_13_sanctum_threshold"
            },
            {
              "kind": "lever",
              "x": 2568,
              "y": 1944,
              "tileIndices": [
                [
                  40,
                  53
                ]
              ],
              "angle": 0,
              "w": 22,
              "h": 22,
              "solid": true,
              "blocksLight": false,
              "destructible": false,
              "hp": 0,
              "maxHp": 0,
              "extrudeFactor": 0.25,
              "isOpen": false
            },
            {
              "kind": "lectern",
              "x": 1944,
              "y": 2088,
              "tileIndices": [
                [
                  43,
                  40
                ]
              ],
              "angle": 0,
              "w": 28,
              "h": 28,
              "solid": true,
              "blocksLight": false,
              "destructible": false,
              "hp": 0,
              "maxHp": 0,
              "extrudeFactor": 0.5,
              "isOpen": false,
              "loreId": "floor_6_taming_emini"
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
              "x": 2568,
              "y": 2328,
              "tileIndices": [
                [
                  48,
                  53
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
            },
            {
              "kind": "door",
              "x": 2568,
              "y": 1608,
              "tileIndices": [
                [
                  33,
                  53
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
              "isOpen": false,
              "locked": true,
              "questDoor": true
            }
          ]
        },
        "enemies": [
          {
            "id": 1,
            "x": 2568,
            "y": 1080,
            "kind": "demonic_master_craftsman",
            "hp": 3500,
            "maxHp": 3500,
            "damage": 175,
            "speed": 110,
            "xpValue": 300,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 1080,
              "patrolRadius": 120
            }
          },
          {
            "id": 2,
            "x": 2376,
            "y": 1032,
            "kind": "demonic_burning_daughter",
            "hp": 2200,
            "maxHp": 2200,
            "damage": 110,
            "speed": 120,
            "xpValue": 200,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 1032,
              "patrolRadius": 120
            }
          },
          {
            "id": 3,
            "x": 2760,
            "y": 1032,
            "kind": "demonic_poisonous_daughter",
            "hp": 2200,
            "maxHp": 2200,
            "damage": 110,
            "speed": 120,
            "xpValue": 200,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 1032,
              "patrolRadius": 120
            }
          },
          {
            "id": 4,
            "x": 3192,
            "y": 2136,
            "kind": "goblin",
            "hp": 35,
            "maxHp": 35,
            "damage": 6,
            "speed": 130,
            "xpValue": 2,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3192,
              "spawnY": 2136,
              "patrolRadius": 120
            }
          },
          {
            "id": 5,
            "x": 3240,
            "y": 2136,
            "kind": "archer",
            "hp": 32,
            "maxHp": 32,
            "damage": 7,
            "speed": 95,
            "xpValue": 2,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3240,
              "spawnY": 2136,
              "patrolRadius": 120
            }
          },
          {
            "id": 6,
            "x": 1800,
            "y": 2472,
            "kind": "rat",
            "hp": 24,
            "maxHp": 24,
            "damage": 5,
            "speed": 155,
            "xpValue": 1,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 7,
            "x": 1896,
            "y": 2472,
            "kind": "bat",
            "hp": 28,
            "maxHp": 28,
            "damage": 5,
            "speed": 165,
            "xpValue": 2,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1896,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 8,
            "x": 1992,
            "y": 2472,
            "kind": "goblin",
            "hp": 35,
            "maxHp": 35,
            "damage": 6,
            "speed": 130,
            "xpValue": 2,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 1992,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 9,
            "x": 2088,
            "y": 2472,
            "kind": "wolf",
            "hp": 68,
            "maxHp": 68,
            "damage": 10,
            "speed": 160,
            "xpValue": 4,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2088,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 10,
            "x": 2184,
            "y": 2472,
            "kind": "bandit",
            "hp": 58,
            "maxHp": 58,
            "damage": 9,
            "speed": 135,
            "xpValue": 3,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2184,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 11,
            "x": 2280,
            "y": 2472,
            "kind": "archer",
            "hp": 32,
            "maxHp": 32,
            "damage": 7,
            "speed": 95,
            "xpValue": 2,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2280,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 12,
            "x": 2376,
            "y": 2472,
            "kind": "skeleton",
            "hp": 48,
            "maxHp": 48,
            "damage": 8,
            "speed": 105,
            "xpValue": 3,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 13,
            "x": 2472,
            "y": 2472,
            "kind": "imp",
            "hp": 38,
            "maxHp": 38,
            "damage": 8,
            "speed": 140,
            "xpValue": 3,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2472,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 14,
            "x": 2568,
            "y": 2472,
            "kind": "poison_slime",
            "hp": 45,
            "maxHp": 45,
            "damage": 7,
            "speed": 100,
            "xpValue": 3,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 15,
            "x": 2664,
            "y": 2472,
            "kind": "charging_beast",
            "hp": 80,
            "maxHp": 80,
            "damage": 12,
            "speed": 175,
            "xpValue": 4,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2664,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 16,
            "x": 2760,
            "y": 2472,
            "kind": "dungeon_warlord",
            "hp": 130,
            "maxHp": 130,
            "damage": 18,
            "speed": 95,
            "xpValue": 60,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 17,
            "x": 2856,
            "y": 2472,
            "kind": "dungeon_warlord_2",
            "hp": 280,
            "maxHp": 280,
            "damage": 28,
            "speed": 96,
            "xpValue": 70,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2856,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 18,
            "x": 2952,
            "y": 2472,
            "kind": "dungeon_warlord_3",
            "hp": 430,
            "maxHp": 430,
            "damage": 38,
            "speed": 97,
            "xpValue": 80,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2952,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 19,
            "x": 3048,
            "y": 2472,
            "kind": "azure_rat",
            "hp": 64,
            "maxHp": 64,
            "damage": 7,
            "speed": 163,
            "xpValue": 3,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3048,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 20,
            "x": 3144,
            "y": 2472,
            "kind": "azure_bat",
            "hp": 77,
            "maxHp": 77,
            "damage": 9,
            "speed": 173,
            "xpValue": 3,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3144,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 21,
            "x": 3240,
            "y": 2472,
            "kind": "azure_goblin",
            "hp": 94,
            "maxHp": 94,
            "damage": 10,
            "speed": 136,
            "xpValue": 4,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3240,
              "spawnY": 2472,
              "patrolRadius": 120
            }
          },
          {
            "id": 22,
            "x": 1800,
            "y": 2568,
            "kind": "azure_wolf",
            "hp": 185,
            "maxHp": 185,
            "damage": 15,
            "speed": 168,
            "xpValue": 7,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 23,
            "x": 1896,
            "y": 2568,
            "kind": "azure_bandit",
            "hp": 158,
            "maxHp": 158,
            "damage": 14,
            "speed": 142,
            "xpValue": 6,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 1896,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 24,
            "x": 1992,
            "y": 2568,
            "kind": "azure_archer",
            "hp": 87,
            "maxHp": 87,
            "damage": 10,
            "speed": 100,
            "xpValue": 5,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 1992,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 25,
            "x": 2088,
            "y": 2568,
            "kind": "azure_skeleton",
            "hp": 131,
            "maxHp": 131,
            "damage": 13,
            "speed": 110,
            "xpValue": 5,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2088,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 26,
            "x": 2184,
            "y": 2568,
            "kind": "azure_imp",
            "hp": 103,
            "maxHp": 103,
            "damage": 13,
            "speed": 147,
            "xpValue": 5,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2184,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 27,
            "x": 2280,
            "y": 2568,
            "kind": "azure_poison_slime",
            "hp": 123,
            "maxHp": 123,
            "damage": 11,
            "speed": 105,
            "xpValue": 6,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2280,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 28,
            "x": 2376,
            "y": 2568,
            "kind": "azure_charging_beast",
            "hp": 218,
            "maxHp": 218,
            "damage": 18,
            "speed": 184,
            "xpValue": 8,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 29,
            "x": 2472,
            "y": 2568,
            "kind": "crimson_rat",
            "hp": 94,
            "maxHp": 94,
            "damage": 10,
            "speed": 170,
            "xpValue": 4,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 30,
            "x": 2568,
            "y": 2568,
            "kind": "crimson_bat",
            "hp": 110,
            "maxHp": 110,
            "damage": 13,
            "speed": 182,
            "xpValue": 5,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 31,
            "x": 2664,
            "y": 2568,
            "kind": "crimson_goblin",
            "hp": 137,
            "maxHp": 137,
            "damage": 13,
            "speed": 143,
            "xpValue": 6,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2664,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 32,
            "x": 2760,
            "y": 2568,
            "kind": "crimson_wolf",
            "hp": 268,
            "maxHp": 268,
            "damage": 23,
            "speed": 176,
            "xpValue": 10,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 33,
            "x": 2856,
            "y": 2568,
            "kind": "crimson_bandit",
            "hp": 230,
            "maxHp": 230,
            "damage": 20,
            "speed": 148,
            "xpValue": 8,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2856,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 34,
            "x": 2952,
            "y": 2568,
            "kind": "crimson_archer",
            "hp": 126,
            "maxHp": 126,
            "damage": 14,
            "speed": 105,
            "xpValue": 6,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2952,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 35,
            "x": 3048,
            "y": 2568,
            "kind": "crimson_skeleton",
            "hp": 189,
            "maxHp": 189,
            "damage": 18,
            "speed": 116,
            "xpValue": 7,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3048,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 36,
            "x": 3144,
            "y": 2568,
            "kind": "crimson_imp",
            "hp": 148,
            "maxHp": 148,
            "damage": 18,
            "speed": 154,
            "xpValue": 7,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3144,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 37,
            "x": 3240,
            "y": 2568,
            "kind": "crimson_poison_slime",
            "hp": 178,
            "maxHp": 178,
            "damage": 16,
            "speed": 110,
            "xpValue": 8,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3240,
              "spawnY": 2568,
              "patrolRadius": 120
            }
          },
          {
            "id": 38,
            "x": 1800,
            "y": 2664,
            "kind": "crimson_charging_beast",
            "hp": 315,
            "maxHp": 315,
            "damage": 26,
            "speed": 193,
            "xpValue": 11,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 39,
            "x": 1896,
            "y": 2664,
            "kind": "orc",
            "hp": 312,
            "maxHp": 312,
            "damage": 24,
            "speed": 115,
            "xpValue": 10,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 1896,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 40,
            "x": 1992,
            "y": 2664,
            "kind": "lizardman",
            "hp": 272,
            "maxHp": 272,
            "damage": 24,
            "speed": 125,
            "xpValue": 9,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 1992,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 41,
            "x": 2088,
            "y": 2664,
            "kind": "ghost",
            "hp": 208,
            "maxHp": 208,
            "damage": 20,
            "speed": 120,
            "xpValue": 9,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2088,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 42,
            "x": 2184,
            "y": 2664,
            "kind": "wraith",
            "hp": 288,
            "maxHp": 288,
            "damage": 30,
            "speed": 130,
            "xpValue": 11,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2184,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 43,
            "x": 2280,
            "y": 2664,
            "kind": "cultist",
            "hp": 200,
            "maxHp": 200,
            "damage": 23,
            "speed": 110,
            "xpValue": 9,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2280,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 44,
            "x": 2376,
            "y": 2664,
            "kind": "witch",
            "hp": 220,
            "maxHp": 220,
            "damage": 26,
            "speed": 105,
            "xpValue": 10,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2376,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 45,
            "x": 2472,
            "y": 2664,
            "kind": "mimic",
            "hp": 280,
            "maxHp": 280,
            "damage": 28,
            "speed": 110,
            "xpValue": 12,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 46,
            "x": 2568,
            "y": 2664,
            "kind": "tentacle",
            "hp": 260,
            "maxHp": 260,
            "damage": 23,
            "speed": 95,
            "xpValue": 9,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 47,
            "x": 2664,
            "y": 2664,
            "kind": "knight",
            "hp": 380,
            "maxHp": 380,
            "damage": 26,
            "speed": 105,
            "xpValue": 12,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2664,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 48,
            "x": 2760,
            "y": 2664,
            "kind": "golem",
            "hp": 480,
            "maxHp": 480,
            "damage": 32,
            "speed": 75,
            "xpValue": 14,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 49,
            "x": 2856,
            "y": 2664,
            "kind": "crypt_overlord",
            "hp": 580,
            "maxHp": 580,
            "damage": 48,
            "speed": 98,
            "xpValue": 90,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2856,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 50,
            "x": 2952,
            "y": 2664,
            "kind": "crypt_overlord_2",
            "hp": 735,
            "maxHp": 735,
            "damage": 57,
            "speed": 99,
            "xpValue": 102,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2952,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 51,
            "x": 3048,
            "y": 2664,
            "kind": "crypt_overlord_3",
            "hp": 890,
            "maxHp": 890,
            "damage": 66,
            "speed": 101,
            "xpValue": 113,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3048,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 52,
            "x": 3144,
            "y": 2664,
            "kind": "azure_orc",
            "hp": 483,
            "maxHp": 483,
            "damage": 39,
            "speed": 121,
            "xpValue": 14,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3144,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 53,
            "x": 3240,
            "y": 2664,
            "kind": "azure_lizardman",
            "hp": 423,
            "maxHp": 423,
            "damage": 35,
            "speed": 131,
            "xpValue": 13,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3240,
              "spawnY": 2664,
              "patrolRadius": 120
            }
          },
          {
            "id": 54,
            "x": 1800,
            "y": 2760,
            "kind": "azure_ghost",
            "hp": 322,
            "maxHp": 322,
            "damage": 32,
            "speed": 126,
            "xpValue": 12,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 55,
            "x": 1896,
            "y": 2760,
            "kind": "azure_wraith",
            "hp": 446,
            "maxHp": 446,
            "damage": 44,
            "speed": 136,
            "xpValue": 16,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1896,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 56,
            "x": 1992,
            "y": 2760,
            "kind": "azure_cultist",
            "hp": 313,
            "maxHp": 313,
            "damage": 34,
            "speed": 116,
            "xpValue": 12,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 1992,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 57,
            "x": 2088,
            "y": 2760,
            "kind": "azure_witch",
            "hp": 340,
            "maxHp": 340,
            "damage": 34,
            "speed": 110,
            "xpValue": 14,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2088,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 58,
            "x": 2184,
            "y": 2760,
            "kind": "azure_mimic",
            "hp": 432,
            "maxHp": 432,
            "damage": 39,
            "speed": 116,
            "xpValue": 17,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2184,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 59,
            "x": 2280,
            "y": 2760,
            "kind": "azure_tentacle",
            "hp": 405,
            "maxHp": 405,
            "damage": 35,
            "speed": 100,
            "xpValue": 13,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2280,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 60,
            "x": 2376,
            "y": 2760,
            "kind": "azure_knight",
            "hp": 589,
            "maxHp": 589,
            "damage": 35,
            "speed": 110,
            "xpValue": 17,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2376,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 61,
            "x": 2472,
            "y": 2760,
            "kind": "azure_golem",
            "hp": 745,
            "maxHp": 745,
            "damage": 48,
            "speed": 79,
            "xpValue": 20,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 62,
            "x": 2568,
            "y": 2760,
            "kind": "crimson_orc",
            "hp": 462,
            "maxHp": 462,
            "damage": 35,
            "speed": 127,
            "xpValue": 19,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2568,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 63,
            "x": 2664,
            "y": 2760,
            "kind": "crimson_lizardman",
            "hp": 405,
            "maxHp": 405,
            "damage": 35,
            "speed": 138,
            "xpValue": 18,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2664,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 64,
            "x": 2760,
            "y": 2760,
            "kind": "crimson_ghost",
            "hp": 309,
            "maxHp": 309,
            "damage": 31,
            "speed": 132,
            "xpValue": 17,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 65,
            "x": 2856,
            "y": 2760,
            "kind": "crimson_wraith",
            "hp": 428,
            "maxHp": 428,
            "damage": 40,
            "speed": 143,
            "xpValue": 22,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2856,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 66,
            "x": 2952,
            "y": 2760,
            "kind": "crimson_cultist",
            "hp": 299,
            "maxHp": 299,
            "damage": 31,
            "speed": 121,
            "xpValue": 17,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2952,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 67,
            "x": 3048,
            "y": 2760,
            "kind": "crimson_witch",
            "hp": 326,
            "maxHp": 326,
            "damage": 35,
            "speed": 116,
            "xpValue": 19,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3048,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 68,
            "x": 3144,
            "y": 2760,
            "kind": "crimson_mimic",
            "hp": 415,
            "maxHp": 415,
            "damage": 35,
            "speed": 121,
            "xpValue": 23,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3144,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 69,
            "x": 3240,
            "y": 2760,
            "kind": "crimson_tentacle",
            "hp": 388,
            "maxHp": 388,
            "damage": 31,
            "speed": 105,
            "xpValue": 18,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3240,
              "spawnY": 2760,
              "patrolRadius": 120
            }
          },
          {
            "id": 70,
            "x": 1800,
            "y": 2856,
            "kind": "crimson_knight",
            "hp": 564,
            "maxHp": 564,
            "damage": 35,
            "speed": 116,
            "xpValue": 23,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 1800,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 71,
            "x": 1896,
            "y": 2856,
            "kind": "crimson_golem",
            "hp": 714,
            "maxHp": 714,
            "damage": 41,
            "speed": 82,
            "xpValue": 28,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1896,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 72,
            "x": 1992,
            "y": 2856,
            "kind": "hollow_monarch",
            "hp": 1050,
            "maxHp": 1050,
            "damage": 75,
            "speed": 102,
            "xpValue": 125,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1992,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 73,
            "x": 2088,
            "y": 2856,
            "kind": "hollow_monarch_2",
            "hp": 1315,
            "maxHp": 1315,
            "damage": 85,
            "speed": 103,
            "xpValue": 138,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2088,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 74,
            "x": 2184,
            "y": 2856,
            "kind": "hollow_monarch_3",
            "hp": 1580,
            "maxHp": 1580,
            "damage": 95,
            "speed": 105,
            "xpValue": 152,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2184,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 75,
            "x": 2280,
            "y": 2856,
            "kind": "wendigo",
            "hp": 299,
            "maxHp": 299,
            "damage": 64,
            "speed": 145,
            "xpValue": 48,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2280,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 76,
            "x": 2376,
            "y": 2856,
            "kind": "canopy_watcher",
            "hp": 247,
            "maxHp": 247,
            "damage": 38,
            "speed": 85,
            "xpValue": 44,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 77,
            "x": 2472,
            "y": 2856,
            "kind": "land_angler",
            "hp": 377,
            "maxHp": 377,
            "damage": 45,
            "speed": 95,
            "xpValue": 54,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 78,
            "x": 2568,
            "y": 2856,
            "kind": "husk_oak",
            "hp": 442,
            "maxHp": 442,
            "damage": 42,
            "speed": 80,
            "xpValue": 58,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 79,
            "x": 2664,
            "y": 2856,
            "kind": "spore_fiend",
            "hp": 286,
            "maxHp": 286,
            "damage": 34,
            "speed": 110,
            "xpValue": 46,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2664,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 80,
            "x": 2760,
            "y": 2856,
            "kind": "briar_stalker",
            "hp": 273,
            "maxHp": 273,
            "damage": 39,
            "speed": 155,
            "xpValue": 48,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 81,
            "x": 2856,
            "y": 2856,
            "kind": "gloom_moth",
            "hp": 234,
            "maxHp": 234,
            "damage": 34,
            "speed": 120,
            "xpValue": 45,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2856,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 82,
            "x": 2952,
            "y": 2856,
            "kind": "mire_toad",
            "hp": 351,
            "maxHp": 351,
            "damage": 38,
            "speed": 105,
            "xpValue": 50,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2952,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 83,
            "x": 3048,
            "y": 2856,
            "kind": "hollow_stag",
            "hp": 338,
            "maxHp": 338,
            "damage": 42,
            "speed": 150,
            "xpValue": 52,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3048,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 84,
            "x": 3144,
            "y": 2856,
            "kind": "root_crawler",
            "hp": 299,
            "maxHp": 299,
            "damage": 38,
            "speed": 125,
            "xpValue": 46,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3144,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 85,
            "x": 3240,
            "y": 2856,
            "kind": "azure_wendigo",
            "hp": 837,
            "maxHp": 837,
            "damage": 48,
            "speed": 152,
            "xpValue": 67,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3240,
              "spawnY": 2856,
              "patrolRadius": 120
            }
          },
          {
            "id": 86,
            "x": 1800,
            "y": 2952,
            "kind": "azure_canopy_watcher",
            "hp": 691,
            "maxHp": 691,
            "damage": 47,
            "speed": 89,
            "xpValue": 62,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 87,
            "x": 1896,
            "y": 2952,
            "kind": "azure_land_angler",
            "hp": 1058,
            "maxHp": 1058,
            "damage": 57,
            "speed": 100,
            "xpValue": 76,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1896,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 88,
            "x": 1992,
            "y": 2952,
            "kind": "azure_husk_oak",
            "hp": 1242,
            "maxHp": 1242,
            "damage": 56,
            "speed": 84,
            "xpValue": 81,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1992,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 89,
            "x": 2088,
            "y": 2952,
            "kind": "azure_spore_fiend",
            "hp": 799,
            "maxHp": 799,
            "damage": 44,
            "speed": 116,
            "xpValue": 64,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2088,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 90,
            "x": 2184,
            "y": 2952,
            "kind": "azure_briar_stalker",
            "hp": 767,
            "maxHp": 767,
            "damage": 51,
            "speed": 163,
            "xpValue": 67,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2184,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 91,
            "x": 2280,
            "y": 2952,
            "kind": "azure_gloom_moth",
            "hp": 659,
            "maxHp": 659,
            "damage": 44,
            "speed": 126,
            "xpValue": 63,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2280,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 92,
            "x": 2376,
            "y": 2952,
            "kind": "azure_mire_toad",
            "hp": 983,
            "maxHp": 983,
            "damage": 48,
            "speed": 110,
            "xpValue": 70,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 93,
            "x": 2472,
            "y": 2952,
            "kind": "azure_hollow_stag",
            "hp": 950,
            "maxHp": 950,
            "damage": 54,
            "speed": 158,
            "xpValue": 73,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 94,
            "x": 2568,
            "y": 2952,
            "kind": "azure_root_crawler",
            "hp": 837,
            "maxHp": 837,
            "damage": 47,
            "speed": 131,
            "xpValue": 64,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 95,
            "x": 2664,
            "y": 2952,
            "kind": "crimson_wendigo",
            "hp": 704,
            "maxHp": 704,
            "damage": 64,
            "speed": 160,
            "xpValue": 91,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 2664,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 96,
            "x": 2760,
            "y": 2952,
            "kind": "crimson_canopy_watcher",
            "hp": 581,
            "maxHp": 581,
            "damage": 60,
            "speed": 94,
            "xpValue": 84,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 97,
            "x": 2856,
            "y": 2952,
            "kind": "crimson_land_angler",
            "hp": 889,
            "maxHp": 889,
            "damage": 75,
            "speed": 105,
            "xpValue": 103,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2856,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 98,
            "x": 2952,
            "y": 2952,
            "kind": "crimson_husk_oak",
            "hp": 1043,
            "maxHp": 1043,
            "damage": 72,
            "speed": 88,
            "xpValue": 110,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2952,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 99,
            "x": 3048,
            "y": 2952,
            "kind": "crimson_spore_fiend",
            "hp": 672,
            "maxHp": 672,
            "damage": 57,
            "speed": 121,
            "xpValue": 87,
            "behavior": {
              "type": "patrolling",
              "canOpenDoors": true,
              "spawnX": 3048,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 100,
            "x": 3144,
            "y": 2952,
            "kind": "crimson_briar_stalker",
            "hp": 644,
            "maxHp": 644,
            "damage": 67,
            "speed": 170,
            "xpValue": 91,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3144,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 101,
            "x": 3240,
            "y": 2952,
            "kind": "crimson_gloom_moth",
            "hp": 553,
            "maxHp": 553,
            "damage": 57,
            "speed": 132,
            "xpValue": 86,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3240,
              "spawnY": 2952,
              "patrolRadius": 120
            }
          },
          {
            "id": 102,
            "x": 1800,
            "y": 3048,
            "kind": "crimson_mire_toad",
            "hp": 826,
            "maxHp": 826,
            "damage": 64,
            "speed": 116,
            "xpValue": 95,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 103,
            "x": 1896,
            "y": 3048,
            "kind": "crimson_hollow_stag",
            "hp": 798,
            "maxHp": 798,
            "damage": 72,
            "speed": 165,
            "xpValue": 99,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1896,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 104,
            "x": 1992,
            "y": 3048,
            "kind": "crimson_root_crawler",
            "hp": 704,
            "maxHp": 704,
            "damage": 60,
            "speed": 138,
            "xpValue": 87,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1992,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 105,
            "x": 2088,
            "y": 3048,
            "kind": "void_seraph",
            "hp": 1850,
            "maxHp": 1850,
            "damage": 105,
            "speed": 106,
            "xpValue": 165,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2088,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 106,
            "x": 2184,
            "y": 3048,
            "kind": "void_seraph_2",
            "hp": 2330,
            "maxHp": 2330,
            "damage": 127,
            "speed": 107,
            "xpValue": 183,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2184,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 107,
            "x": 2280,
            "y": 3048,
            "kind": "void_seraph_3",
            "hp": 2815,
            "maxHp": 2815,
            "damage": 148,
            "speed": 109,
            "xpValue": 202,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2280,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 108,
            "x": 2376,
            "y": 3048,
            "kind": "astral_seraph",
            "hp": 546,
            "maxHp": 546,
            "damage": 86,
            "speed": 105,
            "xpValue": 72,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 109,
            "x": 2472,
            "y": 3048,
            "kind": "nebula_jelly",
            "hp": 490,
            "maxHp": 490,
            "damage": 65,
            "speed": 95,
            "xpValue": 68,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 110,
            "x": 2568,
            "y": 3048,
            "kind": "eclipse_hound",
            "hp": 532,
            "maxHp": 532,
            "damage": 73,
            "speed": 165,
            "xpValue": 74,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 111,
            "x": 2664,
            "y": 3048,
            "kind": "void_moth",
            "hp": 462,
            "maxHp": 462,
            "damage": 65,
            "speed": 125,
            "xpValue": 66,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2664,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 112,
            "x": 2760,
            "y": 3048,
            "kind": "star_weaver",
            "hp": 518,
            "maxHp": 518,
            "damage": 72,
            "speed": 145,
            "xpValue": 70,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 113,
            "x": 2856,
            "y": 3048,
            "kind": "crater_mimic",
            "hp": 644,
            "maxHp": 644,
            "damage": 81,
            "speed": 90,
            "xpValue": 78,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2856,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 114,
            "x": 2952,
            "y": 3048,
            "kind": "comet_larva",
            "hp": 504,
            "maxHp": 504,
            "damage": 72,
            "speed": 150,
            "xpValue": 72,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2952,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 115,
            "x": 3048,
            "y": 3048,
            "kind": "choir_pillar",
            "hp": 700,
            "maxHp": 700,
            "damage": 80,
            "speed": 80,
            "xpValue": 80,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3048,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 116,
            "x": 3144,
            "y": 3048,
            "kind": "gravity_angel",
            "hp": 476,
            "maxHp": 476,
            "damage": 72,
            "speed": 160,
            "xpValue": 74,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3144,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 117,
            "x": 3240,
            "y": 3048,
            "kind": "orbit_watcher",
            "hp": 518,
            "maxHp": 518,
            "damage": 72,
            "speed": 110,
            "xpValue": 72,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3240,
              "spawnY": 3048,
              "patrolRadius": 120
            }
          },
          {
            "id": 118,
            "x": 1800,
            "y": 3144,
            "kind": "azure_astral_seraph",
            "hp": 1157,
            "maxHp": 1157,
            "damage": 83,
            "speed": 110,
            "xpValue": 101,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 119,
            "x": 1896,
            "y": 3144,
            "kind": "azure_nebula_jelly",
            "hp": 1038,
            "maxHp": 1038,
            "damage": 74,
            "speed": 100,
            "xpValue": 95,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1896,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 120,
            "x": 1992,
            "y": 3144,
            "kind": "azure_eclipse_hound",
            "hp": 1126,
            "maxHp": 1126,
            "damage": 89,
            "speed": 173,
            "xpValue": 104,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1992,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 121,
            "x": 2088,
            "y": 3144,
            "kind": "azure_void_moth",
            "hp": 981,
            "maxHp": 981,
            "damage": 81,
            "speed": 131,
            "xpValue": 92,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2088,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 122,
            "x": 2184,
            "y": 3144,
            "kind": "azure_star_weaver",
            "hp": 1100,
            "maxHp": 1100,
            "damage": 87,
            "speed": 152,
            "xpValue": 98,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2184,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 123,
            "x": 2280,
            "y": 3144,
            "kind": "azure_crater_mimic",
            "hp": 1364,
            "maxHp": 1364,
            "damage": 92,
            "speed": 94,
            "xpValue": 109,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2280,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 124,
            "x": 2376,
            "y": 3144,
            "kind": "azure_comet_larva",
            "hp": 1069,
            "maxHp": 1069,
            "damage": 87,
            "speed": 158,
            "xpValue": 101,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 125,
            "x": 2472,
            "y": 3144,
            "kind": "azure_choir_pillar",
            "hp": 1487,
            "maxHp": 1487,
            "damage": 96,
            "speed": 84,
            "xpValue": 112,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 126,
            "x": 2568,
            "y": 3144,
            "kind": "azure_gravity_angel",
            "hp": 1012,
            "maxHp": 1012,
            "damage": 89,
            "speed": 168,
            "xpValue": 104,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2568,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 127,
            "x": 2664,
            "y": 3144,
            "kind": "azure_orbit_watcher",
            "hp": 1100,
            "maxHp": 1100,
            "damage": 83,
            "speed": 116,
            "xpValue": 101,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2664,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 128,
            "x": 2760,
            "y": 3144,
            "kind": "crimson_astral_seraph",
            "hp": 1500,
            "maxHp": 1500,
            "damage": 94,
            "speed": 116,
            "xpValue": 137,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2760,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 129,
            "x": 2856,
            "y": 3144,
            "kind": "crimson_nebula_jelly",
            "hp": 1346,
            "maxHp": 1346,
            "damage": 90,
            "speed": 105,
            "xpValue": 129,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2856,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 130,
            "x": 2952,
            "y": 3144,
            "kind": "crimson_eclipse_hound",
            "hp": 1461,
            "maxHp": 1461,
            "damage": 108,
            "speed": 182,
            "xpValue": 141,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2952,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 131,
            "x": 3048,
            "y": 3144,
            "kind": "crimson_void_moth",
            "hp": 1272,
            "maxHp": 1272,
            "damage": 95,
            "speed": 138,
            "xpValue": 125,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3048,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 132,
            "x": 3144,
            "y": 3144,
            "kind": "crimson_star_weaver",
            "hp": 1426,
            "maxHp": 1426,
            "damage": 104,
            "speed": 160,
            "xpValue": 133,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3144,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 133,
            "x": 3240,
            "y": 3144,
            "kind": "crimson_crater_mimic",
            "hp": 1769,
            "maxHp": 1769,
            "damage": 108,
            "speed": 99,
            "xpValue": 148,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 3240,
              "spawnY": 3144,
              "patrolRadius": 120
            }
          },
          {
            "id": 134,
            "x": 1800,
            "y": 3240,
            "kind": "crimson_comet_larva",
            "hp": 1386,
            "maxHp": 1386,
            "damage": 104,
            "speed": 165,
            "xpValue": 137,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1800,
              "spawnY": 3240,
              "patrolRadius": 120
            }
          },
          {
            "id": 135,
            "x": 1896,
            "y": 3240,
            "kind": "crimson_choir_pillar",
            "hp": 1927,
            "maxHp": 1927,
            "damage": 115,
            "speed": 88,
            "xpValue": 152,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1896,
              "spawnY": 3240,
              "patrolRadius": 120
            }
          },
          {
            "id": 136,
            "x": 1992,
            "y": 3240,
            "kind": "crimson_gravity_angel",
            "hp": 1311,
            "maxHp": 1311,
            "damage": 108,
            "speed": 176,
            "xpValue": 141,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 1992,
              "spawnY": 3240,
              "patrolRadius": 120
            }
          },
          {
            "id": 137,
            "x": 2088,
            "y": 3240,
            "kind": "crimson_orbit_watcher",
            "hp": 1426,
            "maxHp": 1426,
            "damage": 101,
            "speed": 121,
            "xpValue": 137,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2088,
              "spawnY": 3240,
              "patrolRadius": 120
            }
          },
          {
            "id": 138,
            "x": 2184,
            "y": 3240,
            "kind": "abyssal_overlord",
            "hp": 3300,
            "maxHp": 3300,
            "damage": 170,
            "speed": 110,
            "xpValue": 220,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2184,
              "spawnY": 3240,
              "patrolRadius": 120
            }
          },
          {
            "id": 139,
            "x": 2280,
            "y": 3240,
            "kind": "demonic_master_craftsman",
            "hp": 3500,
            "maxHp": 3500,
            "damage": 175,
            "speed": 110,
            "xpValue": 300,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2280,
              "spawnY": 3240,
              "patrolRadius": 120
            }
          },
          {
            "id": 140,
            "x": 2376,
            "y": 3240,
            "kind": "demonic_burning_daughter",
            "hp": 2200,
            "maxHp": 2200,
            "damage": 110,
            "speed": 120,
            "xpValue": 200,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2376,
              "spawnY": 3240,
              "patrolRadius": 120
            }
          },
          {
            "id": 141,
            "x": 2472,
            "y": 3240,
            "kind": "demonic_poisonous_daughter",
            "hp": 2200,
            "maxHp": 2200,
            "damage": 110,
            "speed": 120,
            "xpValue": 200,
            "behavior": {
              "type": "still",
              "canOpenDoors": false,
              "spawnX": 2472,
              "spawnY": 3240,
              "patrolRadius": 120
            }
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
              "grade": "ordinary",
              "floorRange": [
                1,
                5
              ],
              "cleaveTargets": 2,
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
              "grade": "ordinary",
              "floorRange": [
                1,
                5
              ],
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
              "id": "wooden_buckler",
              "name": "Wooden Buckler",
              "slot": "shield",
              "icon": "shield_buckler.png",
              "rarity": "common",
              "grade": "ordinary",
              "floorRange": [
                1,
                5
              ],
              "stats": {
                "damageBonus": 1,
                "defense": 0,
                "maxHp": 5,
                "maxMp": 0,
                "critChance": 0
              },
              "isLarge": false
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
              "grade": "ordinary",
              "floorRange": [
                1,
                5
              ],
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
              "name": "OP Test Sword",
              "slot": "weapon",
              "icon": "weapon_iron_sword.png",
              "rarity": "legendary",
              "grade": "ordinary",
              "floorRange": [
                1,
                5
              ],
              "cleaveTargets": 2,
              "stats": {
                "damageBonus": 0,
                "damageBonusMin": 9999,
                "damageBonusMax": 9999,
                "defense": 9999,
                "maxHp": 0,
                "maxMp": 0,
                "critChance": 0.03,
                "hpRegen": 999,
                "mpRegen": 999
              }
            }
          }
        ]
      }
  }
};
