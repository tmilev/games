/**
 * DRPG — GameEngine (coordinates multi-floor simulation via FloorEngine)
 */
import { FloorEngine, SWORD_REACH } from './floor_engine.js';
import { FloorState } from './floor_state.js';
import { DungeonMap, MAP_COLS, MAP_ROWS } from './map.js';
import { TILE_SIZE } from './room.js';
import { createEnemy } from './entities.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { buildTestDungeon, USE_TEST_DUNGEON } from './test_dungeon.js';

export { SWORD_REACH };

const MAX_FLOOR_NUMBER = 10;

export class GameEngine {
  /**
   * @param {import('./game_state.js').GameState} state
   * @param {import('./floor_engine.js').EngineContext} [context]
   */
  constructor(state, context = {}) {
    /** @type {import('./game_state.js').GameState} */
    this.state = state;
    /** @type {import('./floor_engine.js').EngineContext} */
    this.context = context;
    /** @type {Map<number, FloorEngine>} */
    this.floorEngines = new Map();
  }

  /**
   * @param {number} floorNumber
   * @returns {FloorEngine}
   */
  getExistingFloorEngine(floorNumber) {
    if (
      !this.floorEngines.has(floorNumber) ||
      floorNumber < 0 ||
      floorNumber === null ||
      floorNumber === undefined
    ) {
      throw new Error(`Invalid floor number: ${floorNumber}`);
    }
    return this.floorEngines.get(floorNumber);
  }


  /**
   * @returns {Map<number, import('./entities.js').Player[]>}
   */
  floorsWithPlayers() {
    const result = new Map();
    for (const p of this.state.players.values()) {
      if (!result.has(p.floor)) {
        result.set(p.floor, []);
      }
      result.get(p.floor).push(p);
    }
    return result;
  }

  /**
   * @param {number} dt
   * @param {Object<string, import('./player_input.js').PlayerInput>} [inputsByPlayerId]
   */
  update(dt, inputsByPlayerId) {
    const floorsToUpdate = this.floorsWithPlayers();
    for (const [floor, playersOnFloor] of floorsToUpdate) {
      const floorEngine = this.getExistingFloorEngine(floor);
      floorEngine.updateFloor(dt, inputsByPlayerId, playersOnFloor);
    }

    for (const p of this.state.players.values()) {
      if (p.onStaircaseUp) {
        this.ascendStairs(p);
      }
      if (p.onStaircaseDown) {
        this.descendStairs(p);
      }
    }

    if (player) {
      this.floorEngine.maybeSetCamera(player.x, player.y);
    }
    this.floorEngine.maybeUpdateHeadsUpDisplay();
  }

  maybeBuildFloorEngine(floorNumber) {
    if (this.floorEngines.has(floorNumber)) {
      return;
    }
    return this.buildFloor(floorNumber);
  }

  /**
   * @param {number} floorNumber
   * @returns {FloorState}
   */
  buildFloorState(floorNumber) {
    if (floorNumber === 1 && USE_TEST_DUNGEON) {
      return buildTestDungeon();
    }
    const map = new DungeonMap(MAP_COLS, MAP_ROWS);
    map.generate(floorNumber === 0);
    const enemies = [];
    const pool = Object.values(ENEMY_TYPES)
      .filter((c) => c.kind !== 'boss' && (c.minFloor || 1) <= floorNumber)
      .map((c) => c.kind);
    for (let i = 1; i < map.rooms.length; i++) {
      const room = map.rooms[i];
      const count = 2 + Math.floor(Math.random() * 5);
      for (let j = 0; j < count; j++) {
        const ex = (room.x + 1 + Math.random() * (room.w - 2)) * TILE_SIZE;
        const ey = (room.y + 1 + Math.random() * (room.h - 2)) * TILE_SIZE;
        const downStairs = map.stairsPosition;
        const upStairs = map.upStairsPosition;
        const nearDown = downStairs && Math.hypot(ex - downStairs.x, ey - downStairs.y) < TILE_SIZE;
        const nearUp = upStairs && Math.hypot(ex - upStairs.x, ey - upStairs.y) < TILE_SIZE;
        if (nearDown || nearUp) {
          continue;
        }
        const kind = (i === map.rooms.length - 1 && j === 0)
          ? 'boss'
          : pool[Math.floor(Math.random() * pool.length)];
        enemies.push(createEnemy(ex, ey, kind, floorNumber));
      }
    }
    return new FloorState(map, enemies);
  }

  /**
   * @param {number} floorNumber
   * @returns {FloorEngine}
   */
  buildFloor(floorNumber) {
    const floorState = this.buildFloorState(floorNumber);
    floorState.floor = floorNumber;
    floorState.players = this.state.players;
    floorState.lootRng = this.state.lootRng;
    floorState.isGameOver = this.state.isGameOver;
    floorState.projectiles = [];

    this.state.floorStates.set(floorNumber, floorState);
    let result = new FloorEngine(floorState, this.context);
    this.floorEngines.set(floorNumber, result);
    return result;
  }



