/**
 * DRPG — GameEngine (headless simulation & update loop operating on GameState)
 */
import { PlayerInput } from './player_input.js';
import { TILE_SIZE } from './room.js';
import { Projectile } from './entities.js';
import { collectLootItem, rollEnemyLoot } from './loot_item.js';
import { computeDamage } from './combat.js';

const STUCK_FRAMES_THRESHOLD = 36;
const STUCK_EPSILON = 0.5;

/**
 * @typedef {Object} EngineContext
 * @property {import('./entities.js').Player|null} [player]
 * @property {function(number, number): void} [setCamera]
 * @property {function(string, string, number=): void} [addFloatingTextAboveLocalPlayer]
 * @property {Array<Object>} [novaEffects]
 * @property {function(): void} [updateHUD]
 * @property {function(): void} [renderInventory]
 * @property {function(number, number, string, string): void} [addFloatingText]
 * @property {function(number, number): void} [rebakeTorchesNear]
 * @property {function(import('./entities.js').Player): void} [onGameOver]
 * @property {function(): void} [castActiveSpell]
 * @property {function(): void} [ascendStairs]
 * @property {function(): void} [descendStairs]
 */

export class GameEngine {
  /**
   * @param {import('./game_state.js').GameState} state
   * @param {EngineContext} [context]
   */
  constructor(state, context = {}) {
    /** @type {import('./game_state.js').GameState} */
    this.state = state;
    /** @type {EngineContext} */
    this.context = context;
    /** @type {number} */
    this.stuckFrames = 0;
  }

  /**
   * Advance the game simulation by dt seconds.
   * @param {number} dt
   * @param {Record<string, PlayerInput>} inputsByPlayerId
   */
  update(dt, inputsByPlayerId) {
    const context = this.context;
    this.updatePlayers(dt, inputsByPlayerId, context);

    const player = context.player;
    this.updateEnemies(dt, player, context);
    this.updateProjectiles(dt, player, context);

    this.updateFloatingTexts(dt, context.floatingTexts);
    this.updateNovaEffects(dt, context.novaEffects);
    this.checkStairTransitions(player, context);

    if (player && context.setCamera) {
      context.setCamera(player.x, player.y);
    }
    if (context.updateHUD) {
      context.updateHUD();
    }
  }

