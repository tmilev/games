/**
 * DRPG — FloorEngine (headless simulation & update loop operating on a floor's state)
 */
import { PlayerAction } from './player_action.js';
import { TILE_SIZE, ENEMY_AGGRO_RADIUS } from './room.js';
import { Projectile, Player, Enemy, Entity, AggravationState } from './entities.js';
import { FloorState, ExplodingWall } from './floor_state.js';
import { DungeonMap, MAX_FLOOR_NUMBER, CustomRoomPlacement } from './map.js';
import { RoomSpec, UnlockStep, isFeatureUnlockedByQuest } from './data/room_specs.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { DRPGGame } from './game.js';
import { TileObject } from './tile_object.js';
import { LootItem, collectLootItem, rollEnemyLoot, upgradeEquipmentRarity, undoEquipmentUpgrade, NEXT_RARITY } from './loot_item.js';
import { computeMeleeDamage, computeMitigatedDamage, getEffectiveStats, DamageOptions, PROJECTILE_EFFECTS } from './combat.js';
import { SWORD_REACH, POINT_BLANK_REACH, HERO_MAX_POTIONS, HERO_MAX_MANA_POTIONS } from './data/hero.js';
import { SPELL_FIREBALL, SPELL_FROST_NOVA, SPELL_TOWN_PORTAL, SPELL_DESTROY_WALLS, getSpellDisplayName, getSpellStats } from './data/spells.js';
import { SHOP_CATALOG, getSellPrice, getUpgradeCost, getUndoUpgradeCost } from './data/npcs.js';
import { HERO_QUOTES } from './data/hero_quotes.js';
import { MAX_INVENTORY_SIZE } from './inventory_data.js';
import { MultiplayerDifferenceUpdater } from './multiplayer_interfaces.js';
import { onTutorialLootCollected, onTutorialItemEquipped, onTutorialSpellLearned, onTutorialSpellCast } from './tutorial_dungeon.js';

const STUCK_FRAMES_THRESHOLD = 36;
const STUCK_EPSILON = 0.5;
const HIGH_AGGRO_DURATION_SECONDS = 6;
/** @const {number} */
export const LEVER_TRIGGER_RANGE = 160;
/** @const {number} */
const WALL_LOWER_DURATION_SECONDS = 5.0;
const SHORT_PATH_RADIUS_TILES = 8;
const ENEMY_SIGHT_RADIUS = 24 * TILE_SIZE;
const PATROL_IDLE_WAIT_MIN_SECONDS = 4.0;
const PATROL_IDLE_WAIT_RANGE_SECONDS = 4.0;
const CALM_UPDATE_MAX_DISTANCE = 18 * TILE_SIZE;

/**
 * @typedef {!Object} DRPGGame
 * @property {!Player|null} [player]
 * @property {function(number, number): void} [setCamera]
 * @property {function(string, string, number=): void} [addFloatingTextAboveLocalPlayer]
 * @property {function(number, number, number, number, number, string=): void} [addNovaEffect]
 * @property {function(): void} [updateHeadsUpDisplay]
 * @property {function(): void} [renderInventory]
 * @property {function(number, number, string, string): void} [addFloatingText]
 * @property {function(string, string=): void} [addLogMessage]
 * @property {function(number, number): void} [rebakeTorchesNear]
 * @property {function(number): boolean} [restoreFloorState]
 * @property {function(): void} [initMinimap]
 * @property {function(): void} [bakeTorchLights]
 * @property {function(): void} [clearEffects]
 * @property {function(): void} [saveGame]
 * @property {!Object} [renderer]
 * @property {!MultiplayerDifferenceUpdater} multiplayerDifferenceUpdater
 */

export const STAIRCASE_TRIGGER_RADIUS = 41;

export class FloorEngine {
  /**
   * @param {!FloorState} floorState
   * @param {!DRPGGame=} gameContext
   */
  constructor(floorState, gameContext = /** @type {!DRPGGame} */ ({})) {
    if (!gameContext.multiplayerDifferenceUpdater) {
      throw new Error('FloorEngine: gameContext.multiplayerDifferenceUpdater is required');
    }
    /** @type {!FloorState} */
    this.floorState = floorState;
    /** @type {!DRPGGame} */
    this.gameContext = gameContext;
    /** @type {!MultiplayerDifferenceUpdater} */
    this.multiplayerDifferenceUpdater = gameContext.multiplayerDifferenceUpdater;
    /** @type {number} */
    this.stuckFrames = 0;
    /** @type {!Map<string, { c: number, r: number }>} */
    this.lastMinimapTileByPlayer = new Map();
    /** @type {!Array<{ row: number, col: number, remaining: number }>} */
    this.loweringWalls = [];
    /** @type {number} */
    this.floorTime = 0;
    /** @type {!Map<string, number>} */
    this.lastInventoryFullQuoteTimeByPlayer = new Map();
    /** @type {!Map<string, number>} */
    this.lastQuestDoorReminderTimeByPlayer = new Map();
  }

  /**
   * @param {!Player} player
   * @param {string} text
   * @param {string} color
   * @param {number} [life]
   */
  maybeAddFloatingTextAbovePlayer(player, text, color, life = 1.0) {
    const localPlayerId = this.gameContext.state ? this.gameContext.state.localPlayerId : null;
    if (player && (!localPlayerId || player.id === localPlayerId)) {
      this.maybeAddFloatingTextAboveLocalPlayer(text, color, life);
    }
    if (player && this.floorState.pendingFloatingTexts) {
      this.floorState.pendingFloatingTexts.push({ 'x': player.x, 'y': player.y - 24, 'text': text, 'color': color, 'life': life });
    }
  }

  /**
   * @param {string} text
   * @param {string} color
   * @param {number} [life]
   */
  maybeAddFloatingTextAboveLocalPlayer(text, color, life = 1.0) {
    if (this.gameContext.addFloatingTextAboveLocalPlayer) {
      this.gameContext.addFloatingTextAboveLocalPlayer(text, color, life);
    }
  }

  maybeAddNovaEffect(x, y, radius, maxRadius, life, rgb = undefined) {
    if (this.gameContext.addNovaEffect) {
      if (!this.gameContext.state || this.gameContext.state.floorStates.get(this.gameContext.state.getPlayer().floor) === this.floorState) {
        this.gameContext.addNovaEffect(x, y, radius, maxRadius, life, rgb);
      }
    }
    if (this.floorState.pendingNovaEffects) {
      this.floorState.pendingNovaEffects.push({ 'x': x, 'y': y, 'radius': radius, 'maxRadius': maxRadius, 'life': life, 'rgb': rgb });
    }
  }

