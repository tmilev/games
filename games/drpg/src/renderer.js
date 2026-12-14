import { WALL_EXTRUDE } from './data/render_constants.js';
import { TILE_SIZE } from './game_state.js';
import { ENEMY_TYPES } from './data/enemies.js';

/**
 * DRPG — Renderer (canvas rendering decoupled from GameState & GameEngine)
 */
export class Renderer {
  /**
   * @param {import('./game_state.js').GameState} state
   * @param {Object} game
   */
  constructor(state, game) {
    /** @type {import('./game_state.js').GameState} */
    this.state = state;
    /** @type {Object} */
    this.game = game;
  }

  /**
   * Render the current GameState to the canvas.
   */
  render() {
    const g = this.game;
    const ctx = g.ctx;
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, g.canvas.width, g.canvas.height);

    ctx.save();
    ctx.translate(-Math.round(g.camera.x), -Math.round(g.camera.y));

    g.map.renderFloorViewport(ctx, g.camera.x, g.camera.y, g.canvas.width, g.canvas.height, (wx, wy, factor) => g.extrudePoint(wx, wy, factor), g.sprites);

    // Loot
    for (let i = 0; i < g.loot.length; i++) {
      const item = g.loot[i];
      const bob = Math.sin(item.bobTimer) * 3;
      if (item.kind === 'equipment' && item.equipment && item.equipment.icon) {
        const img = g.getItemIconImage(item.equipment.icon);
        if (img.complete) {
          ctx.drawImage(img, item.x - 12, item.y + bob - 12, 24, 24);
        }
      } else {
        g.drawSprite(item.kind, item.x, item.y + bob, 24, 1, false);
      }
    }

    // Fallen enemy corpses
    for (let i = 0; i < g.corpses.length; i++) {
      const c = g.corpses[i];
      const cfg = ENEMY_TYPES[c.kind];
      const base = cfg?.spriteBase || c.kind;
      const size = (c.kind === 'boss') ? 48 : 34;
      const filter = cfg?.spriteFilter || null;
      g.drawSprite(`${base}_corpse`, c.x, c.y, size, c.facingAngle, false, true, filter);
    }

    // Enemies (pure top-down rotated toward player with walk animation)
    for (let i = 0; i < g.enemies.length; i++) {
      const e = g.enemies[i];
      const size = e.kind === 'boss' ? 44 : 34;
      let eSprite = e.kind;
      let sway = 0;
      if (e.attackAnimTimer > 0) {
        eSprite = (e.attackAnimTimer > 0.11) ? `${e.kind}_atk1` : `${e.kind}_atk2`;
      } else if (e.isMoving) {
        eSprite = (Math.floor(e.walkTimer / 2) % 2 === 0) ? `${e.kind}_walk1` : `${e.kind}_walk2`;
        sway = Math.sin(e.walkTimer) * 0.08;
      }
      const eAngle = e.facingAngle;
      const filter = ENEMY_TYPES[e.kind]?.spriteFilter || null;
      g.drawSprite(eSprite, e.x, e.y, size, eAngle + sway, e.hitFlash > 0, true, filter);
    }

    // Players (pure top-down rotated along moveAngle with attack & walk animation)
    for (const [id, p] of g.players.entries()) {
      g.drawHero(ctx, p, id !== g.localPlayerId, id);
    }

