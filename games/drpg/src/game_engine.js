/**
 * DRPG — GameEngine (coordinates multi-floor simulation via FloorEngine)
 */
import { FloorEngine, SWORD_REACH } from './floor_engine.js';

export { SWORD_REACH };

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
    /** @type {FloorEngine} */
    this.floorEngine = new FloorEngine(state, context);
    this.floorEngine.onBuildFloor = (p) => this.buildFloor(p);
    /** @type {Map<number, FloorEngine>} */
    this.floorEngines = new Map();
  }

  /**
   * @param {number} [floor]
   * @returns {FloorEngine|null}
   */
  getFloorEngine(floor) {
    const floorState = this.state.getFloorState(floor);
    if (!floorState || !floorState.map) {
      return null;
    }
    floorState.players = this.state.players;
    floorState.floor = floor;
    floorState.lootRng = this.state.lootRng;
    floorState.isGameOver = this.state.isGameOver;
    if (!floorState.projectiles) {
      floorState.projectiles = [];
    }
    let engine = this.floorEngines.get(floor);
    if (!engine) {
      engine = new FloorEngine(floorState, this.context);
      this.floorEngines.set(floor, engine);
    } else {
      engine.state = floorState;
    }
    return engine;
  }

  /**
   * @returns {{ c: number, r: number }|undefined}
   */
  get lastMinimapTile() {
    return this.floorEngine.lastMinimapTile;
  }

  /**
   * @param {{ c: number, r: number }} tile
   */
  set lastMinimapTile(tile) {
    this.floorEngine.lastMinimapTile = tile;
  }

  /**
   * @param {number} dt
   * @param {Object<string, import('./player_input.js').PlayerInput>} [inputsByPlayerId]
   */
  update(dt, inputsByPlayerId) {
    const context = this.context;
    const player = context.player;

    const visitedFloors = new Set();
    for (const p of this.state.players.values()) {
      if ((p.stairCooldown || 0) > 0) {
        p.stairCooldown = Math.max(0, p.stairCooldown - dt);
        continue;
      }
      const f = p.floor ?? 0;
      if (visitedFloors.has(f)) {
        continue;
      }
      const engine = this.getFloorEngine(f);
      if (!engine) {
        continue;
      }
      visitedFloors.add(f);
      engine.updateOneFloor(dt, inputsByPlayerId, p, context, f);
    }

    for (const p of this.state.players.values()) {
      if ((p.stairCooldown || 0) > 0) {
        p.stairCooldown = Math.max(0, p.stairCooldown - dt);
        continue;
      }
      const f = p.floor ?? 0;
      const engine = this.getFloorEngine(f);
      if (!engine || !engine.state.map) {
        continue;
      }
      const map = engine.state.map;
      if (map.upStairsPosition && f > 0) {
        const dist = Math.hypot(p.x - map.upStairsPosition.x, p.y - map.upStairsPosition.y);
        if (dist < 20) {
          this.ascendStairs(p);
          continue;
        }
      }
      if (map.stairsPosition) {
        const dist = Math.hypot(p.x - map.stairsPosition.x, p.y - map.stairsPosition.y);
        if (dist < 20) {
          this.descendStairs(p);
        }
      }
    }

    if (player) {
      this.floorEngine.maybeSetCamera(player.x, player.y);
    }
    this.floorEngine.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  buildFloor(player) {
    const floor = player && player.floor !== undefined ? player.floor : 0;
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
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  ascendStairs(player) {
    if (!player || this.state.isGameOver) {
      return;
    }
    if (player.floor === undefined) {
      console.error('[GameEngine] ascendStairs: player.floor is undefined', player);
    }
    const currentFloor = player.floor !== undefined ? player.floor : 0;
    if (currentFloor <= 0) {
      return;
    }
    if (this.context.onRequestFloorChange && this.context.onRequestFloorChange('up')) {
      return;
    }
    player.floor = Math.max(0, currentFloor - 1);
    player.stairCooldown = 1.0;
    this.buildFloor(player);
    const targetEngine = this.getFloorEngine(player.floor);
    const targetMap = targetEngine ? targetEngine.floorState.map : null;
    if (targetMap) {
      if (targetMap.stairsPosition) {
        const targetX = targetMap.stairsPosition.x;
        const targetY = targetMap.stairsPosition.y - 32;
        if (!targetMap.isSolidAtPixel(targetX, targetY)) {
          player.x = targetX;
          player.y = targetY;
        } else {
          player.x = targetMap.stairsPosition.x;
          player.y = targetMap.stairsPosition.y;
        }
      } else if (targetMap.rooms && targetMap.rooms.length > 0) {
        player.x = targetMap.rooms[0].cx * 32 + 16;
        player.y = targetMap.rooms[0].cy * 32 + 16;
      }
      player.moveTarget = null;
    }
    const isLocalPlayer = !this.context.player || player === this.context.player;
    if (isLocalPlayer && targetEngine) {
      targetEngine.maybeSetCamera(player.x, player.y);
      targetEngine.maybeUpdateHeadsUpDisplay();
      targetEngine.maybeSaveGame();
      if (this.context.onFloorChanged) {
        this.context.onFloorChanged();
      }
    } else if (!isLocalPlayer && this.context.onRemotePlayerFloorChange) {
      this.context.onRemotePlayerFloorChange(player);
    }
    console.log('[DO_NOT_SUBMIT] ascendStairs:', { floor: player.floor, x: player.x, y: player.y });
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  descendStairs(player) {
    if (!player || this.state.isGameOver) {
      return;
    }
    if (player.floor === undefined) {
      console.error('[GameEngine] descendStairs: player.floor is undefined', player);
    }
    if (this.context.onRequestFloorChange && this.context.onRequestFloorChange('down')) {
      return;
    }
    const currentFloor = player.floor !== undefined ? player.floor : 0;
    player.floor = Math.min(5, currentFloor + 1);
    player.stairCooldown = 1.0;
    this.buildFloor(player);
    const targetEngine = this.getFloorEngine(player.floor);
    const targetMap = targetEngine ? targetEngine.floorState.map : null;
    if (targetMap) {
      if (targetMap.upStairsPosition) {
        const targetX = targetMap.upStairsPosition.x;
        const targetY = targetMap.upStairsPosition.y + 32;
        if (!targetMap.isSolidAtPixel(targetX, targetY)) {
          player.x = targetX;
          player.y = targetY;
        } else {
          player.x = targetMap.upStairsPosition.x;
          player.y = targetMap.upStairsPosition.y;
        }
      } else if (targetMap.rooms && targetMap.rooms.length > 0) {
        player.x = targetMap.rooms[0].cx * 32 + 16;
        player.y = targetMap.rooms[0].cy * 32 + 16;
      }
      player.moveTarget = null;
    }
    const isLocalPlayer = !this.context.player || player === this.context.player;
    if (isLocalPlayer && targetEngine) {
      targetEngine.maybeSetCamera(player.x, player.y);
      targetEngine.maybeUpdateHeadsUpDisplay();
    } else if (!isLocalPlayer && this.context.onRemotePlayerFloorChange) {
      this.context.onRemotePlayerFloorChange(player);
    }
    console.log('[DO_NOT_SUBMIT] descendStairs:', { floor: player.floor, x: player.x, y: player.y });
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} townTeleportCost
   * @returns {number|null}
   */
  teleportToTown(player, townTeleportCost) {
    return this.floorEngine.teleportToTown(player, townTeleportCost);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} [targetX]
   * @param {number} [targetY]
   */
  performCleave(player, targetX, targetY) {
    const engine = this.getFloorEngine(player && player.floor !== undefined ? player.floor : 0);
    if (engine) {
      engine.performCleave(player, targetX, targetY);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  closeNearbyDoors(player) {
    const engine = this.getFloorEngine(player && player.floor !== undefined ? player.floor : 0);
    if (engine) {
      engine.closeNearbyDoors(player);
    }
  }

  /**
   * @param {number} wx
   * @param {number} wy
   * @param {number} maxDist
   * @returns {import('./entities.js').Enemy|null}
   */
  findEnemyNear(wx, wy, maxDist) {
    const p = this.context.player;
    const engine = this.getFloorEngine(p ? (p.floor ?? 0) : 0);
    return engine ? engine.findEnemyNear(wx, wy, maxDist) : null;
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  cycleActiveSpell(player) {
    this.floorEngine.cycleActiveSpell(player);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {string} slot
   */
  unequipSlot(player, slot) {
    this.floorEngine.unequipSlot(player, slot);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   */
  dropInventoryItem(player, index) {
    this.floorEngine.dropInventoryItem(player, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   */
  destroyInventoryItem(player, index) {
    this.floorEngine.destroyInventoryItem(player, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   */
  consumeInventoryItem(player, index) {
    this.floorEngine.consumeInventoryItem(player, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  drinkPotion(player) {
    this.floorEngine.drinkPotion(player);
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  revealMinimap(player) {
    const engine = this.getFloorEngine(player && player.floor !== undefined ? player.floor : 0);
    if (engine) {
      engine.revealMinimap(player);
    }
  }
}
