/**
 * DRPG — FloorState (pure per-floor state)
 */
import { DungeonMap, MAP_COLS, MAP_ROWS } from './map.js';
import { TileObject } from './tile_object.js';
import { Enemy, createEnemy } from './entities.js';
import { LootItem } from './loot_item.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';

export class FloorState {
  /**
   * @param {!DungeonMap} map
   * @param {!Array<!Enemy>=} enemies
   * @param {!Array<!Object>=} corpses
   * @param {!Array<!LootItem>=} loot
   */
  constructor(map, enemies = [], corpses = [], loot = []) {
    /** @type {!DungeonMap} */
    this.map = map;
    this.enemies = enemies;
    this.corpses = corpses;
    this.loot = loot;
    this.projectiles = [];
    this.novaEffects = [];
    /** @type {!Array<!Object>} */
    this.pendingFloatingTexts = [];
    /** @type {!Array<!Object>} */
    this.pendingNovaEffects = [];
  }

  /**
   * @param {function(!Array<!Array<!Object>>): !Array} encodeTiles
   * @return {!Object}
   */
  serialize(encodeTiles) {
    const serializedMap = {
      seed: this.map.seed,
      mapSeed: this.map.pseudoRandomGenerator.serialize(),
      tiles: encodeTiles(this.map.tiles),
      rooms: this.map.rooms,
      stairsPosition: this.map.stairsPosition,
      upStairsPosition: this.map.upStairsPosition || null,
      houses: this.map.houses || [],
      torches: this.map.torches.map((t) => ({ x: t.x, y: t.y })),
      objects: this.map.objects
    };
    if (this.map.npcs && this.map.npcs.length > 0) {
      serializedMap.npcs = this.map.npcs;
    }
    return {
      map: serializedMap,
      enemies: this.enemies.map((e) => e.serialize()),
      corpses: this.corpses,
      loot: this.loot.map((l) => l.serialize())
    };
  }

  /**
   * @param {number} floor
   * @param {*} fd
   * @param {function(!Array): !Array<!Array<!Object>>} decodeTiles
   * @return {!FloorState}
   */
  static deserialize(floor, fd, decodeTiles) {
    const mapData = fd['map'];
    const mapSeed = mapData['mapSeed'];
    const initialMapSeed = mapSeed ? mapSeed['state'] : mapData['seed'];
    const initialMapIncrement = mapSeed ? mapSeed['increment'] : 0x6D2B79F5;
    const map = new DungeonMap(MAP_COLS, MAP_ROWS, initialMapSeed, initialMapIncrement);
    map.isTown = (floor === 0);
    if (mapSeed) {
      map.pseudoRandomGenerator = PseudoRandomGenerator.deserialize(mapSeed);
    }
    map.tiles = decodeTiles(mapData['tiles']);
    map.rooms = mapData['rooms'];
    map.stairsPosition = mapData['stairsPosition'] || mapData['stairsPos'] || { x: 0, y: 0 };
    map.upStairsPosition = mapData['upStairsPosition'] || null;
    map.houses = mapData['houses'] || [];
    map.npcs = mapData['npcs'] || [];
    if (floor === 0 && map.npcs.length === 0) {
      map.populateTownNpcs();
    }
    if (mapData['torches']) {
      map.torches = mapData['torches'].map((t) => ({ x: t['x'], y: t['y'] }));
    }
    const enemies = (fd['enemies'] || []).map((ed) => {
      const e = createEnemy(ed['x'], ed['y'], ed['kind'], floor);
      if (ed['id'] !== undefined) {
        e.id = ed['id'];
        if (typeof ed['id'] === 'number' && ed['id'] >= Enemy.nextId) {
          Enemy.nextId = ed['id'] + 1;
        }
      }
      e.hp = ed['hp'];
      e.maxHp = ed['maxHp'];
      return e;
    });
    const corpses = fd['corpses'] || [];
    const loot = (fd['loot'] || []).map((ld) => LootItem.deserialize(ld));
    FloorState.loadMapObjects(map, mapData['objects']);
    return new FloorState(map, enemies, corpses, loot);
  }

  /**
   * @param {!DungeonMap} map
   * @param {?Array<*>} serializedObjects
   */
  static loadMapObjects(map, serializedObjects) {
    map.objects = [];
    if (!serializedObjects) {
      return;
    }
    for (let i = 0; i < serializedObjects.length; i++) {
      const o = serializedObjects[i];
      const obj = new TileObject(o['kind'], o['x'], o['y'], o['tileIndices'], o['angle']);
      if (obj.kind === 'door') {
        obj.isOpen = Boolean(o['isOpen']);
        obj.solid = !obj.isOpen;
        obj.blocksLight = !obj.isOpen;
      }
      map.placeTileObject(obj);
    }
  }
}
