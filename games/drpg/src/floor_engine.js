/**
 * DRPG — FloorEngine (headless simulation & update loop operating on a floor's state)
 */
import { PlayerInput } from './player_input.js';
import { TILE_SIZE } from './room.js';
import { Projectile, createEnemy } from './entities.js';
import { DungeonMap, MAP_COLS, MAP_ROWS } from './map.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { HERO_QUOTES } from './data/hero_quotes.js';
import { buildTestDungeon, USE_TEST_DUNGEON } from './test_dungeon.js';
import { LootItem, collectLootItem, rollEnemyLoot } from './loot_item.js';
import { MAX_INVENTORY_SIZE } from './inventory_data.js';
import { computeDamage } from './combat.js';

const STUCK_FRAMES_THRESHOLD = 36;
const STUCK_EPSILON = 0.5;

/**
 * @typedef {Object} EngineContext
 * @property {import('./entities.js').Player|null} [player]
 * @property {function(number, number): void} [setCamera]
 * @property {function(string, string, number=): void} [addFloatingTextAboveLocalPlayer]
 * @property {function(number, number, number, number, number): void} [addNovaEffect]
 * @property {function(): void} [updateHeadsUpDisplay]
 * @property {function(): void} [renderInventory]
 * @property {function(number, number, string, string): void} [addFloatingText]
 * @property {function(number, number): void} [rebakeTorchesNear]
 * @property {function(import('./entities.js').Player): void} [onGameOver]
 * @property {function(number): boolean} [restoreFloorState]
 * @property {function(): void} [initMinimap]
 * @property {function(number, number, number): void} [revealMinimapTile]
 * @property {function(): void} [bakeTorchLights]
 * @property {function(): void} [clearEffects]
 * @property {function(): void} [saveGame]
 */

export const SWORD_REACH = 42;

export class FloorEngine {
  /**
   * @param {import('./floor_state.js').FloorState} floorState
   * @param {EngineContext} [context]
   */
  constructor(floorState, context = {}) {
    /** @type {import('./floor_state.js').FloorState} */
    this.floorState = floorState;
    /** @type {EngineContext} */
    this.context = context;
    /** @type {number} */
    this.stuckFrames = 0;
  }

  /**
   * @param {string} text
   * @param {string} color
   * @param {number} [life]
   */
  maybeAddFloatingTextAboveLocalPlayer(text, color, life = 1.0) {
    if (this.context.addFloatingTextAboveLocalPlayer) {
      this.context.addFloatingTextAboveLocalPlayer(text, color, life);
    }
  }

  maybeAddNovaEffect(x, y, radius, maxRadius, life) {
    if (this.context.addNovaEffect) {
      this.context.addNovaEffect(x, y, radius, maxRadius, life);
    }
  }