  maybeUpdateHeadsUpDisplay() {
    if (this.gameContext.updateHeadsUpDisplay) {
      this.gameContext.updateHeadsUpDisplay();
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeSetCamera(x, y) {
    if (this.gameContext.setCamera) {
      this.gameContext.setCamera(x, y);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   * @param {number} [life]
   */
  maybeAddFloatingText(x, y, text, color, life = 0.9) {
    if (this.gameContext.renderer && this.gameContext.state) {
      const localFloor = this.gameContext.state.getPlayer().floor;
      if (this.gameContext.state.floorStates.get(localFloor) === this.floorState) {
        this.gameContext.renderer.addFloatingText(localFloor, x, y, text, color, life);
        if (this.gameContext.addLogMessage) {
          this.gameContext.addLogMessage(text, color);
        }
      }
    }
    if (this.floorState.pendingFloatingTexts) {
      this.floorState.pendingFloatingTexts.push({ 'x': x, 'y': y, 'text': text, 'color': color, 'life': life });
    }
  }

  /**
   * @param {number} dt
   * @param {!Object<string, !Array<!PlayerAction>>} actionsByPlayerId
   * @param {!Array<!Player>} playersInFloor
   */
  updateFloor(dt, actionsByPlayerId, playersInFloor) {
    this.floorTime += dt;
    this.updatePlayers(dt, actionsByPlayerId, playersInFloor);
    if (this.floorState.map) {
      this.floorState.map.clearEntityCollectionTileAdjacencies(playersInFloor);
      this.floorState.map.clearEntityCollectionTileAdjacencies(this.floorState.enemies);
      this.floorState.map.updateEntityCollectionTileAdjacencies(playersInFloor);
      this.floorState.map.updateEntityCollectionTileAdjacencies(this.floorState.enemies);
    }
    this.updateEnemies(dt, playersInFloor);
    this.updateProjectiles(dt, playersInFloor);
    const floorNumber = playersInFloor.length > 0 ? playersInFloor[0].floor : 0;
    this.updateExplodingWalls(dt, floorNumber);
    this.updateLoweringWalls(dt);
    if (this.gameContext.renderer) {
      if (playersInFloor.length > 0) {
        this.updateFloatingTexts(dt, this.gameContext.renderer.getFloatingTexts(playersInFloor[0].floor));
      }
      this.updateNovaEffects(dt, this.gameContext.renderer.novaEffects);
    }
    this.updateStaircaseTransitions(playersInFloor);
  }

  /**
   * Advances lowering gate walls and marks them passable (`tile.lowered = true`) once fully sunk.
   * @param {number} dt
   */
  updateLoweringWalls(dt) {
    if (this.loweringWalls.length === 0) {
      return;
    }
    const map = this.floorState.map;
    for (let i = this.loweringWalls.length - 1; i >= 0; i--) {
      const entry = this.loweringWalls[i];
      entry.remaining -= dt;
      if (entry.remaining <= 0) {
        const tile = map.tiles[entry.row] && map.tiles[entry.row][entry.col];
        if (tile) {
          tile.lowering = false;
          tile.lowered = true;
          if (this.gameContext.renderer && this.gameContext.renderer.rebakeTorchesNear) {
            this.gameContext.renderer.rebakeTorchesNear(
              entry.col * TILE_SIZE + TILE_SIZE / 2,
              entry.row * TILE_SIZE + TILE_SIZE / 2,
              6
            );
          }
        }
        this.loweringWalls.splice(i, 1);
      }
    }
  }

  /**
   * @param {!Player} player
   */
  updatePlayerStaircaseTransition(player) {
    player.onStaircaseUp = false;
    player.onStaircaseDown = false;
    const map = this.floorState.map;
    if (!map) {
      throw new Error("Map is not initialized");
    }
    if (map.upStairsPosition && player.floor > 0) {
      const distanceUp = Math.hypot(player.x - map.upStairsPosition.x, player.y - map.upStairsPosition.y);
      if (distanceUp < STAIRCASE_TRIGGER_RADIUS) {
        player.onStaircaseUp = true;
      }
    }
    if (map.stairsPosition) {
      const distanceDown = Math.hypot(player.x - map.stairsPosition.x, player.y - map.stairsPosition.y);
      if (distanceDown < STAIRCASE_TRIGGER_RADIUS) {
        player.onStaircaseDown = true;
      }
    }
  }

  /**
   * @param {!Array<!Player>} playersInFloor
   */
  updateStaircaseTransitions(playersInFloor) {
    for (const player of playersInFloor) {
      this.updatePlayerStaircaseTransition(player);
    }
  }

  /**
   * @param {number} dt
   * @param {!Object<string, !Array<!PlayerAction>>} actionsByPlayerId
   * @param {!Array<!Player>} playersInFloor
   */
  updatePlayers(dt, actionsByPlayerId, playersInFloor) {
    for (const player of playersInFloor) {
      const playerActions = actionsByPlayerId[player.id] || [];
      this.updatePlayer(dt, player, playerActions);
    }
  }

  /**
   * @param {number} dt
   * @param {!Array<!Player>} playersInFloor
   */
  updateEnemies(dt, playersInFloor) {
    for (let i = 0; i < this.floorState.enemies.length; i++) {
      this.updateOneEnemy(this.floorState.enemies[i], dt, i, playersInFloor);
    }
  }

  /**
   * @param {!Entity} entity
   * @param {number} dt
   * @param {number} [yOffset=-18]
   */
  updateEntityEffects(entity, dt, yOffset = -18) {
    if (!entity || !entity.effects || entity.effects.length === 0) {
      return;
    }
    const tickInterval = 1.0;
    for (let i = entity.effects.length - 1; i >= 0; i--) {
      const effect = entity.effects[i];
      effect.remaining -= dt;
      effect.tickTimer += dt;
      while (effect.tickTimer >= tickInterval) {
        effect.tickTimer -= tickInterval;
        const dmg = Math.max(1, Math.round(effect.dps * tickInterval));
        entity.hp -= dmg;
        entity.hitFlash = 0.14;
        this.maybeAddFloatingText(entity.x, entity.y + yOffset, `-${dmg}`, effect.color);
      }
      if (effect.remaining <= 0) {
        entity.effects.splice(i, 1);
      }
    }
  }

  /**
   * @param {?TileObject} obj
   * @return {boolean}
   */
  isClosedUnlockedDoor(obj) {
    return Boolean(obj && obj.kind === 'door' && !obj.isOpen && !obj.locked);
  }

  openNearbyDoorsForEnemy(enemy) {
    if (!enemy.canOpenDoors || !this.floorState.map || !this.floorState.map.objects) {
      return;
    }
    const actionCounterThreshold = enemy.maxActionCounter || 15;
    enemy.actionCounter = (enemy.actionCounter || 0) + 1;
    if (enemy.actionCounter < actionCounterThreshold) {
      return;
    }
    enemy.actionCounter = 0;
    const reachDistance = 42;
    for (let i = 0; i < this.floorState.map.objects.length; i++) {
      const obj = this.floorState.map.objects[i];
      if (this.isClosedUnlockedDoor(obj) && Math.hypot(obj.x - enemy.x, obj.y - enemy.y) < reachDistance) {
        obj.isOpen = true;
        obj.solid = false;
        obj.blocksLight = false;
        this.maybeRebakeTorchesNear(obj.x, obj.y);
      }
    }
  }

  separateTwoEntities(enemy, other) {
    if (other === enemy || other.hp <= 0) {
      return;
    }
    const dx = enemy.x - other.x;
    const dy = enemy.y - other.y;
    const distance = Math.hypot(dx, dy);
    const minDist = enemy.radius + other.radius;
    if (distance >= minDist) {
      return;
    }
    const nx = distance > 0.001 ? dx / distance : 1;
    const ny = distance > 0.001 ? dy / distance : 0;
    if (other.isPlayer) {
      const overlap = minDist - distance;
      enemy.moveWithCollision(nx * overlap, ny * overlap, this.floorState.map);
      return;
    }
    const overlap = (minDist - distance) * 0.5;
    enemy.moveWithCollision(nx * overlap, ny * overlap, this.floorState.map);
    other.moveWithCollision(-nx * overlap, -ny * overlap, this.floorState.map);
  }

  separateFromAdjacentEnemies(enemy) {
    if (!enemy.adjacentTiles) {
      return;
    }
    for (const tile of enemy.adjacentTiles) {
      if (!tile.adjacentEntities) {
        continue;
      }
      for (const other of tile.adjacentEntities) {
        this.separateTwoEntities(enemy, other);
      }
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {!Array<!Player>} playersInFloor
   * @return {!Player|null}
   */
  findNearestPlayer(x, y, playersInFloor) {
    if (playersInFloor.length === 0) {
      return null;
    }
    let nearest = null;
    let bestDistance = Infinity;
    for (const candidate of playersInFloor) {
      if (candidate.hp <= 0) {
        continue;
      }
      const distance = Math.hypot(candidate.x - x, candidate.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = candidate;
      }
    }
    return nearest;
  }

  /**
   * Moves `enemy` by `(stepX, stepY)` with map collision and updates walk animation/facing.
   * @param {!Enemy} enemy
   * @param {number} stepX
   * @param {number} stepY
   * @param {number} speedMult
   * @param {number} dt
   */
  stepEnemyMovement(enemy, stepX, stepY, speedMult, dt) {
    enemy.isMoving = true;
    enemy.walkTimer += dt * 10 * speedMult;
    enemy.moveWithCollision(stepX, stepY, this.floorState.map);
    enemy.facing = stepX >= 0 ? 1 : -1;
    if (enemy.aggravationState === AggravationState.CALM) {
      enemy.facingAngle = Math.atan2(stepY, stepX);
    }
  }

  /**
   * Fires a single ranged projectile from `enemy` toward `(dx, dy)` at `distance`.
   * @param {!Enemy} enemy
   * @param {number} dx
   * @param {number} dy
   * @param {number} distance
   */
  fireEnemyProjectile(enemy, dx, dy, distance) {
    enemy.facing = dx >= 0 ? 1 : -1;
    enemy.attackCooldown = enemy.attackCooldownDuration;
    enemy.attackAnimTimer = 0.22;
    const projectile = new Projectile(
      enemy.x,
      enemy.y,
      (dx / distance) * enemy.projectileSpeed,
      (dy / distance) * enemy.projectileSpeed,
      enemy.damage,
      enemy.projectileColor
    );
    projectile.fromEnemy = true;
    projectile.projectileType = enemy.projectileType || 'arrow';
    projectile.effectDuration = enemy.effectDuration || 0;
    projectile.effectDamagePerSecond = enemy.effectDamagePerSecond || 0;
    this.floorState.projectiles.push(projectile);
  }

  /**
   * Updates movement and firing for a basic (non-door-opening) ranged enemy.
   * @param {!Enemy} enemy
   * @param {number} dx
   * @param {number} dy
   * @param {number} distance
   * @param {number} moveDx
   * @param {number} moveDy
   * @param {number} moveDist
   * @param {number} speedMult
   * @param {number} dt
   */
  updateBasicRangedEnemy(enemy, dx, dy, distance, moveDx, moveDy, moveDist, speedMult, dt) {
    if ((distance < 320 || enemy.path.length > 0) && distance > enemy.attackRange && moveDist > 0) {
      this.stepEnemyMovement(
        enemy,
        (moveDx / moveDist) * enemy.speed * speedMult * dt,
        (moveDy / moveDist) * enemy.speed * speedMult * dt,
        speedMult,
        dt
      );
    } else if (distance <= enemy.attackRange && distance > 0 && enemy.attackCooldown <= 0) {
      this.fireEnemyProjectile(enemy, dx, dy, distance);
    }
  }

  /**
   * Updates movement and firing for an intelligent ranged enemy (`canOpenDoors`):
   * 0) If in `attackRange` with clear line of sight, behaves like a basic ranged mob.
   * 1) Otherwise, pathfinds toward the player unless the next path node would put it
   *    inside sword reach, in which case it falls back to basic ranged mob behavior.
   * @param {!Enemy} enemy The ranged enemy being updated.
   * @param {!Player} p Target player.
   * @param {number} dx Horizontal offset from `enemy` to `p` (`p.x - enemy.x`).
   * @param {number} dy Vertical offset from `enemy` to `p` (`p.y - enemy.y`).
   * @param {number} distance Euclidean distance from `enemy` to `p`.
   * @param {number} moveDx Horizontal offset toward the next `enemy.path` waypoint (or `dx` if no path).
   * @param {number} moveDy Vertical offset toward the next `enemy.path` waypoint (or `dy` if no path).
   * @param {number} moveDist Euclidean length of `(moveDx, moveDy)`.
   * @param {number} speedMult Movement speed multiplier (e.g. `0.45` when chilled, `1` otherwise).
   * @param {number} dt Frame delta time in seconds.
   */
  updateIntelligentRangedEnemy(enemy, p, dx, dy, distance, moveDx, moveDy, moveDist, speedMult, dt) {
    const hasLineOfSight = this.floorState.map.hasClearLine(enemy.x, enemy.y, p.x, p.y);
    if (distance <= enemy.attackRange && hasLineOfSight) {
      this.updateBasicRangedEnemy(enemy, dx, dy, distance, moveDx, moveDy, moveDist, speedMult, dt);
      return;
    }
    if (
      enemy.path.length > 0 &&
      Math.hypot(p.x - enemy.path[0].x, p.y - enemy.path[0].y) > SWORD_REACH * 2 &&
      moveDist > 0
    ) {
      this.stepEnemyMovement(
        enemy,
        (moveDx / moveDist) * enemy.speed * speedMult * dt,
        (moveDy / moveDist) * enemy.speed * speedMult * dt,
        speedMult,
        dt
      );
      return;
    }
    this.updateBasicRangedEnemy(enemy, dx, dy, distance, moveDx, moveDy, moveDist, speedMult, dt);
  }

  /**
   * Updates movement and firing for a ranged enemy.
   * @param {!Enemy} enemy The ranged enemy being updated.
   * @param {!Player} p Target player.
   * @param {number} dx Horizontal offset from `enemy` to `p` (`p.x - enemy.x`).
   * @param {number} dy Vertical offset from `enemy` to `p` (`p.y - enemy.y`).
   * @param {number} distance Euclidean distance from `enemy` to `p`.
   * @param {number} moveDx Horizontal offset toward the next `enemy.path` waypoint (or `dx` if no path).
   * @param {number} moveDy Vertical offset toward the next `enemy.path` waypoint (or `dy` if no path).
   * @param {number} moveDist Euclidean length of `(moveDx, moveDy)`.
   * @param {number} speedMult Movement speed multiplier (e.g. `0.45` when chilled, `1` otherwise).
   * @param {number} dt Frame delta time in seconds.
   */
  updateRangedEnemy(enemy, p, dx, dy, distance, moveDx, moveDy, moveDist, speedMult, dt) {
    if (enemy.canOpenDoors) {
      this.updateIntelligentRangedEnemy(enemy, p, dx, dy, distance, moveDx, moveDy, moveDist, speedMult, dt);
    } else {
      this.updateBasicRangedEnemy(enemy, dx, dy, distance, moveDx, moveDy, moveDist, speedMult, dt);
    }
  }

  /**
   * Assigns a calm patrol path to `enemy.path` when idle and pathless:
   * - Returns early if already following a path or waiting between patrols.
   * - If too far from spawn, pathfinds back with `SHORT_PATH_RADIUS_TILES` (or resets spawn if unreachable).
   * - Otherwise picks a random nearby tile (up to 4 attempts) and pathfinds to it.
   * @param {!Enemy} enemy
   * @param {number} dt
   */
  updateCalmBehavior(enemy, dt) {
    const b = enemy.behavior;
    if (!b || b.type !== 'patrolling' || enemy.path.length > 0) {
      return;
    }
    b.patrolWaitTimer -= dt;
    if (b.patrolWaitTimer > 0) {
      return;
    }
    const map = this.floorState.map;
    const radius = b.patrolRadius || 120;
    const distFromSpawn = Math.hypot(enemy.x - b.spawnX, enemy.y - b.spawnY);
    if (distFromSpawn > radius) {
      const returnPath = map.findPath(enemy.x, enemy.y, b.spawnX, b.spawnY, SHORT_PATH_RADIUS_TILES, true);
      if (returnPath.length > 0) {
        enemy.path = returnPath;
        enemy.pathExpiryTimer = Math.max(4.0, returnPath.length * 0.5);
        return;
      }
      b.spawnX = Math.floor(enemy.x / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;
      b.spawnY = Math.floor(enemy.y / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;
      b.patrolWaitTimer = PATROL_IDLE_WAIT_MIN_SECONDS;
      return;
    }

    const radiusTiles = Math.max(1, Math.floor(radius / TILE_SIZE));
    const spawnCol = Math.floor(b.spawnX / TILE_SIZE);
    const spawnRow = Math.floor(b.spawnY / TILE_SIZE);
    for (let attempt = 0; attempt < 4; attempt++) {
      const dc = Math.floor(Math.random() * (radiusTiles * 2 + 1)) - radiusTiles;
      const dr = Math.floor(Math.random() * (radiusTiles * 2 + 1)) - radiusTiles;
      if (dc === 0 && dr === 0) {
        continue;
      }
      const tc = spawnCol + dc;
      const tr = spawnRow + dr;
      if (map.isSolidTile(tr, tc)) {
        continue;
      }
      const tx = tc * TILE_SIZE + TILE_SIZE / 2;
      const ty = tr * TILE_SIZE + TILE_SIZE / 2;
      const path = map.findPath(enemy.x, enemy.y, tx, ty, radiusTiles + 2, true);
      if (path.length > 0) {
        enemy.path = path;
        enemy.pathExpiryTimer = Math.max(4.0, path.length * 0.5);
        b.patrolWaitTimer = PATROL_IDLE_WAIT_MIN_SECONDS + Math.random() * PATROL_IDLE_WAIT_RANGE_SECONDS;
        return;
      }
    }
    b.patrolWaitTimer = PATROL_IDLE_WAIT_MIN_SECONDS;
  }

  /**
   * @param {!Enemy} enemy
   * @param {number} dt
   * @param {number} enemyIndex
   * @param {!Array<!Player>} playersInFloor
   */
  updateOneEnemy(enemy, dt, enemyIndex, playersInFloor) {
    this.updateEntityEffects(enemy, dt, -18);
    if (enemyIndex >= 0) {
      this.killEnemyIfDead(enemy, enemyIndex);
    }
    if (enemy.hp <= 0) {
      return;
    }
    const p = this.findNearestPlayer(enemy.x, enemy.y, playersInFloor);
    if (!p) {
      return;
    }
    this.openNearbyDoorsForEnemy(enemy);
    this.separateFromAdjacentEnemies(enemy);
    if (enemy.hitFlash > 0) {
      enemy.hitFlash -= dt;
    }
    if (enemy.chillTimer > 0) {
      enemy.chillTimer -= dt;
    }
    const speedMult = enemy.chillTimer > 0 ? 0.45 : 1;
    const attackSpeedMult = enemy.chillTimer > 0 ? 0.8 : 1;
    if (enemy.attackCooldown > 0) {
      enemy.attackCooldown -= dt * attackSpeedMult;
    }
    if (enemy.attackAnimTimer > 0) {
      enemy.attackAnimTimer -= dt;
    }

    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    const wasCalm = enemy.aggravationState === AggravationState.CALM;
    if (wasCalm && distance < ENEMY_AGGRO_RADIUS) {
      enemy.aggravationState = AggravationState.AGGRAVATED;
    }
    if (enemy.aggravationState === AggravationState.HIGHLY_AGGRAVATED) {
      enemy.highAggroTimer -= dt;
      if (enemy.highAggroTimer <= 0) {
        enemy.highAggroTimer = 0;
        enemy.aggravationState = AggravationState.AGGRAVATED;
      }
    }
    if (enemy.aggravationState === AggravationState.AGGRAVATED &&
      distance < ENEMY_SIGHT_RADIUS &&
      this.floorState.map.hasClearLine(enemy.x, enemy.y, p.x, p.y)) {
      enemy.aggravationState = AggravationState.HIGHLY_AGGRAVATED;
      enemy.highAggroTimer = HIGH_AGGRO_DURATION_SECONDS;
    }
    if (enemy.aggravationState !== AggravationState.HIGHLY_AGGRAVATED) {
      enemy.aggravationState = distance < ENEMY_AGGRO_RADIUS ? AggravationState.AGGRAVATED : AggravationState.CALM;
    }
    if (wasCalm && enemy.aggravationState !== AggravationState.CALM) {
      enemy.pathTimer = 0;
    }
    if (enemy.aggravationState === AggravationState.CALM && distance > CALM_UPDATE_MAX_DISTANCE) {
      enemy.isMoving = false;
      return;
    }
    if (enemy.aggravationState !== AggravationState.CALM) {
      enemy.facingAngle = Math.atan2(dy, dx);
    }

    enemy.isMoving = false;
    enemy.pathTimer -= dt;
    if (enemy.aggravationState === AggravationState.CALM) {
      this.updateCalmBehavior(enemy, dt);
    }
    if (enemy.aggravationState !== AggravationState.CALM && enemy.pathTimer <= 0) {
      enemy.pathTimer = 0.45;
      const pathRadiusTiles = enemy.aggravationState === AggravationState.HIGHLY_AGGRAVATED
        ? Math.max(SHORT_PATH_RADIUS_TILES, Math.ceil(distance / TILE_SIZE) + 6)
        : SHORT_PATH_RADIUS_TILES;
      const smoothLastSegment = !(enemy.attackType === 'ranged' && enemy.canOpenDoors);
      enemy.path = this.floorState.map.findPath(enemy.x, enemy.y, p.x, p.y, pathRadiusTiles, smoothLastSegment);
      enemy.pathExpiryTimer = Math.max(4.0, enemy.path.length * 0.5);
      if (enemy.aggravationState === AggravationState.HIGHLY_AGGRAVATED && enemy.path.length === 0 && distance >= ENEMY_AGGRO_RADIUS) {
        enemy.aggravationState = AggravationState.CALM;
        enemy.highAggroTimer = 0;
      }
    }

    let moveDx = dx;
    let moveDy = dy;
    let moveDist = distance;
    if (enemy.path.length > 0) {
      enemy.pathExpiryTimer = (enemy.pathExpiryTimer || 0) - dt;
      if (enemy.pathExpiryTimer <= 0) {
        enemy.path = [];
      }
    }
    if (enemy.path.length > 0) {
      const wp = enemy.path[0];
      const wdx = wp.x - enemy.x;
      const wdy = wp.y - enemy.y;
      const wdist = Math.hypot(wdx, wdy);
      if (wdist < 10) {
        enemy.path.shift();
        if (enemy.path.length > 0) {
          moveDx = enemy.path[0].x - enemy.x;
          moveDy = enemy.path[0].y - enemy.y;
          moveDist = Math.hypot(moveDx, moveDy);
        }
      } else {
        moveDx = wdx;
        moveDy = wdy;
        moveDist = wdist;
      }
    }

    const moveSpeedMult = enemy.aggravationState === AggravationState.CALM ? speedMult * 0.45 : speedMult;

    if (enemy.attackType === 'ranged') {
      this.updateRangedEnemy(enemy, p, dx, dy, distance, moveDx, moveDy, moveDist, moveSpeedMult, dt);
    } else if ((distance < 320 || enemy.path.length > 0) && distance > enemy.radius + p.radius + 4 && moveDist > 0) {
      enemy.isMoving = true;
      enemy.walkTimer += dt * 10 * moveSpeedMult;
      enemy.moveWithCollision((moveDx / moveDist) * enemy.speed * moveSpeedMult * dt, (moveDy / moveDist) * enemy.speed * moveSpeedMult * dt, this.floorState.map);
      enemy.facing = moveDx >= 0 ? 1 : -1;
      if (enemy.aggravationState === AggravationState.CALM) {
        enemy.facingAngle = Math.atan2(moveDy, moveDx);
      }
    } else if (distance <= enemy.radius + p.radius + 10 && enemy.attackCooldown <= 0) {
      const hit = computeMeleeDamage(enemy, p, new DamageOptions(false, 1.75));
      p.hp -= hit.damage;
      p.hitFlash = 0.16;
      enemy.attackCooldown = enemy.attackCooldownDuration;
      enemy.attackAnimTimer = 0.22;
      this.maybeAddFloatingText(p.x, p.y - 20, `-${hit.damage}`, '#ef4444');
      if (p.hp <= 0) {
        p.hp = 0;
      }
    }
  }

  /**
   * @param {!Player} player
   * @param {number} amount
   */
  damagePlayer(player, amount) {
    if (!player || player.hp <= 0) {
      return;
    }
    player.hp = Math.max(0, player.hp - amount);
    player.hitFlash = 0.14;
    if (this.gameContext.renderer) {
      this.gameContext.renderer.getFloatingTexts(player.floor).push({ x: player.x, y: player.y - 18, text: `-${amount}`, color: '#ef4444', life: 0.8 });
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  handleEnemyProjectileHit(projectile, projectileIndex, playersInFloor) {
    const effectByProjectileType = {
      [SPELL_FIREBALL]: { kind: 'burning', defaults: PROJECTILE_EFFECTS.burning },
      'slime': { kind: 'poison', defaults: PROJECTILE_EFFECTS.poison },
      'poison': { kind: 'poison', defaults: PROJECTILE_EFFECTS.poison }
    };
    for (const player of playersInFloor) {
      if (Math.hypot(projectile.x - player.x, projectile.y - player.y) < player.radius + projectile.radius) {
        this.damagePlayer(player, computeMitigatedDamage(projectile.damage, player));
        const effectSpec = effectByProjectileType[projectile.projectileType];
        if (effectSpec) {
          const duration = projectile.effectDuration > 0 ? projectile.effectDuration : effectSpec.defaults.duration;
          const dps = projectile.effectDamagePerSecond > 0 ? projectile.effectDamagePerSecond : effectSpec.defaults.damagePerSecond;
          player.applyEffect(effectSpec.kind, duration, dps);
        }
        this.floorState.projectiles.splice(projectileIndex, 1);
        return true;
      }
    }
    return false;
  }

  /**
   * Resolves an AOE explosion for a player projectile at its current position.
   * @param {!Projectile} projectile
   * @param {?Player} attacker
   */
  explodePlayerProjectile(projectile, attacker) {
    for (let k = this.floorState.enemies.length - 1; k >= 0; k--) {
      const other = this.floorState.enemies[k];
      if (Math.hypot(projectile.x - other.x, projectile.y - other.y) <= projectile.aoeRadius + other.radius) {
        this.damageEnemyAndKillIfDead(other, k, projectile.damage, attacker);
      }
    }
    this.maybeAddNovaEffect(projectile.x, projectile.y, 6, projectile.aoeRadius, 0.25, '249, 115, 22');
  }

  /**
   * @param {!Projectile} projectile
   * @return {?Player}
   */
  getProjectileAttacker(projectile) {
    return (projectile.ownerPlayerId && this.gameContext.state && this.gameContext.state.players)
      ? (this.gameContext.state.players.get(projectile.ownerPlayerId) || null)
      : null;
  }

  handlePlayerProjectileHit(projectile, projectileIndex) {
    for (let j = this.floorState.enemies.length - 1; j >= 0; j--) {
      const enemy = this.floorState.enemies[j];
      if (Math.hypot(projectile.x - enemy.x, projectile.y - enemy.y) < enemy.radius + projectile.radius) {
        const attacker = this.getProjectileAttacker(projectile);
        if (projectile.aoeRadius > 0) {
          this.explodePlayerProjectile(projectile, attacker);
        } else {
          this.damageEnemyAndKillIfDead(enemy, j, projectile.damage, attacker);
        }
        this.floorState.projectiles.splice(projectileIndex, 1);
        return true;
      }
    }
    return false;
  }

  updateProjectiles(dt, playersInFloor) {
    for (let i = this.floorState.projectiles.length - 1; i >= 0; i--) {
      const projectile = this.floorState.projectiles[i];
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.life -= dt;
      const hitWall = this.floorState.map.blocksProjectileAtPixel(projectile.x, projectile.y);
      if (projectile.life <= 0 || hitWall) {
        if (hitWall && !projectile.fromEnemy && projectile.aoeRadius > 0) {
          this.explodePlayerProjectile(projectile, this.getProjectileAttacker(projectile));
        }
        this.floorState.projectiles.splice(i, 1);
        continue;
      }
      if (projectile.fromEnemy) {
        this.handleEnemyProjectileHit(projectile, i, playersInFloor);
      } else {
        this.handlePlayerProjectileHit(projectile, i);
      }
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  /**
   * @param {number} dt
   * @param {!Player} p
   * @param {!Array<!PlayerAction>} actions
   */
  updatePlayer(dt, p, actions) {
    this.updateEntityEffects(p, dt, -24);
    if (p.hp <= 0) {
      p.hp = 0;
      return;
    }
    const effectiveStats = getEffectiveStats(p);
    if (effectiveStats.hpRegen > 0) {
      p.hp = Math.min(effectiveStats.maxHp, p.hp + effectiveStats.hpRegen * dt);
    }
    if (effectiveStats.mpRegen > 0) {
      p.mp = Math.min(effectiveStats.maxMp, p.mp + effectiveStats.mpRegen * dt);
    }
    if (p.attackCooldown > 0) {
      p.attackCooldown -= dt;
    }
    if (p.spellCooldowns) {
      for (const spellId in p.spellCooldowns) {
        if (p.spellCooldowns[spellId] > 0) {
          p.spellCooldowns[spellId] = Math.max(0, p.spellCooldowns[spellId] - dt);
        }
      }
    }
    if (p.slashTimer > 0) {
      p.slashTimer -= dt;
    }
    if (p.hitFlash > 0) {
      p.hitFlash -= dt;
    }
    if (p.stairCooldown > 0) {
      p.stairCooldown = Math.max(0, p.stairCooldown - dt);
    }

    if (actions && actions.length > 0) {
      this.processPlayerActions(p, actions);
    }

    this.updatePlayerMovement(dt, p);

    if (p.isMoving) {
      p.walkTimer += dt * 12;
    } else {
      p.walkTimer = 0;
    }

    let lootPickedUp = false;
    for (let i = this.floorState.loot.length - 1; i >= 0; i--) {
      const item = this.floorState.loot[i];
      item.bobPhase += dt * 3;
      const distance = Math.hypot(item.x - p.x, item.y - p.y);
      if (distance < 28) {
        const result = collectLootItem(p, item);
        if (result && result.collected) {
          this.floorState.loot.splice(i, 1);
          lootPickedUp = true;
          this.maybeAddFloatingTextAbovePlayer(p, result.text, result.color, 1.0);
          if (this.gameContext.state?.tutorial.active) {
            onTutorialLootCollected(
              this.gameContext.state.tutorial,
              item.kind,
              (q) => this.gameContext.heroQuoteToFloatingText(q)
            );
          }
        } else if (result && !result.collected) {
          const lastQuoteTime = this.lastInventoryFullQuoteTimeByPlayer.get(p.id);
          if (lastQuoteTime === undefined || this.floorTime - lastQuoteTime >= 2.0) {
            this.lastInventoryFullQuoteTimeByPlayer.set(p.id, this.floorTime);
            this.maybeAddFloatingTextAbovePlayer(p, result.text, result.color, 2.0);
          }
        }
      }
    }
    if (lootPickedUp && this.gameContext.renderInventory) {
      this.gameContext.renderInventory();
    }
    this.revealMinimap(p);
  }

  /**
   * @param {!Player} player
   * @param {number|null} [targetX]
   * @param {number|null} [targetY]
   */
  /**
   * Returns cleave candidate info if `enemy` is within cleave reach/arc/line-of-sight, or null.
   * @param {!Player} player
   * @param {!Enemy} enemy
   * @param {number} index
   * @param {number} angle
   * @return {?{ enemy: !Enemy, index: number, distance: number, absAngleDiff: number }}
   */
  getCleaveCandidate(player, enemy, index, angle) {
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > SWORD_REACH) {
      return null;
    }
    const enemyAngle = Math.atan2(dy, dx);
    const angleDiff = Math.atan2(Math.sin(enemyAngle - angle), Math.cos(enemyAngle - angle));
    if (distance > POINT_BLANK_REACH && Math.abs(angleDiff) > Math.PI / 2) {
      return null;
    }
    if (
      this.floorState.map &&
      this.floorState.map.hasClearLine &&
      !this.floorState.map.hasClearLine(player.x, player.y, enemy.x, enemy.y)
    ) {
      return null;
    }
    return { enemy, index, distance, absAngleDiff: Math.abs(angleDiff) };
  }

  /**
   * Comparator sorting cleave candidates from highest to lowest slash priority:
   * 1. Point-blank mobs (`[0, POINT_BLANK_REACH)`) rank ahead of outer-arc mobs and sort by proximity.
   * 2. Outer-arc mobs (`[POINT_BLANK_REACH, SWORD_REACH]`) sort by facing angle first, then proximity.
   * @param {{ enemy: !Enemy, index: number, distance: number, absAngleDiff: number }} a
   * @param {{ enemy: !Enemy, index: number, distance: number, absAngleDiff: number }} b
   * @return {number}
   */
  compareCleaveCandidates(a, b) {
    const aPointBlank = a.distance < POINT_BLANK_REACH;
    const bPointBlank = b.distance < POINT_BLANK_REACH;
    if (aPointBlank !== bPointBlank) {
      return aPointBlank ? -1 : 1;
    }
    if (aPointBlank) {
      return (a.distance - b.distance) || (a.absAngleDiff - b.absAngleDiff);
    }
    return (a.absAngleDiff - b.absAngleDiff) || (a.distance - b.distance);
  }

  /**
   * Executes a single PlayerAction for a player on the simulation thread.
   * @param {!Player} player
   * @param {!PlayerAction} action
   */
  processPlayerAction(player, action) {
    const type = action.type;
    if (type === 'move') {
      player.moveX = action.moveX;
      player.moveY = action.moveY;
      if (action.moveTarget) {
        player.moveTarget = action.moveTarget;
      }
      player.isMaintainingDesignatedMoveTarget = action.isMaintainingDesignatedMoveTarget;
      player.framesSinceMoveInput = action.framesSinceMoveInput;
    } else if (type === 'moveTarget') {
      if (action.moveTarget) {
        player.moveTarget = action.moveTarget;
      } else if (action.targetX !== null && action.targetY !== null) {
        player.moveTarget = { x: action.targetX, y: action.targetY };
      }
    } else if (type === 'attackMelee') {
      if (action.facingAngle !== null && action.targetX === null && action.targetY === null) {
        player.moveAngle = action.facingAngle;
      }
      this.performCleave(player, action.targetX, action.targetY);
    } else if (type === 'castSpell') {
      const angle = action.facingAngle !== null ? action.facingAngle : player.moveAngle;
      const targetX = action.targetX !== null ? action.targetX : player.x + Math.cos(angle) * 100;
      const targetY = action.targetY !== null ? action.targetY : player.y + Math.sin(angle) * 100;
      this.castActiveSpell(player, targetX, targetY);
    } else if (type === 'cycleSpell') {
      this.cycleActiveSpell(player);
    } else if (type === 'drinkPotion') {
      this.drinkPotion(player);
    } else if (type === 'drinkManaPotion') {
      this.drinkManaPotion(player);
    } else if (type === 'toggleObject') {
      if (action.targetX !== null && action.targetY !== null) {
        this.activateNearbyLever(player, action.targetX, action.targetY);
      } else {
        this.closeNearbyDoors(player);
      }
    } else if (type === 'consumeInventoryItem' && action.index !== null) {
      this.consumeInventoryItem(player, action.index);
    } else if (type === 'dropInventoryItem' && action.index !== null) {
      this.dropInventoryItem(player, action.index);
    } else if (type === 'destroyInventoryItem' && action.index !== null) {
      this.destroyInventoryItem(player, action.index);
    } else if (type === 'dropGold' && action.index !== null) {
      this.dropGold(player, action.index);
    } else if (type === 'unequipSlot' && action.slot) {
      this.unequipSlot(player, action.slot);
    } else if (type === 'buyShopItem' && action.index !== null) {
      this.buyShopItem(player, action.index);
    } else if (type === 'buyMaxShopItem' && action.index !== null) {
      this.buyShopItem(player, action.index, true);
    } else if (type === 'sellInventoryItem' && action.index !== null) {
      this.sellInventoryItem(player, action.index);
    } else if (type === 'upgradeItem') {
      this.upgradeInventoryItem(player, action.slot, action.index);
    } else if (type === 'undoUpgradeItem') {
      this.undoUpgradeInventoryItem(player, action.slot, action.index);
    } else if (type === 'updatePlayerMetadata' && action.metadata) {
      if (typeof action.metadata['readDialogue'] === 'string' &&
          !player.readDialogues.includes(action.metadata['readDialogue'])) {
        player.readDialogues.push(action.metadata['readDialogue']);
      }
      if (typeof action.metadata['unlockQuest'] === 'string') {
        this.gameContext.state.unlockQuest(action.metadata['unlockQuest']);
        if (Array.isArray(action.metadata['consumeArtifacts'])) {
          for (let i = 0; i < action.metadata['consumeArtifacts'].length; i++) {
            this.consumePartyArtifact(action.metadata['consumeArtifacts'][i], player);
          }
        }
        this.checkCustomRoomUnlocks(player);
      }
    }
  }

  /**
   * Removes one item matching `artifactId` from `preferredPlayer` or another party member.
   * @param {string} artifactId
   * @param {?Player} preferredPlayer
   * @return {boolean}
   */
  consumePartyArtifact(artifactId, preferredPlayer) {
    const candidates = [];
    if (preferredPlayer) {
      candidates.push(preferredPlayer);
    }
    for (const p of this.gameContext.state.players.values()) {
      if (p !== preferredPlayer) {
        candidates.push(p);
      }
    }
    for (let c = 0; c < candidates.length; c++) {
      const items = candidates[c].inventoryData.items;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item && (item['id'] === artifactId || item['kind'] === artifactId)) {
          candidates[c].inventoryData.removeAt(i);
          this.maybeRenderInventory();
          this.maybeUpdateHeadsUpDisplay();
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Executes queued timestamped actions for a player on the simulation thread.
   * @param {!Player} player
   * @param {!Array<!PlayerAction>} actions
   */
  processPlayerActions(player, actions) {
    for (let i = 0; i < actions.length; i++) {
      this.processPlayerAction(player, actions[i]);
    }
  }

  performCleave(player, targetX = null, targetY = null) {
    if (!player || player.attackCooldown > 0) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    const angle = (targetX !== null && targetY !== null)
      ? Math.atan2(targetY - player.y, targetX - player.x)
      : player.moveAngle;
    player.moveAngle = angle;
    player.facing = Math.cos(angle) >= 0 ? 1 : -1;
    player.slashAngle = angle;
    player.slashTimer = 0.18;
    player.attackCooldown = 0.35;

    const weapon = player.inventoryData && player.inventoryData.equipped
      ? player.inventoryData.equipped['weapon']
      : null;
    const maxTargets = (weapon && weapon.cleaveTargets) || 1;
    const candidates = [];
    for (let i = 0; i < this.floorState.enemies.length; i++) {
      const candidate = this.getCleaveCandidate(player, this.floorState.enemies[i], i, angle);
      if (candidate) {
        candidates.push(candidate);
      }
    }
    candidates.sort((a, b) => this.compareCleaveCandidates(a, b));
    const targets = candidates.slice(0, maxTargets);
    targets.sort((a, b) => b.index - a.index);
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const hit = computeMeleeDamage(player, target.enemy, new DamageOptions(true, 1.75));
      this.damageEnemyAndKillIfDead(target.enemy, target.index, hit.damage, player);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  /**
   * @param {number} dt
   * @param {!Player} player
   */
  updatePlayerMovement(dt, player) {
    player.isMoving = false;
    if (player.slashTimer > 0) {
      player.moveTarget = null;
      return;
    }
    if (player.moveX !== 0 || player.moveY !== 0) {
      this.movePlayerByDirection(dt, player, player.moveX, player.moveY);
      return;
    }
    if (player.moveTarget) {
      this.movePlayerTowardTarget(dt, player);
    }
  }

  /**
   * @param {number} dt
   * @param {!Player} player
   * @param {number} moveX
   * @param {number} moveY
   */
  movePlayerByDirection(dt, player, moveX, moveY) {
    player.moveTarget = null;
    player.isMoving = true;
    player.moveAngle = Math.atan2(moveY, moveX);
    const len = Math.hypot(moveX, moveY);
    const prevX = player.x;
    const prevY = player.y;
    const stepX = (moveX / len) * player.speed * dt;
    const stepY = (moveY / len) * player.speed * dt;
    player.moveWithCollision(stepX, stepY, this.floorState.map);
    if (moveX !== 0) {
      player.facing = moveX > 0 ? 1 : -1;
    }
    this.maybeRemindQuestDoorButton(player, prevX, prevY, Math.hypot(stepX, stepY));
  }

  /**
   * Reminds `player` to use the Doors button (`C`) when they bump into a closed quest door.
   * @param {!Player} player
   * @param {number} prevX
   * @param {number} prevY
   * @param {number} expectedDist
   */
  maybeRemindQuestDoorButton(player, prevX, prevY, expectedDist) {
    const moved = Math.hypot(player.x - prevX, player.y - prevY);
    if (moved >= expectedDist * 0.6 || !this.floorState.map) {
      return;
    }
    const lastTime = this.lastQuestDoorReminderTimeByPlayer.get(player.id) ?? -Infinity;
    if (this.floorTime - lastTime < 4.0) {
      return;
    }
    const pc = Math.floor(player.x / TILE_SIZE);
    const pr = Math.floor(player.y / TILE_SIZE);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const info = this.holdsReachableDoor(player, pr + dr, pc + dc);
        if (info.holdsDoor && info.inReach && info.door && info.door.questDoor && !info.door.isOpen) {
          this.lastQuestDoorReminderTimeByPlayer.set(player.id, this.floorTime);
          const reminderQuote = HERO_QUOTES['QUEST_DOOR_USE_BUTTON'];
          this.maybeAddFloatingTextAbovePlayer(player, reminderQuote.format(), reminderQuote.color, 2.2);
          return;
        }
      }
    }
  }

  /**
   * @param {number} dt
   * @param {!Player} player
   */
  movePlayerTowardTarget(dt, player) {
    const dx = player.moveTarget.x - player.x;
    const dy = player.moveTarget.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 6) {
      player.moveTarget = null;
      return;
    }
    const prevX = player.x;
    const prevY = player.y;
    player.isMoving = true;
    player.moveAngle = Math.atan2(dy, dx);
    player.moveWithCollision((dx / distance) * player.speed * dt, (dy / distance) * player.speed * dt, this.floorState.map);
    player.facing = dx >= 0 ? 1 : -1;
    this.maybeRemindQuestDoorButton(player, prevX, prevY, player.speed * dt);

    const moved = Math.hypot(player.x - prevX, player.y - prevY);
    if (moved <= STUCK_EPSILON && !player.isMaintainingDesignatedMoveTarget) {
      this.stuckFrames++;
      if (this.stuckFrames >= STUCK_FRAMES_THRESHOLD) {
        player.moveTarget = null;
        player.isMoving = false;
        this.stuckFrames = 0;
      }
    } else {
      this.stuckFrames = 0;
    }
  }

  maybeSaveGame(silent = false) {
    if (this.gameContext.saveGame) {
      this.gameContext.saveGame(silent);
    }
  }

  maybeRenderInventory() {
    if (this.gameContext.renderInventory) {
      this.gameContext.renderInventory();
    }
  }

  /**
   * Finds a non-solid drop position near (x, y), falling back to (x, y) if surrounded.
   * @param {number} x
   * @param {number} y
   * @param {number=} dropDist
   * @return {{ x: number, y: number }}
   */
  findWalkableDropPosition(x, y, dropDist = 44) {
    const baseAngle = Math.random() * Math.PI * 2;
    const distances = [dropDist, dropDist * 0.5];
    for (const dist of distances) {
      for (let i = 0; i < 8; i++) {
        const angle = baseAngle + i * (Math.PI / 4);
        const cx = x + Math.cos(angle) * dist;
        const cy = y + Math.sin(angle) * dist;
        if (!this.floorState.map.isSolidAtPixel(cx, cy)) {
          return { x: cx, y: cy };
        }
      }
    }
    return { x, y };
  }

  /**
   * @param {!Player} player
   * @param {number} index
   * @return {boolean}
   */
  dropInventoryItem(player, index) {
    const item = player.inventoryData.removeAt(index);
    if (!item) {
      return false;
    }
    const dropPosition = this.findWalkableDropPosition(player.x, player.y, 44);
    const kind = item.slot ? 'equipment' : item.kind;
    const lootDrop = new LootItem(dropPosition.x, dropPosition.y, kind, 1);
    if (item.slot) {
      lootDrop.equipment = item;
    }
    this.floorState.loot.push(lootDrop);
    this.maybeAddFloatingTextAbovePlayer(player, `Dropped ${item.name}`, '#94a3b8', 1.0);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * @param {!Player} player
   * @param {number} amount
   * @return {boolean}
   */
  dropGold(player, amount) {
    const requested = Math.floor(amount);
    if (!Number.isFinite(requested) || requested <= 0 || player.gold <= 0) {
      return false;
    }
    const actualDrop = Math.min(player.gold, requested);
    player.gold -= actualDrop;
    const dropPosition = this.findWalkableDropPosition(player.x, player.y, 44);
    this.floorState.loot.push(new LootItem(dropPosition.x, dropPosition.y, 'gold', actualDrop));
    this.maybeAddFloatingTextAbovePlayer(player, `Dropped ${actualDrop}g`, '#facc15', 1.0);
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * @param {!Player} player
   * @param {number} index
   * @return {boolean}
   */
  destroyInventoryItem(player, index) {
    const existing = player.inventoryData.items[index];
    if (!existing) {
      return false;
    }
    if (existing.indestructible) {
      this.maybeAddFloatingTextAbovePlayer(player, 'That relic cannot be destroyed.', '#facc15', 1.2);
      return false;
    }
    const item = player.inventoryData.removeAt(index);
    if (!item) {
      return false;
    }
    this.maybeAddFloatingTextAbovePlayer(player, `Destroyed ${item.name}`, '#ef4444', 1.0);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * @param {!Player} player
   * @param {number} index
   * @return {boolean}
   */
  consumeInventoryItem(player, index) {
    const equippedItem = player.inventoryData.equip(index);
    if (equippedItem) {
      this.maybeAddFloatingTextAbovePlayer(player, `Equipped ${equippedItem.name}`, '#a78bfa', 1.0);
      if (this.gameContext.state?.tutorial.active) {
        onTutorialItemEquipped(
          this.gameContext.state.tutorial,
          equippedItem.slot,
          (q) => this.gameContext.heroQuoteToFloatingText(q)
        );
      }
      this.maybeRenderInventory();
      this.maybeUpdateHeadsUpDisplay();
      return true;
    }
    const item = player.inventoryData.items[index];
    if (!item) {
      return false;
    }
    if (item.indestructible && !item.spell) {
      const quote = HERO_QUOTES['RELIC_NOT_EQUIPPABLE'];
      this.maybeAddFloatingTextAbovePlayer(player, quote.format(), quote.color, 2.0);
      return false;
    }
    if (!item.spell) {
      return false;
    }
    const result = player.spells.learnSpell(item.spell);
    if (!result.learned && !result.upgraded) {
      const dupQuote = HERO_QUOTES['DUPLICATE_SPELLBOOK'];
      this.maybeAddFloatingTextAbovePlayer(player, dupQuote.format(), dupQuote.color, 2.0);
      return false;
    }
    player.inventoryData.removeAt(index);
    if (this.gameContext.state?.tutorial.active) {
      onTutorialSpellLearned(
        this.gameContext.state.tutorial,
        result.spell,
        (q) => this.gameContext.heroQuoteToFloatingText(q)
      );
    }
    const label = getSpellDisplayName(result.spell);
    const msg = result.upgraded ? `${label} Lv.${result.level}!` : `Learned ${label}!`;
    this.maybeAddFloatingTextAbovePlayer(player, msg, '#38bdf8', 1.0);
    this.maybeUpdateHeadsUpDisplay();
    this.maybeRenderInventory();
    return true;
  }

  /**
   * Buys an item from `SHOP_CATALOG` by index for the given player.
   * @param {!Player} player
   * @param {number} catalogIndex
   * @param {boolean=} buyMax
   * @return {boolean}
   */
  buyShopItem(player, catalogIndex, buyMax = false) {
    const entry = SHOP_CATALOG[catalogIndex];
    if (!player || !entry || player.gold < entry.price) {
      return false;
    }
    let purchasedLabel = entry.name;
    let totalCost = entry.price;
    if (entry.slot === 'potion' || entry.slot === 'mana_potion') {
      const isHealth = entry.slot === 'potion';
      const currentCount = isHealth ? player.potions : player.manaPotions;
      const maxCount = isHealth ? HERO_MAX_POTIONS : HERO_MAX_MANA_POTIONS;
      const itemLabel = isHealth ? 'health potion' : 'mana potion';
      if (currentCount >= maxCount) {
        const fullQuote = HERO_QUOTES['INVENTORY_FULL'];
        this.maybeAddFloatingTextAbovePlayer(player, fullQuote.format({ item: itemLabel }), fullQuote.color, 2.0);
        return false;
      }
      const affordable = Math.floor(player.gold / entry.price);
      const remainingSpace = maxCount - currentCount;
      const quantity = buyMax ? Math.min(affordable, remainingSpace) : 1;
      if (quantity <= 0) {
        return false;
      }
      totalCost = quantity * entry.price;
      player.gold -= totalCost;
      if (isHealth) {
        player.potions += quantity;
      } else {
        player.manaPotions += quantity;
      }
      if (quantity > 1) {
        purchasedLabel = `${quantity}x ${entry.name}`;
      }
    } else {
      if (player.inventoryData.items.length >= MAX_INVENTORY_SIZE) {
        const fullQuote = HERO_QUOTES['INVENTORY_FULL'];
        const itemName = (entry.item && entry.item.name) || entry.name || 'that item';
        this.maybeAddFloatingTextAbovePlayer(player, fullQuote.format({ item: itemName }), fullQuote.color, 2.0);
        return false;
      }
      player.gold -= entry.price;
      const src = entry.item || entry;
      player.inventoryData.items.push({
        id: src.id,
        name: src.name,
        slot: src.slot,
        icon: src.icon || null,
        iconFilter: src.iconFilter || null,
        rarity: src.rarity || 'common',
        stats: src.stats ? Object.assign({}, src.stats) : { damageBonus: 0, defense: 0, maxHp: 0, maxMp: 0, critChance: 0 }
      });
    }
    const buyQuote = HERO_QUOTES['SHOP_BUY'];
    this.maybeAddFloatingTextAbovePlayer(
      player,
      buyQuote.format({ item: purchasedLabel, price: totalCost }),
      buyQuote.color,
      2.5
    );
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * Sells an item from the player's inventory by index.
   * @param {!Player} player
   * @param {number} index
   * @return {boolean}
   */
  sellInventoryItem(player, index) {
    if (!player || index < 0 || index >= player.inventoryData.items.length) {
      return false;
    }
    const existing = player.inventoryData.items[index];
    if (!existing) {
      return false;
    }
    if (existing.indestructible) {
      this.maybeAddFloatingTextAbovePlayer(player, 'That relic cannot be sold.', '#facc15', 1.2);
      return false;
    }
    const item = player.inventoryData.removeAt(index);
    if (!item) {
      return false;
    }
    const value = getSellPrice(item);
    player.gold += value;
    const sellQuote = HERO_QUOTES['SHOP_SELL'];
    this.maybeAddFloatingTextAbovePlayer(
      player,
      sellQuote.format({ item: item.name || 'Item', gold: value }),
      sellQuote.color,
      2.5
    );
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  findEnemyNear(wx, wy, maxDist) {
    for (let i = 0; i < this.floorState.enemies.length; i++) {
      const e = this.floorState.enemies[i];
      if (Math.hypot(e.x - wx, e.y - wy) <= maxDist) {
        return e;
      }
    }
    return null;
  }

  /**
   * @param {!Player} player
   */
  cycleActiveSpell(player) {
    const activeSpell = player ? player.spells.cycleActiveSpell() : null;
    if (!activeSpell) {
      return;
    }
    const label = getSpellDisplayName(activeSpell);
    this.maybeAddFloatingTextAbovePlayer(player, `Active: ${label}`, '#38bdf8', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {!Player} player
   * @param {string} slot
   * @return {boolean}
   */
  unequipSlot(player, slot) {
    if (!player || !player.inventoryData.equipped[slot]) {
      return false;
    }
    const item = player.inventoryData.unequip(slot);
    if (!item) {
      this.maybeAddFloatingTextAbovePlayer(player, 'Inventory full!', '#fbbf24', 1.0);
      return false;
    }
    this.maybeAddFloatingTextAbovePlayer(player, `Unequipped ${item.name}`, '#94a3b8', 1.0);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * Upgrades an equipped or bag equipment item by one rarity tier for `getUpgradeCost(item)` gold.
   * @param {!Player} player
   * @param {?string} slot
   * @param {?number} index
   * @return {boolean}
   */
  upgradeInventoryItem(player, slot, index) {
    if (!isFeatureUnlockedByQuest('upgrade_items', this.gameContext.state.unlockedQuests)) {
      this.maybeAddFloatingTextAbovePlayer(player, 'Bring both Floor 9 daughter relics to Garrick first.', '#f87171', 1.5);
      return false;
    }
    const rawItem = slot
      ? (player.inventoryData.equipped[slot] || null)
      : (index !== null && index >= 0 && index < player.inventoryData.items.length
        ? player.inventoryData.items[index]
        : null);
    if (!rawItem || !rawItem['slot']) {
      return false;
    }
    const currentRarity = rawItem['rarity'] || 'common';
    if (!NEXT_RARITY[currentRarity]) {
      this.maybeAddFloatingTextAbovePlayer(player, 'Already at maximum rarity!', '#facc15', 1.2);
      return false;
    }
    const cost = getUpgradeCost(rawItem);
    if (player.gold < cost) {
      this.maybeAddFloatingTextAbovePlayer(player, `Need ${cost} gold to upgrade!`, '#f87171', 1.2);
      return false;
    }
    player.gold -= cost;
    // Clone before mutating so multiplayer baseline shallow-snapshots detect the item change.
    const item = /** @type {!Object} */ (JSON.parse(JSON.stringify(rawItem)));
    upgradeEquipmentRarity(item, this.gameContext.state.randomGenerator, cost);
    if (slot) {
      player.inventoryData.equipped[slot] = item;
    } else if (index !== null) {
      player.inventoryData.items[index] = item;
    }
    this.maybeAddFloatingTextAbovePlayer(player, `Upgraded ${item['name']} (${item['rarity']})!`, '#c084fc', 1.8);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * Reverts the last upgrade on an equipped or bag item for half of that upgrade's gold cost.
   * @param {!Player} player
   * @param {?string} slot
   * @param {?number} index
   * @return {boolean}
   */
  undoUpgradeInventoryItem(player, slot, index) {
    if (!isFeatureUnlockedByQuest('upgrade_items', this.gameContext.state.unlockedQuests)) {
      this.maybeAddFloatingTextAbovePlayer(player, 'Bring both Floor 9 daughter relics to Garrick first.', '#f87171', 1.5);
      return false;
    }
    const rawItem = slot
      ? (player.inventoryData.equipped[slot] || null)
      : (index !== null && index >= 0 && index < player.inventoryData.items.length
        ? player.inventoryData.items[index]
        : null);
    const undoCost = getUndoUpgradeCost(rawItem);
    if (!rawItem || undoCost <= 0) {
      return false;
    }
    if (player.gold < undoCost) {
      this.maybeAddFloatingTextAbovePlayer(player, `Need ${undoCost} gold to undo upgrade!`, '#f87171', 1.2);
      return false;
    }
    player.gold -= undoCost;
    // Clone before mutating so multiplayer baseline shallow-snapshots detect the item change.
    const item = /** @type {!Object} */ (JSON.parse(JSON.stringify(rawItem)));
    undoEquipmentUpgrade(item);
    if (slot) {
      player.inventoryData.equipped[slot] = item;
    } else if (index !== null) {
      player.inventoryData.items[index] = item;
    }
    this.maybeAddFloatingTextAbovePlayer(player, `Reverted ${item['name']} (${item['rarity']})!`, '#fbbf24', 1.8);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  revealMinimap(player) {
    if (!player || !this.floorState.map || !this.floorState.map.tiles || this.floorState.map.tiles.length === 0) {
      return;
    }
    const pc = Math.floor(player.x / TILE_SIZE);
    const pr = Math.floor(player.y / TILE_SIZE);
    const previousTile = this.lastMinimapTileByPlayer.get(player.id);
    if (previousTile && pc === previousTile.c && pr === previousTile.r) {
      return;
    }
    this.lastMinimapTileByPlayer.set(player.id, { c: pc, r: pr });

    const radius = 8;
    const r2 = radius * radius;
    const cols = this.floorState.map.cols || (this.floorState.map.tiles[0] ? this.floorState.map.tiles[0].length : 0);
    const rows = this.floorState.map.rows || this.floorState.map.tiles.length;
    const minC = Math.max(0, pc - radius);
    const maxC = Math.min(cols - 1, pc + radius);
    const minR = Math.max(0, pr - radius);
    const maxR = Math.min(rows - 1, pr + radius);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        this.revealMinimapTile(r, c, pr, pc, r2, player.floor);
      }
    }
  }

  /**
   * @param {number} tileRow
   * @param {number} tileColumn
   * @param {number} playerTileRow
   * @param {number} playerTileColumn
   * @param {number} radiusSquared
   * @param {number} floorNumber
   */
  revealMinimapTile(tileRow, tileColumn, playerTileRow, playerTileColumn, radiusSquared, floorNumber) {
    const rowDelta = tileRow - playerTileRow;
    const columnDelta = tileColumn - playerTileColumn;
    if (columnDelta * columnDelta + rowDelta * rowDelta > radiusSquared) {
      return;
    }
    const tile = this.floorState.map.tiles[tileRow][tileColumn];
    if (!tile.explored) {
      tile.explored = true;
      this.multiplayerDifferenceUpdater.recordExploredTile(floorNumber, tileRow, tileColumn);
      if (this.gameContext.renderer) {
        this.gameContext.renderer.minimapDirty = true;
      }
    }
  }

  /**
   * @param {number} dt
   * @param {!Array<{ x: number, y: number, text: string, color: string, life: number }>} floatingTexts
   */
  updateFloatingTexts(dt, floatingTexts) {
    if (!floatingTexts) {
      return;
    }
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      floatingTexts[i].y -= 28 * dt;
      floatingTexts[i].life -= dt;
      if (floatingTexts[i].life <= 0) {
        floatingTexts.splice(i, 1);
      }
    }
  }

  /**
   * @param {number} dt
   * @param {!Array<{ x: number, y: number, radius: number, maxRadius: number, life: number }>} novaEffects
   */
  updateNovaEffects(dt, novaEffects) {
    if (!novaEffects) {
      return;
    }
    for (let i = novaEffects.length - 1; i >= 0; i--) {
      const n = novaEffects[i];
      n.life -= dt;
      n.radius = n.maxRadius * (1 - n.life / 0.35);
      if (n.life <= 0) {
        novaEffects.splice(i, 1);
      }
    }
  }

  /**
   * @param {!Enemy} enemy
   * @param {number} amount
   * @param {string=} color
   */
  applyEnemyDamage(enemy, amount, color = '#fbbf24') {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.maybeAddFloatingText(enemy.x, enemy.y - 18, `-${amount}`, color);
  }

  /**
   * @param {!Enemy} enemy
   * @param {number} index
   * @param {?Player=} attacker
   */
  killEnemyIfDead(enemy, index, attacker = null) {
    if (enemy.hp <= 0) {
      this.floorState.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.floorState.enemies.splice(index, 1);
      const player = attacker || this.gameContext.state.getPlayer();
      player.kills++;
      if (player.gainXp(enemy.xpValue)) {
        this.maybeAddFloatingTextAbovePlayer(player, 'LEVEL UP!', '#c084fc', 1.0);
      }
      const drops = rollEnemyLoot(enemy, this.gameContext.state.randomGenerator, player.floor);
      for (let i = 0; i < drops.length; i++) {
        this.floorState.loot.push(drops[i]);
      }
      this.maybeUpdateHeadsUpDisplay();
      const enemyConfig = enemy.kind ? ENEMY_TYPES[enemy.kind] : null;
      const finalBossKinds = ['demonic_master_craftsman', 'demonic_burning_daughter', 'demonic_poisonous_daughter'];
      const hasRemainingFinalBoss = this.floorState.enemies.some((e) => finalBossKinds.includes(e.kind));
      if (player.floor === MAX_FLOOR_NUMBER && enemyConfig && enemyConfig.isBoss && !hasRemainingFinalBoss && this.gameContext.onVictory) {
        this.gameContext.onVictory(player);
      }
      this.applyEnemyKillQuestTriggers(enemy, player);
      this.checkCustomRoomUnlocks(player);
    }
  }

  /**
   * Unlocks any `'enemy_kill'` quest triggers on this floor whose target enemy is now defeated,
   * and spawns any `dropItem` configured on the step.
   * @param {!Enemy} enemy
   * @param {?Player} player
   */
  applyEnemyKillQuestTriggers(enemy, player) {
    const state = this.gameContext.state;
    const placements = this.floorState.map.customRoomPlacements;
    for (let i = 0; i < placements.length; i++) {
      const steps = this.getCustomRoomUnlockSteps(placements[i].spec);
      for (let j = 0; j < steps.length; j++) {
        const step = steps[j];
        if (step.type !== 'enemy_kill' || step.enemyKind !== enemy.kind || !step.questId) {
          continue;
        }
        if (state.unlockedQuests.includes(step.questId) || !this.isEnemyKillUnlockStepSatisfied(step)) {
          continue;
        }
        state.unlockQuest(step.questId);
        if (step.dropItem) {
          this.floorState.loot.push(new LootItem(enemy.x + 12, enemy.y - 8, step.dropItem, 1));
        }
        if (step.toastText && player) {
          this.maybeAddFloatingTextAbovePlayer(player, step.toastText, '#facc15', 1.5);
        }
      }
    }
  }

  /**
   * Returns the ordered unlock steps for a custom RoomSpec.
   * @param {!RoomSpec} spec
   * @return {!Array<!UnlockStep>}
   */
  getCustomRoomUnlockSteps(spec) {
    if (Array.isArray(spec.unlockSteps) && spec.unlockSteps.length > 0) {
      return spec.unlockSteps;
    }
    if (typeof spec.remaining_mob_count_to_unlock === 'number') {
      return [{ type: 'remaining_mobs', maxAlive: spec.remaining_mob_count_to_unlock }];
    }
    return [];
  }

  /**
   * Returns true if `player` has unlocked the quest required by `step`.
   * @param {!UnlockStep} step
   * @param {?Player} player
   * @return {boolean}
   */
  isQuestUnlockStepSatisfied(step, player) {
    return Boolean(
      step.questId &&
      this.gameContext &&
      this.gameContext.state &&
      this.gameContext.state.unlockedQuests.includes(step.questId)
    );
  }

  /**
   * Returns true if enough levers linked to `placement` have been pulled.
   * @param {!UnlockStep} step
   * @param {!CustomRoomPlacement} placement
   * @return {boolean}
   */
  isLeverUnlockStepSatisfied(step, placement) {
    const levers = this.floorState.map.getLevers();
    let pulledCount = 0;
    for (let i = 0; i < levers.length; i++) {
      const lever = levers[i];
      if (lever.questRoomId === placement.spec.id && lever.isOpen) {
        pulledCount++;
      }
    }
    return pulledCount >= (step.count || 1);
  }

  /**
   * Returns true if no living enemy on the floor matches `step.enemyKind`.
   * @param {!UnlockStep} step
   * @return {boolean}
   */
  isEnemyKillUnlockStepSatisfied(step) {
    for (let i = 0; i < this.floorState.enemies.length; i++) {
      if (this.floorState.enemies[i].kind === step.enemyKind) {
        return false;
      }
    }
    return true;
  }

  /**
   * Returns true if total living enemies on the floor is at most `step.maxAlive`.
   * @param {!UnlockStep} step
   * @return {boolean}
   */
  isRemainingMobsUnlockStepSatisfied(step) {
    return this.floorState.enemies.length <= (step.maxAlive ?? 0);
  }

  /**
   * Returns true if `step.questId` is already unlocked, or `player` (or any party member)
   * carries `step.artifactId` in their inventory.
   * @param {!UnlockStep} step
   * @param {?Player} player
   * @return {boolean}
   */
  isArtifactUnlockStepSatisfied(step, player) {
    if (step.questId && this.gameContext.state.unlockedQuests.includes(step.questId)) {
      return true;
    }
    if (!step.artifactId) {
      return false;
    }
    const artifactId = step.artifactId;
    const hasArtifact = (p) => Boolean(
      p &&
      p.inventoryData &&
      p.inventoryData.items.some((item) => item && (item['id'] === artifactId || item['kind'] === artifactId))
    );
    if (hasArtifact(player)) {
      return true;
    }
    for (const p of this.gameContext.state.players.values()) {
      if (hasArtifact(p)) {
        return true;
      }
    }
    return false;
  }

  /**
   * @param {!UnlockStep} step
   * @param {!CustomRoomPlacement} placement
   * @param {?Player} player
   * @return {boolean}
   */
  isUnlockStepSatisfied(step, placement, player) {
    if (step.type === 'quest' || step.type === 'lore' || step.type === 'npc_dialogue') {
      return this.isQuestUnlockStepSatisfied(step, player);
    }
    if (step.type === 'lever') {
      return this.isLeverUnlockStepSatisfied(step, placement);
    }
    if (step.type === 'enemy_kill') {
      return this.isEnemyKillUnlockStepSatisfied(step);
    }
    if (step.type === 'remaining_mobs') {
      return this.isRemainingMobsUnlockStepSatisfied(step);
    }
    if (step.type === 'artifact') {
      return this.isArtifactUnlockStepSatisfied(step, player);
    }
    return false;
  }

  /**
   * Evaluates `unlockSteps` in order and returns the first unsatisfied step, or null if all pass.
   * @param {!CustomRoomPlacement} placement
   * @param {?Player} player
   * @return {?UnlockStep}
   */
  getFirstUnsatisfiedStep(placement, player) {
    const steps = this.getCustomRoomUnlockSteps(placement.spec);
    for (let i = 0; i < steps.length; i++) {
      if (steps[i].postUnlock) {
        continue;
      }
      if (!this.isUnlockStepSatisfied(steps[i], placement, player)) {
        return steps[i];
      }
    }
    return null;
  }

  /**
   * Unlocks any custom room quest doors whose ordered `unlockSteps` are all satisfied.
   * @param {?Player=} player
   */
  checkCustomRoomUnlocks(player = null) {
    const map = this.floorState.map;
    if (map.customRoomPlacements.length === 0) {
      return;
    }
    for (let i = 0; i < map.customRoomPlacements.length; i++) {
      const placement = map.customRoomPlacements[i];
      const steps = this.getCustomRoomUnlockSteps(placement.spec);
      if (steps.length === 0 || this.getFirstUnsatisfiedStep(placement, player) !== null) {
        continue;
      }
      let toastMessage = '';
      for (let j = 0; j < steps.length; j++) {
        const step = steps[j];
        if (step.postUnlock || step.type !== 'artifact' || !step.questId) {
          continue;
        }
        if (!this.gameContext.state.unlockedQuests.includes(step.questId)) {
          if (step.consumeArtifact && step.artifactId) {
            this.consumePartyArtifact(step.artifactId, player);
          }
          this.gameContext.state.unlockQuest(step.questId);
          if (step.toastText) {
            toastMessage = step.toastText;
          }
        }
      }
      let unlockedAny = false;
      for (let j = 0; j < placement.doors.length; j++) {
        const door = placement.doors[j];
        if (door.locked) {
          door.locked = false;
          unlockedAny = true;
        }
      }
      let loweredAny = false;
      const gateTiles = placement.gateTiles || [];
      for (let j = 0; j < gateTiles.length; j++) {
        const gt = gateTiles[j];
        if (map.lowerWallTile(gt.row, gt.col)) {
          this.loweringWalls.push({ row: gt.row, col: gt.col, remaining: WALL_LOWER_DURATION_SECONDS });
          loweredAny = true;
        }
      }
      if ((unlockedAny || loweredAny) && player) {
        const message = toastMessage || (loweredAny ? 'Gate lowered!' : 'Quest door unlocked!');
        this.maybeAddFloatingTextAbovePlayer(player, message, '#facc15', 1.5);
      }
    }
  }

  /**
   * Finds the closest unpulled lever within `maxRange` of `player`, preferring proximity to `(targetX, targetY)` if given.
   * @param {!Player} player
   * @param {?number=} targetX
   * @param {?number=} targetY
   * @param {number=} maxRange
   * @return {?TileObject}
   */
  findClosestUnpulledLeverInRange(player, targetX = null, targetY = null, maxRange = LEVER_TRIGGER_RANGE) {
    const levers = this.floorState.map.getLevers();
    let bestLever = null;
    let bestDist = maxRange;
    for (let i = 0; i < levers.length; i++) {
      const lever = levers[i];
      if (lever.isOpen) {
        continue;
      }
      const playerDist = Math.hypot(lever.x - player.x, lever.y - player.y);
      if (playerDist > maxRange) {
        continue;
      }
      const scoreDist = (targetX !== null && targetY !== null)
        ? Math.hypot(lever.x - targetX, lever.y - targetY)
        : playerDist;
      if (scoreDist <= bestDist) {
        bestLever = lever;
        bestDist = scoreDist;
      }
    }
    return bestLever;
  }

  /**
   * Finds the custom room placement matching `questRoomId`, or null if none.
   * @param {?string} questRoomId
   * @return {?CustomRoomPlacement}
   */
  findCustomRoomPlacementById(questRoomId) {
    return this.floorState.map.customRoomPlacements.find((p) => p.spec.id === questRoomId) || null;
  }

  /**
   * Activates a nearby floor lever if its preceding `unlockSteps` are satisfied.
   * @param {!Player} player
   * @param {?number=} targetX
   * @param {?number=} targetY
   */
  activateNearbyLever(player, targetX = null, targetY = null) {
    const bestLever = this.findClosestUnpulledLeverInRange(player, targetX, targetY);
    if (!bestLever) {
      return;
    }
    const placement = this.findCustomRoomPlacementById(bestLever.questRoomId);
    if (placement) {
      const firstUnsatisfied = this.getFirstUnsatisfiedStep(placement, player);
      if (firstUnsatisfied && firstUnsatisfied.type !== 'lever') {
        const message = firstUnsatisfied.blockedMessage || 'This lever is locked.';
        this.maybeAddFloatingTextAbovePlayer(player, message, '#facc15', 2.0);
        return;
      }
    }
    bestLever.isOpen = true;
    this.maybeAddFloatingTextAbovePlayer(player, 'Lever pulled!', '#facc15', 1.2);
    this.checkCustomRoomUnlocks(player);
  }

  /**
   * Aggros a surviving enemy toward `attacker` if a clear path exists.
   * @param {!Enemy} enemy
   * @param {?Player} attacker
   */
  aggroEnemyOnHit(enemy, attacker) {
    if (!enemy || enemy.hp <= 0 || !attacker || !this.floorState.map) {
      return;
    }
    const distance = Math.hypot(attacker.x - enemy.x, attacker.y - enemy.y);
    const maxRadiusTiles = Math.max(SHORT_PATH_RADIUS_TILES, Math.ceil(distance / TILE_SIZE) + 6);
    const path = this.floorState.map.findPath(enemy.x, enemy.y, attacker.x, attacker.y, maxRadiusTiles);
    if (path.length > 0 || distance < ENEMY_AGGRO_RADIUS) {
      enemy.aggravationState = AggravationState.HIGHLY_AGGRAVATED;
      enemy.highAggroTimer = HIGH_AGGRO_DURATION_SECONDS;
      enemy.path = path;
      enemy.pathTimer = 0.45;
      enemy.pathExpiryTimer = Math.max(4.0, path.length * 0.5);
    }
  }

  /**
   * @param {!Enemy} enemy
   * @param {number} index
   * @param {number} amount
   * @param {?Player=} attacker
   */
  damageEnemyAndKillIfDead(enemy, index, amount, attacker = null) {
    this.applyEnemyDamage(enemy, amount);
    if (enemy.hp > 0) {
      this.aggroEnemyOnHit(enemy, attacker);
    }
    this.killEnemyIfDead(enemy, index, attacker);
  }

  /**
   * @param {!Player} player
   * @param {number} r
   * @param {number} c
   * @return {{ holdsDoor: boolean, isBlockedByPlayer: boolean, inReach: boolean, door: ?TileObject }}
   */
  holdsReachableDoor(player, r, c) {
    const tile = this.floorState.map.tiles[r] && this.floorState.map.tiles[r][c];
    const obj = tile ? tile.object : null;
    const hasDoor = Boolean(obj && obj.kind === 'door');
    if (!hasDoor) {
      return { holdsDoor: false, isBlockedByPlayer: false, inReach: false, door: null };
    }
    const pc = Math.floor(player.x / TILE_SIZE);
    const pr = Math.floor(player.y / TILE_SIZE);
    const isBlockedByPlayer = r === pr && c === pc;
    const rotated = Math.abs(Math.sin(obj.angle || 0)) > 0.5;
    const tx = obj.isOpen ? obj.x + (rotated ? TILE_SIZE / 2 - 4 : -TILE_SIZE / 2 + 4) : obj.x;
    const ty = obj.isOpen ? obj.y + (rotated ? -TILE_SIZE / 2 + 4 : TILE_SIZE / 2 - 4) : obj.y;
    const dx = tx - player.x;
    const dy = ty - player.y;
    const inReach = dx * dx + dy * dy <= (TILE_SIZE * 1.5) * (TILE_SIZE * 1.5);
    return {
      holdsDoor: true,
      isBlockedByPlayer: isBlockedByPlayer,
      inReach: inReach,
      door: obj
    };
  }

  /**
   * @param {!Player} player
   */
  closeNearbyDoors(player) {
    if (!player || !this.floorState.map || !this.floorState.map.tiles || this.floorState.map.tiles.length === 0) {
      return;
    }
    const pc = Math.floor(player.x / TILE_SIZE);
    const pr = Math.floor(player.y / TILE_SIZE);
    let toggled = false;
    let blockedByPlayer = false;
    for (let dr = -1; dr <= 1 && !toggled; dr++) {
      for (let dc = -1; dc <= 1 && !toggled; dc++) {
        const info = this.holdsReachableDoor(player, pr + dr, pc + dc);
        if (!info.holdsDoor) {
          continue;
        }
        if (info.isBlockedByPlayer) {
          blockedByPlayer = true;
          continue;
        }
        if (info.inReach) {
          if (info.door.locked) {
            this.checkCustomRoomUnlocks(player);
          }
          if (info.door.locked) {
            const lockedDoor = info.door;
            const placements = this.floorState.map.customRoomPlacements;
            const ownerPlacement = lockedDoor ? (placements.find((p) => p.doors.includes(lockedDoor)) || null) : null;
            const firstUnsatisfied = ownerPlacement
              ? this.getFirstUnsatisfiedStep(ownerPlacement, player)
              : null;
            if (firstUnsatisfied && firstUnsatisfied.blockedMessage) {
              this.maybeAddFloatingTextAbovePlayer(player, firstUnsatisfied.blockedMessage, '#facc15', 2.0);
            } else {
              const sealedQuote = HERO_QUOTES['QUEST_DOOR_SEALED'];
              this.maybeAddFloatingTextAbovePlayer(player, sealedQuote.format(), sealedQuote.color, 2.0);
            }
            toggled = true;
            continue;
          }
          info.door.isOpen = !info.door.isOpen;
          info.door.solid = !info.door.isOpen;
          info.door.blocksLight = !info.door.isOpen;
          this.maybeRebakeTorchesNear(info.door.x, info.door.y);
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer) {
      const blockedQuote = HERO_QUOTES['DOOR_BLOCKED_BY_PLAYER'];
      this.maybeAddFloatingTextAbovePlayer(player, blockedQuote.format(), blockedQuote.color, 2.0);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeRebakeTorchesNear(x, y) {
    if (this.gameContext.rebakeTorchesNear) {
      this.gameContext.rebakeTorchesNear(x, y);
    }
  }

  /**
   * @param {!Player} player
   * @param {?number=} targetX
   * @param {?number=} targetY
   */
  castActiveSpell(player, targetX, targetY) {
    const activeSpell = player.spells.activeSpell;
    if (!activeSpell) {
      return;
    }
    if (activeSpell === SPELL_FIREBALL) {
      this.castFireball(player, targetX, targetY);
    } else if (activeSpell === SPELL_FROST_NOVA) {
      this.castFrostNova(player);
    } else if (activeSpell === SPELL_TOWN_PORTAL) {
      this.castTownPortal(player, targetX, targetY);
    } else if (activeSpell === SPELL_DESTROY_WALLS) {
      this.castDestroyWalls(player, targetX, targetY);
    }
  }

  /**
   * Returns true if `player` has enough MP (and maxMp) for `manaCost`, showing a quote if maxMp is too low.
   * @param {!Player} player
   * @param {number} manaCost
   * @return {boolean}
   */
  hasEnoughManaForSpell(player, manaCost) {
    if (manaCost > getEffectiveStats(player).maxMp) {
      const manaQuote = HERO_QUOTES['MAX_MANA_TOO_LOW'];
      this.maybeAddFloatingTextAbovePlayer(player, manaQuote.format(), manaQuote.color, 2.0);
      return false;
    }
    return player.mp >= manaCost;
  }

  /**
   * @param {!Player} player
   * @param {string} spellId
   * @return {boolean}
   */
  isSpellOnCooldown(player, spellId) {
    return Boolean(player.spellCooldowns && player.spellCooldowns[spellId] > 0);
  }

  /**
   * @param {!Player} player
   * @param {string} spellId
   * @param {number} cooldown
   */
  startSpellCooldown(player, spellId, cooldown) {
    if (cooldown > 0) {
      player.spellCooldowns[spellId] = cooldown;
    }
  }

  /**
   * @param {!Player} player
   * @param {?number=} targetX
   * @param {?number=} targetY
   */
  castFireball(player, targetX, targetY) {
    if (!player || this.isSpellOnCooldown(player, SPELL_FIREBALL)) {
      return;
    }
    const stats = getSpellStats(SPELL_FIREBALL, player.spells.getSpellLevel(SPELL_FIREBALL));
    if (!this.hasEnoughManaForSpell(player, stats.manaCost)) {
      return;
    }
    this.startSpellCooldown(player, SPELL_FIREBALL, stats.cooldown || 0);
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= stats.manaCost;
    if (this.gameContext.state?.tutorial.active) {
      onTutorialSpellCast(this.gameContext.state.tutorial, SPELL_FIREBALL, (q) => this.gameContext.heroQuoteToFloatingText(q));
    }
    const angle = (targetX !== null && targetX !== undefined && targetY !== null && targetY !== undefined)
      ? Math.atan2(targetY - player.y, targetX - player.x)
      : player.moveAngle;
    const speed = 420;
    const projectile = new Projectile(
      player.x,
      player.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      stats.damage,
      '#f97316'
    );
    projectile.projectileType = SPELL_FIREBALL;
    projectile.aoeRadius = stats.radius;
    projectile.ownerPlayerId = player.id;
    this.floorState.projectiles.push(projectile);
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {!Player} player
   */
  castFrostNova(player) {
    if (!player || this.isSpellOnCooldown(player, SPELL_FROST_NOVA)) {
      return;
    }
    const stats = getSpellStats(SPELL_FROST_NOVA, player.spells.getSpellLevel(SPELL_FROST_NOVA));
    if (!this.hasEnoughManaForSpell(player, stats.manaCost)) {
      return;
    }
    this.startSpellCooldown(player, SPELL_FROST_NOVA, stats.cooldown || 0);
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= stats.manaCost;
    if (this.gameContext.state?.tutorial.active) {
      onTutorialSpellCast(this.gameContext.state.tutorial, SPELL_FIREBALL, (q) => this.gameContext.heroQuoteToFloatingText(q));
    }
    this.maybeAddNovaEffect(player.x, player.y, 10, stats.radius, 0.35);
    for (let i = this.floorState.enemies.length - 1; i >= 0; i--) {
      const enemy = this.floorState.enemies[i];
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= stats.radius) {
        enemy.chillTimer = stats.chillDuration;
        this.damageEnemyAndKillIfDead(enemy, i, stats.damage, player);
      }
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * Returns `{ row, col }` if `(desiredX, desiredY)` is on an open non-stairs tile, or `null`.
   * @param {number} desiredX
   * @param {number} desiredY
   * @return {?{ row: number, col: number }}
   */
  findOpenTileForPortal(desiredX, desiredY) {
    const map = this.floorState.map;
    const col = Math.floor(desiredX / TILE_SIZE);
    const row = Math.floor(desiredY / TILE_SIZE);
    if (!map.isTilePassableForConnectivity(row, col, false) || map.isStairsOrBelow(row, col)) {
      return null;
    }
    const obj = map.tiles[row][col].object;
    if (obj && obj.kind === 'door') {
      return null;
    }
    return { row, col };
  }

  /**
   * Uses Amanatides-Woo grid DDA (fast voxel/grid traversal) along the aim ray to collect up to
   * `maxTiles` consecutive destructible inner wall tiles and any torches mounted on them.
   *
   * `tMaxX` / `tMaxY` track the ray parameter `t` to the next vertical/horizontal grid boundary,
   * and `tDeltaX` / `tDeltaY` are the `t` increments across one tile width/height. Advancing the
   * smaller of `tMaxX` and `tMaxY` visits every grid cell intersected by the ray in exact order.
   *
   * @param {!Player} player
   * @param {?number=} targetX
   * @param {?number=} targetY
   * @param {number=} maxTiles
   * @return {{ tilesToDestroy: !Array<{ row: number, col: number }>, torchesToDestroy: !Array<!Object> }}
   */
  findWallsToDestroy(player, targetX, targetY, maxTiles = 1) {
    const map = this.floorState.map;
    if (!map) {
      return { tilesToDestroy: [], torchesToDestroy: [] };
    }
    const angle = (targetX !== null && targetX !== undefined && targetY !== null && targetY !== undefined)
      ? Math.atan2(targetY - player.y, targetX - player.x)
      : player.moveAngle;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    let col = Math.floor(player.x / TILE_SIZE);
    let row = Math.floor(player.y / TILE_SIZE);
    const stepX = dirX >= 0 ? 1 : -1;
    const stepY = dirY >= 0 ? 1 : -1;
    const tDeltaX = Math.abs(dirX) < 1e-9 ? Infinity : Math.abs(TILE_SIZE / dirX);
    const tDeltaY = Math.abs(dirY) < 1e-9 ? Infinity : Math.abs(TILE_SIZE / dirY);
    let tMaxX = Math.abs(dirX) < 1e-9 ? Infinity : ((col + (stepX > 0 ? 1 : 0)) * TILE_SIZE - player.x) / dirX;
    let tMaxY = Math.abs(dirY) < 1e-9 ? Infinity : ((row + (stepY > 0 ? 1 : 0)) * TILE_SIZE - player.y) / dirY;

    const maxSeekDist = TILE_SIZE * 6;
    const maxTotalDist = maxSeekDist + maxTiles * TILE_SIZE * 2;
    const alreadyMarked = new Set(
      this.floorState.explodingWalls.map((w) => `${w.row},${w.col}`)
    );
    const tilesToDestroy = [];
    const torchesToDestroy = [];
    let visit = { keepGoing: true, hitFirstWall: false };
    do {
      if (tMaxX < tMaxY) {
        col += stepX;
        tMaxX += tDeltaX;
      } else {
        row += stepY;
        tMaxY += tDeltaY;
      }
      visit = this.tryCollectDestroyWallTile(
        map,
        row,
        col,
        maxTiles,
        alreadyMarked,
        visit.hitFirstWall,
        tilesToDestroy,
        torchesToDestroy
      );
    } while (
      visit.keepGoing &&
      Math.min(tMaxX, tMaxY) <= (visit.hitFirstWall ? maxTotalDist : maxSeekDist)
    );
    return { tilesToDestroy, torchesToDestroy };
  }

  /**
   * Inspects one tile visited by the DDA ray, collecting a destructible wall and any mounted
   * torches, and returns whether traversal should continue.
   * @param {!DungeonMap} map
   * @param {number} row
   * @param {number} col
   * @param {number} maxTiles
   * @param {!Set<string>} alreadyMarked
   * @param {boolean} hitFirstWall
   * @param {!Array<{ row: number, col: number }>} tilesToDestroy
   * @param {!Array<!Object>} torchesToDestroy
   * @return {{ keepGoing: boolean, hitFirstWall: boolean }}
   */
  tryCollectDestroyWallTile(map, row, col, maxTiles, alreadyMarked, hitFirstWall, tilesToDestroy, torchesToDestroy) {
    if (map.isTileIndestructible(row, col)) {
      return { keepGoing: false, hitFirstWall };
    }
    const tile = map.tiles[row] && map.tiles[row][col];
    if (!tile) {
      return { keepGoing: false, hitFirstWall };
    }
    if (tile.type === 1) {
      const nextHitFirstWall = true;
      if (!alreadyMarked.has(`${row},${col}`)) {
        tilesToDestroy.push({ row, col });
        for (let i = 0; i < tile.attachedTorches.length; i++) {
          torchesToDestroy.push(tile.attachedTorches[i]);
        }
        if (tilesToDestroy.length >= maxTiles) {
          return { keepGoing: false, hitFirstWall: nextHitFirstWall };
        }
      }
      return { keepGoing: true, hitFirstWall: nextHitFirstWall };
    }
    if (hitFirstWall) {
      return { keepGoing: false, hitFirstWall };
    }
    return { keepGoing: true, hitFirstWall };
  }

  /**
   * Marks up to `digTiles` walls along the aim ray to explode after `digDelay` seconds.
   * @param {!Player} player
   * @param {?number=} targetX
   * @param {?number=} targetY
   */
  castDestroyWalls(player, targetX, targetY) {
    if (!player || player.floor <= 0) {
      if (player) {
        this.maybeAddFloatingTextAbovePlayer(player, 'Cannot cast in Town!', '#fbbf24', 1.2);
      }
      return;
    }
    const stats = getSpellStats(SPELL_DESTROY_WALLS, player.spells.getSpellLevel(SPELL_DESTROY_WALLS));
    if (!this.hasEnoughManaForSpell(player, stats.manaCost)) {
      return;
    }
    const { tilesToDestroy } = this.findWallsToDestroy(player, targetX, targetY, stats.digTiles || 1);
    if (tilesToDestroy.length === 0) {
      this.maybeAddFloatingTextAbovePlayer(player, 'No wall to destroy!', '#fbbf24', 1.2);
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= stats.manaCost;
    if (this.gameContext.state?.tutorial.active) {
      onTutorialSpellCast(this.gameContext.state.tutorial, SPELL_FIREBALL, (q) => this.gameContext.heroQuoteToFloatingText(q));
    }
    const delay = stats.digDelay || 3.0;
    for (let i = 0; i < tilesToDestroy.length; i++) {
      this.floorState.explodingWalls.push(
        new ExplodingWall(tilesToDestroy[i].row, tilesToDestroy[i].col, delay, delay)
      );
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * Ticks down marked exploding walls and destroys them when their fuse expires.
   * @param {number} dt
   * @param {number=} floorNumber
   */
  updateExplodingWalls(dt, floorNumber = 0) {
    const walls = this.floorState.explodingWalls;
    if (walls.length === 0 || !this.floorState.map) {
      return;
    }
    for (let i = walls.length - 1; i >= 0; i--) {
      const entry = walls[i];
      entry.timer -= dt;
      if (entry.timer <= 0) {
        const destroyed = this.floorState.map.destroyWallTile(entry.row, entry.col);
        if (destroyed) {
          this.multiplayerDifferenceUpdater.recordBrokenTile(floorNumber, entry.row, entry.col);
        }
        walls.splice(i, 1);
      }
    }
  }

  /**
   * @param {!Player} player
   * @param {?number=} targetX
   * @param {?number=} targetY
   */
  castTownPortal(player, targetX, targetY) {
    if (!player || player.floor <= 0) {
      if (player) {
        this.maybeAddFloatingTextAbovePlayer(player, 'Cannot cast in Town!', '#fbbf24', 1.2);
      }
      return;
    }
    const stats = getSpellStats(SPELL_TOWN_PORTAL, player.spells.getSpellLevel(SPELL_TOWN_PORTAL));
    const manaCost = stats.manaCost;
    if (!this.hasEnoughManaForSpell(player, manaCost)) {
      return;
    }

    let desiredX = player.x + Math.cos(player.moveAngle) * TILE_SIZE * 1.5;
    let desiredY = player.y + Math.sin(player.moveAngle) * TILE_SIZE * 1.5;
    if (targetX !== null && targetX !== undefined && targetY !== null && targetY !== undefined) {
      desiredX = targetX;
      desiredY = targetY;
    }

    const portalTile = this.findOpenTileForPortal(desiredX, desiredY);
    if (!portalTile) {
      this.maybeAddFloatingTextAbovePlayer(player, 'Cannot open portal there!', '#fbbf24', 1.2);
      return;
    }

    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= manaCost;
    player.pendingTownPortal = portalTile;
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {!Player} player
   */
  drinkPotion(player) {
    if (!player || player.potions <= 0) {
      return;
    }
    const effectiveMaxHp = getEffectiveStats(player).maxHp;
    if (player.hp >= effectiveMaxHp) {
      return;
    }
    player.potions--;
    const heal = 45;
    player.hp = Math.min(effectiveMaxHp, player.hp + heal);
    this.maybeAddFloatingTextAbovePlayer(player, `+${heal} HP`, '#4ade80', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {!Player} player
   */
  drinkManaPotion(player) {
    if (!player || player.manaPotions <= 0) {
      return;
    }
    const effectiveMaxMp = getEffectiveStats(player).maxMp;
    if (player.mp >= effectiveMaxMp) {
      return;
    }
    player.manaPotions--;
    const restore = 35;
    player.mp = Math.min(effectiveMaxMp, player.mp + restore);
    this.maybeAddFloatingTextAbovePlayer(player, `+${restore} MP`, '#60a5fa', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }
}