  /**
   * @param {number} dt
   * @param {Record<string, PlayerInput>} inputsByPlayerId
   * @param {Object} context
   */
  updatePlayers(dt, inputsByPlayerId, context) {
    for (const [playerId, player] of this.state.players) {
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
    for (let i = 0; i < this.state.enemies.length; i++) {
      this.updateOneEnemy(this.state.enemies[i], dt);
    }
  }

  /**
   * @param {import('./entities.js').Enemy} enemy
   * @param {number} dt
   */
  updateOneEnemy(enemy, dt) {
    const p = this.context.player || this.state.player;
    if (!p || !this.state.map) {
      return;
    }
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
      enemy.path = this.state.map.findPath(enemy.x, enemy.y, p.x, p.y, 8);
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
        enemy.moveWithCollision((moveDx / moveDist) * enemy.speed * speedMult * dt, (moveDy / moveDist) * enemy.speed * speedMult * dt, this.state.map);
        enemy.facing = moveDx >= 0 ? 1 : -1;
        if (!enemy.aggro) {
          enemy.facingAngle = Math.atan2(moveDy, moveDx);
        }
      } else if (distance <= enemy.attackRange && distance > 0 && enemy.attackCooldown <= 0) {
        enemy.facing = dx >= 0 ? 1 : -1;
        enemy.attackCooldown = 1.4;
        enemy.attackAnimTimer = 0.22;
        const proj = new Projectile(
          enemy.x,
          enemy.y,
          (dx / distance) * enemy.projectileSpeed,
          (dy / distance) * enemy.projectileSpeed,
          enemy.damage,
          enemy.projectileColor
        );
        proj.fromEnemy = true;
        this.state.projectiles.push(proj);
      }
    } else if ((distance < 320 || enemy.path.length > 0) && distance > enemy.radius + p.radius + 4 && moveDist > 0) {
      enemy.isMoving = true;
      enemy.walkTimer += dt * 10 * speedMult;
      enemy.moveWithCollision((moveDx / moveDist) * enemy.speed * speedMult * dt, (moveDy / moveDist) * enemy.speed * speedMult * dt, this.state.map);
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
      if (this.context.addFloatingText) {
        this.context.addFloatingText(p.x, p.y - 20, `-${hit.damage}`, '#ef4444');
      }
      if (p.hp <= 0) {
        p.hp = 0;
        this.state.isGameOver = true;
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
    if (context.updateHUD) {
      context.updateHUD();
    }
    if (player.hp <= 0) {
      this.state.isGameOver = true;
    }
  }

  updateProjectiles(dt, player, context) {
    for (let i = this.state.projectiles.length - 1; i >= 0; i--) {
      const projectile = this.state.projectiles[i];
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.life -= dt;
      if (projectile.life <= 0 || (this.state.map && this.state.map.isSolidAtPixel(projectile.x, projectile.y))) {
        this.state.projectiles.splice(i, 1);
        continue;
      }
      if (projectile.fromEnemy) {
        if (player && Math.hypot(projectile.x - player.x, projectile.y - player.y) < player.radius + projectile.radius) {
          this.damagePlayer(player, projectile.damage, context);
          this.state.projectiles.splice(i, 1);
        }
        continue;
      }
      for (let j = this.state.enemies.length - 1; j >= 0; j--) {
        const enemy = this.state.enemies[j];
        if (Math.hypot(projectile.x - enemy.x, projectile.y - enemy.y) < enemy.radius + projectile.radius) {
          this.damageEnemy(enemy, j, projectile.damage);
          this.state.projectiles.splice(i, 1);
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
  damageEnemy(enemy, index, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    if (this.context.addFloatingText) {
      this.context.addFloatingText(enemy.x, enemy.y - 18, `-${amount}`, '#fbbf24');
    }

    if (enemy.hp <= 0) {
      this.state.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.state.enemies.splice(index, 1);
      const player = this.context.player || this.state.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue) && this.context.addFloatingTextAboveLocalPlayer) {
          this.context.addFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.state.lootRng, this.state.floor);
      for (let i = 0; i < drops.length; i++) {
        this.state.loot.push(drops[i]);
      }
      if (this.context.updateHUD) {
        this.context.updateHUD();
      }
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
   */
  holdsReachableDoor(player, r, c) {
    const tile = this.state.map.tiles[r] && this.state.map.tiles[r][c];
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
    if (!player || !this.state.map) {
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
          if (this.context.rebakeTorchesNear) {
            this.context.rebakeTorchesNear(info.door.x, info.door.y);
          }
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer && this.context.addFloatingTextAboveLocalPlayer) {
      this.context.addFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
  }

  /**
   * @param {number} dt
   * @param {import('./entities.js').Player} p
   * @param {PlayerInput} input
   * @param {Object} context
   */
  updatePlayer(dt, p, input, context) {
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
    if (input.castSpell && p.attackCooldown <= 0 && context.castActiveSpell) {
      context.castActiveSpell();
    }

    if (this.state.map && this.state.map.revealAround) {
      this.state.map.revealAround(p.x, p.y, 7);
    }

    let lootPickedUp = false;
    for (let i = this.state.loot.length - 1; i >= 0; i--) {
      const item = this.state.loot[i];
      item.bobPhase += dt * 3;
      const dist = Math.hypot(item.x - p.x, item.y - p.y);
      if (dist < 28) {
        const collected = collectLootItem(p, item);
        if (collected) {
          this.state.loot.splice(i, 1);
          lootPickedUp = true;
          if (context.addFloatingTextAboveLocalPlayer) {
            context.addFloatingTextAboveLocalPlayer(collected.text, collected.color, 1.0);
          }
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
  performCleave(player, targetX = null, targetY = null) {
    if (this.state.isGameOver || !player || player.attackCooldown > 0) {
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
    for (let i = this.state.enemies.length - 1; i >= 0; i--) {
      const e = this.state.enemies[i];
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 68) {
        const enemyAngle = Math.atan2(dy, dx);
        const angleDiff = Math.atan2(Math.sin(enemyAngle - angle), Math.cos(enemyAngle - angle));
        if (distance <= 32 || Math.abs(angleDiff) <= Math.PI / 2) {
          const hit = computeDamage(player, dmg, e);
          this.damageEnemy(e, i, hit.damage);
        }
      }
    }
  }

  /**
   * @param {Object} enemy
   * @param {number} index
   * @param {number} amount
   */
  damageEnemy(enemy, index, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    if (this.context.addFloatingText) {
      this.context.addFloatingText(enemy.x, enemy.y - 18, `-${amount}`, '#fbbf24');
    }

    if (enemy.hp <= 0) {
      this.state.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.state.enemies.splice(index, 1);
      const player = this.context.player || this.state.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue) && this.context.addFloatingTextAboveLocalPlayer) {
          this.context.addFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.state.lootRng, this.state.floor);
      for (let i = 0; i < drops.length; i++) {
        this.state.loot.push(drops[i]);
      }
      if (this.context.updateHUD) {
        this.context.updateHUD();
      }
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
   */
  holdsReachableDoor(player, r, c) {
    const tile = this.state.map.tiles[r] && this.state.map.tiles[r][c];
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
    if (!player || !this.state.map) {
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
          if (this.context.rebakeTorchesNear) {
            this.context.rebakeTorchesNear(info.door.x, info.door.y);
          }
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer && this.context.addFloatingTextAboveLocalPlayer) {
      this.context.addFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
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
    player.moveWithCollision((moveX / len) * player.speed * dt, (moveY / len) * player.speed * dt, this.state.map);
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
    player.moveWithCollision((dx / distance) * player.speed * dt, (dy / distance) * player.speed * dt, this.state.map);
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
    if (!player || !this.state.map) {
      return;
    }
    if (this.state.map.upStairsPosition && this.state.floor > 0 && context.ascendStairs) {
      const dist = Math.hypot(player.x - this.state.map.upStairsPosition.x, player.y - this.state.map.upStairsPosition.y);
      if (dist < 20) {
        context.ascendStairs();
        return;
      }
    }
    if (this.state.map.stairsPosition && context.descendStairs) {
      const dist = Math.hypot(player.x - this.state.map.stairsPosition.x, player.y - this.state.map.stairsPosition.y);
      if (dist < 20) {
        context.descendStairs();
      }
    }
  }

  /**
   * @param {Object} enemy
   * @param {number} index
   * @param {number} amount
   */
  damageEnemy(enemy, index, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    if (this.context.addFloatingText) {
      this.context.addFloatingText(enemy.x, enemy.y - 18, `-${amount}`, '#fbbf24');
    }

    if (enemy.hp <= 0) {
      this.state.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.state.enemies.splice(index, 1);
      const player = this.context.player || this.state.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue) && this.context.addFloatingTextAboveLocalPlayer) {
          this.context.addFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.state.lootRng, this.state.floor);
      for (let i = 0; i < drops.length; i++) {
        this.state.loot.push(drops[i]);
      }
      if (this.context.updateHUD) {
        this.context.updateHUD();
      }
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
   */
  holdsReachableDoor(player, r, c) {
    const tile = this.state.map.tiles[r] && this.state.map.tiles[r][c];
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
    if (!player || !this.state.map) {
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
          if (this.context.rebakeTorchesNear) {
            this.context.rebakeTorchesNear(info.door.x, info.door.y);
          }
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer && this.context.addFloatingTextAboveLocalPlayer) {
      this.context.addFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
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
  damageEnemy(enemy, index, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    if (this.context.addFloatingText) {
      this.context.addFloatingText(enemy.x, enemy.y - 18, `-${amount}`, '#fbbf24');
    }

    if (enemy.hp <= 0) {
      this.state.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.state.enemies.splice(index, 1);
      const player = this.context.player || this.state.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue) && this.context.addFloatingTextAboveLocalPlayer) {
          this.context.addFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.state.lootRng, this.state.floor);
      for (let i = 0; i < drops.length; i++) {
        this.state.loot.push(drops[i]);
      }
      if (this.context.updateHUD) {
        this.context.updateHUD();
      }
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
   */
  holdsReachableDoor(player, r, c) {
    const tile = this.state.map.tiles[r] && this.state.map.tiles[r][c];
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
    if (!player || !this.state.map) {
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
          if (this.context.rebakeTorchesNear) {
            this.context.rebakeTorchesNear(info.door.x, info.door.y);
          }
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer && this.context.addFloatingTextAboveLocalPlayer) {
      this.context.addFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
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
  damageEnemy(enemy, index, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    if (this.context.addFloatingText) {
      this.context.addFloatingText(enemy.x, enemy.y - 18, `-${amount}`, '#fbbf24');
    }

    if (enemy.hp <= 0) {
      this.state.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.state.enemies.splice(index, 1);
      const player = this.context.player || this.state.player;
      if (player) {
        player.kills++;
        if (player.gainXp(enemy.xpValue) && this.context.addFloatingTextAboveLocalPlayer) {
          this.context.addFloatingTextAboveLocalPlayer('LEVEL UP!', '#c084fc', 1.0);
        }
      }
      const drops = rollEnemyLoot(enemy, this.state.lootRng, this.state.floor);
      for (let i = 0; i < drops.length; i++) {
        this.state.loot.push(drops[i]);
      }
      if (this.context.updateHUD) {
        this.context.updateHUD();
      }
    }
  }

  /**
   * @param {import('./entities.js').Player} player
   * @param {number} r
   * @param {number} c
   */
  holdsReachableDoor(player, r, c) {
    const tile = this.state.map.tiles[r] && this.state.map.tiles[r][c];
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
    if (!player || !this.state.map) {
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
          if (this.context.rebakeTorchesNear) {
            this.context.rebakeTorchesNear(info.door.x, info.door.y);
          }
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer && this.context.addFloatingTextAboveLocalPlayer) {
      this.context.addFloatingTextAboveLocalPlayer("Doorway's blocked—step aside!", '#fbbf24', 1.0);
    }
  }
}