    // Frost nova rings
    for (let i = 0; i < g.novaEffects.length; i++) {
      const n = g.novaEffects[i];
      ctx.strokeStyle = `rgba(56, 189, 248, ${n.life / 0.35})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Projectiles
    for (let i = 0; i < g.projectiles.length; i++) {
      const proj = g.projectiles[i];
      if (proj.fromEnemy) {
        const angle = Math.atan2(proj.vy, proj.vx);
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(angle);
        // Shaft
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        // Arrowhead
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(4, -3.5);
        ctx.lineTo(4, 3.5);
        ctx.closePath();
        ctx.fill();
        // Fletching
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(-12, -3);
        ctx.moveTo(-9, 0);
        ctx.lineTo(-12, 3);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const centerX = g.camera.x + g.canvas.width / 2;
    const centerY = g.camera.y + g.canvas.height / 2;
    const doorByTile = new Map();
    for (let i = 0; i < g.map.objects.length; i++) {
      const obj = g.map.objects[i];
      if (obj.kind === 'door' &&
        obj.x >= g.camera.x - 48 && obj.x <= g.camera.x + g.canvas.width + 48 &&
        obj.y >= g.camera.y - 48 && obj.y <= g.camera.y + g.canvas.height + 48) {
        const dr = Math.floor(obj.y / TILE_SIZE);
        const dc = Math.floor(obj.x / TILE_SIZE);
        doorByTile.set(dr * g.map.cols + dc, obj);
      }
    }

    g.map.renderWallSidesViewport(ctx, g.camera.x, g.camera.y, g.canvas.width, g.canvas.height, (r, c) => {
      const obj = doorByTile.get(r * g.map.cols + c);
      if (!obj) {
        return;
      }
      const factor = WALL_EXTRUDE * obj.extrudeFactor;
      const ep = g.extrudePoint(obj.x, obj.y, factor);
      g.renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor);
      if (!obj.isOpen) {
        g.drawSprite('door_closed', ep.x, ep.y, TILE_SIZE * (1 + factor), obj.angle, false, true);
      }
    }, (wx, wy, factor) => g.extrudePoint(wx, wy, factor));

    // TileObjects (tables, chairs, bookshelves) drawn after wall sides so walls don't cut across them
    for (let i = 0; i < g.map.objects.length; i++) {
      const obj = g.map.objects[i];
      if (obj.kind !== 'door' &&
        obj.x >= g.camera.x - 48 && obj.x <= g.camera.x + g.canvas.width + 48 &&
        obj.y >= g.camera.y - 48 && obj.y <= g.camera.y + g.canvas.height + 48) {
        const factor = WALL_EXTRUDE * obj.extrudeFactor;
        const ep = g.extrudePoint(obj.x, obj.y, factor);
        g.renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor);
        if (obj.kind !== 'bookshelf') {
          g.drawSprite(obj.kind, ep.x, ep.y, 40, obj.angle, false, true);
        }
      }
    }

    // Draw wall-mounted torches on top of wall sides (before roofs and lighting)
    const torchSprite = (Math.floor(g.lastTime / 180) % 2 === 0) ? 'torch1' : 'torch2';
    for (let i = 0; i < g.map.torches.length; i++) {
      const t = g.map.torches[i];
      if (t.x >= g.camera.x - 32 && t.x <= g.camera.x + g.canvas.width + 32 &&
        t.y >= g.camera.y - 32 && t.y <= g.camera.y + g.canvas.height + 32) {
        const ep = g.extrudePoint(t.x, t.y);
        g.drawSprite(torchSprite, ep.x, ep.y, 26, 1, false, false);
      }
    }

    ctx.restore();

    if (g.floor !== 0) {
      this.renderTorchlight();
    }

    ctx.save();
    ctx.translate(-Math.round(g.camera.x), -Math.round(g.camera.y));
    g.map.renderRoofsViewport(ctx, g.camera.x, g.camera.y, g.canvas.width, g.canvas.height, (wx, wy, factor) => g.extrudePoint(wx, wy, factor), g.sprites);

    // Draw bookshelf tops in the roof phase as clean wooden roofs
    for (let i = 0; i < g.map.objects.length; i++) {
      const obj = g.map.objects[i];
      if (obj.kind === 'bookshelf' &&
        obj.x >= g.camera.x - 48 && obj.x <= g.camera.x + g.canvas.width + 48 &&
        obj.y >= g.camera.y - 48 && obj.y <= g.camera.y + g.canvas.height + 48) {
        const factor = WALL_EXTRUDE * obj.extrudeFactor;
        const ep = g.extrudePoint(obj.x, obj.y, factor);
        const rw = TILE_SIZE * (1 + factor);
        const rh = TILE_SIZE * (1 + factor);
        ctx.fillStyle = '#1a0d05';
        ctx.fillRect(ep.x - rw / 2, ep.y - rh / 2, rw, rh);
        ctx.strokeStyle = '#2e1708';
        ctx.lineWidth = 1;
        ctx.strokeRect(ep.x - rw / 2 + 0.5, ep.y - rh / 2 + 0.5, rw - 1, rh - 1);
      }
    }

    if (g.floor === 0) {
      g.map.renderHouseRoofs(ctx, Math.floor(g.player.x / TILE_SIZE), Math.floor(g.player.y / TILE_SIZE), (wx, wy) => g.extrudePoint(wx, wy, WALL_EXTRUDE));
    }

    // Draw enemy health bars and floating combat text on top of everything in the world
    for (let i = 0; i < g.enemies.length; i++) {
      const e = g.enemies[i];
      const size = e.kind === 'boss' ? 44 : 34;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(e.x - 16, e.y - size / 2 - 8, 32, 4);
      ctx.fillStyle = e.chillTimer > 0 ? '#38bdf8' : '#ef4444';
      ctx.fillRect(e.x - 16, e.y - size / 2 - 8, 32 * (e.hp / e.maxHp), 4);
      if (e.aggro) {
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#facc15';
        ctx.fillText('!', e.x, e.y - size / 2 - 14);
      }
      if (g.showEnemyPaths && e.path && e.path.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        for (let k = 0; k < e.path.length; k++) {
          ctx.lineTo(e.path[k].x, e.path[k].y);
        }
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        for (let k = 0; k < e.path.length; k++) {
          ctx.beginPath();
          ctx.arc(e.path[k].x, e.path[k].y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < g.floatingTexts.length; i++) {
      const ft = g.floatingTexts[i];
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();

    this.renderMinimap();
  }

  renderWarmTorchTints(warmTorches) {
    const g = this.game;
    for (let i = 0; i < warmTorches.length; i++) {
      const t = warmTorches[i];
      const ep = g.extrudePoint(t.x, t.y);
      const tx = ep.x - g.camera.x;
      const ty = ep.y - g.camera.y;
      const r = 140;
      g.ctx.save();
      g.clipExtrudedPolygon(g.ctx, t.poly, 1);
      const wGrad = g.ctx.createRadialGradient(tx, ty, 6, tx, ty, r);
      wGrad.addColorStop(0, 'rgba(250, 204, 21, 0.22)');
      wGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.14)');
      wGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      g.ctx.fillStyle = wGrad;
      g.ctx.fillRect(tx - r, ty - r, r * 2, r * 2);
      g.ctx.restore();
    }
  }

  renderTorchlight() {
    const g = this.game;
    const lctx = g.lightCtx;
    const scale = g.lightScale || 0.25;
    const w = g.lightCanvas.width;
    const h = g.lightCanvas.height;

    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, w, h);
    lctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
    lctx.fillRect(0, 0, w, h);

    g.carvePlayerLight(lctx, scale, w, h);
    const warmTorches = g.carveTorchLights(lctx, scale, w, h);

    g.ctx.save();
    g.ctx.imageSmoothingEnabled = true;
    g.ctx.drawImage(g.lightCanvas, 0, 0, g.canvas.width, g.canvas.height);
    this.renderWarmTorchTints(warmTorches);
    g.ctx.restore();
  }

  renderMinimap() {
    const g = this.game;
    if (!g.player || !g.map) {
      return;
    }
    if (!g.minimapCanvas) {
      g.initMinimap();
    }
    g.revealMinimap();

    const ctx = g.ctx;
    const scale = 1.5;
    const cols = g.map.cols;
    const rows = g.map.rows;
    const w = cols * scale;
    const h = rows * scale;
    const x = 16;
    const y = g.canvas.height - h - 16;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 9, 14, 0.82)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g.minimapCanvas, x, y, w, h);

    // Stairs indicator (if explored)
    const sc = Math.floor(g.map.stairsPosition.x / TILE_SIZE);
    const sr = Math.floor(g.map.stairsPosition.y / TILE_SIZE);
    if (sc >= 0 && sc < cols && sr >= 0 && sr < rows && g.map.tiles[sr][sc]?.explored) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x + sc * scale - 1, y + sr * scale - 1, 3, 3);
    }

    // Enemy indicators (if explored)
    ctx.fillStyle = '#ef4444';
    for (let i = 0; i < g.enemies.length; i++) {
      const e = g.enemies[i];
      const ec = Math.floor(e.x / TILE_SIZE);
      const er = Math.floor(e.y / TILE_SIZE);
      if (ec >= 0 && ec < cols && er >= 0 && er < rows && g.map.tiles[er][ec]?.explored) {
        ctx.fillRect(x + (e.x / TILE_SIZE) * scale - 1, y + (e.y / TILE_SIZE) * scale - 1, 2, 2);
      }
    }

    // Player indicator
    const px = x + (g.player.x / TILE_SIZE) * scale;
    const py = y + (g.player.y / TILE_SIZE) * scale;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, py, 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
