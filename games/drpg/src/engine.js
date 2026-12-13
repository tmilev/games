/**
 * DRPG — GameEngine (headless simulation & update loop operating on GameState)
 */
const STUCK_FRAMES_THRESHOLD = 36;
const STUCK_EPSILON = 0.5;

export class GameEngine {
  /**
   * @param {import('./game_state.js').GameState} state
   */
  constructor(state) {
    /** @type {import('./game_state.js').GameState} */
    this.state = state;
    /** @type {number} */
    this.stuckFrames = 0;
  }

  /**
   * Advance the game simulation by dt seconds.
   * @param {number} dt
   * @param {Record<string, { moveX: number, moveY: number, attackMelee: boolean, castSpell: boolean, moveTarget: { x: number, y: number } | null, isPointerDown: boolean, framesSinceMoveInput: number }>} inputsByPlayerId
   * @param {Object} [context]
   */
  update(dt, inputsByPlayerId, context = {}) {
    for (const [playerId, p] of this.state.players) {
      const input = (inputsByPlayerId && inputsByPlayerId[playerId]) || {
        moveX: 0,
        moveY: 0,
        attackMelee: false,
        castSpell: false,
        moveTarget: null,
        isPointerDown: false,
        framesSinceMoveInput: 0
      };
      this.updatePlayer(dt, p, input, context);
    }

    const p = context.player;
    // Enemies AI
    for (let i = 0; i < this.state.enemies.length; i++) {
      if (this.state.enemies[i].update) {
        this.state.enemies[i].update(dt, p, this.state.map, context);
      }
    }

    // Projectiles
    for (let i = this.state.projectiles.length - 1; i >= 0; i--) {
      const proj = this.state.projectiles[i];
      if (!proj.update(dt, this.state.map, this.state.enemies, p, context)) {
        this.state.projectiles.splice(i, 1);
      }
    }

    this.updateFloatingTexts(dt, context.floatingTexts);
    this.updateNovaEffects(dt, context.novaEffects);

    if (p && context.camera && context.canvas) {
      context.camera.x = p.x - context.canvas.width / 2;
      context.camera.y = p.y - context.canvas.height / 2;
    }
    if (context.updateHUD) {
      context.updateHUD();
    }
  }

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

    p.isMoving = false;
    if (input.attackMelee || input.castSpell || p.slashTimer > 0) {
      p.moveTarget = null;
    } else if (input.moveX !== 0 || input.moveY !== 0) {
      p.moveTarget = null;
      p.isMoving = true;
      p.moveAngle = Math.atan2(input.moveY, input.moveX);
      const len = Math.hypot(input.moveX, input.moveY);
      p.moveWithCollision((input.moveX / len) * p.speed * dt, (input.moveY / len) * p.speed * dt, this.state.map);
      if (input.moveX !== 0) {
        p.facing = input.moveX > 0 ? 1 : -1;
      }
    } else if (p.moveTarget) {
      const dx = p.moveTarget.x - p.x;
      const dy = p.moveTarget.y - p.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 6) {
        p.moveTarget = null;
      } else {
        const prevX = p.x;
        const prevY = p.y;
        p.isMoving = true;
        p.moveAngle = Math.atan2(dy, dx);
        p.moveWithCollision((dx / distance) * p.speed * dt, (dy / distance) * p.speed * dt, this.state.map);
        p.facing = dx >= 0 ? 1 : -1;

        const moved = Math.hypot(p.x - prevX, p.y - prevY);
        if (moved <= STUCK_EPSILON && !input.isPointerDown && input.framesSinceMoveInput > STUCK_FRAMES_THRESHOLD) {
          this.stuckFrames++;
          if (this.stuckFrames >= STUCK_FRAMES_THRESHOLD) {
            p.moveTarget = null;
            p.isMoving = false;
            this.stuckFrames = 0;
          }
        } else {
          this.stuckFrames = 0;
        }
      }
    }

    if (p.isMoving) {
      p.walkTimer += dt * 12;
    } else {
      p.walkTimer = 0;
    }

    if (input.attackMelee && p.attackCooldown <= 0 && context.performMeleeAttack) {
      context.performMeleeAttack();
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
        if (context.collectLoot && context.collectLoot(item)) {
          this.state.loot.splice(i, 1);
          lootPickedUp = true;
        }
      }
    }
    if (lootPickedUp && context.renderInventory) {
      context.renderInventory();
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
}