  movePlayerToFloor(player, floorNumber) {
 /*   const floor = player && player.floor !== undefined ? player.floor : 0;
    const fs = this.state.getOrCreateFloorState(floor);
    fs.players = this.state.players;
    fs.floor = floor;
    fs.lootRng = this.state.lootRng;
    fs.isGameOver = this.state.isGameOver;
    if (!fs.projectiles) {
      fs.projectiles = [];
    }
    const engine = new FloorEngine(fs, this.context);
    engine.buildFloor(player);
*/  }

  /**
   * @param {import('./entities.js').Player} player
   */
  ascendStairs(player) {
    if (!player || player.floor === undefined) {
      throw new Exception('[GameEngine] ascendStairs: player.floor is undefined', player);
    }
    const targetFloor = player.floor - 1;
    if (targetFloor < 0) {
      console.log("Unexpected ascendStairs at town level.");
      return;
    }
    const targetEngine = this.maybeBuildFloorEngine(targetFloor);
    const targetMap = targetEngine.floorState.map;
    const stairsPosition = targetMap;
    if (!stairsPosition) {
      console.log("Map is missing stairs position.");
      return;
    }

    player.floor = targetFloor;
    player.stairCooldown = 1.0;
    const targetX = targetMap.stairsPosition.x;
    const targetY = targetMap.stairsPosition.y - 32;
    if (!targetMap.isSolidAtPixel(targetX, targetY)) {
      player.x = targetX;
      player.y = targetY;
    } else {
      player.x = targetMap.stairsPosition.x;
      player.y = targetMap.stairsPosition.y;
    }
    player.moveTarget = null;
    const isLocalPlayer = !this.context.player || player === this.context.player;
    if (isLocalPlayer) {
      targetEngine.maybeSetCamera(player.x, player.y);
      targetEngine.maybeUpdateHeadsUpDisplay();
      targetEngine.maybeSaveGame();
      if (this.context.onFloorChanged) {
        this.context.onFloorChanged();
      }
    } else {
      this.context.onRemotePlayerFloorChange(player);
    }
    console.log('[DO_NOT_SUBMIT] ascendStairs:', { floor: player.floor, x: player.x, y: player.y });
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  descendStairs(player) {
    const targetFloor = player.floor + 1;
    if (targetFloor > MAX_FLOOR_NUMBER) {
      console.log('Unexpected descendStairs at bottom floor.');
      return;
    }
    const targetEngine = this.maybeBuildFloorEngine(targetFloor);
    const targetMap = targetEngine.floorState.map;
    const upStairsPosition = targetMap.upStairsPosition;
    if (!upStairsPosition) {
      console.log('Map is missing upStairsPosition.');
      return;
    }

    player.floor = targetFloor;
    player.stairCooldown = 1.0;
    const targetX = upStairsPosition.x;
    const targetY = upStairsPosition.y + 32;
    if (!targetMap.isSolidAtPixel(targetX, targetY)) {
      player.x = targetX;
      player.y = targetY;
    } else {
      player.x = upStairsPosition.x;
      player.y = upStairsPosition.y;
    }
    player.moveTarget = null;
    const isLocalPlayer = !this.context.player || player === this.context.player;
    if (isLocalPlayer) {
      targetEngine.maybeSetCamera(player.x, player.y);
      targetEngine.maybeUpdateHeadsUpDisplay();
    } else {
      this.context.onRemotePlayerFloorChange(player);
    }
    console.log('[DO_NOT_SUBMIT] descendStairs:', { floor: player.floor, x: player.x, y: player.y });
  }



  /**
   * @param {import('./entities.js').Player} player
   * @param {number} [targetX]
   * @param {number} [targetY]
   */
  performCleave(player, targetX, targetY) {
    this.getExistingFloorEngine(player.floor).performCleave(player, targetX, targetY);
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  closeNearbyDoors(player) {
    this.getExistingFloorEngine(player.floor).closeNearbyDoors(player);
  }

  /**
   * @param {number} wx
   * @param {number} wy
   * @param {number} maxDist
   * @returns {import('./entities.js').Enemy|null}
   */
  findEnemyNear(wx, wy, maxDist) {
    return this.getExistingFloorEngine(this.context.player.floor).findEnemyNear(wx, wy, maxDist);
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  cycleActiveSpell(player) {
    this.getExistingFloorEngine(player.floor).cycleActiveSpell(player);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {string} slot
   */
  unequipSlot(player, slot) {
    this.getExistingFloorEngine(player.floor).unequipSlot(player, slot);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   */
  dropInventoryItem(player, index) {
    this.getExistingFloorEngine(player.floor).dropInventoryItem(player, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   */
  destroyInventoryItem(player, index) {
    this.getExistingFloorEngine(player.floor).destroyInventoryItem(player, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   */
  consumeInventoryItem(player, index) {
    this.getExistingFloorEngine(player.floor).consumeInventoryItem(player, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  drinkPotion(player) {
    this.getExistingFloorEngine(player.floor).drinkPotion(player);
  }
}