  maybeUpdateHeadsUpDisplay() {
    if (this.context.updateHeadsUpDisplay) {
      this.context.updateHeadsUpDisplay();
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeSetCamera(x, y) {
    if (this.context.setCamera) {
      this.context.setCamera(x, y);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   */
  maybeAddFloatingText(x, y, text, color) {
    if (this.context.addFloatingText) {
      this.context.addFloatingText(x, y, text, color);
    }
  }

  /**
   * Advance the game simulation by dt seconds.
   * @param {number} dt
   * @param {Record<string, PlayerInput>} inputsByPlayerId
   */
  update(dt, inputsByPlayerId) {
    const context = this.context;
    const player = context.player;
    this.updateFloors(dt, inputsByPlayerId, player, context);

    this.checkStairTransitions(player, context);

    if (player) {
      this.maybeSetCamera(player.x, player.y);
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  updateOneFloor(dt, inputsByPlayerId, player, context, floor) {
    this.updatePlayers(dt, inputsByPlayerId, context, floor);
    if (this.floorState.map) {
      this.floorState.map.clearEntityCollectionTileAdjacencies(this.floorState.players.values());
      this.floorState.map.clearEntityCollectionTileAdjacencies(this.floorState.enemies);
      this.floorState.map.updateEntityCollectionTileAdjacencies(this.floorState.players.values());
      this.floorState.map.updateEntityCollectionTileAdjacencies(this.floorState.enemies);
    }
    this.updateEnemies(dt, player, context);
    this.updateProjectiles(dt, player, context);
    this.updateFloatingTexts(dt, context.floatingTexts);
    this.updateNovaEffects(dt, context.novaEffects);
  }

  updateFloors(dt, inputsByPlayerId, player, context) {
    this.updateOneFloor(dt, inputsByPlayerId, player, context, this.floorState.floor);

    const visitedFloors = new Set([this.floorState.floor]);
    for (const p of this.floorState.players.values()) {
      const f = p.floor !== undefined ? p.floor : this.floorState.floor;
      if (visitedFloors.has(f)) {
        continue;
      }
      const floorState = this.floorState.floorStates.get(f);
      if (!floorState || !floorState.map) {
        continue;
      }
      visitedFloors.add(f);
      const savedMap = this.floorState.map;
      const savedEnemies = this.floorState.enemies;
      const savedCorpses = this.floorState.corpses;
      const savedLoot = this.floorState.loot;
      this.floorState.map = floorState.map;
      this.floorState.enemies = floorState.enemies;
      this.floorState.corpses = floorState.corpses;
      this.floorState.loot = floorState.loot;
      this.updateOneFloor(dt, inputsByPlayerId, p, context, f);
      this.floorState.map = savedMap;
      this.floorState.enemies = savedEnemies;
      this.floorState.corpses = savedCorpses;
      this.floorState.loot = savedLoot;
    }
  }

  /**
   * @param {number} dt
   * @param {Record<string, PlayerInput>} inputsByPlayerId
   * @param {Object} context
   */
  updatePlayers(dt, inputsByPlayerId, context, floor = this.floorState.floor) {
    for (const [playerId, player] of this.floorState.players) {
      const pf = player.floor ?? this.floorState.floor;
      if (pf !== floor) {
        continue;
      }
      const input = (inputsByPlayerId && inputsByPlayerId[playerId]) || new PlayerInput();
      this.updatePlayer(dt, player, input, context);
    }
  }

  /**
   * @param {number} dt
   * @param {import('./entities.js').Player} player
   * @param {Object} context
   */
  updateEnemies(dt, player, context) {
    for (let i = 0; i < this.floorState.enemies.length; i++) {
      this.updateOneEnemy(this.floorState.enemies[i], dt, i);
    }
  }

  /**
   * @param {import('./entities.js').Entity} entity
   * @param {number} dt
   * @param {number} [yOffset=-18]
   */
  updateEntityEffects(entity, dt, yOffset = -18) {
    if (!entity || !entity.effects || entity.effects.length === 0) {
      return;
    }
    const tickInterval = 0.5;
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
      if (obj.kind === 'door' && !obj.isOpen && Math.hypot(obj.x - enemy.x, obj.y - enemy.y) < reachDistance) {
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
    const dist = Math.hypot(dx, dy);
    const minDist = enemy.radius + other.radius;
    if (dist >= minDist) {
      return;
    }
    const nx = dist > 0.001 ? dx / dist : 1;
    const ny = dist > 0.001 ? dy / dist : 0;
    if (other.isPlayer) {
      const overlap = minDist - dist;
      enemy.moveWithCollision(nx * overlap, ny * overlap, this.floorState.map);
      return;
    }
    const overlap = (minDist - dist) * 0.5;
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
   * @param {import('./entities.js').Enemy} enemy
   * @param {number} dt
   * @param {number} [enemyIndex=-1]
   */
  updateOneEnemy(enemy, dt, enemyIndex = -1) {
    this.updateEntityEffects(enemy, dt, -18);
    if (enemyIndex >= 0) {
      this.killEnemyIfDead(enemy, enemyIndex);
    }
    if (enemy.hp <= 0) {
      return;
    }
    const p = this.context.player || this.floorState.player;
    if (!p || !this.floorState.map) {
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
    if (enemy.attackCooldown > 0) {
      enemy.attackCooldown -= dt;
    }
    if (enemy.attackAnimTimer > 0) {
      enemy.attackAnimTimer -= dt;
    }

    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    const speedMult = enemy.chillTimer > 0 ? 0.45 : 1;
    enemy.aggro = distance < 320;
    if (enemy.aggro) {
      enemy.facingAngle = Math.atan2(dy, dx);
    }

    enemy.isMoving = false;
    enemy.pathTimer -= dt;
    if (enemy.aggro && enemy.pathTimer <= 0) {
      enemy.pathTimer = 0.45;
      enemy.path = this.floorState.map.findPath(enemy.x, enemy.y, p.x, p.y, 8);
      enemy.pathExpiryTimer = 4.0;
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

    if (enemy.attackType === 'ranged') {
      if ((distance < 320 || enemy.path.length > 0) && distance > enemy.attackRange && moveDist > 0) {
        enemy.isMoving = true;
        enemy.walkTimer += dt * 10 * speedMult;
        enemy.moveWithCollision((moveDx / moveDist) * enemy.speed * speedMult * dt, (moveDy / moveDist) * enemy.speed * speedMult * dt, this.floorState.map);
        enemy.facing = moveDx >= 0 ? 1 : -1;
        if (!enemy.aggro) {
          enemy.facingAngle = Math.atan2(moveDy, moveDx);
        }
      } else if (distance <= enemy.attackRange && distance > 0 && enemy.attackCooldown <= 0) {
        enemy.facing = dx >= 0 ? 1 : -1;
        enemy.attackCooldown = 1.4;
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
        this.floorState.projectiles.push(projectile);
      }
    } else if ((distance < 320 || enemy.path.length > 0) && distance > enemy.radius + p.radius + 4 && moveDist > 0) {
      enemy.isMoving = true;
      enemy.walkTimer += dt * 10 * speedMult;
      enemy.moveWithCollision((moveDx / moveDist) * enemy.speed * speedMult * dt, (moveDy / moveDist) * enemy.speed * speedMult * dt, this.floorState.map);
      enemy.facing = moveDx >= 0 ? 1 : -1;
      if (!enemy.aggro) {
        enemy.facingAngle = Math.atan2(moveDy, moveDx);
      }
    } else if (distance <= enemy.radius + p.radius + 10 && enemy.attackCooldown <= 0) {
      const hit = computeDamage(enemy, enemy.damage, p, { canCrit: false });
      p.hp -= hit.damage;
      p.hitFlash = 0.16;
      enemy.attackCooldown = 1.0;
      enemy.attackAnimTimer = 0.22;
      this.maybeAddFloatingText(p.x, p.y - 20, `-${hit.damage}`, '#ef4444');
      if (p.hp <= 0) {
        p.hp = 0;
        this.floorState.isGameOver = true;
        if (this.context.onGameOver) {
          this.context.onGameOver(p);
        }
      }
    }
  }

  /**
   * @param {number} dt
   * @param {import('./entities.js').Player} player
   * @param {Object} context
   */
  damagePlayer(player, amount, context = {}) {
    if (!player || player.hp <= 0) {
      return;
    }
    player.hp = Math.max(0, player.hp - amount);
    player.hitFlash = 0.14;
    if (context.floatingTexts) {
      context.floatingTexts.push({ x: player.x, y: player.y - 18, text: `-${amount}`, color: '#ef4444', life: 0.8 });
    }
    this.maybeUpdateHeadsUpDisplay();
    if (player.hp <= 0) {
      this.floorState.isGameOver = true;
    }
  }

  updateProjectiles(dt, player, context) {
    for (let i = this.floorState.projectiles.length - 1; i >= 0; i--) {
      const projectile = this.floorState.projectiles[i];
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.life -= dt;
      if (projectile.life <= 0 || (this.floorState.map && this.floorState.map.isSolidAtPixel(projectile.x, projectile.y))) {
        this.floorState.projectiles.splice(i, 1);
        continue;
      }
      if (projectile.fromEnemy) {
        if (player && Math.hypot(projectile.x - player.x, projectile.y - player.y) < player.radius + projectile.radius) {
          this.damagePlayer(player, projectile.damage, context);
          if (projectile.projectileType === 'fireball') {
            player.applyEffect('burning', 3.0, 5);
          } else if (projectile.projectileType === 'slime') {
            player.applyEffect('poison', 4.0, 4);
          }
          this.floorState.projectiles.splice(i, 1);
        }
        continue;
      }
      for (let j = this.floorState.enemies.length - 1; j >= 0; j--) {
        const enemy = this.floorState.enemies[j];
        if (Math.hypot(projectile.x - enemy.x, projectile.y - enemy.y) < enemy.radius + projectile.radius) {
          this.damageEnemyAndKillIfDead(enemy, j, projectile.damage);
          this.floorState.projectiles.splice(i, 1);
          break;
        }
      }
    }
  }

  /**
   * @param {Object} enemy
   * @param {number} index
   * @param {number} amount
   */
  applyEnemyDamage(enemy, amount, color = '#fbbf24') {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.maybeAddFloatingText(enemy.x, enemy.y - 18, `-${amount}`, color);
  }

  killEnemyIfDead(enemy, index) {
    if (enemy.hp <= 0) {
      const random = Math.random() - 0.5;
      this.floorState.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * random * 0.2
      });
      this.floorState.enemies.splice(index, 1);
      const player = this.context.player || this.floorState.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue)) {
          this.maybeAddFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.floorState.lootRng, this.floorState.floor);
      for (let i = 0; i < drops.length; i++) {
        this.floorState.loot.push(drops[i]);
      }
      this.maybeUpdateHeadsUpDisplay();
    }
  }

  damageEnemyAndKillIfDead(enemy, index, amount) {
    this.applyEnemyDamage(enemy, amount);
    this.killEnemyIfDead(enemy, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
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
   * @param {import('./entities.js').Player} player
   */
  closeNearbyDoors(player) {
    if (!player || !this.floorState.map) {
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
          info.door.isOpen = !info.door.isOpen;
          info.door.solid = !info.door.isOpen;
          info.door.blocksLight = !info.door.isOpen;
          this.maybeRebakeTorchesNear(info.door.x, info.door.y);
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer) {
      this.maybeAddFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeRebakeTorchesNear(x, y) {
    if (this.context.rebakeTorchesNear) {
      this.context.rebakeTorchesNear(x, y);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castActiveSpell(player, targetX, targetY) {
    if (!player || !player.activeSpell) {
      return;
    }
    if (player.activeSpell === 'fireball') {
      this.castFireball(player, targetX, targetY);
    } else if (player.activeSpell === 'frostnova') {
      this.castFrostNova(player);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castFireball(player, targetX, targetY) {
    if (this.floorState.isGameOver || !player || player.mp < 15) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 15;
    const angle = Math.atan2(targetY - player.y, targetX - player.x);
    const speed = 420;
    const dmg = 34 + (player.level - 1) * 8;
    this.floorState.projectiles.push(new Projectile(
      player.x,
      player.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      dmg,
      '#f97316'
    ));
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  castFrostNova(player) {
    if (this.floorState.isGameOver || !player || player.mp < 25) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 25;
    this.maybeAddNovaEffect(player.x, player.y, 10, 120, 0.35);
    const dmg = 26;
    for (let i = this.floorState.enemies.length - 1; i >= 0; i--) {
      const enemy = this.floorState.enemies[i];
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 120) {
        enemy.chillTimer = 2.5;
        const hit = computeDamage(player, dmg, enemy);
        this.damageEnemyAndKillIfDead(enemy, i, hit.damage);
      }
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  drinkPotion(player) {
    if (
      this.floorState.isGameOver ||
      !player ||
      player.potions <= 0 ||
      player.hp >= player.maxHp
    ) {
      return;
    }
    player.potions--;
    const heal = 45;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    this.maybeAddFloatingTextAboveLocalPlayer(`+${heal} HP`, '#4ade80', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {number} dt
   * @param {import('./entities.js').Player} p
   * @param {PlayerInput} input
   * @param {Object} context
   */
  updatePlayer(dt, p, input, context) {
    this.updateEntityEffects(p, dt, -24);
    if (p.hp <= 0) {
      p.hp = 0;
      this.floorState.isGameOver = true;
      if (this.context.onGameOver) {
        this.context.onGameOver(p);
      }
      return;
    }
    p.mp = Math.min(p.maxMp, p.mp + 4 * dt);
    if (p.attackCooldown > 0) {
      p.attackCooldown -= dt;
    }
    if (p.slashTimer > 0) {
      p.slashTimer -= dt;
    }
    if (p.hitFlash > 0) {
      p.hitFlash -= dt;
    }

    if (input.moveTarget) {
      p.moveTarget = input.moveTarget;
    }

    this.updatePlayerMovement(dt, p, input);

    if (p.isMoving) {
      p.walkTimer += dt * 12;
    } else {
      p.walkTimer = 0;
    }

    if (input.attackMelee && p.attackCooldown <= 0) {
      this.performCleave(p);
    }
    if (input.castSpell && p.attackCooldown <= 0) {
      const targetX = input.moveTarget ? input.moveTarget.x : p.x + Math.cos(p.moveAngle) * 100;
      const targetY = input.moveTarget ? input.moveTarget.y : p.y + Math.sin(p.moveAngle) * 100;
      this.castActiveSpell(p, targetX, targetY);
    }

    if (this.floorState.map && this.floorState.map.revealAround) {
      this.floorState.map.revealAround(p.x, p.y, 7);
    }

    let lootPickedUp = false;
    for (let i = this.floorState.loot.length - 1; i >= 0; i--) {
      const item = this.floorState.loot[i];
      item.bobPhase += dt * 3;
      const dist = Math.hypot(item.x - p.x, item.y - p.y);
      if (dist < 28) {
        const collected = collectLootItem(p, item);
        if (collected) {
          this.floorState.loot.splice(i, 1);
          lootPickedUp = true;
          this.maybeAddFloatingTextAboveLocalPlayer(collected.text, collected.color, 1.0);
        }
      }
    }
    if (lootPickedUp && context.renderInventory) {
      context.renderInventory();
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number|null} [targetX]
   * @param {number|null} [targetY]
   */
  /**
   * Checks whether a single enemy is within cleave reach/arc/line-of-sight and applies cleave damage.
   * @param {import('./entities.js').Player} player
   * @param {import('./entities.js').Enemy} enemy
   * @param {number} enemyIndex
   * @param {number} angle
   */
  cleaveOneEnemy(player, enemy, enemyIndex, angle) {
    const pointBlankReach = 32;
    const dmg = 22;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > SWORD_REACH) {
      return;
    }
    const enemyAngle = Math.atan2(dy, dx);
    const angleDiff = Math.atan2(Math.sin(enemyAngle - angle), Math.cos(enemyAngle - angle));
    if (distance > pointBlankReach && Math.abs(angleDiff) > Math.PI / 2) {
      return;
    }
    if (
      this.floorState.map &&
      this.floorState.map.hasClearLine &&
      !this.floorState.map.hasClearLine(player.x, player.y, enemy.x, enemy.y)
    ) {
      return;
    }
    const hit = computeDamage(player, dmg, enemy);
    this.damageEnemyAndKillIfDead(enemy, enemyIndex, hit.damage);
  }

  performCleave(player, targetX = null, targetY = null) {
    if (this.floorState.isGameOver || !player || player.attackCooldown > 0) {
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

    const dmg = 22;
    for (let i = this.floorState.enemies.length - 1; i >= 0; i--) {
      this.cleaveOneEnemy(player, this.floorState.enemies[i], i, angle, dmg);
      this.cleaveOneEnemy(player, this.floorState.enemies[i], i, angle);
    }
  }

  /**
   * @param {Object} enemy
   * @param {number} index
   * @param {number} amount
   */
  applyEnemyDamage(enemy, amount, color = '#fbbf24') {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.maybeAddFloatingText(enemy.x, enemy.y - 18, `-${amount}`, color);
  }

  killEnemyIfDead(enemy, index) {
    if (enemy.hp <= 0) {
      this.floorState.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.floorState.enemies.splice(index, 1);
      const player = this.context.player || this.floorState.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue)) {
          this.maybeAddFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.floorState.lootRng, this.floorState.floor);
      for (let i = 0; i < drops.length; i++) {
        this.floorState.loot.push(drops[i]);
      }
      this.maybeUpdateHeadsUpDisplay();
    }
  }

  damageEnemyAndKillIfDead(enemy, index, amount) {
    this.applyEnemyDamage(enemy, amount);
    this.killEnemyIfDead(enemy, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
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
   * @param {import('./entities.js').Player} player
   */
  closeNearbyDoors(player) {
    if (!player || !this.floorState.map) {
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
          info.door.isOpen = !info.door.isOpen;
          info.door.solid = !info.door.isOpen;
          info.door.blocksLight = !info.door.isOpen;
          this.maybeRebakeTorchesNear(info.door.x, info.door.y);
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer) {
      this.maybeAddFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeRebakeTorchesNear(x, y) {
    if (this.context.rebakeTorchesNear) {
      this.context.rebakeTorchesNear(x, y);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castActiveSpell(player, targetX, targetY) {
    if (!player || !player.activeSpell) {
      return;
    }
    if (player.activeSpell === 'fireball') {
      this.castFireball(player, targetX, targetY);
    } else if (player.activeSpell === 'frostnova') {
      this.castFrostNova(player);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castFireball(player, targetX, targetY) {
    if (this.floorState.isGameOver || !player || player.mp < 15) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 15;
    const angle = Math.atan2(targetY - player.y, targetX - player.x);
    const speed = 420;
    const dmg = 34 + (player.level - 1) * 8;
    this.floorState.projectiles.push(new Projectile(
      player.x,
      player.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      dmg,
      '#f97316'
    ));
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  castFrostNova(player) {
    if (this.floorState.isGameOver || !player || player.mp < 25) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 25;
    this.maybeAddNovaEffect(player.x, player.y, 10, 120, 0.35);
    const dmg = 26;
    for (let i = this.floorState.enemies.length - 1; i >= 0; i--) {
      const enemy = this.floorState.enemies[i];
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 120) {
        enemy.chillTimer = 2.5;
        const hit = computeDamage(player, dmg, enemy);
        this.damageEnemyAndKillIfDead(enemy, i, hit.damage);
      }
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  drinkPotion(player) {
    if (
      this.floorState.isGameOver ||
      !player ||
      player.potions <= 0 ||
      player.hp >= player.maxHp
    ) {
      return;
    }
    player.potions--;
    const heal = 45;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    this.maybeAddFloatingTextAboveLocalPlayer(`+${heal} HP`, '#4ade80', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {number} dt
   * @param {import('./entities.js').Player} player
   * @param {PlayerInput} input
   */
  updatePlayerMovement(dt, player, input) {
    player.isMoving = false;
    if (input.attackMelee || input.castSpell || player.slashTimer > 0) {
      player.moveTarget = null;
      return;
    }
    if (input.moveX !== 0 || input.moveY !== 0) {
      this.movePlayerByDirection(dt, player, input.moveX, input.moveY);
      return;
    }
    if (player.moveTarget) {
      this.movePlayerTowardTarget(dt, player, input);
    }
  }

  /**
   * @param {number} dt
   * @param {import('./entities.js').Player} player
   * @param {number} moveX
   * @param {number} moveY
   */
  movePlayerByDirection(dt, player, moveX, moveY) {
    player.moveTarget = null;
    player.isMoving = true;
    player.moveAngle = Math.atan2(moveY, moveX);
    const len = Math.hypot(moveX, moveY);
    player.moveWithCollision((moveX / len) * player.speed * dt, (moveY / len) * player.speed * dt, this.floorState.map);
    if (moveX !== 0) {
      player.facing = moveX > 0 ? 1 : -1;
    }
  }

  /**
   * @param {number} dt
   * @param {import('./entities.js').Player} player
   * @param {PlayerInput} input
   */
  movePlayerTowardTarget(dt, player, input) {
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

    const moved = Math.hypot(player.x - prevX, player.y - prevY);
    if (moved <= STUCK_EPSILON && !input.isPointerDown && input.framesSinceMoveInput > STUCK_FRAMES_THRESHOLD) {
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

  /**
   * @param {import('./entities.js').Player} player
   * @param {Object} context
   */
  checkStairTransitions(player, context) {
    if (!player || !this.floorState.map) {
      return;
    }
    if (this.floorState.map.upStairsPosition && this.floorState.floor > 0) {
      const dist = Math.hypot(player.x - this.floorState.map.upStairsPosition.x, player.y - this.floorState.map.upStairsPosition.y);
      if (dist < 20) {
        this.ascendStairs(player);
        return;
      }
    }
    if (this.floorState.map.stairsPosition) {
      const dist = Math.hypot(player.x - this.floorState.map.stairsPosition.x, player.y - this.floorState.map.stairsPosition.y);
      if (dist < 20) {
        this.descendStairs(player);
      }
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  ascendStairs(player) {
    const currentFloor = player.floor ?? 0;
    if (this.floorState.isGameOver || currentFloor <= 0 || !player) {
      return;
    }
    if (this.context.onRequestFloorChange && this.context.onRequestFloorChange('up')) {
      return;
    }
    const isLocalPlayer = !this.context.player || player === this.context.player;
    if (!isLocalPlayer) {
      /** @type {number} */
      const currentFloor = player.floor !== undefined ? player.floor : this.floorState.floor;
      const targetFloor = Math.max(0, currentFloor - 1);
      const targetMap = targetFloor === this.floorState.floor
        ? this.floorState.map
        : this.floorState.floorStates.get(targetFloor)?.map;
      player.floor = targetFloor;
      player.stairCooldown = 1.0;
      if (targetMap) {
        if (targetMap.stairsPosition) {
          player.x = targetMap.stairsPosition.x;
          player.y = targetMap.stairsPosition.y;
        } else if (targetMap.rooms && targetMap.rooms.length > 0) {
          player.x = targetMap.rooms[0].cx * TILE_SIZE + TILE_SIZE / 2;
          player.y = targetMap.rooms[0].cy * TILE_SIZE + TILE_SIZE / 2;
        }
      }
      if (this.context.onRemotePlayerFloorChange) {
        this.context.onRemotePlayerFloorChange(player);
      }
      return;
    }
    const savedFloor = currentFloor;
    this.floorState.saveCurrentFloorState();
    player.floor = Math.max(0, currentFloor - 1);
    player.stairCooldown = 1.0;
    this.buildFloor(player);
    const targetMap = this.floorState.getFloorState ? this.floorState.getFloorState(player.floor)?.map : this.floorState.map;
    if (targetMap && targetMap.upStairsPosition) {
      const targetX = targetMap.upStairsPosition.x;
      const targetY = targetMap.upStairsPosition.y + TILE_SIZE;
      if (!targetMap.isSolidAtPixel(targetX, targetY)) {
        player.x = targetX;
        player.y = targetY;
      } else {
        player.x = targetMap.upStairsPosition.x;
        player.y = targetMap.upStairsPosition.y;
      }
    }
    const map = this.floorState.getFloorState ? this.floorState.getFloorState(player.floor)?.map : this.floorState.map;
    if (map && map.stairsPosition) {
      const targetX = map.stairsPosition.x;
      const targetY = map.stairsPosition.y - TILE_SIZE;
      if (!map.isSolidAtPixel(targetX, targetY)) {
        player.x = targetX;
        player.y = targetY;
      } else {
        player.x = map.stairsPosition.x;
        player.y = map.stairsPosition.y;
      }
    }
    this.maybeSetCamera(player.x, player.y);
    this.maybeUpdateHeadsUpDisplay();
    if (!isLocalPlayer) {
      this.floorState.saveCurrentFloorState();
      this.floorState.restoreFloorState(savedFloor, this.context.player);
    }
    this.maybeSaveGame();
    if (!isLocalPlayer) {
      this.floorState.saveCurrentFloorState();
      this.floorState.restoreFloorState(savedFloor, this.context.player);
      return;
    }
    if (this.context.onFloorChanged) {
      this.context.onFloorChanged();
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  descendStairs(player) {
    if (this.floorState.isGameOver || !player) {
      return;
    }
    if (this.context.onRequestFloorChange && this.context.onRequestFloorChange('down')) {
      return;
    }
    const isLocalPlayer = !this.context.player || player === this.context.player;
    if (!isLocalPlayer) {
      /** @type {number} */
      const currentFloor = player.floor !== undefined ? player.floor : this.floorState.floor;
      player.floor = Math.min(5, currentFloor + 1);
      player.stairCooldown = 1.0;
      if (this.context.buildFloor) {
        this.context.buildFloor(player);
      }
      if (this.context.onRemotePlayerFloorChange) {
        this.context.onRemotePlayerFloorChange(player);
      }
      return;
    }
    const currentFloor = player.floor ?? 0;
    const savedFloor = currentFloor;
    this.floorState.saveCurrentFloorState();
    player.floor = Math.min(5, currentFloor + 1);
    player.stairCooldown = 1.0;
    this.buildFloor(player);
    const targetMap = this.floorState.getFloorState ? this.floorState.getFloorState(player.floor)?.map : this.floorState.map;
    if (targetMap && targetMap.upStairsPosition) {
      const targetX = targetMap.upStairsPosition.x;
      const targetY = targetMap.upStairsPosition.y + TILE_SIZE;
      if (!targetMap.isSolidAtPixel(targetX, targetY)) {
        player.x = targetX;
        player.y = targetY;
      } else {
        player.x = targetMap.upStairsPosition.x;
        player.y = targetMap.upStairsPosition.y;
      }
    }
    const steepText = HERO_QUOTES.STEEP_STAIRS.texts[
      Math.floor(Math.random() * HERO_QUOTES.STEEP_STAIRS.texts.length)
    ];
    this.maybeAddFloatingTextAboveLocalPlayer(steepText, HERO_QUOTES.STEEP_STAIRS.color);
    this.maybeSetCamera(player.x, player.y);
    this.maybeUpdateHeadsUpDisplay();
    this.maybeSaveGame(true);
  }

  maybeSaveGame(silent = false) {
    if (this.context.saveGame) {
      this.context.saveGame(silent);
    }
  }

  maybeRenderInventory() {
    if (this.context.renderInventory) {
      this.context.renderInventory();
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   * @return {boolean}
   */
  dropInventoryItem(player, index) {
    if (!player || !player.inventory) {
      return false;
    }
    const item = player.inventory[index];
    if (!item) {
      return false;
    }
    player.inventory.splice(index, 1);
    const angle = Math.random() * Math.PI * 2;
    const dropDist = 44;
    const dx = player.x + Math.cos(angle) * dropDist;
    const dy = player.y + Math.sin(angle) * dropDist;
    const kind = item.slot ? 'equipment' : item.kind;
    const lootDrop = new LootItem(dx, dy, kind, 1);
    if (item.slot) {
      lootDrop.equipment = item;
    }
    this.floorState.loot.push(lootDrop);
    this.maybeAddFloatingTextAboveLocalPlayer(`Dropped ${item.name}`, '#94a3b8', 1.0);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   * @return {boolean}
   */
  consumeInventoryItem(player, index) {
    if (!player || !player.inventory) {
      return false;
    }
    const item = player.inventory[index];
    if (!item) {
      return false;
    }
    if (item.slot && player.equipped) {
      const previous = player.equipped[item.slot] || null;
      player.equipped[item.slot] = item;
      player.inventory.splice(index, 1);
      if (previous) {
        player.inventory.push(previous);
      }
      this.maybeAddFloatingTextAboveLocalPlayer(`Equipped ${item.name}`, '#a78bfa', 1.0);
      this.maybeRenderInventory();
      this.maybeUpdateHeadsUpDisplay();
      return true;
    }
    if (player.knownSpells.includes(item.spell)) {
      this.maybeAddFloatingTextAboveLocalPlayer('Already known!', '#fbbf24', 1.0);
      return false;
    }
    player.knownSpells.push(item.spell);
    if (!player.activeSpell) {
      player.activeSpell = item.spell;
    }
    player.inventory.splice(index, 1);
    const label = item.spell === 'fireball' ? 'Fireball' : 'Frost Nova';
    this.maybeAddFloatingTextAboveLocalPlayer(`Learned ${label}!`, '#38bdf8', 1.0);
    this.maybeUpdateHeadsUpDisplay();
    this.maybeRenderInventory();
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
   * @param {import('./entities.js').Player} player
   */
  cycleActiveSpell(player) {
    if (!player || player.knownSpells.length < 2) {
      return;
    }
    const idx = player.knownSpells.indexOf(player.activeSpell);
    const nextIdx = (idx + 1) % player.knownSpells.length;
    player.activeSpell = player.knownSpells[nextIdx];
    const label = player.activeSpell === 'fireball' ? 'Fireball' : 'Frost Nova';
    this.maybeAddFloatingTextAboveLocalPlayer(`Active: ${label}`, '#38bdf8', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {string} slot
   * @return {boolean}
   */
  unequipSlot(player, slot) {
    if (!player || !player.equipped || !player.equipped[slot]) {
      return false;
    }
    if (player.inventory.length >= MAX_INVENTORY_SIZE) {
      this.maybeAddFloatingTextAboveLocalPlayer('Inventory full!', '#fbbf24', 1.0);
      return false;
    }
    const item = player.equipped[slot];
    player.equipped[slot] = null;
    player.inventory.push(item);
    this.maybeAddFloatingTextAboveLocalPlayer(`Unequipped ${item.name}`, '#94a3b8', 1.0);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   * @return {boolean}
   */
  destroyInventoryItem(player, index) {
    if (!player || !player.inventory) {
      return false;
    }
    const item = player.inventory[index];
    if (!item) {
      return false;
    }
    player.inventory.splice(index, 1);
    this.maybeAddFloatingTextAboveLocalPlayer(`Destroyed ${item.name}`, '#ef4444', 1.0);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} index
   * @return {boolean}
   */
  consumeInventoryItem(player, index) {
    if (!player || !player.inventory) {
      return false;
    }
    const item = player.inventory[index];
    if (!item) {
      return false;
    }
    if (item.slot && player.equipped) {
      const previous = player.equipped[item.slot] || null;
      player.equipped[item.slot] = item;
      player.inventory.splice(index, 1);
      if (previous) {
        player.inventory.push(previous);
      }
      this.maybeAddFloatingTextAboveLocalPlayer(`Equipped ${item.name}`, '#a78bfa', 1.0);
      this.maybeRenderInventory();
      this.maybeUpdateHeadsUpDisplay();
      return true;
    }
    if (player.knownSpells.includes(item.spell)) {
      this.maybeAddFloatingTextAboveLocalPlayer('Already known!', '#fbbf24', 1.0);
      return false;
    }
    player.knownSpells.push(item.spell);
    if (!player.activeSpell) {
      player.activeSpell = item.spell;
    }
    player.inventory.splice(index, 1);
    const label = item.spell === 'fireball' ? 'Fireball' : 'Frost Nova';
    this.maybeAddFloatingTextAboveLocalPlayer(`Learned ${label}!`, '#38bdf8', 1.0);
    this.maybeUpdateHeadsUpDisplay();
    this.maybeRenderInventory();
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
   * @param {import('./entities.js').Player} player
   */
  cycleActiveSpell(player) {
    if (!player || player.knownSpells.length < 2) {
      return;
    }
    const idx = player.knownSpells.indexOf(player.activeSpell);
    const nextIdx = (idx + 1) % player.knownSpells.length;
    player.activeSpell = player.knownSpells[nextIdx];
    const label = player.activeSpell === 'fireball' ? 'Fireball' : 'Frost Nova';
    this.maybeAddFloatingTextAboveLocalPlayer(`Active: ${label}`, '#38bdf8', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {string} slot
   * @return {boolean}
   */
  unequipSlot(player, slot) {
    if (!player || !player.equipped || !player.equipped[slot]) {
      return false;
    }
    if (player.inventory.length >= MAX_INVENTORY_SIZE) {
      this.maybeAddFloatingTextAboveLocalPlayer('Inventory full!', '#fbbf24', 1.0);
      return false;
    }
    const item = player.equipped[slot];
    player.equipped[slot] = null;
    player.inventory.push(item);
    this.maybeAddFloatingTextAboveLocalPlayer(`Unequipped ${item.name}`, '#94a3b8', 1.0);
    this.maybeRenderInventory();
    this.maybeUpdateHeadsUpDisplay();
    return true;
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} townTeleportCost
   * @return {number|null} The floor teleported from, or null if teleport did not occur.
   */
  teleportToTown(player, townTeleportCost) {
    const currentFloor = player.floor ?? 0;
    if (this.floorState.isGameOver || currentFloor === 0 || !player) {
      return null;
    }
    if (player.gold < townTeleportCost) {
      this.maybeAddFloatingTextAboveLocalPlayer(`Need ${townTeleportCost} Gold!`, '#ef4444', 1.0);
      return null;
    }
    this.floorState.saveCurrentFloorState();
    player.gold -= townTeleportCost;
    const returnFloor = currentFloor;
    player.floor = 0;
    this.buildFloor(player);
    const targetMap = this.floorState.getFloorState ? this.floorState.getFloorState(player.floor)?.map : this.floorState.map;
    if (targetMap && targetMap.upStairsPosition) {
      const targetX = targetMap.upStairsPosition.x;
      const targetY = targetMap.upStairsPosition.y + TILE_SIZE;
      if (!targetMap.isSolidAtPixel(targetX, targetY)) {
        player.x = targetX;
        player.y = targetY;
      } else {
        player.x = targetMap.upStairsPosition.x;
        player.y = targetMap.upStairsPosition.y;
      }
    }
    const steepText = HERO_QUOTES.STEEP_STAIRS.texts[
      Math.floor(Math.random() * HERO_QUOTES.STEEP_STAIRS.texts.length)
    ];
    this.maybeAddFloatingTextAboveLocalPlayer(steepText, HERO_QUOTES.STEEP_STAIRS.color);
    this.maybeSetCamera(player.x, player.y);
    this.maybeUpdateHeadsUpDisplay();
    this.maybeSaveGame();
    return returnFloor;
  }

  revealMinimap(player) {
    if (!player || !this.floorState.map) {
      return;
    }
    const pc = Math.floor(player.x / TILE_SIZE);
    const pr = Math.floor(player.y / TILE_SIZE);
    if (!this.lastMinimapTile) {
      this.lastMinimapTile = { c: -1, r: -1 };
    }
    if (pc === this.lastMinimapTile.c && pr === this.lastMinimapTile.r) {
      return;
    }
    this.lastMinimapTile.c = pc;
    this.lastMinimapTile.r = pr;

    const radius = 8;
    const r2 = radius * radius;
    const minC = Math.max(0, pc - radius);
    const maxC = Math.min(MAP_COLS - 1, pc + radius);
    const minR = Math.max(0, pr - radius);
    const maxR = Math.min(MAP_ROWS - 1, pr + radius);

    for (let r = minR; r <= maxR; r++) {
      const dr = r - pr;
      for (let c = minC; c <= maxC; c++) {
        const dc = c - pc;
        if (dc * dc + dr * dr <= r2) {
          const tile = this.floorState.map.tiles[r][c];
          if (tile && !tile.explored) {
            tile.explored = true;
            if (this.context.revealMinimapTile) {
              this.context.revealMinimapTile(c, r, tile.type);
            }
          }
        }
      }
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  buildFloor(player) {
    if (this.onBuildFloor && this.floorState.getOrCreateFloorState) {
      this.onBuildFloor(player);
      return;
    }
    const maxFloor = 5;
    if (this.floorState.floor > maxFloor) {
      this.floorState.floor = maxFloor;
    }
    if (this.context.restoreFloorState && this.context.restoreFloorState(this.floorState.floor)) {
      return;
    }
    this.floorState.map = new DungeonMap(MAP_COLS, MAP_ROWS);
    this.floorState.map.generate(this.floorState.floor === 0);
    if (this.context.initMinimap) {
      this.context.initMinimap();
    }
    if (player && this.floorState.map.rooms.length > 0) {
      const startRoom = this.floorState.map.rooms[0];
      player.x = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
      player.y = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
      player.moveTarget = null;
    }

    this.floorState.enemies = [];
    this.floorState.corpses = [];
    this.floorState.projectiles = [];
    this.floorState.loot = [];
    if (this.context.clearEffects) {
      this.context.clearEffects();
    }

    if (this.floorState.floor === 1 && USE_TEST_DUNGEON) {
      buildTestDungeon(this.floorState.map, player, this.floorState.enemies, this.floorState.loot);
      if (this.context.bakeTorchLights) {
        this.context.bakeTorchLights();
      }
      if (this.context.initMinimap) {
        this.context.initMinimap();
      }
      return;
    }

    const pool = Object.values(ENEMY_TYPES)
      .filter((c) => c.kind !== 'boss' && (c.minFloor || 1) <= this.floorState.floor)
      .map((c) => c.kind);
    for (let i = 1; i < this.floorState.map.rooms.length; i++) {
      const room = this.floorState.map.rooms[i];
      const count = 2 + Math.floor(Math.random() * 5);
      for (let j = 0; j < count; j++) {
        const ex = (room.x + 1 + Math.random() * (room.w - 2)) * TILE_SIZE;
        const ey = (room.y + 1 + Math.random() * (room.h - 2)) * TILE_SIZE;
        const downStairs = this.floorState.map.stairsPosition;
        const upStairs = this.floorState.map.upStairsPosition;
        const nearDown = downStairs && Math.hypot(ex - downStairs.x, ey - downStairs.y) < TILE_SIZE;
        const nearUp = upStairs && Math.hypot(ex - upStairs.x, ey - upStairs.y) < TILE_SIZE;
        if (nearDown || nearUp) {
          continue;
        }
        const kind = (i === this.floorState.map.rooms.length - 1 && j === 0)
          ? 'boss'
          : pool[Math.floor(Math.random() * pool.length)];
        this.floorState.enemies.push(createEnemy(ex, ey, kind, this.floorState.floor));
      }
    }
  }

  /**
   * @param {Object} enemy
   * @param {number} index
   * @param {number} amount
   */
  applyEnemyDamage(enemy, amount, color = '#fbbf24') {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.maybeAddFloatingText(enemy.x, enemy.y - 18, `-${amount}`, color);
  }

  killEnemyIfDead(enemy, index) {
    if (enemy.hp <= 0) {
      this.floorState.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.floorState.enemies.splice(index, 1);
      const player = this.context.player || this.floorState.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue)) {
          this.maybeAddFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.floorState.lootRng, this.floorState.floor);
      for (let i = 0; i < drops.length; i++) {
        this.floorState.loot.push(drops[i]);
      }
      this.maybeUpdateHeadsUpDisplay();
    }
  }

  damageEnemyAndKillIfDead(enemy, index, amount) {
    this.applyEnemyDamage(enemy, amount);
    this.killEnemyIfDead(enemy, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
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
   * @param {import('./entities.js').Player} player
   */
  closeNearbyDoors(player) {
    if (!player || !this.floorState.map) {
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
          info.door.isOpen = !info.door.isOpen;
          info.door.solid = !info.door.isOpen;
          info.door.blocksLight = !info.door.isOpen;
          this.maybeRebakeTorchesNear(info.door.x, info.door.y);
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer) {
      this.maybeAddFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeRebakeTorchesNear(x, y) {
    if (this.context.rebakeTorchesNear) {
      this.context.rebakeTorchesNear(x, y);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castActiveSpell(player, targetX, targetY) {
    if (!player || !player.activeSpell) {
      return;
    }
    if (player.activeSpell === 'fireball') {
      this.castFireball(player, targetX, targetY);
    } else if (player.activeSpell === 'frostnova') {
      this.castFrostNova(player);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castFireball(player, targetX, targetY) {
    if (this.floorState.isGameOver || !player || player.mp < 15) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 15;
    const angle = Math.atan2(targetY - player.y, targetX - player.x);
    const speed = 420;
    const dmg = 34 + (player.level - 1) * 8;
    this.floorState.projectiles.push(new Projectile(
      player.x,
      player.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      dmg,
      '#f97316'
    ));
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  castFrostNova(player) {
    if (this.floorState.isGameOver || !player || player.mp < 25) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 25;
    this.maybeAddNovaEffect(player.x, player.y, 10, 120, 0.35);
    const dmg = 26;
    for (let i = this.floorState.enemies.length - 1; i >= 0; i--) {
      const enemy = this.floorState.enemies[i];
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 120) {
        enemy.chillTimer = 2.5;
        const hit = computeDamage(player, dmg, enemy);
        this.damageEnemyAndKillIfDead(enemy, i, hit.damage);
      }
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  drinkPotion(player) {
    if (
      this.floorState.isGameOver ||
      !player ||
      player.potions <= 0 ||
      player.hp >= player.maxHp
    ) {
      return;
    }
    player.potions--;
    const heal = 45;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    this.maybeAddFloatingTextAboveLocalPlayer(`+${heal} HP`, '#4ade80', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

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
   * @param {Object} enemy
   * @param {number} index
   * @param {number} amount
   */
  applyEnemyDamage(enemy, amount, color = '#fbbf24') {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.maybeAddFloatingText(enemy.x, enemy.y - 18, `-${amount}`, color);
  }

  killEnemyIfDead(enemy, index) {
    if (enemy.hp <= 0) {
      this.floorState.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.floorState.enemies.splice(index, 1);
      const player = this.context.player || this.floorState.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue)) {
          this.maybeAddFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.floorState.lootRng, this.floorState.floor);
      for (let i = 0; i < drops.length; i++) {
        this.floorState.loot.push(drops[i]);
      }
      this.maybeUpdateHeadsUpDisplay();
    }
  }

  damageEnemyAndKillIfDead(enemy, index, amount) {
    this.applyEnemyDamage(enemy, amount);
    this.killEnemyIfDead(enemy, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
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
   * @param {import('./entities.js').Player} player
   */
  closeNearbyDoors(player) {
    if (!player || !this.floorState.map) {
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
          info.door.isOpen = !info.door.isOpen;
          info.door.solid = !info.door.isOpen;
          info.door.blocksLight = !info.door.isOpen;
          this.maybeRebakeTorchesNear(info.door.x, info.door.y);
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer) {
      this.maybeAddFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeRebakeTorchesNear(x, y) {
    if (this.context.rebakeTorchesNear) {
      this.context.rebakeTorchesNear(x, y);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castActiveSpell(player, targetX, targetY) {
    if (!player || !player.activeSpell) {
      return;
    }
    if (player.activeSpell === 'fireball') {
      this.castFireball(player, targetX, targetY);
    } else if (player.activeSpell === 'frostnova') {
      this.castFrostNova(player);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castFireball(player, targetX, targetY) {
    if (this.floorState.isGameOver || !player || player.mp < 15) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 15;
    const angle = Math.atan2(targetY - player.y, targetX - player.x);
    const speed = 420;
    const dmg = 34 + (player.level - 1) * 8;
    this.floorState.projectiles.push(new Projectile(
      player.x,
      player.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      dmg,
      '#f97316'
    ));
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  castFrostNova(player) {
    if (this.floorState.isGameOver || !player || player.mp < 25) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 25;
    this.maybeAddNovaEffect(player.x, player.y, 10, 120, 0.35);
    const dmg = 26;
    for (let i = this.floorState.enemies.length - 1; i >= 0; i--) {
      const enemy = this.floorState.enemies[i];
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 120) {
        enemy.chillTimer = 2.5;
        const hit = computeDamage(player, dmg, enemy);
        this.damageEnemyAndKillIfDead(enemy, i, hit.damage);
      }
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  drinkPotion(player) {
    if (
      this.floorState.isGameOver ||
      !player ||
      player.potions <= 0 ||
      player.hp >= player.maxHp
    ) {
      return;
    }
    player.potions--;
    const heal = 45;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    this.maybeAddFloatingTextAboveLocalPlayer(`+${heal} HP`, '#4ade80', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }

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
   * @param {Object} enemy
   * @param {number} index
   * @param {number} amount
   */
  applyEnemyDamage(enemy, amount, color = '#fbbf24') {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.maybeAddFloatingText(enemy.x, enemy.y - 18, `-${amount}`, color);
  }

  killEnemyIfDead(enemy, index) {
    if (enemy.hp <= 0) {
      this.floorState.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.floorState.enemies.splice(index, 1);
      const player = this.context.player || this.floorState.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue)) {
          this.maybeAddFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.floorState.lootRng, this.floorState.floor);
      for (let i = 0; i < drops.length; i++) {
        this.floorState.loot.push(drops[i]);
      }
      this.maybeUpdateHeadsUpDisplay();
    }
  }

  damageEnemyAndKillIfDead(enemy, index, amount) {
    this.applyEnemyDamage(enemy, amount);
    this.killEnemyIfDead(enemy, index);
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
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
   * @param {import('./entities.js').Player} player
   */
  closeNearbyDoors(player) {
    if (!player || !this.floorState.map) {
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
          info.door.isOpen = !info.door.isOpen;
          info.door.solid = !info.door.isOpen;
          info.door.blocksLight = !info.door.isOpen;
          this.maybeRebakeTorchesNear(info.door.x, info.door.y);
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer) {
      this.maybeAddFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  maybeRebakeTorchesNear(x, y) {
    if (this.context.rebakeTorchesNear) {
      this.context.rebakeTorchesNear(x, y);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castActiveSpell(player, targetX, targetY) {
    if (!player || !player.activeSpell) {
      return;
    }
    if (player.activeSpell === 'fireball') {
      this.castFireball(player, targetX, targetY);
    } else if (player.activeSpell === 'frostnova') {
      this.castFrostNova(player);
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} targetX
   * @param {number} targetY
   */
  castFireball(player, targetX, targetY) {
    if (this.floorState.isGameOver || !player || player.mp < 15) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 15;
    const angle = Math.atan2(targetY - player.y, targetX - player.x);
    const speed = 420;
    const dmg = 34 + (player.level - 1) * 8;
    this.floorState.projectiles.push(new Projectile(
      player.x,
      player.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      dmg,
      '#f97316'
    ));
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  castFrostNova(player) {
    if (this.floorState.isGameOver || !player || player.mp < 25) {
      return;
    }
    player.moveTarget = null;
    player.isMoving = false;
    player.mp -= 25;
    this.maybeAddNovaEffect(player.x, player.y, 10, 120, 0.35);
    const dmg = 26;
    for (let i = this.floorState.enemies.length - 1; i >= 0; i--) {
      const enemy = this.floorState.enemies[i];
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 120) {
        enemy.chillTimer = 2.5;
        const hit = computeDamage(player, dmg, enemy);
        this.damageEnemyAndKillIfDead(enemy, i, hit.damage);
      }
    }
    this.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {import('./entities.js').Player} player
   */
  drinkPotion(player) {
    if (
      this.floorState.isGameOver ||
      !player ||
      player.potions <= 0 ||
      player.hp >= player.maxHp
    ) {
      return;
    }
    player.potions--;
    const heal = 45;
    player.hp = Math.min(player.maxHp, player.hp + heal);
    this.maybeAddFloatingTextAboveLocalPlayer(`+${heal} HP`, '#4ade80', 1.0);
    this.maybeUpdateHeadsUpDisplay();
  }
}
