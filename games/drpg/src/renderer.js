import { WALL_EXTRUDE, MAP_COLORS } from './data/render_constants.js';
import { TILE_SIZE } from './room.js';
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

    this.renderFloorViewport(g.map, ctx, g.camera.x, g.camera.y, g.canvas.width, g.canvas.height, (wx, wy, factor) => g.extrudePoint(wx, wy, factor), g.sprites);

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

    this.renderWallSidesViewport(g.map, ctx, g.camera.x, g.camera.y, g.canvas.width, g.canvas.height, (r, c) => {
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
    this.renderRoofsViewport(g.map, ctx, g.camera.x, g.camera.y, g.canvas.width, g.canvas.height, (wx, wy, factor) => g.extrudePoint(wx, wy, factor), g.sprites);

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
      this.renderHouseRoofs(g.map, ctx, Math.floor(g.player.x / TILE_SIZE), Math.floor(g.player.y / TILE_SIZE), (wx, wy) => g.extrudePoint(wx, wy, WALL_EXTRUDE));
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

  renderHouseRoofs(map, ctx, playerCol, playerRow, extrudeFn = null) {
    if (!map.isTown || !map.houses || map.houses.length === 0) {
      return;
    }
    for (let i = 0; i < map.houses.length; i++) {
      const h = map.houses[i];
      const playerInside = playerCol >= h.x && playerCol < h.x + h.w && playerRow >= h.y && playerRow < h.y + h.h;
      if (playerInside) {
        continue;
      }
      const overhang = 6;
      const x0 = h.x * TILE_SIZE - overhang;
      const y0 = h.y * TILE_SIZE - overhang;
      const x1 = (h.x + h.w) * TILE_SIZE + overhang;
      const y1 = (h.y + h.h) * TILE_SIZE + overhang;
      const p0 = extrudeFn ? extrudeFn(x0, y0) : { x: x0, y: y0 };
      const p1 = extrudeFn ? extrudeFn(x1, y1) : { x: x1, y: y1 };
      const tileW = (p1.x - p0.x) / h.w;
      const tileH = (p1.y - p0.y) / h.h;

      for (let r = 0; r < h.h; r++) {
        for (let c = 0; c < h.w; c++) {
          const rx = p0.x + c * tileW;
          const ry = p0.y + r * tileH;
          if (map.houseRoofImage && map.houseRoofImage.complete && map.houseRoofImage.naturalWidth > 0) {
            ctx.drawImage(map.houseRoofImage, rx, ry, tileW + 0.5, tileH + 0.5);
          } else {
            ctx.fillStyle = ((r + c) % 2 === 0) ? '#94342e' : '#7d2a25';
            ctx.fillRect(rx, ry, tileW + 0.5, tileH + 0.5);
          }
        }
      }
    }
  }

  renderFloorViewport(map, ctx, camX, camY, viewW, viewH, extrudeFn = null, sprites = null) {
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const maxCol = Math.min(map.cols - 1, Math.floor((camX + viewW) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const maxRow = Math.min(map.rows - 1, Math.floor((camY + viewH) / TILE_SIZE));

    this.renderStairsDown(map, ctx, camX, camY, viewW, viewH, extrudeFn, sprites);

    const stairsCol = Math.floor(map.stairsPosition.x / TILE_SIZE);
    const stairsRow = Math.floor(map.stairsPosition.y / TILE_SIZE);
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (r === stairsRow && c === stairsCol) {
          continue;
        }
        if (map.tiles[r][c] && map.tiles[r][c].type === 0) {
          const x = c * TILE_SIZE;
          const y = r * TILE_SIZE;
          if (map.isTown) {
            if (map.grassTileImage && map.grassTileImage.complete && map.grassTileImage.naturalWidth > 0) {
              ctx.drawImage(map.grassTileImage, c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
              continue;
            }
            ctx.fillStyle = ((r + c) % 2 === 0) ? '#2d5a27' : '#34682d';
          } else {
            ctx.fillStyle = ((r + c) % 2 === 0) ? MAP_COLORS.floorEven : MAP_COLORS.floorOdd;
          }
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

          // 3D beveled stone flagstone edges
          ctx.fillStyle = MAP_COLORS.floorBevelLight;
          ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 2);
          ctx.fillRect(x + 1, y + 1, 2, TILE_SIZE - 2);
          ctx.fillStyle = MAP_COLORS.floorBevelDark;
          ctx.fillRect(x + 1, y + TILE_SIZE - 3, TILE_SIZE - 2, 2);
          ctx.fillRect(x + TILE_SIZE - 3, y + 1, 2, TILE_SIZE - 2);

          // Soft ambient-occlusion shadow where walls meet the floor
          if (r - 1 >= 0 && map.isSolidTile(r - 1, c)) {
            ctx.fillStyle = MAP_COLORS.floorShadow;
            ctx.fillRect(x, y, TILE_SIZE, 8);
          }
          if (c - 1 >= 0 && map.isSolidTile(r, c - 1)) {
            ctx.fillStyle = MAP_COLORS.floorShadow;
            ctx.fillRect(x, y, 6, TILE_SIZE);
          }
        }
      }
    }
  }

  renderStairsUp(map, ctx, camX, camY, viewW, viewH, extrudeFn = null) {
    if (!map.upStairsPosition) {
      return;
    }
    const ux = Math.floor(map.upStairsPosition.x / TILE_SIZE) * TILE_SIZE;
    const uy = Math.floor(map.upStairsPosition.y / TILE_SIZE) * TILE_SIZE;
    if (ux + TILE_SIZE < camX || ux > camX + viewW || uy + TILE_SIZE < camY || uy > camY + viewH) {
      return;
    }
    const stepColors = ['#101622', '#1a2230', '#252e3e', '#303b4d', '#3b485c', '#475569'];
    for (let step = 5; step >= 0; step--) {
      const factor = (5 - step) * (WALL_EXTRUDE / 5);
      const syStep = uy + step * 8;
      const p = extrudeFn ? extrudeFn(ux, syStep, factor) : { x: ux, y: syStep };
      ctx.fillStyle = stepColors[step];
      ctx.fillRect(p.x, p.y, TILE_SIZE, 9);
    }
  }

  renderStairsDown(map, ctx, camX, camY, viewW, viewH, extrudeFn = null) {
    const sx = Math.floor(map.stairsPosition.x / TILE_SIZE) * TILE_SIZE;
    const sy = Math.floor(map.stairsPosition.y / TILE_SIZE) * TILE_SIZE;
    if (sx + TILE_SIZE < camX || sx > camX + viewW || sy + TILE_SIZE < camY || sy > camY + viewH) {
      return;
    }
    ctx.fillStyle = '#000000';
    ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
    const stepColors = ['#475569', '#334155', '#1e293b', '#131b2b', '#0b101b', '#06090f'];
    for (let step = 5; step >= 0; step--) {
      const factor = -step * (WALL_EXTRUDE / 5);
      const syStep = sy + step * 8;
      const p = extrudeFn ? extrudeFn(sx, syStep, factor) : { x: sx, y: syStep };
      ctx.fillStyle = stepColors[step];
      ctx.fillRect(p.x, p.y, TILE_SIZE, 9);
    }
  }

  drawQuad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  renderWallSidesTile(map, ctx, r, c, centerX, centerY, extrude) {
    if (!map.tiles[r][c] || map.tiles[r][c].type !== 1) {
      return;
    }
    const x = c * TILE_SIZE;
    const y = r * TILE_SIZE;
    const rx = x + (x - centerX) * extrude;
    const ry = y + (y - centerY) * extrude;
    const rw = TILE_SIZE * (1 + extrude);
    const rh = TILE_SIZE * (1 + extrude);

    if (r + 1 < map.rows && map.tiles[r + 1][c] && map.tiles[r + 1][c].type === 0 && y + TILE_SIZE < centerY) {
      this.drawQuad(ctx, x, y + TILE_SIZE, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx, ry + rh, MAP_COLORS.wallSideNS);
    }
    if (r - 1 >= 0 && map.tiles[r - 1][c] && map.tiles[r - 1][c].type === 0 && y > centerY) {
      this.drawQuad(ctx, x, y, x + TILE_SIZE, y, rx + rw, ry, rx, ry, MAP_COLORS.wallSideNS);
    }
    if (c - 1 >= 0 && map.tiles[r][c - 1] && map.tiles[r][c - 1].type === 0 && x > centerX) {
      this.drawQuad(ctx, x, y, x, y + TILE_SIZE, rx, ry + rh, rx, ry, MAP_COLORS.wallSideEW);
    }
    if (c + 1 < map.cols && map.tiles[r][c + 1] && map.tiles[r][c + 1].type === 0 && x + TILE_SIZE < centerX) {
      this.drawQuad(ctx, x + TILE_SIZE, y, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx + rw, ry, MAP_COLORS.wallSideEW);
    }
  }

  renderWallSidesViewport(map, ctx, camX, camY, viewW, viewH, onTile = null, extrudeFn = null) {
    const pad = 2;
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - pad);
    const maxCol = Math.min(map.cols - 1, Math.floor((camX + viewW) / TILE_SIZE) + pad);
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - pad);
    const maxRow = Math.min(map.rows - 1, Math.floor((camY + viewH) / TILE_SIZE) + pad);

    const centerX = camX + viewW / 2;
    const centerY = camY + viewH / 2;
    const extrude = WALL_EXTRUDE;
    ctx.lineWidth = 1;
    const camCol = Math.max(minCol, Math.min(maxCol, Math.floor(centerX / TILE_SIZE)));
    const camRow = Math.max(minRow, Math.min(maxRow, Math.floor(centerY / TILE_SIZE)));
    const upCol = map.upStairsPosition ? Math.floor(map.upStairsPosition.x / TILE_SIZE) : -1;
    const upRow = map.upStairsPosition ? Math.floor(map.upStairsPosition.y / TILE_SIZE) : -1;

    const renderRow = (r) => {
      for (let c = minCol; c < camCol; c++) {
        this.renderWallSidesTile(map, ctx, r, c, centerX, centerY, extrude);
        if (r === upRow && c === upCol) {
          this.renderStairsUp(map, ctx, camX, camY, viewW, viewH, extrudeFn);
        }
        if (onTile) {
          onTile(r, c);
        }
      }
      for (let c = maxCol; c >= camCol; c--) {
        this.renderWallSidesTile(map, ctx, r, c, centerX, centerY, extrude);
        if (r === upRow && c === upCol) {
          this.renderStairsUp(map, ctx, camX, camY, viewW, viewH, extrudeFn);
        }
        if (onTile) {
          onTile(r, c);
        }
      }
    };

    for (let r = minRow; r < camRow; r++) {
      renderRow(r);
    }
    for (let r = maxRow; r >= camRow; r--) {
      renderRow(r);
    }
  }

  renderRoofsViewport(map, ctx, camX, camY, viewW, viewH, extrudeFn = null, sprites = null) {
    const pad = 2;
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - pad);
    const maxCol = Math.min(map.cols - 1, Math.floor((camX + viewW) / TILE_SIZE) + pad);
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - pad);
    const maxRow = Math.min(map.rows - 1, Math.floor((camY + viewH) / TILE_SIZE) + pad);

    const centerX = camX + viewW / 2;
    const centerY = camY + viewH / 2;
    const extrude = WALL_EXTRUDE;
    ctx.lineWidth = 0.5;

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (!map.tiles[r][c] || map.tiles[r][c].type !== 1) {
          continue;
        }
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const rx = x + (x - centerX) * extrude;
        const ry = y + (y - centerY) * extrude;
        const rw = TILE_SIZE * (1 + extrude);
        const rh = TILE_SIZE * (1 + extrude);

        ctx.fillStyle = MAP_COLORS.wallTop;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = MAP_COLORS.wallTopBorder;
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }
  }
}
