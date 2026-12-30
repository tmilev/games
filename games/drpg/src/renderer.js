import { WALL_EXTRUDE, MAP_COLORS, FLOORS_PER_PHASE, PHASE_FLOOR_COLORS, FloorSprite, FLOOR_SPRITE_KEYS, WallDecor, WALL_DECOR_KEYS, GraphicsQuality, ScreenType, getMinimapLayout } from './data/render_constants.js';
import { DungeonMap, Tile } from './map.js';
import { TileObject, isFullHeightBlockKind, isStoneBlockKind } from './tile_object.js';
import { GameState } from './game_state.js';
import { Player, AggravationState } from './entities.js';
import { TILE_SIZE } from './room.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { findPendingNpcDialogueStep } from './data/room_specs.js';
import { isQuestLoreId } from './data/quests.js';
import { SPELL_FIREBALL } from './data/spells.js';
import { SpriteCache } from './sprites.js';
import { Profiler } from './profiler.js';
import { FloorChunkCache, FloorChunk, FLOOR_CHUNK_TILES } from './floor_chunk_cache.js';

/** @const {number} */
const PORTAL_FLICKER_PERIOD_MS = 3000;
/** @const {number} */
const LEVER_SINK_DURATION_MS = 5000;
/** @const {number} */
const WALL_LOWER_DURATION_MS = 5000;
/** @const {number} */
const SIDE_SPRITE_STRIPE_PX = 4;

/** @const {!Array<string>} */
const WALL_STONE_PATCH_SHADES = [
  'rgba(0, 0, 0, 0.10)',
  'rgba(0, 0, 0, 0.16)',
  'rgba(255, 255, 255, 0.035)',
  'rgba(255, 255, 255, 0.06)'
];

/**
 * Deterministic 0..1 hash from tile coordinates `(row, col)`.
 * @param {number} row
 * @param {number} col
 * @param {number=} salt
 * @return {number}
 */
function tileHash01(row, col, salt = 0) {
  let h = (row * 374761393 + col * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * DRPG — Renderer (canvas rendering decoupled from GameState & GameEngine)
 */
export class Renderer {
  /**
   * @param {!GameState} state
   * @param {!Profiler=} profiler
   */
  constructor(state, profiler = new Profiler()) {
    /** @type {!GameState} */
    this.state = state;
    /** @type {!Profiler} */
    this.profiler = profiler;
    /** @type {!HTMLCanvasElement|null} */
    this.canvas = null;
    /** @type {!CanvasRenderingContext2D|null} */
    this.context = null;
    /** @type {!CanvasRenderingContext2D|null} */
    this.minimapCtx = null;
    /** @type {?DungeonMap} */
    this.currentMinimap = null;
    /** @type {boolean} */
    this.minimapDirty = true;
    /**
     * Off-screen quarter-resolution canvas used as the darkness/lighting overlay
     * (carved with destination-out for player/torch light, then drawn scaled up).
     * @type {!HTMLCanvasElement|null}
     */
    this.lightCanvas = null;
    /** @type {!CanvasRenderingContext2D|null} */
    this.lightContext = null;
    /** @type {number} */
    this.lightScale = 0.25;
    /** @type {{ x: number, y: number }} */
    this.camera = { x: 0, y: 0 };
    /** @type {boolean} */
    this.showEnemyPaths = false;
    /** @type {number} */
    this.graphicsQuality = GraphicsQuality.BEST;
    /** @type {string} */
    this.screenType = ScreenType.WIDE_SCREEN;
    /** @type {number} */
    this.renderScale = 1;
    /** @type {number} */
    this.viewWidth = 0;
    /** @type {number} */
    this.viewHeight = 0;
    /** @type {!SpriteCache} */
    this.sprites = new SpriteCache();
    /** @type {!Map<string, !Array<{ x: number, y: number }>>} */
    this.portalLightPolys = new Map();
    /** @type {!WeakMap<!Object, { startTime: number, isOpen: boolean }>} */
    this.leverAnimState = new WeakMap();
    /** @type {!WeakMap<!Object, number>} */
    this.loweringWallAnimState = new WeakMap();
    /** @type {!HTMLCanvasElement|null} */
    this.minimapCanvas = null;
    /** @type {!CanvasRenderingContext2D|null} */
    this.minimapContext = null;
    /** @type {!Array} */
    this.novaEffects = [];
    /** @type {!Map<number, !Array<{ x: number, y: number, text: string, color: string, life: number, frameId: (number|undefined) }>>} */
    this.floatingTexts = new Map();
    /** @type {number} */
    this.renderFrameId = 0;
    /** @type {number} */
    this.cachedLightSourcesFrameId = -1;
    /** @type {number} */
    this.cachedLightSourcesFloor = -1;
    /** @type {!Array<{ x: number, y: number, radius: number, owner: ?Player }>} */
    this.cachedLightSources = [];
    /** @type {!FloorChunkCache} */
    this.floorChunkCache = new FloorChunkCache();
    /** @type {?HTMLImageElement} */
    this.houseRoofImage = this.sprites.loadBundledImage('house_roof.png');
    /** @type {number} */
    this.lastTime = 0;
    this.hoverScreenX = -9999;
    this.hoverScreenY = -9999;
    if (typeof window !== 'undefined') {
      window.addEventListener('mousemove', (e) => {
        if (!this.canvas) {
          return;
        }
        const rect = this.canvas.getBoundingClientRect();
        this.hoverScreenX = e.clientX - rect.left;
        this.hoverScreenY = e.clientY - rect.top;
      });
    }
  }

  /** @param {!HTMLCanvasElement} canvas */
  /**
   * @param {boolean} showEnemyPaths
   */
  initializeRun(showEnemyPaths) {
    this.camera.x = 0;
    this.camera.y = 0;
    this.showEnemyPaths = showEnemyPaths;
    this.lastTime = 0;
    this.renderFrameId = 0;
    this.floatingTexts.clear();
  }

  /**
   * @param {number} floor
   * @return {!Array<{ x: number, y: number, text: string, color: string, life: number, frameId: (number|undefined) }>}
   */
  getFloatingTexts(floor) {
    let list = this.floatingTexts.get(floor);
    if (!list) {
      list = [];
      this.floatingTexts.set(floor, list);
    }
    return list;
  }

  initializeCanvas(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.lightCanvas = /** @type {!HTMLCanvasElement} */ (document.createElement('canvas'));
    this.lightContext = /** @type {?CanvasRenderingContext2D} */ (this.lightCanvas.getContext('2d'));
  }

  resize() {
    this.resizeTo(window.innerWidth, window.innerHeight);
  }

  /**
   * Updates `renderScale` and resizes the backing canvas to match.
   * @param {number} scale
   */
  setRenderScale(scale) {
    this.renderScale = scale;
    if (this.canvas) {
      this.resize();
    }
  }

  resizeTo(width, height) {
    this.viewWidth = width;
    this.viewHeight = height;
    const scale = this.renderScale || 1;
    this.canvas.width = Math.max(1, Math.round(width * scale));
    this.canvas.height = Math.max(1, Math.round(height * scale));
    // Quarter-resolution light buffer for 16x faster rendering + free bilinear smoothing
    this.lightScale = 0.25;
    this.lightCanvas.width = Math.max(1, Math.floor(width * this.lightScale));
    this.lightCanvas.height = Math.max(1, Math.floor(height * this.lightScale));
    this.context.imageSmoothingEnabled = false;
  }

  setCamera(x, y) {
    if (this.canvas) {
      this.camera.x = x - this.viewWidth / 2;
      this.camera.y = y - this.viewHeight / 2;
    }
  }

  /**
   * Adds a floating text entry to `floor`, nudging it upward if needed so it does not overlap nearby active texts.
   *
   * @param {number} floor
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   * @param {number=} life
   */
  addFloatingText(floor, x, y, text, color, life = 1.0) {
    const list = this.getFloatingTexts(floor);
    const minVerticalGap = 16;
    const horizontalOverlapThreshold = 80;
    const currentFrameId = this.renderFrameId;
    let adjustedY = y;
    for (let i = list.length - 1; i >= 0; i--) {
      const entry = list[i];
      if (entry.frameId !== currentFrameId) {
        break;
      }
      if (Math.abs(entry.x - x) < horizontalOverlapThreshold && adjustedY > entry.y - minVerticalGap) {
        adjustedY = entry.y - minVerticalGap;
      }
    }
    list.push({ x, y: adjustedY, text, color, life, frameId: currentFrameId });
  }

  addFloatingTextAboveLocalPlayer(text, color, life = 1.0) {
    const player = this.state.getPlayer();
    if (!player) {
      return;
    }
    this.addFloatingText(player.floor, player.x, player.y - 24, text, color, life);
  }

  addNovaEffect(x, y, radius, maxRadius, life, rgb = undefined) {
    this.novaEffects.push({ x, y, radius, maxRadius, life, maxLife: life, rgb });
  }

  /**
   * Render the current GameState to the canvas.
   */
  /** @return {?DungeonMap} */
  getMap() {
    const fs = this.getFloorState();
    return fs ? fs.map : null;
  }
  getEnemies() {
    const fs = this.getFloorState();
    return fs ? fs.enemies : [];
  }
  getCorpses() {
    const fs = this.getFloorState();
    return fs ? fs.corpses : [];
  }
  getLoot() {
    const fs = this.getFloorState();
    return fs ? fs.loot : [];
  }

  /**
   * Advances active floating combat texts on `floorNumber` and nova explosion rings by `dt` seconds.
   * @param {number} dt
   * @param {number} floorNumber
   */
  updateVisualEffects(dt, floorNumber) {
    const floatingTexts = this.getFloatingTexts(floorNumber);
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      floatingTexts[i].y -= 28 * dt;
      floatingTexts[i].life -= dt;
      if (floatingTexts[i].life <= 0) {
        floatingTexts.splice(i, 1);
      }
    }
    for (let i = this.novaEffects.length - 1; i >= 0; i--) {
      const nova = this.novaEffects[i];
      nova.life -= dt;
      nova.radius = nova.maxRadius * (1 - nova.life / 0.35);
      if (nova.life <= 0) {
        this.novaEffects.splice(i, 1);
      }
    }
  }

  getFloor() {
    const p = this.state.getPlayer();
    return p && p.floor !== undefined ? p.floor : 0;
  }

  getFloorState() {
    const p = this.state.getPlayer();
    const f = p && p.floor !== undefined ? p.floor : 0;
    if (this.state.floorStates) {
      return this.state.floorStates.get(f) || null;
    }
    return this.state.getFloorState ? this.state.getFloorState(f) : this.state;
  }

  render() {
    this.renderFrameId++;
    this.profiler.resetRenderTimings();
    const ctx = this.context;
    const scale = this.renderScale || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.getMap()) {
      return;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    ctx.save();
    ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));

    const floorStart = performance.now();
    this.renderStairsDown(this.getMap(), ctx, this.camera.x, this.camera.y, this.viewWidth, this.viewHeight, (wx, wy, factor) => this.extrudePoint(wx, wy, factor));
    this.renderStaticObjectsAndFloor();
    this.profiler.lastFloorMs = performance.now() - floorStart;

    this.renderTownPortals(ctx);

    this.renderLootInViewport(ctx);

    const enemiesInViewPort = this.getEnemiesInViewport();
    this.renderEnemiesInViewport(enemiesInViewPort);

    this.drawHeroSpritesInViewport(ctx);

    // Frost nova & fireball explosion rings
    for (let i = 0; i < this.novaEffects.length; i++) {
      const n = this.novaEffects[i];
      const rgb = n.rgb || '56, 189, 248';
      const maxLife = n.maxLife || 0.35;
      ctx.strokeStyle = `rgba(${rgb}, ${Math.max(0, n.life / maxLife)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.renderProjectilesInViewport(ctx);

    const centerX = this.camera.x + this.viewWidth / 2;
    const centerY = this.camera.y + this.viewHeight / 2;
    const map = /** @type {!DungeonMap} */ (this.getMap());
    this.renderWallSidesViewport(map, ctx);

    // Draw wall-mounted torches on top of wall sides (before roofs and lighting)
    const torchSprite = (Math.floor(this.lastTime / 180) % 2 === 0) ? 'torch1' : 'torch2';
    for (let i = 0; i < map.torches.length; i++) {
      const t = map.torches[i];
      if (this.isInViewport(t.x, t.y, 32)) {
        const ep = this.extrudePoint(t.x, t.y);
        this.drawSprite(torchSprite, ep.x, ep.y, 26, t['angle'], false, true);
      }
    }

    ctx.restore();

    if (this.getFloor() !== 0) {
      this.renderTorchlight();
    }

    ctx.save();
    ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));
    this.renderRoofsViewport(map, ctx, this.camera.x, this.camera.y, this.viewWidth, this.viewHeight, (wx, wy, factor) => this.extrudePoint(wx, wy, factor));
    this.renderLoweringWalls(map, ctx, centerX, centerY);
    this.renderExplodingWalls(map, ctx);

    const blockTopsStart = performance.now();
    // Draw full-height block tops in the roof phase as clean wooden or stone roofs
    for (let i = 0; i < map.objects.length; i++) {
      const obj = map.objects[i];
      if (isFullHeightBlockKind(obj.kind) && this.isInViewport(obj.x, obj.y, 48)) {
        const factor = WALL_EXTRUDE * obj.extrudeFactor;
        const ep = this.extrudePoint(obj.x, obj.y, factor);
        const rw = TILE_SIZE * (1 + factor);
        const rh = TILE_SIZE * (1 + factor);
        const isPillar = obj.kind === 'pillar' || obj.kind === 'pillar_dark';
        const isStone = isStoneBlockKind(obj.kind);
        ctx.fillStyle = isPillar
          ? (obj.kind === 'pillar_dark' ? '#27272a' : '#44403c')
          : (isStone ? '#1e293b' : '#1a0d05');
        ctx.fillRect(ep.x - rw / 2, ep.y - rh / 2, rw, rh);
        ctx.strokeStyle = isPillar
          ? (obj.kind === 'pillar_dark' ? '#52525b' : '#78716c')
          : (isStone ? '#334155' : '#2e1708');
        ctx.lineWidth = 1;
        ctx.strokeRect(ep.x - rw / 2 + 0.5, ep.y - rh / 2 + 0.5, rw - 1, rh - 1);
      }
    }
    this.profiler.lastObjectsMs += performance.now() - blockTopsStart;

    const npcs = map && map.npcs ? map.npcs : [];
    const localPlayer = this.state.getPlayer();
    const partyItems = this.state.getPartyItems();
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      this.drawSprite(npc.sprite || 'npc_chill', npc.x, npc.y, 34, npc.angle || 0, false, true);
      const dist = localPlayer ? Math.hypot(npc.x - localPlayer.x, npc.y - localPlayer.y) : 999;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const label = dist <= 80
        ? `${npc.name} [E]`
        : npc.name;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(npc.x - tw / 2 - 5, npc.y - 31, tw + 10, 15);
      ctx.fillStyle = dist <= 80 ? '#facc15' : (npc.color || '#f8fafc');
      ctx.fillText(label, npc.x, npc.y - 20);
      if (findPendingNpcDialogueStep(npc.kind || '', this.state.unlockedQuests, partyItems)) {
        ctx.font = '900 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#facc15';
        ctx.fillText('!', npc.x, npc.y - 38);
      }
    }

    if (this.getFloor() === 0) {
      this.renderHouseRoofs(map, ctx, Math.floor(this.state.getPlayer().x / TILE_SIZE), Math.floor(this.state.getPlayer().y / TILE_SIZE), (wx, wy) => this.extrudePoint(wx, wy, WALL_EXTRUDE));
    }

    // Draw enemy health bars and floating combat text on top of everything in the world
    const mouseWorldX = this.hoverScreenX + this.camera.x;
    const mouseWorldY = this.hoverScreenY + this.camera.y;
    for (let i = 0; i < enemiesInViewPort.length; i++) {
      const e = enemiesInViewPort[i];
      const size = ENEMY_TYPES[e.kind]?.isBoss ? 44 : 34;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(e.x - 16, e.y - size / 2 - 8, 32, 4);
      ctx.fillStyle = e.chillTimer > 0 ? '#38bdf8' : '#ef4444';
      ctx.fillRect(e.x - 16, e.y - size / 2 - 8, 32 * (e.hp / e.maxHp), 4);
      const isAggro = e.aggravationState !== AggravationState.CALM;
      if (Math.hypot(mouseWorldX - e.x, mouseWorldY - e.y) <= size / 2 + 8) {
        const label = (e.kind || 'enemy').split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const labelY = e.y - size / 2 - (isAggro ? 28 : 16);
        this.drawWorldHoverLabel(ctx, label, e.x, labelY, '#f8fafc');
      }
      if (isAggro) {
        const isHigh = e.aggravationState === AggravationState.HIGHLY_AGGRAVATED;
        ctx.font = isHigh ? '900 16px system-ui, sans-serif' : 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isHigh ? '#ef4444' : '#facc15';
        ctx.fillText('!', e.x, e.y - size / 2 - 14);
      }
      if (this.showEnemyPaths && e.path && e.path.length > 0) {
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

    this.renderInteractiveObjectHoverLabel(ctx, map, mouseWorldX, mouseWorldY);

    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const floatingTexts = this.getFloatingTexts(this.getFloor());
    for (let i = 0; i < floatingTexts.length; i++) {
      const ft = floatingTexts[i];
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
    this.initializeMinimap();
    if (this.currentMinimap !== this.getMap() || this.minimapDirty) {
      this.currentMinimap = this.getMap();
      this.minimapDirty = false;
      this.renderMinimapTiles();
    }
    this.renderMinimap();
  }

  /**
   * Draws all projectiles currently within the camera viewport.
   * @param {!CanvasRenderingContext2D} ctx
   */
  renderProjectilesInViewport(ctx) {
    const allProjectiles = this.getFloorState().projectiles;
    const projectilesInViewport = allProjectiles.filter((p) => this.isInViewport(p.x, p.y, 32));
    for (let i = 0; i < projectilesInViewport.length; i++) {
      const projectile = projectilesInViewport[i];
      if (!projectile.fromEnemy) {
        ctx.fillStyle = projectile.color;
        ctx.beginPath();
        ctx.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const angle = Math.atan2(projectile.vy, projectile.vx);
      ctx.save();
      ctx.translate(projectile.x, projectile.y);
      ctx.rotate(angle);
      if (projectile.projectileType === 'slime' || projectile.projectileType === 'poison') {
        // Green slime glob
        ctx.fillStyle = 'rgba(34, 197, 94, 0.4)';
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#bbf7d0';
        ctx.beginPath();
        ctx.arc(-1, -1, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (projectile.projectileType === SPELL_FIREBALL) {
        // Fireball
        ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.quadraticCurveTo(-4, -5, 4, -4);
        ctx.arc(2, 0, 4, -Math.PI / 2, Math.PI / 2);
        ctx.quadraticCurveTo(-4, 5, -10, 0);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(2, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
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
    }
  }

  /**
   * Draws all living player sprites on the local floor within the camera viewport
   * (excluding their light sources, which are rendered in the lighting pass).
   * @param {!CanvasRenderingContext2D} ctx
   */
  drawHeroSpritesInViewport(ctx) {
    const localFloor = this.state.getPlayer().floor;
    /** @type {!Array<{ id: string, player: !Player }>} */
    const visiblePlayers = [];
    for (const entry of this.state.players.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      if ((p.floor ?? 0) !== localFloor || p.hp <= 0 || !this.isInViewport(p.x, p.y, 48)) {
        continue;
      }
      visiblePlayers.push({ id, player: p });
    }
    if (this.graphicsQuality >= GraphicsQuality.MEDIUM && visiblePlayers.length > 0 && this.getFloor() !== 0) {
      const lights = this.collectViewportLightSources(localFloor);
      for (let i = 0; i < visiblePlayers.length; i++) {
        const p = visiblePlayers[i].player;
        this.renderEntityShadowsForLights(ctx, p, 34, lights);
      }
    }
    for (let i = 0; i < visiblePlayers.length; i++) {
      const entry = visiblePlayers[i];
      this.drawHero(ctx, entry.player, entry.id !== this.state.localPlayerId, entry.id);
    }
  }

  /**
   * Returns all enemies currently within the camera viewport plus a 48px margin.
   * @return {!Array<?>}
   */
  getEnemiesInViewport() {
    const allEnemies = this.getEnemies();
    return allEnemies.filter((e) => this.isInViewport(e.x, e.y, 48));
  }

  /**
   * Collects active light sources (players, wall torches, town portals) near the viewport on `localFloor`.
   * @param {number} localFloor
   * @return {!Array<{ x: number, y: number, radius: number, owner: ?Player }>}
   */
  collectViewportLightSources(localFloor) {
    if (this.cachedLightSourcesFrameId === this.renderFrameId && this.cachedLightSourcesFloor === localFloor) {
      return this.cachedLightSources;
    }
    /** @type {!Array<{ x: number, y: number, radius: number, owner: ?Player }>} */
    const lights = [];
    for (const p of this.state.players.values()) {
      if ((p.floor ?? 0) === localFloor && p.hp > 0 && this.isInViewport(p.x, p.y, 480)) {
        lights.push({ x: p.x, y: p.y, radius: 440, owner: p });
      }
    }
    if (this.graphicsQuality >= GraphicsQuality.BEST) {
      const map = this.getMap();
      const torches = map && map.torches ? map.torches : [];
      for (let i = 0; i < torches.length; i++) {
        const t = torches[i];
        if (this.isInViewport(t.x, t.y, 200)) {
          lights.push({ x: t.x, y: t.y, radius: 160, owner: null });
        }
      }
    }
    const portals = this.state.townPortals || [];
    for (let i = 0; i < portals.length; i++) {
      const portal = portals[i];
      if (localFloor === portal['dungeonFloor']) {
        const px = portal['dungeonX'];
        const py = portal['dungeonY'];
        if (this.isInViewport(px, py, 200)) {
          lights.push({ x: px, y: py, radius: 150, owner: null });
        }
      }
    }
    this.cachedLightSourcesFrameId = this.renderFrameId;
    this.cachedLightSourcesFloor = localFloor;
    this.cachedLightSources = lights;
    return lights;
  }

  /**
   * Draws an oval ground shadow beneath `entity` for each nearby light source in `lights`.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {{ x: number, y: number }} entity
   * @param {number} size
   * @param {!Array<{ x: number, y: number, radius: number, owner: ?Player }>} lights
   */
  renderEntityShadowsForLights(ctx, entity, size, lights) {
    for (let j = 0; j < lights.length; j++) {
      const light = lights[j];
      if (light.owner === entity) {
        continue;
      }
      const dx = entity.x - light.x;
      const dy = entity.y - light.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= light.radius * light.radius) {
        continue;
      }
      const dist = Math.sqrt(distSq);
      const t = dist / light.radius;
      const alpha = 0.42 * (1 - t);
      if (alpha <= 0.02) {
        continue;
      }
      const ux = dist > 1 ? dx / dist : 0;
      const uy = dist > 1 ? dy / dist : 1;
      const angle = dist > 1 ? Math.atan2(dy, dx) : 0;
      const rx = size * (0.28 + 0.48 * t);
      const ry = size * (0.24 - 0.06 * t);
      const offset = size * (0.14 + 0.42 * t);
      const sx = entity.x + ux * offset;
      const sy = entity.y + size * 0.14 + uy * offset;

      ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, angle, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Draws an oval ground shadow beneath each visible enemy for every nearby light source
   * (players, wall torches, town portals). Shadows stretch longer and fade dimmer with distance.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {!Array<?>} enemiesInViewPort
   */
  renderEnemyShadows(ctx, enemiesInViewPort) {
    if (enemiesInViewPort.length === 0 || this.getFloor() === 0) {
      return;
    }
    const localPlayer = this.state.getPlayer();
    const localFloor = localPlayer ? localPlayer.floor : 0;
    const lights = this.collectViewportLightSources(localFloor);
    if (lights.length === 0) {
      return;
    }
    for (let i = 0; i < enemiesInViewPort.length; i++) {
      const e = enemiesInViewPort[i];
      const size = ENEMY_TYPES[e.kind]?.isBoss ? 44 : 34;
      this.renderEntityShadowsForLights(ctx, e, size, lights);
    }
  }

  /**
   * Draws all enemy sprites in `enemiesInViewPort`.
   * @param {!Array<?>} enemiesInViewPort
   */
  renderEnemiesInViewport(enemiesInViewPort) {
    if (this.graphicsQuality >= GraphicsQuality.MEDIUM) {
      this.renderEnemyShadows(/** @type {!CanvasRenderingContext2D} */(this.context), enemiesInViewPort);
    }
    for (let i = 0; i < enemiesInViewPort.length; i++) {
      const e = enemiesInViewPort[i];
      const size = ENEMY_TYPES[e.kind]?.isBoss ? 44 : 34;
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
      this.drawSprite(eSprite, e.x, e.y, size, eAngle + sway, e.hitFlash > 0, true, filter);
    }
  }

  /**
   * Draws all hero and enemy corpses currently within the camera viewport.
   */
  renderCorpsesInViewport() {
    const allCorpses = this.getCorpses();
    const corpsesInViewport = allCorpses.filter((c) => this.isInViewport(c.x, c.y, 48));
    for (let i = 0; i < corpsesInViewport.length; i++) {
      const c = corpsesInViewport[i];
      if (c.kind === 'hero') {
        this.drawSprite('hero_corpse', c.x, c.y, 34, c.facingAngle, false, true);
        continue;
      }
      const cfg = ENEMY_TYPES[c.kind];
      const base = cfg?.spriteBase || c.kind;
      const size = cfg?.isBoss ? 48 : 34;
      const filter = cfg?.spriteFilter || null;
      this.drawSprite(`${base}_corpse`, c.x, c.y, size, c.facingAngle, false, true, filter);
    }
  }

  /**
   * Draws all dropped loot items currently within the camera viewport.
   * @param {!CanvasRenderingContext2D} ctx
   */
  renderLootInViewport(ctx) {
    const allLoot = this.getLoot();
    const lootInViewport = allLoot.filter((item) => this.isInViewport(item.x, item.y, 32));
    for (let i = 0; i < lootInViewport.length; i++) {
      const item = lootInViewport[i];
      const bob = Math.sin(item.bobTimer + (this.lastTime || 0) * 0.003) * 1.5;
      if (item.kind === 'equipment' && item.equipment && item.equipment.icon) {
        const img = this.sprites.getItemIconImage(item.equipment.icon);
        if (img.complete) {
          if (item.equipment.iconFilter) {
            ctx.save();
            ctx.filter = item.equipment.iconFilter;
            ctx.drawImage(img, item.x - 12, item.y + bob - 12, 24, 24);
            ctx.restore();
          } else {
            ctx.drawImage(img, item.x - 12, item.y + bob - 12, 24, 24);
          }
        }
      } else {
        this.drawSprite(item.kind, item.x, item.y + bob, 24, 1, false);
      }
    }
  }

  /**
   * Returns true if world position `(x, y)` falls within the camera viewport plus `margin`.
   * @param {number} x
   * @param {number} y
   * @param {number} margin
   * @return {boolean}
   */
  isInViewport(x, y, margin) {
    return x >= this.camera.x - margin && x <= this.camera.x + this.viewWidth + margin &&
      y >= this.camera.y - margin && y <= this.camera.y + this.viewHeight + margin;
  }

  /**
   * Draws a dark pill label centered horizontally at `(x, y)` in world space.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {string} textColor
   */
  drawWorldHoverLabel(ctx, text, x, y, textColor) {
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(x - tw / 2 - 6, y - 11, tw + 12, 16);
    ctx.fillStyle = textColor;
    ctx.fillText(text, x, y + 1);
  }

  /**
   * Updates the canvas cursor only when it changes.
   * @param {string} cursor
   */
  setCanvasCursor(cursor) {
    if (this.canvas.style.cursor !== cursor) {
      this.canvas.style.cursor = cursor;
    }
  }

  /**
   * Draws a hover label above a clickable lectern or unpulled lever on the hovered tile.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {!DungeonMap} map
   * @param {number} mouseWorldX
   * @param {number} mouseWorldY
   */
  renderInteractiveObjectHoverLabel(ctx, map, mouseWorldX, mouseWorldY) {
    const tr = Math.floor(mouseWorldY / TILE_SIZE);
    const tc = Math.floor(mouseWorldX / TILE_SIZE);
    if (tr < 0 || tr >= map.rows || tc < 0 || tc >= map.cols) {
      this.setCanvasCursor('');
      return;
    }
    const tile = map.tiles[tr][tc];
    const obj = tile.explored ? tile.object : null;
    let label = '';
    if (obj && obj.kind === 'lectern' && obj.loreId) {
      label = 'Click to Read';
    } else if (obj && obj.kind === 'lever' && !obj.isOpen) {
      label = 'Click to Pull';
    } else {
      this.setCanvasCursor('');
      return;
    }
    this.setCanvasCursor('pointer');
    const factor = WALL_EXTRUDE * obj.extrudeFactor;
    const ep = this.extrudePoint(obj.x, obj.y, factor);
    this.drawWorldHoverLabel(ctx, label, ep.x, ep.y - 28, '#facc15');
  }

  /**
   * Renders one clipped warm radial tint pass for a torch.
   * @param {number} tx
   * @param {number} ty
   * @param {number} radius
   * @param {!Array<{ x: number, y: number }>} poly
   * @param {number} innerAlpha
   * @param {number} midAlpha
   */
  renderWarmTorchTintPass(tx, ty, radius, poly, innerAlpha, midAlpha) {
    this.context.save();
    this.clipExtrudedPolygon(this.context, poly, 1);
    const wGrad = this.context.createRadialGradient(tx, ty, 6, tx, ty, radius);
    wGrad.addColorStop(0, `rgba(250, 204, 21, ${innerAlpha})`);
    wGrad.addColorStop(0.45, `rgba(249, 115, 22, ${midAlpha})`);
    wGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    this.context.fillStyle = wGrad;
    this.context.fillRect(tx - radius, ty - radius, radius * 2, radius * 2);
    this.context.restore();
  }

  renderWarmTorchTints(warmTorches) {
    for (let i = 0; i < warmTorches.length; i++) {
      const t = warmTorches[i];
      const ep = this.extrudePoint(t.x, t.y);
      const tx = ep.x - this.camera.x;
      const ty = ep.y - this.camera.y;
      const r = 140;
      this.renderWarmTorchTintPass(tx, ty, r, t.poly, 0.12, 0.08);
      if (t.solidPoly) {
        this.renderWarmTorchTintPass(tx, ty, r, t.solidPoly, 0.10, 0.06);
      }
    }
  }

  renderPortalTints(litPortals) {
    const now = this.lastTime || Date.now();
    for (let i = 0; i < litPortals.length; i++) {
      const p = litPortals[i];
      const ep = this.extrudePoint(p.x, p.y);
      const tx = ep.x - this.camera.x;
      const ty = ep.y - this.camera.y;
      const r = 140;
      const flicker = p.isOpen
        ? 0.92 + 0.08 * Math.sin((2 * Math.PI * now) / PORTAL_FLICKER_PERIOD_MS + i)
        : p.intensity;
      this.context.save();
      this.clipExtrudedPolygon(this.context, p.poly, 1);
      const pGrad = this.context.createRadialGradient(tx, ty, 6, tx, ty, r);
      pGrad.addColorStop(0, `rgba(168, 85, 247, ${(0.24 * flicker).toFixed(3)})`);
      pGrad.addColorStop(0.45, `rgba(56, 189, 248, ${(0.14 * flicker).toFixed(3)})`);
      pGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      this.context.fillStyle = pGrad;
      this.context.fillRect(tx - r, ty - r, r * 2, r * 2);
      this.context.restore();
    }
  }

  renderTorchlight() {
    const lctx = this.lightContext;
    const scale = this.lightScale || 0.25;
    const w = this.lightCanvas.width;
    const h = this.lightCanvas.height;

    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, w, h);
    lctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
    lctx.fillRect(0, 0, w, h);

    this.carvePlayerLight(lctx, scale, w, h);
    const warmTorches = this.carveTorchLights(lctx, scale, w, h);
    const litPortals = this.carvePortalLights(lctx, scale, w, h);

    this.context.save();
    this.context.imageSmoothingEnabled = this.graphicsQuality >= GraphicsQuality.MEDIUM;
    this.context.drawImage(this.lightCanvas, 0, 0, this.viewWidth, this.viewHeight);
    if (this.graphicsQuality >= GraphicsQuality.BEST) {
      this.renderWarmTorchTints(warmTorches);
      this.renderPortalTints(litPortals);
    }
    this.context.restore();
  }

  /**
   * Renders active Town Portals on the current floor as glowing arcane squares.
   * @param {!CanvasRenderingContext2D} ctx
   */
  renderTownPortals(ctx) {
    const portals = this.state.townPortals;
    if (!portals || portals.length === 0) {
      return;
    }
    const currentFloor = this.getFloor();
    const now = this.lastTime || Date.now();
    const time = (2 * Math.PI * now) / PORTAL_FLICKER_PERIOD_MS;
    for (let i = 0; i < portals.length; i++) {
      const portal = portals[i];
      let px = 0;
      let py = 0;
      if (currentFloor === 0) {
        px = portal['townX'];
        py = portal['townY'];
      } else if (currentFloor === portal['dungeonFloor']) {
        px = portal['dungeonX'];
        py = portal['dungeonY'];
      } else {
        continue;
      }
      if (!this.isInViewport(px, py, 48)) {
        continue;
      }
      const openTimer = portal['openTimer'] || 0;
      const isOpening = openTimer > 0;
      ctx.save();
      if (isOpening) {
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.02 + i);
        const progress = Math.max(0, Math.min(1, 1 - openTimer / 5.0));
        const outerSize = 10 + progress * 20 + pulse * 6;
        const half = outerSize / 2;
        ctx.fillStyle = `rgba(139, 92, 246, ${0.08 + pulse * 0.14})`;
        ctx.fillRect(px - half, py - half, outerSize, outerSize);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = `rgba(192, 132, 252, ${0.35 + pulse * 0.55})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(px - half, py - half, outerSize, outerSize);
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      const outerSize = 38 + Math.sin(time + i) * 2.5;
      const half = outerSize / 2;
      ctx.fillStyle = 'rgba(139, 92, 246, 0.36)';
      ctx.fillRect(px - half, py - half, outerSize, outerSize);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.strokeRect(px - half, py - half, outerSize, outerSize);

      const innerSize = outerSize * 0.58;
      const innerHalf = innerSize / 2;
      ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
      ctx.fillRect(px - innerHalf, py - innerHalf, innerSize, innerSize);
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 2;
      ctx.strokeRect(px - innerHalf, py - innerHalf, innerSize, innerSize);

      const coreSize = outerSize * 0.24;
      const coreHalf = coreSize / 2;
      ctx.fillStyle = 'rgba(240, 249, 255, 0.9)';
      ctx.fillRect(px - coreHalf, py - coreHalf, coreSize, coreSize);
      ctx.restore();
    }
  }

  initializeMinimap() {
    if (this.minimapCanvas) {
      return;
    }
    this.minimapCanvas = /** @type {!HTMLCanvasElement} */ (document.createElement('canvas'));
    this.minimapCanvas.width = this.getMap().cols;
    this.minimapCanvas.height = this.getMap().rows;
    this.minimapContext = /** @type {?CanvasRenderingContext2D} */ (this.minimapCanvas.getContext('2d'));
  }

  renderMinimapTiles() {
    this.minimapContext.clearRect(0, 0, this.getMap().cols, this.getMap().rows);
    for (let r = 0; r < this.getMap().rows; r++) {
      for (let c = 0; c < this.getMap().cols; c++) {
        const tile = this.getMap().tiles[r][c];
        if (tile.explored) {
          this.minimapContext.fillStyle = tile.type === 0 ? '#334155' : '#111827';
          this.minimapContext.fillRect(c, r, 1, 1);
        }
      }
    }
  }

  renderMinimap() {
    this.initializeMinimap();
    const ctx = this.context;
    const cols = this.getMap().cols;
    const rows = this.getMap().rows;
    const { scale, w, h, x, y } = getMinimapLayout(this.screenType, cols, rows, this.viewHeight);

    ctx.save();
    ctx.fillStyle = 'rgba(7, 9, 14, 0.82)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.minimapCanvas, x, y, w, h);

    // Stairs down indicator (if explored)
    const map = this.getMap();
    if (map.stairsPosition) {
      const sc = Math.floor(map.stairsPosition.x / TILE_SIZE);
      const sr = Math.floor(map.stairsPosition.y / TILE_SIZE);
      if (sc >= 0 && sc < cols && sr >= 0 && sr < rows && map.tiles[sr][sc]?.explored) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x + sc * scale - 1, y + sr * scale - 1, 3, 3);
      }
    }

    // Stairs up indicator (if explored)
    if (map.upStairsPosition) {
      const uc = Math.floor(map.upStairsPosition.x / TILE_SIZE);
      const ur = Math.floor(map.upStairsPosition.y / TILE_SIZE);
      if (uc >= 0 && uc < cols && ur >= 0 && ur < rows && map.tiles[ur][uc]?.explored) {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(x + uc * scale - 1, y + ur * scale - 1, 3, 3);
      }
    }

    // Lectern and lever indicators (if explored)
    const mapObjects = map.objects || [];
    const now = this.lastTime || Date.now();
    const questPulse = 0.5 + 0.5 * Math.sin(now * 0.0012);
    const questLecternColor = `rgb(${Math.round(253 + (239 - 253) * questPulse)}, ${Math.round(224 + (68 - 224) * questPulse)}, ${Math.round(71 + (68 - 71) * questPulse)})`;
    for (let i = 0; i < mapObjects.length; i++) {
      const obj = mapObjects[i];
      if (obj.kind !== 'lectern' && obj.kind !== 'lever') {
        continue;
      }
      const oc = Math.floor(obj.x / TILE_SIZE);
      const or = Math.floor(obj.y / TILE_SIZE);
      if (oc >= 0 && oc < cols && or >= 0 && or < rows && map.tiles[or][oc]?.explored) {
        if (obj.kind === 'lectern') {
          ctx.fillStyle = isQuestLoreId(obj.loreId) ? questLecternColor : '#fde047';
        } else {
          ctx.fillStyle = obj.isOpen ? '#64748b' : '#2dd4bf';
        }
        ctx.fillRect(x + oc * scale - 1, y + or * scale - 1, 3, 3);
      }
    }

    // Enemy indicators (if explored)
    ctx.fillStyle = '#ef4444';
    const enemies = this.getEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const ec = Math.floor(e.x / TILE_SIZE);
      const er = Math.floor(e.y / TILE_SIZE);
      if (ec >= 0 && ec < cols && er >= 0 && er < rows && this.getMap().tiles[er][ec]?.explored) {
        ctx.fillRect(x + (e.x / TILE_SIZE) * scale - 1, y + (e.y / TILE_SIZE) * scale - 1, 2, 2);
      }
    }

    // Teammate indicators (same floor)
    const localPlayer = this.state.getPlayer();
    const currentFloor = localPlayer ? localPlayer.floor : 0;
    for (const teammate of this.state.players.values()) {
      if (!teammate || teammate === localPlayer || teammate.floor !== currentFloor) {
        continue;
      }
      const tx = x + (teammate.x / TILE_SIZE) * scale;
      const ty = y + (teammate.y / TILE_SIZE) * scale;
      ctx.fillStyle = teammate.isDead ? '#94a3b8' : '#a855f7';
      ctx.beginPath();
      ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(tx, ty, 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player indicator
    const px = x + (localPlayer.x / TILE_SIZE) * scale;
    const py = y + (localPlayer.y / TILE_SIZE) * scale;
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
          if (this.houseRoofImage && this.houseRoofImage.complete && this.houseRoofImage.naturalWidth > 0) {
            ctx.drawImage(this.houseRoofImage, rx, ry, tileW + 0.5, tileH + 0.5);
          } else {
            ctx.fillStyle = ((r + c) % 2 === 0) ? '#94342e' : '#7d2a25';
            ctx.fillRect(rx, ry, tileW + 0.5, tileH + 0.5);
          }
        }
      }
    }
  }

  /**
   * Returns the floor tile palette for a given dungeon floor number (1-indexed).
   * @param {number} floorNumber
   * @return {{ floorEven: string, floorOdd: string }}
   */
  getPhaseFloorColors(floorNumber) {
    const index = Math.max(0, Math.min(
      PHASE_FLOOR_COLORS.length - 1,
      Math.floor((floorNumber - 1) / FLOORS_PER_PHASE)
    ));
    return PHASE_FLOOR_COLORS[index];
  }


  /**
   * Draws floor tiles for a chunk onto `chunkContext`. Returns `false` if any floor sprite is still loading.
   * @param {!CanvasRenderingContext2D} chunkContext Offscreen chunk canvas context (not `this.context`).
   * @param {{ floorEven: string, floorOdd: string }} floorColors
   * @param {number} startRow
   * @param {number} endRow
   * @param {number} startCol
   * @param {number} endCol
   * @param {number} stairsRow
   * @param {number} stairsCol
   * @return {boolean}
   */
  renderFloorTilesToChunk(chunkContext, floorColors, startRow, endRow, startCol, endCol, stairsRow, stairsCol) {
    const map = /** @type {!DungeonMap} */ (this.getMap());
    let ready = true;
    for (let r = startRow; r < endRow; r++) {
      for (let c = startCol; c < endCol; c++) {
        if (r === stairsRow && c === stairsCol) {
          continue;
        }
        const tile = map.tiles[r] && map.tiles[r][c];
        if (!tile || tile.type !== 0) {
          continue;
        }
        const x = (c - startCol) * TILE_SIZE;
        const y = (r - startRow) * TILE_SIZE;
        if (tile.floorSprite !== FloorSprite.NONE) {
          const spriteKey = this.graphicsQuality >= GraphicsQuality.MEDIUM ? FLOOR_SPRITE_KEYS[tile.floorSprite] : null;
          const floorImg = spriteKey ? this.sprites.get(spriteKey) : null;
          if (floorImg && floorImg.complete && floorImg.naturalWidth > 0) {
            chunkContext.drawImage(floorImg, x, y, TILE_SIZE, TILE_SIZE);
            continue;
          }
          if (spriteKey) {
            ready = false;
          }
          if (tile.floorSprite === FloorSprite.DIRT) {
            chunkContext.fillStyle = '#65472f';
          } else if (tile.floorSprite === FloorSprite.GRASS) {
            chunkContext.fillStyle = ((r + c) % 2 === 0) ? '#2d5a27' : '#34682d';
          } else if (tile.floorSprite === FloorSprite.BROKEN) {
            chunkContext.fillStyle = '#1f1d28';
          } else if (tile.floorSprite === FloorSprite.DUNGEON_DIRT) {
            chunkContext.fillStyle = '#261f1b';
          } else {
            chunkContext.fillStyle = '#22202b';
          }
        } else {
          chunkContext.fillStyle = ((r + c) % 2 === 0) ? floorColors.floorEven : floorColors.floorOdd;
        }
        chunkContext.fillRect(x, y, TILE_SIZE, TILE_SIZE);
      }
    }
    return ready;
  }

  /**
   * Draws flat floor decals (`map.flatObjects`) overlapping `[minX, maxX] × [minY, maxY]` onto `chunkContext`.
   * Returns `false` if any decal sprite is still loading.
   * @param {!CanvasRenderingContext2D} chunkContext Offscreen chunk canvas context (not `this.context`).
   * @param {number} minX
   * @param {number} minY
   * @param {number} maxX
   * @param {number} maxY
   * @return {boolean}
   */
  renderFlatObjectsToChunk(chunkContext, minX, minY, maxX, maxY) {
    const map = /** @type {!DungeonMap} */ (this.getMap());
    let ready = true;
    const flatObjects = map.flatObjects || [];
    for (let i = 0; i < flatObjects.length; i++) {
      const obj = flatObjects[i];
      const half = 22;
      if (obj.x + half < minX || obj.x - half > maxX || obj.y + half < minY || obj.y - half > maxY) {
        continue;
      }
      const img = this.sprites.get(obj.kind);
      if (!img || (img instanceof HTMLImageElement && (!img.complete || img.naturalWidth === 0))) {
        ready = false;
        continue;
      }
      this.drawSprite(obj.kind, obj.x - minX, obj.y - minY, 44, obj.angle, false, true, null, chunkContext);
    }
    return ready;
  }

  /**
   * Draws hero and enemy corpses overlapping `[minX, maxX] × [minY, maxY]` onto `chunkContext`.
   * Returns `false` if any corpse sprite is still loading.
   * @param {!CanvasRenderingContext2D} chunkContext Offscreen chunk canvas context (not `this.context`).
   * @param {number} minX
   * @param {number} minY
   * @param {number} maxX
   * @param {number} maxY
   * @return {boolean}
   */
  renderCorpsesToChunk(chunkContext, minX, minY, maxX, maxY) {
    let ready = true;
    const corpses = this.getCorpses();
    for (let i = 0; i < corpses.length; i++) {
      const corpse = corpses[i];
      const cfg = corpse.kind === 'hero' ? null : ENEMY_TYPES[corpse.kind];
      const size = corpse.kind === 'hero' ? 34 : (cfg?.isBoss ? 48 : 34);
      const half = size / 2;
      if (corpse.x + half < minX || corpse.x - half > maxX || corpse.y + half < minY || corpse.y - half > maxY) {
        continue;
      }
      const spriteName = corpse.kind === 'hero'
        ? 'hero_corpse'
        : `${cfg?.spriteBase || corpse.kind}_corpse`;
      const img = this.sprites.get(spriteName);
      if (!img || (img instanceof HTMLImageElement && (!img.complete || img.naturalWidth === 0))) {
        ready = false;
        continue;
      }
      const filter = cfg?.spriteFilter || null;
      this.drawSprite(spriteName, corpse.x - minX, corpse.y - minY, size, corpse.facingAngle, false, true, filter, chunkContext);
    }
    return ready;
  }

  /**
   * Renders all non-extruded floor-level elements (tiles, flat decals, corpses) for a chunk onto `chunkContext`.
   * Returns `false` if any sprite image is still loading.
   * @param {!CanvasRenderingContext2D} chunkContext Offscreen chunk canvas context (not `this.context`).
   * @param {{ floorEven: string, floorOdd: string }} floorColors
   * @param {number} startRow
   * @param {number} endRow
   * @param {number} startCol
   * @param {number} endCol
   * @param {number} stairsRow
   * @param {number} stairsCol
   * @return {boolean}
   */
  renderStaticFloorLayerToChunk(chunkContext, floorColors, startRow, endRow, startCol, endCol, stairsRow, stairsCol) {
    const minX = startCol * TILE_SIZE;
    const minY = startRow * TILE_SIZE;
    const maxX = endCol * TILE_SIZE;
    const maxY = endRow * TILE_SIZE;
    const tilesReady = this.renderFloorTilesToChunk(
      chunkContext, floorColors, startRow, endRow, startCol, endCol, stairsRow, stairsCol
    );
    const decalsReady = this.renderFlatObjectsToChunk(chunkContext, minX, minY, maxX, maxY);
    const corpsesReady = this.renderCorpsesToChunk(chunkContext, minX, minY, maxX, maxY);
    return tilesReady && decalsReady && corpsesReady;
  }

  /**
   * Renders a single `FLOOR_CHUNK_TILES × FLOOR_CHUNK_TILES` floor chunk onto `chunk.canvas`,
   * clearing `chunk.dirty` once all sprite images are loaded.
   * @param {{ floorEven: string, floorOdd: string }} floorColors
   * @param {number} chunkRow
   * @param {number} chunkCol
   * @param {number} stairsRow
   * @param {number} stairsCol
   * @param {!FloorChunk} chunk
   */
  bakeFloorChunk(floorColors, chunkRow, chunkCol, stairsRow, stairsCol, chunk) {
    const map = /** @type {!DungeonMap} */ (this.getMap());
    const startRow = chunkRow * FLOOR_CHUNK_TILES;
    const startCol = chunkCol * FLOOR_CHUNK_TILES;
    const endRow = Math.min(map.rows, startRow + FLOOR_CHUNK_TILES);
    const endCol = Math.min(map.cols, startCol + FLOOR_CHUNK_TILES);
    const width = (endCol - startCol) * TILE_SIZE;
    const height = (endRow - startRow) * TILE_SIZE;
    const chunkCanvas = chunk.canvas;
    const chunkContext = /** @type {!CanvasRenderingContext2D} */ (chunkCanvas.getContext('2d'));
    if (chunkCanvas.width !== width || chunkCanvas.height !== height) {
      chunkCanvas.width = width;
      chunkCanvas.height = height;
    } else {
      chunkContext.clearRect(0, 0, width, height);
    }
    const ready = this.renderStaticFloorLayerToChunk(
      chunkContext, floorColors, startRow, endRow, startCol, endCol, stairsRow, stairsCol
    );
    chunk.dirty = !ready;
  }

  /**
   * Renders the cached 16×16 static floor chunks (tiles, flat decals, corpses)
   * covering the viewport, invalidating/re-baking chunks on floor, quality, wall, or corpse changes.
   */
  renderStaticObjectsAndFloor() {
    const map = /** @type {!DungeonMap} */ (this.getMap());
    const ctx = /** @type {!CanvasRenderingContext2D} */ (this.context);
    const camX = this.camera.x;
    const camY = this.camera.y;
    const viewW = this.viewWidth;
    const viewH = this.viewHeight;
    this.floorChunkCache.sync(map, this.getFloor(), this.graphicsQuality, this.getCorpses());

    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const maxCol = Math.min(map.cols - 1, Math.floor((camX + viewW) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const maxRow = Math.min(map.rows - 1, Math.floor((camY + viewH) / TILE_SIZE));

    const floorColors = this.getPhaseFloorColors(this.getFloor());
    const stairsCol = map.stairsPosition ? Math.floor(map.stairsPosition.x / TILE_SIZE) : -1;
    const stairsRow = map.stairsPosition ? Math.floor(map.stairsPosition.y / TILE_SIZE) : -1;
    const minChunkRow = Math.floor(minRow / FLOOR_CHUNK_TILES);
    const maxChunkRow = Math.floor(maxRow / FLOOR_CHUNK_TILES);
    const minChunkCol = Math.floor(minCol / FLOOR_CHUNK_TILES);
    const maxChunkCol = Math.floor(maxCol / FLOOR_CHUNK_TILES);

    for (let cr = minChunkRow; cr <= maxChunkRow; cr++) {
      for (let cc = minChunkCol; cc <= maxChunkCol; cc++) {
        const entry = this.floorChunkCache.getOrCreate(cr, cc);
        if (entry.dirty) {
          this.bakeFloorChunk(floorColors, cr, cc, stairsRow, stairsCol, entry);
          if (this.sprites.hasPendingImageLoads()) {
            entry.dirty = true;
          }
        }
        ctx.drawImage(entry.canvas, cc * FLOOR_CHUNK_TILES * TILE_SIZE, cr * FLOOR_CHUNK_TILES * TILE_SIZE);
      }
    }
  }

  renderStairsUp(map, ctx) {
    if (!map.upStairsPosition) {
      return;
    }
    const camX = this.camera.x;
    const camY = this.camera.y;
    const viewW = this.viewWidth;
    const viewH = this.viewHeight;
    const ux = Math.floor(map.upStairsPosition.x / TILE_SIZE) * TILE_SIZE;
    const uy = Math.floor(map.upStairsPosition.y / TILE_SIZE) * TILE_SIZE;
    if (ux + TILE_SIZE < camX || ux > camX + viewW || uy + TILE_SIZE < camY || uy > camY + viewH) {
      return;
    }
    const stepColors = ['#101622', '#1a2230', '#252e3e', '#303b4d', '#3b485c', '#475569'];
    for (let step = 5; step >= 0; step--) {
      const factor = (5 - step) * (WALL_EXTRUDE / 5);
      const syStep = uy + step * 8;
      const p = this.extrudePoint(ux, syStep, factor);
      ctx.fillStyle = stepColors[step];
      ctx.fillRect(p.x, p.y, TILE_SIZE, 9);
    }
  }

  renderStairsDown(map, ctx, camX, camY, viewW, viewH, extrudeFn = null) {
    if (!map.stairsPosition) {
      return;
    }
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

  /**
   * Returns true if a neighboring tile exposes this wall's side face (floor, lowering, or lowered).
   * @param {?Tile} tile
   * @return {boolean}
   */
  isWallSideExposed(tile) {
    return Boolean(tile && (tile.type === 0 || tile.lowering || tile.lowered));
  }

  renderWallSidesTile(map, ctx, r, c, centerX, centerY, extrude) {
    const tile = map.tiles[r][c];
    if (!tile || tile.type !== 1 || tile.lowering || tile.lowered) {
      return;
    }
    const sideNS = tile.indestructible ? MAP_COLORS.indestructibleWallSideNS : MAP_COLORS.wallSideNS;
    const sideEW = tile.indestructible ? MAP_COLORS.indestructibleWallSideEW : MAP_COLORS.wallSideEW;
    const x = c * TILE_SIZE;
    const y = r * TILE_SIZE;
    const rx = x + (x - centerX) * extrude;
    const ry = y + (y - centerY) * extrude;
    const rw = TILE_SIZE * (1 + extrude);
    const rh = TILE_SIZE * (1 + extrude);

    const decorKey = (this.graphicsQuality >= GraphicsQuality.BEST && !tile.indestructible && tile.wallDecor !== WallDecor.NONE) ? WALL_DECOR_KEYS[tile.wallDecor] : null;
    const rawDecor = decorKey ? this.sprites.get(decorKey) : null;
    const decorSprite = (rawDecor && (!(rawDecor instanceof HTMLImageElement) || (rawDecor.complete && rawDecor.naturalWidth > 0)))
      ? rawDecor
      : null;

    if (r + 1 < map.rows && this.isWallSideExposed(map.tiles[r + 1][c]) && y + TILE_SIZE < centerY) {
      this.drawTexturedWallFace(ctx, x, y + TILE_SIZE, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx, ry + rh, sideNS, r, c, 1, tile);
      if (decorSprite) {
        this.drawSideSprite(ctx, decorSprite, x, x + TILE_SIZE, y + TILE_SIZE, rx, rx + rw, ry + rh, 0);
      }
    }
    if (r - 1 >= 0 && this.isWallSideExposed(map.tiles[r - 1][c]) && y > centerY) {
      this.drawTexturedWallFace(ctx, x, y, x + TILE_SIZE, y, rx + rw, ry, rx, ry, sideNS, r, c, 2, tile);
      if (decorSprite) {
        this.drawSideSprite(ctx, decorSprite, x, x + TILE_SIZE, y, rx, rx + rw, ry, 0);
      }
    }
    if (c - 1 >= 0 && this.isWallSideExposed(map.tiles[r][c - 1]) && x > centerX) {
      this.drawTexturedWallFace(ctx, x, y, x, y + TILE_SIZE, rx, ry + rh, rx, ry, sideEW, r, c, 3, tile);
      if (decorSprite) {
        this.drawSideSprite(ctx, decorSprite, y, y + TILE_SIZE, x, ry, ry + rh, rx, Math.PI / 2);
      }
    }
    if (c + 1 < map.cols && this.isWallSideExposed(map.tiles[r][c + 1]) && x + TILE_SIZE < centerX) {
      this.drawTexturedWallFace(ctx, x + TILE_SIZE, y, x + TILE_SIZE, y + TILE_SIZE, rx + rw, ry + rh, rx + rw, ry, sideEW, r, c, 4, tile);
      if (decorSprite) {
        this.drawSideSprite(ctx, decorSprite, y, y + TILE_SIZE, x + TILE_SIZE, ry, ry + rh, rx + rw, -Math.PI / 2);
      }
    }
  }

  /**
   * Computes and caches 0–2 irregular UV stone patch quads for `(tile, faceSalt)`.
   * @param {!Tile} tile
   * @param {number} row
   * @param {number} col
   * @param {number} faceSalt
   * @return {!Array<{ u0L: number, t0L: number, u0R: number, t0R: number, u1R: number, t1R: number, u1L: number, t1L: number, shade: string }>}
   */
  getOrCreateWallPatches(tile, row, col, faceSalt) {
    if (!tile.wallPatches) {
      tile.wallPatches = [];
    }
    if (tile.wallPatches[faceSalt]) {
      return tile.wallPatches[faceSalt];
    }
    const countRoll = tileHash01(row, col, faceSalt * 10);
    let patchCount = 0;
    if (countRoll >= 0.875) {
      patchCount = 2;
    } else if (countRoll >= 0.75) {
      patchCount = 1;
    }
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const patches = [];
    for (let i = 0; i < patchCount; i++) {
      const saltBase = faceSalt * 100 + i * 29;
      const du = 0.16 + tileHash01(row, col, saltBase + 1) * 0.20;
      const dt = 0.18 + tileHash01(row, col, saltBase + 2) * 0.18;
      const u0 = tileHash01(row, col, saltBase + 3) * (1 - du);
      const t0 = tileHash01(row, col, saltBase + 4) * (1 - dt);
      const u1 = u0 + du;
      const t1 = t0 + dt;
      const j = (offset) => (tileHash01(row, col, saltBase + offset) - 0.5) * 0.24;
      const shadeIdx = Math.floor(tileHash01(row, col, saltBase + 5) * WALL_STONE_PATCH_SHADES.length);
      const u0L = clamp01(u0 + j(6));
      const t0L = clamp01(t0 + j(7));
      const u0R = clamp01(Math.max(u0L + 0.08, u1 + j(8)));
      const t0R = clamp01(t0 + j(9));
      const u1R = clamp01(u1 + j(10));
      const t1R = clamp01(Math.max(t0R + 0.08, t1 + j(11)));
      const u1L = clamp01(Math.min(u1R - 0.08, u0 + j(12)));
      const t1L = clamp01(Math.max(t0L + 0.08, t1 + j(13)));
      patches.push({
        u0L, t0L, u0R, t0R, u1R, t1R, u1L, t1L,
        shade: WALL_STONE_PATCH_SHADES[shadeIdx]
      });
    }
    tile.wallPatches[faceSalt] = patches;
    return patches;
  }

  /**
   * Draws an extruded wall face quad with fixed base color and 0–2 cached irregular stone quads.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {number} x1
   * @param {number} y1
   * @param {number} x2
   * @param {number} y2
   * @param {number} rx2
   * @param {number} ry2
   * @param {number} rx1
   * @param {number} ry1
   * @param {string} baseColor
   * @param {number} row
   * @param {number} col
   * @param {number} faceSalt
   * @param {!Tile} tile
   */
  drawTexturedWallFace(ctx, x1, y1, x2, y2, rx2, ry2, rx1, ry1, baseColor, row, col, faceSalt, tile) {
    this.drawQuad(ctx, x1, y1, x2, y2, rx2, ry2, rx1, ry1, baseColor);
    if (this.graphicsQuality < GraphicsQuality.BEST || tile.indestructible) {
      return;
    }
    const patches = this.getOrCreateWallPatches(tile, row, col, faceSalt);
    if (patches.length === 0) {
      return;
    }
    const pointAt = (u, t) => {
      const fx = x1 + (x2 - x1) * u;
      const fy = y1 + (y2 - y1) * u;
      const rx = rx1 + (rx2 - rx1) * u;
      const ry = ry1 + (ry2 - ry1) * u;
      return { x: fx + (rx - fx) * t, y: fy + (ry - fy) * t };
    };
    for (let i = 0; i < patches.length; i++) {
      const p = patches[i];
      const p0 = pointAt(p.u0L, p.t0L);
      const p1 = pointAt(p.u0R, p.t0R);
      const p2 = pointAt(p.u1R, p.t1R);
      const p3 = pointAt(p.u1L, p.t1L);
      this.drawQuad(ctx, p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y, p.shade);
    }
  }

  /**
   * Draws a door's extruded sides and closed sprite if tile `(r, c)` holds a door.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {!DungeonMap} map
   * @param {number} r
   * @param {number} c
   * @param {number} centerX
   * @param {number} centerY
   */
  renderDoorOnTile(ctx, map, r, c, centerX, centerY) {
    const obj = map.tiles[r][c].object;
    if (!obj || obj.kind !== 'door') {
      return;
    }
    const factor = WALL_EXTRUDE * obj.extrudeFactor;
    const ep = this.extrudePoint(obj.x, obj.y, factor);
    this.renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor);
    if (!obj.isOpen) {
      const filter = (obj.questDoor || obj.locked)
        ? 'sepia(1) saturate(3) hue-rotate(10deg) brightness(1.15)'
        : null;
      this.drawSprite('door_closed', ep.x, ep.y, TILE_SIZE * (1 + factor), obj.angle, false, true, filter);
    }
  }

  /**
   * Draws one row of wall sides, up-stairs, and doors in back-to-front column order
   * (outer columns inward toward `camCol` so extruded sides occlude properly).
   * @param {!DungeonMap} map
   * @param {!CanvasRenderingContext2D} ctx
   * @param {number} row Tile row index to draw.
   * @param {number} minCol Leftmost visible column index (inclusive).
   * @param {number} maxCol Rightmost visible column index (inclusive).
   * @param {number} camCol Column index under the viewport center (painter's split).
   * @param {number} upRow Tile row of the up-stairs (-1 if none).
   * @param {number} upCol Tile column of the up-stairs (-1 if none).
   * @param {number} centerX Viewport center X in world pixels (extrusion origin).
   * @param {number} centerY Viewport center Y in world pixels (extrusion origin).
   */
  /**
   * Renders a non-door extruded TileObject on `(row, col)` if present.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {!DungeonMap} map
   * @param {number} row
   * @param {number} col
   * @param {number} centerX
   * @param {number} centerY
   */
  renderTileObjectOnTile(ctx, map, row, col, centerX, centerY) {
    const tile = map.tiles[row] && map.tiles[row][col];
    const obj = tile ? tile.object : null;
    if (!obj || obj.kind === 'door' || obj.extrudeFactor <= 0) {
      return;
    }
    const objStart = performance.now();
    const sinkProgress = obj.kind === 'lever' ? this.getLeverSinkProgress(obj) : 0;
    const factor = WALL_EXTRUDE * obj.extrudeFactor * (1 - sinkProgress);
    const ep = this.extrudePoint(obj.x, obj.y, factor);
    if (obj.kind === 'lectern') {
      this.renderLecternShadow(ctx, obj);
    } else if (obj.kind === 'lever') {
      this.renderLeverSocket(ctx, obj);
    }
    if (factor > 0.001) {
      this.renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor);
    }
    if (!isFullHeightBlockKind(obj.kind)) {
      const spriteKey = obj.kind === 'lever' ? (obj.isOpen ? 'lever_on' : 'lever_off') : obj.kind;
      const drawSize = obj.kind === 'lever' ? 36 * (1 + factor) : 40;
      this.drawSprite(spriteKey, ep.x, ep.y, drawSize, obj.angle, false, true);
    }
    this.profiler.lastObjectsMs += performance.now() - objStart;
  }

  renderWallSidesRow(map, ctx, row, minCol, maxCol, camCol, upRow, upCol, centerX, centerY) {
    for (let col = minCol; col < camCol; col++) {
      this.renderWallSidesTile(map, ctx, row, col, centerX, centerY, WALL_EXTRUDE);
      if (row === upRow && col === upCol) {
        this.renderStairsUp(map, ctx);
      }
      this.renderDoorOnTile(ctx, map, row, col, centerX, centerY);
      this.renderTileObjectOnTile(ctx, map, row, col, centerX, centerY);
    }
    for (let col = maxCol; col >= camCol; col--) {
      this.renderWallSidesTile(map, ctx, row, col, centerX, centerY, WALL_EXTRUDE);
      if (row === upRow && col === upCol) {
        this.renderStairsUp(map, ctx);
      }
      this.renderDoorOnTile(ctx, map, row, col, centerX, centerY);
      this.renderTileObjectOnTile(ctx, map, row, col, centerX, centerY);
    }
  }

  /**
   * Draws wall sides, up-stairs, and doors within the viewport in back-to-front painter's order.
   * @param {!DungeonMap} map
   * @param {!CanvasRenderingContext2D} ctx
   */
  renderWallSidesViewport(map, ctx) {
    const camX = this.camera.x;
    const camY = this.camera.y;
    const viewW = this.viewWidth;
    const viewH = this.viewHeight;
    const pad = 2;
    const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - pad);
    const maxCol = Math.min(map.cols - 1, Math.floor((camX + viewW) / TILE_SIZE) + pad);
    const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - pad);
    const maxRow = Math.min(map.rows - 1, Math.floor((camY + viewH) / TILE_SIZE) + pad);

    const centerX = camX + viewW / 2;
    const centerY = camY + viewH / 2;
    ctx.lineWidth = 1;
    const camCol = Math.max(minCol, Math.min(maxCol, Math.floor(centerX / TILE_SIZE)));
    const camRow = Math.max(minRow, Math.min(maxRow, Math.floor(centerY / TILE_SIZE)));
    const upCol = map.upStairsPosition ? Math.floor(map.upStairsPosition.x / TILE_SIZE) : -1;
    const upRow = map.upStairsPosition ? Math.floor(map.upStairsPosition.y / TILE_SIZE) : -1;

    for (let r = minRow; r < camRow; r++) {
      this.renderWallSidesRow(map, ctx, r, minCol, maxCol, camCol, upRow, upCol, centerX, centerY);
    }
    for (let r = maxRow; r >= camRow; r--) {
      this.renderWallSidesRow(map, ctx, r, minCol, maxCol, camCol, upRow, upCol, centerX, centerY);
    }
  }

  renderRoofsViewport(map, ctx, camX, camY, viewW, viewH, extrudeFn = null) {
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
        const tile = map.tiles[r][c];
        if (!tile || tile.type !== 1 || tile.lowering || tile.lowered) {
          continue;
        }
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const rx = x + (x - centerX) * extrude;
        const ry = y + (y - centerY) * extrude;
        const rw = TILE_SIZE * (1 + extrude);
        const rh = TILE_SIZE * (1 + extrude);

        ctx.fillStyle = tile.indestructible ? MAP_COLORS.indestructibleWallTop : MAP_COLORS.wallTop;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = tile.indestructible ? MAP_COLORS.indestructibleWallTopBorder : MAP_COLORS.wallTopBorder;
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }
  }

  drawSprite(spriteName, x, y, size, angleOrFacing, flash, isRotated = false, filter = null, targetCtx = null) {
    const img = this.sprites.get(spriteName);
    if (!img || (img instanceof HTMLImageElement && (!img.complete || img.naturalWidth === 0))) {
      return;
    }
    const ctx = targetCtx || this.context;
    ctx.save();
    if (filter) {
      ctx.filter = filter;
    }
    ctx.translate(x, y);
    if (isRotated) {
      ctx.rotate(angleOrFacing);
    } else {
      ctx.scale(angleOrFacing, 1);
    }
    if (flash) {
      ctx.globalAlpha = 0.6;
    }
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  drawHero(ctx, p, isRemote, label) {
    let heroSprite = 'hero';
    let sway = 0;
    if (p.slashTimer > 0) {
      heroSprite = (p.slashTimer > 0.09) ? 'hero_atk1' : 'hero_atk2';
    } else if (p.isMoving) {
      heroSprite = (Math.floor(p.walkTimer / 2) % 2 === 0) ? 'hero_walk1' : 'hero_walk2';
      sway = Math.sin(p.walkTimer) * 0.08;
    }
    this.drawSprite(heroSprite, p.x, p.y, 38, p.moveAngle + sway, p.hitFlash > 0, true);
    const equippedShield = p.inventoryData && p.inventoryData.equipped && p.inventoryData.equipped.shield;
    if (equippedShield) {
      const isLarge = (typeof equippedShield.isLarge === 'boolean')
        ? equippedShield.isLarge
        : Boolean(equippedShield.stats && equippedShield.stats.defense >= 1);
      const shieldSprite = isLarge ? 'hero_shield_large' : 'hero_shield_small';
      this.drawSprite(shieldSprite, p.x, p.y, 38, p.moveAngle + sway, p.hitFlash > 0, true);
    }

    if (p.slashTimer > 0) {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, p.slashAngle - 0.7, p.slashAngle + 0.7);
      ctx.stroke();
    }

    if (isRemote && label) {
      ctx.save();
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#93c5fd';
      ctx.fillText(label, p.x, p.y - 26);
      ctx.restore();
    }
  }

  /**
   * Draws a subtle contact shadow beneath a lore lectern's narrow base.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {{ x: number, y: number }} obj
   */
  renderLecternShadow(ctx, obj) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(obj.x - 5, obj.y - 4, 10, 10);
  }

  /**
   * Returns eased sink progress in [0, 1] for a floor lever (0 = raised, 1 = sunk flush).
   * @param {{ isOpen: boolean }} obj
   * @return {number}
   */
  getLeverSinkProgress(obj) {
    const now = this.lastTime || Date.now();
    const isOpen = Boolean(obj.isOpen);
    let entry = this.leverAnimState.get(obj);
    if (!entry) {
      entry = { startTime: isOpen ? (now - LEVER_SINK_DURATION_MS) : 0, isOpen };
      this.leverAnimState.set(obj, entry);
      return isOpen ? 1 : 0;
    }
    if (entry.isOpen !== isOpen) {
      entry.isOpen = isOpen;
      entry.startTime = now;
    }
    if (!entry.isOpen) {
      return 0;
    }
    const t = Math.min(1, Math.max(0, (now - entry.startTime) / LEVER_SINK_DURATION_MS));
    return 1 - (1 - t) * (1 - t);
  }

  /**
   * Returns eased sink progress in [0, 1] for a lowering gate wall tile.
   * @param {!Object} tile
   * @return {number}
   */
  getWallSinkProgress(tile) {
    const now = this.lastTime || Date.now();
    let startTime = this.loweringWallAnimState.get(tile);
    if (startTime === undefined) {
      startTime = now;
      this.loweringWallAnimState.set(tile, startTime);
      return 0;
    }
    const t = Math.min(1, Math.max(0, (now - startTime) / WALL_LOWER_DURATION_MS));
    return 1 - (1 - t) * (1 - t);
  }

  /**
   * Draws any gate wall tiles currently sinking into the floor.
   * @param {!DungeonMap} map
   * @param {!CanvasRenderingContext2D} ctx
   * @param {number} centerX
   * @param {number} centerY
   */
  renderLoweringWalls(map, ctx, centerX, centerY) {
    const coords = map.loweredWallCoords;
    if (!coords || coords.length === 0) {
      return;
    }
    const ordered = coords.slice().sort((a, b) => {
      const da = Math.hypot(a[1] * TILE_SIZE + TILE_SIZE / 2 - centerX, a[0] * TILE_SIZE + TILE_SIZE / 2 - centerY);
      const db = Math.hypot(b[1] * TILE_SIZE + TILE_SIZE / 2 - centerX, b[0] * TILE_SIZE + TILE_SIZE / 2 - centerY);
      return db - da;
    });
    for (let i = 0; i < ordered.length; i++) {
      const r = ordered[i][0];
      const c = ordered[i][1];
      const tile = map.tiles[r] && map.tiles[r][c];
      if (!tile) {
        continue;
      }
      const progress = this.getWallSinkProgress(tile);
      if (progress >= 1) {
        continue;
      }
      const factor = WALL_EXTRUDE * (1 - progress);
      const x1 = c * TILE_SIZE;
      const y1 = r * TILE_SIZE;
      const x2 = x1 + TILE_SIZE;
      const y2 = y1 + TILE_SIZE;
      const rx1 = x1 + (x1 - centerX) * factor;
      const ry1 = y1 + (y1 - centerY) * factor;
      const rw = TILE_SIZE * (1 + factor);
      const rh = TILE_SIZE * (1 + factor);
      const rx2 = rx1 + rw;
      const ry2 = ry1 + rh;

      if (y2 < centerY) {
        this.drawQuad(ctx, x1, y2, x2, y2, rx2, ry2, rx1, ry2, MAP_COLORS.indestructibleWallSideNS);
      }
      if (y1 > centerY) {
        this.drawQuad(ctx, x1, y1, x2, y1, rx2, ry1, rx1, ry1, MAP_COLORS.indestructibleWallSideNS);
      }
      if (x1 > centerX) {
        this.drawQuad(ctx, x1, y1, x1, y2, rx1, ry2, rx1, ry1, MAP_COLORS.indestructibleWallSideEW);
      }
      if (x2 < centerX) {
        this.drawQuad(ctx, x2, y1, x2, y2, rx2, ry2, rx2, ry1, MAP_COLORS.indestructibleWallSideEW);
      }
      ctx.fillStyle = MAP_COLORS.indestructibleWallTop;
      ctx.fillRect(rx1, ry1, rw, rh);
    }
  }

  /**
   * Draws a recessed stone floor socket beneath a T-shaped floor lever.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {{ x: number, y: number }} obj
   */
  renderLeverSocket(ctx, obj) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(obj.x - 14, obj.y - 8, 28, 16);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(obj.x - 12, obj.y - 6, 24, 12);
  }

  renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor) {
    const rotated = Math.abs(Math.sin(obj.angle || 0)) > 0.5;
    const isFullBlock = isFullHeightBlockKind(obj.kind);
    const rawW = isFullBlock ? TILE_SIZE : obj.w;
    const rawH = isFullBlock ? TILE_SIZE : obj.h;
    const isGoldDoor = obj.kind === 'door' && (obj.questDoor || obj.locked);
    const isLectern = obj.kind === 'lectern';
    const isPillar = obj.kind === 'pillar' || obj.kind === 'pillar_dark';
    const isStoneObj = isLectern || obj.kind === 'lever' || obj.kind === 'anvil' || obj.kind === 'brazier' || obj.kind === 'coal_bin' || isStoneBlockKind(obj.kind);
    const goldDoorFilter = isGoldDoor ? 'sepia(1) saturate(3) hue-rotate(10deg) brightness(1.15)' : null;
    const doorQuadY = isPillar
      ? (obj.kind === 'pillar_dark' ? '#3f3f46' : '#78716c')
      : (isStoneObj ? '#475569' : (isGoldDoor ? '#854d0e' : '#5c280a'));
    const doorQuadX = isPillar
      ? (obj.kind === 'pillar_dark' ? '#27272a' : '#57534e')
      : (isStoneObj ? '#334155' : (isGoldDoor ? '#713f12' : '#451a03'));
    if (obj.kind === 'door' && obj.isOpen) {
      const leafW = rotated ? TILE_SIZE : 12;
      const leafH = rotated ? 12 : TILE_SIZE;
      const lx = obj.x - TILE_SIZE / 2 + leafW / 2;
      const ly = obj.y - TILE_SIZE / 2 + leafH / 2;
      const lep = this.extrudePoint(lx, ly, factor);
      const x1 = lx - leafW / 2;
      const y1 = ly - leafH / 2;
      const x2 = lx + leafW / 2;
      const y2 = ly + leafH / 2;
      const rw = leafW * (1 + factor);
      const rh = leafH * (1 + factor);
      const rx1 = lep.x - rw / 2;
      const ry1 = lep.y - rh / 2;
      const rx2 = lep.x + rw / 2;
      const ry2 = lep.y + rh / 2;
      const skipClosedDoorY = obj.kind === 'door' && !obj.isOpen && rotated;
      const skipClosedDoorX = obj.kind === 'door' && !obj.isOpen && !rotated;
      const tr = Math.floor(obj.y / TILE_SIZE);
      const tc = Math.floor(obj.x / TILE_SIZE);

      if (!skipClosedDoorY && y2 < centerY && !(isFullBlock && this.isFullHeightOccluder(tr + 1, tc, obj))) {
        this.drawQuad(ctx, x1, y2, x2, y2, rx2, ry2, rx1, ry2, doorQuadY);
      }
      if (!skipClosedDoorY && y1 > centerY && !(isFullBlock && this.isFullHeightOccluder(tr - 1, tc, obj))) {
        this.drawQuad(ctx, x1, y1, x2, y1, rx2, ry1, rx1, ry1, doorQuadY);
      }
      if (!skipClosedDoorX && x1 > centerX && !(isFullBlock && this.isFullHeightOccluder(tr, tc - 1, obj))) {
        this.drawQuad(ctx, x1, y1, x1, y2, rx1, ry2, rx1, ry1, doorQuadX);
      }
      if (!skipClosedDoorX && x2 < centerX && !(isFullBlock && this.isFullHeightOccluder(tr, tc + 1, obj))) {
        this.drawQuad(ctx, x2, y1, x2, y2, rx2, ry2, rx2, ry1, doorQuadX);
      }
      const sprite = this.sprites.get('door_open');
      if (sprite) {
        const s = TILE_SIZE * (1 + factor);
        ctx.save();
        if (goldDoorFilter) {
          ctx.filter = goldDoorFilter;
        }
        ctx.translate(ep.x, ep.y);
        ctx.rotate(obj.angle || 0);
        ctx.drawImage(sprite, -s / 2, -s / 2, s, s);
        ctx.restore();
      }
      return;
    }

    const bw = rotated ? rawH : rawW;
    const bh = rotated ? rawW : rawH;
    const baseX = obj.kind === 'door' && rotated ? obj.x + TILE_SIZE / 2 - bw / 2 : obj.x;
    const baseY = obj.kind === 'door' && !rotated ? obj.y - TILE_SIZE / 2 + bh / 2 : obj.y;
    const bep = obj.kind === 'door' ? this.extrudePoint(baseX, baseY, factor) : ep;
    const x1 = baseX - bw / 2;
    const y1 = baseY - bh / 2;
    const x2 = baseX + bw / 2;
    const y2 = baseY + bh / 2;

    const rw = bw * (1 + factor);
    const rh = bh * (1 + factor);
    const rx1 = bep.x - rw / 2;
    const ry1 = bep.y - rh / 2;
    const rx2 = bep.x + rw / 2;
    const ry2 = bep.y + rh / 2;

    const skipClosedDoorY = obj.kind === 'door' && !obj.isOpen && rotated;
    const skipClosedDoorX = obj.kind === 'door' && !obj.isOpen && !rotated;
    const tr = Math.floor(obj.y / TILE_SIZE);
    const tc = Math.floor(obj.x / TILE_SIZE);

    const facingX = -Math.sin(obj.angle || 0);
    const facingY = Math.cos(obj.angle || 0);
    const sideSprite = (isFullBlock && this.graphicsQuality >= GraphicsQuality.MEDIUM)
      ? this.sprites.get(obj.kind + '_side')
      : null;

    if (!skipClosedDoorY && y2 < centerY && !(isFullBlock && this.isFullHeightOccluder(tr + 1, tc, obj))) {
      this.drawQuad(ctx, x1, y2, x2, y2, rx2, ry2, rx1, ry2, doorQuadY);
      if (obj.kind === 'door') {
        const doorSprite = this.sprites.get('door_side');
        const h = Math.max(2, y2 - ry2);
        const w = rx2 - rx1;
        if (doorSprite && w > 0) {
          const skewX = (x1 - rx1) / h;
          ctx.save();
          if (goldDoorFilter) {
            ctx.filter = goldDoorFilter;
          }
          ctx.translate(rx1, ry2);
          ctx.transform(1, 0, skewX, 1, 0, 0);
          ctx.drawImage(doorSprite, 0, 0, w, h);
          ctx.restore();
        }
      } else if (sideSprite && facingY > 0.5) {
        this.drawSideSprite(ctx, sideSprite, x1, x2, y2, rx1, rx2, ry2, 0);
      }
    }
    if (!skipClosedDoorY && y1 > centerY && !(isFullBlock && this.isFullHeightOccluder(tr - 1, tc, obj))) {
      this.drawQuad(ctx, x1, y1, x2, y1, rx2, ry1, rx1, ry1, doorQuadY);
      if (obj.kind === 'door') {
        const doorSprite = this.sprites.get('door_side');
        const h = Math.max(2, ry1 - y1);
        const w = x2 - x1;
        if (doorSprite && w > 0) {
          const skewX = (rx1 - x1) / h;
          ctx.save();
          if (goldDoorFilter) {
            ctx.filter = goldDoorFilter;
          }
          ctx.translate(x1, y1);
          ctx.transform(1, 0, skewX, 1, 0, 0);
          ctx.drawImage(doorSprite, 0, 0, w, h);
          ctx.restore();
        }
      } else if (sideSprite && facingY < -0.5) {
        this.drawSideSprite(ctx, sideSprite, x1, x2, y1, rx1, rx2, ry1, 0);
      }
    }
    if (!skipClosedDoorX && x1 > centerX && !(isFullBlock && this.isFullHeightOccluder(tr, tc - 1, obj))) {
      this.drawQuad(ctx, x1, y1, x1, y2, rx1, ry2, rx1, ry1, doorQuadX);
      if (obj.kind === 'door') {
        const doorSprite = this.sprites.get('door_side');
        const w = Math.max(2, rx1 - x1);
        const h = y2 - y1;
        if (doorSprite && h > 0) {
          const skewY = (ry1 - y1) / w;
          ctx.save();
          if (goldDoorFilter) {
            ctx.filter = goldDoorFilter;
          }
          ctx.translate(x1, y1);
          ctx.transform(1, skewY, 0, 1, 0, 0);
          ctx.translate(w, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(doorSprite, 0, 0, h, w);
          ctx.restore();
        }
      } else if (sideSprite && facingX < -0.5) {
        this.drawSideSprite(ctx, sideSprite, y1, y2, x1, ry1, ry2, rx1, Math.PI / 2);
      }
    }
    if (!skipClosedDoorX && x2 < centerX && !(isFullBlock && this.isFullHeightOccluder(tr, tc + 1, obj))) {
      this.drawQuad(ctx, x2, y1, x2, y2, rx2, ry2, rx2, ry1, doorQuadX);
      if (obj.kind === 'door') {
        const doorSprite = this.sprites.get('door_side');
        const w = Math.max(2, x2 - rx2);
        const h = ry2 - ry1;
        if (doorSprite && h > 0) {
          const skewY = (y1 - ry1) / w;
          ctx.save();
          if (goldDoorFilter) {
            ctx.filter = goldDoorFilter;
          }
          ctx.translate(rx2, ry1);
          ctx.transform(1, skewY, 0, 1, 0, 0);
          ctx.translate(w, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(doorSprite, 0, 0, h, w);
          ctx.restore();
        }
      } else if (sideSprite && facingX > 0.5) {
        this.drawSideSprite(ctx, sideSprite, y1, y2, x2, ry1, ry2, rx2, -Math.PI / 2);
      }
    }
  }

  /**
   * Draws a perspective-sliced side sprite onto any horizontal or vertical block face.
   * For vertical faces (`rotAngle = ±Math.PI / 2`), rotates the canvas once before slicing.
   * @param {!CanvasRenderingContext2D} ctx
   * @param {!HTMLImageElement|!HTMLCanvasElement} sideSprite
   * @param {number} a1
   * @param {number} a2
   * @param {number} bFloor
   * @param {number} ra1
   * @param {number} ra2
   * @param {number} bRoof
   * @param {number} rotAngle
   */
  drawSideSprite(ctx, sideSprite, a1, a2, bFloor, ra1, ra2, bRoof, rotAngle) {
    const span = Math.max(2, Math.abs(bFloor - bRoof));
    if (ra2 <= ra1 && a2 <= a1) {
      return;
    }
    const steps = Math.max(4, Math.ceil(span / SIDE_SPRITE_STRIPE_PX));
    const rotated = rotAngle !== 0;
    if (rotated) {
      ctx.save();
      ctx.rotate(rotAngle);
    }
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const tNext = (i + 1) / steps;
      const sy = t * sideSprite.height;
      const sh = sideSprite.height / steps;
      const da1 = ra1 + (a1 - ra1) * t;
      const da2 = ra2 + (a2 - ra2) * t;
      const db1 = bRoof + (bFloor - bRoof) * t;
      const db2 = bRoof + (bFloor - bRoof) * tNext;
      const stripLen = da2 - da1;
      const stripThick = Math.abs(db2 - db1) + 0.5;
      if (stripLen <= 0) {
        continue;
      }
      if (!rotated) {
        ctx.drawImage(sideSprite, 0, sy, sideSprite.width, sh, da1, Math.min(db1, db2), stripLen, stripThick);
      } else if (rotAngle > 0) {
        ctx.drawImage(sideSprite, 0, sy, sideSprite.width, sh, da1, -Math.max(db1, db2), stripLen, stripThick);
      } else {
        ctx.drawImage(sideSprite, 0, sy, sideSprite.width, sh, -da2, Math.min(db1, db2), stripLen, stripThick);
      }
    }
    if (rotated) {
      ctx.restore();
    }
  }

  /**
   * Clips `ctx` to the visibility polygon, extruding each vertex outward from the screen center.
   *
   * @param {!CanvasRenderingContext2D} ctx
   * @param {?Array<{x: number, y: number, extrude: (number|undefined)}>} poly
   * @param {number} scale
   */
  clipExtrudedPolygon(ctx, poly, scale) {
    if (!poly || poly.length === 0) {
      return;
    }
    const centerX = this.camera.x + this.viewWidth / 2;
    const centerY = this.camera.y + this.viewHeight / 2;
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const extrude = poly[i].extrude !== undefined ? poly[i].extrude : WALL_EXTRUDE;
      const extrudeScale = 1 + extrude;
      const ex = centerX + (poly[i].x - centerX) * extrudeScale;
      const ey = centerY + (poly[i].y - centerY) * extrudeScale;
      const sx = (ex - this.camera.x) * scale;
      const sy = (ey - this.camera.y) * scale;
      if (i === 0) {
        ctx.moveTo(sx, sy);
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.closePath();
    ctx.clip();
  }

  /**
   * Returns sink progress in [0, 1] if any lowering gate wall tile on `map` is within `maxDist` of `(px, py)`, or null.
   * @param {?DungeonMap} map
   * @param {number} px
   * @param {number} py
   * @param {number} maxDist
   * @return {?number}
   */
  getActiveLoweringProgress(map, px, py, maxDist) {
    if (!map) {
      return null;
    }
    const coords = map.loweredWallCoords;
    if (!coords || coords.length === 0) {
      return null;
    }
    const range = maxDist + TILE_SIZE;
    for (let i = 0; i < coords.length; i++) {
      const r = coords[i][0];
      const c = coords[i][1];
      const tile = map.tiles[r] && map.tiles[r][c];
      if (!tile || !tile.lowering) {
        continue;
      }
      const wx = c * TILE_SIZE + TILE_SIZE / 2;
      const wy = r * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(wx - px, wy - py) <= range) {
        return this.getWallSinkProgress(tile);
      }
    }
    return null;
  }

  /**
   * Carves a single visibility-clipped radial light pass onto `lctx`.
   * @param {!CanvasRenderingContext2D} lctx
   * @param {number} scale
   * @param {number} w
   * @param {number} h
   * @param {number} px
   * @param {number} py
   * @param {number} screenPx
   * @param {number} screenPy
   * @param {number} maxDist
   * @param {boolean} includePartialHeightObjects
   * @param {boolean} ignoreLowering
   * @param {number} alpha
   * @param {number=} numRays
   */
  carvePlayerLightPass(lctx, scale, w, h, px, py, screenPx, screenPy, maxDist, includePartialHeightObjects, ignoreLowering, alpha, numRays = 150) {
    if (alpha <= 0.001) {
      return;
    }
    const hits = this.computeVisibilityPolygon(px, py, maxDist, numRays, includePartialHeightObjects, ignoreLowering);
    lctx.save();
    lctx.globalCompositeOperation = 'destination-out';
    lctx.filter = 'blur(1.5px)';
    this.clipExtrudedPolygon(lctx, hits, scale);

    const grad = lctx.createRadialGradient(screenPx, screenPy, 70 * scale, screenPx, screenPy, maxDist * scale);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    lctx.fillStyle = grad;
    lctx.fillRect(0, 0, w, h);
    lctx.restore();
  }

  /**
   * Carves two-tier visibility-clipped light for a single player if within the viewport.
   * @param {!CanvasRenderingContext2D} lctx
   * @param {number} scale
   * @param {number} w
   * @param {number} h
   * @param {!Player} player
   * @param {number} maxDist
   * @param {number} numRays
   */
  carveEntityLight(lctx, scale, w, h, player, maxDist, numRays) {
    const px = player.x;
    const py = player.y;
    const screenPx = (px - this.camera.x) * scale;
    const screenPy = (py - this.camera.y) * scale;
    const scaledMax = maxDist * scale;
    if (screenPx < -scaledMax || screenPx > w + scaledMax || screenPy < -scaledMax || screenPy > h + scaledMax) {
      return;
    }
    const loweringProgress = this.getActiveLoweringProgress(this.getMap(), px, py, maxDist);

    const passes = [
      { includePartialHeightObjects: false, alpha: 0.65 },
      { includePartialHeightObjects: true, alpha: 0.35 }
    ];
    for (let p = 0; p < passes.length; p++) {
      const pass = passes[p];
      if (loweringProgress === null) {
        this.carvePlayerLightPass(
          lctx, scale, w, h, px, py, screenPx, screenPy, maxDist,
          pass.includePartialHeightObjects, false, pass.alpha, numRays
        );
      } else {
        this.carvePlayerLightPass(
          lctx, scale, w, h, px, py, screenPx, screenPy, maxDist,
          pass.includePartialHeightObjects, false, pass.alpha * (1 - loweringProgress), numRays
        );
        this.carvePlayerLightPass(
          lctx, scale, w, h, px, py, screenPx, screenPy, maxDist,
          pass.includePartialHeightObjects, true, pass.alpha * loweringProgress, numRays
        );
      }
    }
  }

  carvePlayerLight(lctx, scale, w, h) {
    const maxDist = 440;
    const localPlayer = this.state.getPlayer();
    const localFloor = localPlayer.floor;
    for (const p of this.state.players.values()) {
      if ((p.floor ?? 0) !== localFloor || p.hp <= 0) {
        continue;
      }
      this.carveEntityLight(lctx, scale, w, h, p, maxDist, p === localPlayer ? 150 : 64);
    }
  }

  extrudePoint(x, y, factor = WALL_EXTRUDE * 0.5) {
    const centerX = this.camera.x + this.viewWidth / 2;
    const centerY = this.camera.y + this.viewHeight / 2;
    return {
      x: centerX + (x - centerX) * (1 + factor),
      y: centerY + (y - centerY) * (1 + factor)
    };
  }

  /**
   * Carves a single visibility-clipped torch light pass onto `lctx`.
   * @param {!CanvasRenderingContext2D} lctx
   * @param {number} scale
   * @param {number} tx
   * @param {number} ty
   * @param {number} torchRadius
   * @param {!Array<{ x: number, y: number }>} poly
   * @param {number} alpha
   */
  carveTorchLightPass(lctx, scale, tx, ty, torchRadius, poly, alpha) {
    lctx.save();
    lctx.globalCompositeOperation = 'destination-out';
    lctx.filter = 'blur(1.5px)';
    this.clipExtrudedPolygon(lctx, poly, scale);
    const tGrad = lctx.createRadialGradient(tx, ty, 8 * scale, tx, ty, torchRadius);
    tGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    tGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    lctx.fillStyle = tGrad;
    lctx.fillRect(tx - torchRadius, ty - torchRadius, torchRadius * 2, torchRadius * 2);
    lctx.restore();
  }

  carveTorchLights(lctx, scale, w, h) {
    const torchRadius = 140 * scale;
    const warmTorches = [];
    const torches = this.getMap().torches;
    for (const t of torches) {
      if (!t.poly || !t.solidPoly) {
        this.bakeTorchLights();
      }
      const ep = this.extrudePoint(t.x, t.y);
      const tx = (ep.x - this.camera.x) * scale;
      const ty = (ep.y - this.camera.y) * scale;
      if (tx < -torchRadius || tx > w + torchRadius || ty < -torchRadius || ty > h + torchRadius) {
        continue;
      }
      warmTorches.push(t);
      this.carveTorchLightPass(lctx, scale, tx, ty, torchRadius, t.poly, 0.42);
      this.carveTorchLightPass(lctx, scale, tx, ty, torchRadius, t.solidPoly, 0.36);
    }
    return warmTorches;
  }

  /**
   * Carves raycasted torch-style light holes for Town Portals on the current floor.
   * @param {!CanvasRenderingContext2D} lctx
   * @param {number} scale
   * @param {number} w
   * @param {number} h
   * @return {!Array<{ x: number, y: number, intensity: number, isOpen: boolean, poly: !Array<{ x: number, y: number }> }>}
   */
  carvePortalLights(lctx, scale, w, h) {
    const portals = this.state.townPortals;
    if (!portals || portals.length === 0) {
      return [];
    }
    const localPlayer = this.state.getPlayer();
    const currentFloor = localPlayer ? localPlayer.floor : 0;
    const portalRadius = 140 * scale;
    const now = this.lastTime || Date.now();
    const litPortals = [];
    for (let i = 0; i < portals.length; i++) {
      const portal = portals[i];
      let px = null;
      let py = null;
      if (currentFloor === 0) {
        px = portal['townX'];
        py = portal['townY'];
      } else if (currentFloor === portal['dungeonFloor']) {
        px = portal['dungeonX'];
        py = portal['dungeonY'];
      } else {
        continue;
      }
      if (!this.isInViewport(px, py, 160)) {
        continue;
      }
      const openTimer = portal['openTimer'] || 0;
      const isOpen = openTimer <= 0;
      const openDuration = portal['openDuration'] || 10.0;
      const progress = isOpen ? 1 : Math.max(0, Math.min(1, 1 - openTimer / openDuration));
      const intensity = isOpen
        ? 0.94 + 0.06 * Math.sin((2 * Math.PI * now) / PORTAL_FLICKER_PERIOD_MS + i)
        : 0.2 + 0.8 * progress;

      const ep = this.extrudePoint(px, py);
      const tx = (ep.x - this.camera.x) * scale;
      const ty = (ep.y - this.camera.y) * scale;
      if (tx < -portalRadius || tx > w + portalRadius || ty < -portalRadius || ty > h + portalRadius) {
        continue;
      }
      const cacheKey = `${currentFloor}:${px}:${py}`;
      let poly = this.portalLightPolys.get(cacheKey);
      if (!poly) {
        poly = this.computeVisibilityPolygon(px, py, 140, 64);
        this.portalLightPolys.set(cacheKey, poly);
      }
      litPortals.push({ x: px, y: py, intensity, isOpen, poly });

      lctx.save();
      lctx.globalCompositeOperation = 'destination-out';
      lctx.filter = 'blur(1.5px)';
      this.clipExtrudedPolygon(lctx, poly, scale);
      const pGrad = lctx.createRadialGradient(tx, ty, 8 * scale, tx, ty, portalRadius);
      pGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.78 * intensity).toFixed(3)})`);
      pGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lctx.fillStyle = pGrad;
      lctx.fillRect(tx - portalRadius, ty - portalRadius, portalRadius * 2, portalRadius * 2);
      lctx.restore();
    }
    return litPortals;
  }

  isFullHeightOccluder(row, col, excludeObj = null) {
    if (this.getMap().tiles[row] && this.getMap().tiles[row][col] && this.getMap().tiles[row][col].type === 1) {
      return true;
    }
    return this.getMap().objects.some(
      (other) => other !== excludeObj && isFullHeightBlockKind(other.kind) &&
        Math.floor(other.y / TILE_SIZE) === row && Math.floor(other.x / TILE_SIZE) === col
    );
  }

  intersectRayAxisAlignedBoundingBox(ox, oy, dx, dy, minX, minY, maxX, maxY) {
    const invDx = Math.abs(dx) < 1e-8 ? 1e30 : 1 / dx;
    const invDy = Math.abs(dy) < 1e-8 ? 1e30 : 1 / dy;
    const t1 = (minX - ox) * invDx;
    const t2 = (maxX - ox) * invDx;
    const t3 = (minY - oy) * invDy;
    const t4 = (maxY - oy) * invDy;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax) {
      return null;
    }
    return tmin >= 0 ? tmin : tmax;
  }

  /**
   * Returns the extrusion factor for shadow vertices hitting `obj`.
   * @param {!TileObject} obj
   * @return {number}
   */
  getObjectShadowExtrude(obj) {
    if (obj.blocksLight) {
      return WALL_EXTRUDE;
    }
    return 0;
  }

  /**
   * Returns true if `tile` has a solid object that should block shadow rays
   * (skipping objects on lowering gate tiles when `ignoreLowering` is true).
   *
   * @param {!Tile} tile
   * @param {boolean} ignoreLowering
   * @return {boolean}
   */
  isShadowCastingTileObject(tile, ignoreLowering) {
    if (ignoreLowering && tile.lowering) {
      return false;
    }
    if (!tile.object) {
      return false;
    }
    if (tile.object.kind === 'lever' && this.getLeverSinkProgress(tile.object) >= 1) {
      return false;
    }
    return tile.object.castsShadow();
  }

  /**
   * Casts a single DDA light ray from `(startX, startY)` along unit direction `(dx, dy)`.
   *
   * @param {number} startX World X coordinate of the ray origin in pixels.
   * @param {number} startY World Y coordinate of the ray origin in pixels.
   * @param {number} dx X component of the unit ray direction vector.
   * @param {number} dy Y component of the unit ray direction vector.
   * @param {number} maxDist Maximum ray travel distance in pixels.
   * @param {boolean=} includePartialHeightObjects If true, also intersect solid tile objects that do not block light.
   * @param {boolean=} ignoreLowering If true, allow rays to pass through lowering gate wall tiles.
   * @return {{x: number, y: number, distance: number, nx: number, ny: number, hit: boolean, extrude: (number|undefined)}}
   */
  castLightRay(
    startX, startY, dx, dy, maxDist,
    includePartialHeightObjects = false, ignoreLowering = false
  ) {
    let mapCol = Math.floor(startX / TILE_SIZE);
    let mapRow = Math.floor(startY / TILE_SIZE);

    const deltaDistX = Math.abs(dx) < 1e-6 ? 1e30 : Math.abs(TILE_SIZE / dx);
    const deltaDistY = Math.abs(dy) < 1e-6 ? 1e30 : Math.abs(TILE_SIZE / dy);

    let stepX = 0;
    let sideDistX = 0;
    if (dx < 0) {
      stepX = -1;
      sideDistX = ((startX - mapCol * TILE_SIZE) / TILE_SIZE) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (((mapCol + 1) * TILE_SIZE - startX) / TILE_SIZE) * deltaDistX;
    }

    let stepY = 0;
    let sideDistY = 0;
    if (dy < 0) {
      stepY = -1;
      sideDistY = ((startY - mapRow * TILE_SIZE) / TILE_SIZE) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (((mapRow + 1) * TILE_SIZE - startY) / TILE_SIZE) * deltaDistY;
    }

    let distance = 0;
    let side = 0;
    while (distance < maxDist) {
      if (sideDistX < sideDistY) {
        distance = sideDistX;
        sideDistX += deltaDistX;
        mapCol += stepX;
        side = 0;
      } else {
        distance = sideDistY;
        sideDistY += deltaDistY;
        mapRow += stepY;
        side = 1;
      }
      if (distance >= maxDist) {
        break;
      }
      const tile = this.getMap().tiles[mapRow] && this.getMap().tiles[mapRow][mapCol];
      const door = tile && tile.object && tile.object.kind === 'door' && !tile.object.isOpen ? tile.object : null;
      if (door) {
        const rotated = Math.abs(Math.sin(door.angle || 0)) > 0.5;
        const boxX = mapCol * TILE_SIZE + (rotated ? TILE_SIZE - 12 : 0);
        const boxY = mapRow * TILE_SIZE;
        const boxW = rotated ? 12 : TILE_SIZE;
        const boxH = rotated ? TILE_SIZE : 12;
        const tHit = this.intersectRayAxisAlignedBoundingBox(
          startX, startY, dx, dy,
          boxX, boxY, boxX + boxW, boxY + boxH
        );
        if (tHit !== null && tHit < maxDist) {
          return {
            x: startX + dx * tHit,
            y: startY + dy * tHit,
            distance: tHit,
            nx: 0,
            ny: 0,
            hit: true
          };
        }
      } else if (this.getMap().blocksLight(mapRow, mapCol, ignoreLowering)) {
        return {
          x: startX + dx * distance,
          y: startY + dy * distance,
          distance: distance,
          nx: side === 0 ? -stepX : 0,
          ny: side === 1 ? -stepY : 0,
          hit: true
        };
      }
      if (includePartialHeightObjects && this.getMap().tiles[mapRow] && this.getMap().tiles[mapRow][mapCol]) {
        const tile = this.getMap().tiles[mapRow][mapCol];
        const obj = tile.object;
        if (obj && this.isShadowCastingTileObject(tile, ignoreLowering)) {
          const hw = obj.w / 2;
          const hh = obj.h / 2;
          const tHit = this.intersectRayAxisAlignedBoundingBox(
            startX, startY, dx, dy,
            obj.x - hw, obj.y - hh,
            obj.x + hw, obj.y + hh
          );
          if (tHit !== null && tHit < maxDist) {
            return {
              x: startX + dx * tHit,
              y: startY + dy * tHit,
              distance: tHit,
              nx: 0,
              ny: 0,
              hit: true,
              extrude: this.getObjectShadowExtrude(obj)
            };
          }
        }
      }
    }

    return {
      x: startX + dx * maxDist,
      y: startY + dy * maxDist,
      distance: maxDist,
      nx: 0,
      ny: 0,
      hit: false
    };
  }

  /**
   * Returns the four bounding corners of a tile object for corner raycasting.
   *
   * @param {!TileObject} obj
   * @return {!Array<!Array<number>>}
   */
  getObjectCornersForRaycasting(obj) {
    const halfWidth = obj.w / 2;
    const halfHeight = obj.h / 2;
    return [
      [obj.x - halfWidth, obj.y - halfHeight],
      [obj.x + halfWidth, obj.y - halfHeight],
      [obj.x - halfWidth, obj.y + halfHeight],
      [obj.x + halfWidth, obj.y + halfHeight]
    ];
  }


  /**
   * Appends ray angles (+/- 0.0005 rad) aimed at exposed corners of nearby solid wall tiles
   * so the visibility polygon hugs doorway and wall corners cleanly.
   *
   * @param {number} px
   * @param {number} py
   * @param {number} maxDist
   * @param {!Array<number>} angles
   * @param {boolean=} includePartialHeightObjects
   * @param {boolean=} ignoreLowering
   */
  collectCornerRayAngles(px, py, maxDist, angles, includePartialHeightObjects = false, ignoreLowering = false) {
    const minCol = Math.max(0, Math.floor((px - maxDist) / TILE_SIZE));
    const maxCol = Math.min(this.getMap().cols - 1, Math.floor((px + maxDist) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor((py - maxDist) / TILE_SIZE));
    const maxRow = Math.min(this.getMap().rows - 1, Math.floor((py + maxDist) / TILE_SIZE));
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const isBlocker = includePartialHeightObjects
          ? (this.getMap().isSolidTile(r, c) && !(ignoreLowering && this.getMap().tiles[r][c] && this.getMap().tiles[r][c].lowering))
          : this.getMap().blocksLight(r, c, ignoreLowering);
        if (!isBlocker || !this.getMap().hasNeighborFloor(r, c)) {
          continue;
        }
        const tile = this.getMap().tiles[r][c];
        let corners;
        if (includePartialHeightObjects && tile.object && this.isShadowCastingTileObject(tile, ignoreLowering)) {
          corners = this.getObjectCornersForRaycasting(tile.object);
        } else {
          corners = [
            [c * TILE_SIZE, r * TILE_SIZE],
            [(c + 1) * TILE_SIZE, r * TILE_SIZE],
            [c * TILE_SIZE, (r + 1) * TILE_SIZE],
            [(c + 1) * TILE_SIZE, (r + 1) * TILE_SIZE]
          ];
        }
        for (let k = 0; k < 4; k++) {
          const dx = corners[k][0] - px;
          const dy = corners[k][1] - py;
          if (dx * dx + dy * dy <= maxDist * maxDist) {
            const a = Math.atan2(dy, dx);
            angles.push(a - 0.0005, a + 0.0005);
          }
        }
      }
    }
    angles.sort((a, b) => a - b);
  }

  /**
   * Computes a visibility polygon around `(x, y)` using DDA rays + nearby wall corners.
   * @param {number} x
   * @param {number} y
   * @param {number} maxDist
   * @param {number=} numRays
   * @param {boolean=} includePartialHeightObjects
   * @param {boolean=} ignoreLowering
   * @return {!Array<{x: number, y: number}>}
   */
  computeVisibilityPolygon(x, y, maxDist, numRays = 150, includePartialHeightObjects = false, ignoreLowering = false) {
    const rayStart = performance.now();
    const angles = [];
    for (let i = 0; i < numRays; i++) {
      angles.push((i / numRays) * Math.PI * 2 - Math.PI);
    }
    this.collectCornerRayAngles(x, y, maxDist, angles, includePartialHeightObjects, ignoreLowering);
    const poly = [];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      poly.push(this.castLightRay(x, y, Math.cos(a), Math.sin(a), maxDist, includePartialHeightObjects, ignoreLowering));
    }
    this.profiler.lastRaycastMs += performance.now() - rayStart;
    return poly;
  }


  registerEnemySprites() {
    for (const config of Object.values(ENEMY_TYPES)) {
      this.registerEnemySpriteSet(config);
    }
  }

  registerEnemySpriteSet(config) {
    if (config.sprites) {
      this.loadEnemySpritesFromFiles(config);
      return;
    }
    if (config.spriteBase) {
      this.aliasEnemySpritesFromBase(config);
    }
  }

  loadEnemySpritesFromFiles(config) {
    const keys = ['idle', 'walk1', 'walk2', 'atk1', 'atk2', 'corpse'];
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const src = config.sprites[key] || config.sprites.idle;
      if (!src) {
        continue;
      }
      const spriteKey = key === 'idle' ? config.kind : `${config.kind}_${key}`;
      this.sprites.sprites[spriteKey] = this.sprites.loadBundledImage(src);
    }
  }

  aliasEnemySpritesFromBase(config) {
    const keys = ['', '_walk1', '_walk2', '_atk1', '_atk2', '_corpse'];
    for (let i = 0; i < keys.length; i++) {
      const suffix = keys[i];
      const baseSprite = this.sprites.get(`${config.spriteBase}${suffix}`);
      if (baseSprite) {
        this.sprites.sprites[`${config.kind}${suffix}`] = baseSprite;
      }
    }
  }

  /**
   * Recomputes visibility polygons for torches within `kTiles` of `(x, y)`.
   * @param {number} x
   * @param {number} y
   * @param {number} [kTiles=4]
   */
  rebakeTorchesNear(x, y, kTiles = 4) {
    this.portalLightPolys.clear();
    const maxDist = kTiles * TILE_SIZE;
    const maxDist2 = maxDist * maxDist;
    const torches = this.getMap().torches;
    for (const t of torches) {
      const dx = t.x - x;
      const dy = t.y - y;
      if (dx * dx + dy * dy <= maxDist2) {
        const origin = this.getTorchLightOrigin(t);
        t.poly = this.computeVisibilityPolygon(origin.x, origin.y, 140, 64, false);
        t.solidPoly = this.computeVisibilityPolygon(origin.x, origin.y, 140, 64, true);
      }
    }
  }

  /**
   * Returns a raycast origin nudged 6px into the room away from the torch's mounted wall.
   * @param {{ x: number, y: number, angle: (number|undefined) }} torch
   * @return {{ x: number, y: number }}
   */
  getTorchLightOrigin(torch) {
    const angle = torch.angle || 0;
    return {
      x: torch.x - Math.sin(angle) * 6,
      y: torch.y + Math.cos(angle) * 6
    };
  }

  /**
   * Precomputes static raycasted visibility polygons for all room torches once per floor.
   */
  bakeTorchLights() {
    this.portalLightPolys.clear();
    this.getMap().onDoorToggle = (door) => this.rebakeTorchesNear(door.x, door.y);
    this.getMap().onWallDestroyed = (wx, wy) => {
      this.rebakeTorchesNear(wx, wy, 6);
      this.floorChunkCache.invalidateAtPixelCoordinates(wx, wy, 0);
    };
    const torches = this.getMap().torches;
    for (const t of torches) {
      const origin = this.getTorchLightOrigin(t);
      t.poly = this.computeVisibilityPolygon(origin.x, origin.y, 140, 64, false);
      t.solidPoly = this.computeVisibilityPolygon(origin.x, origin.y, 140, 64, true);
    }
  }

  /**
   * Renders pulsing fuse highlights on walls marked for destruction.
   * @param {?DungeonMap} map
   * @param {!CanvasRenderingContext2D} ctx
   */
  renderExplodingWalls(map, ctx) {
    const floorState = this.getFloorState();
    if (!map || !floorState || floorState.explodingWalls.length === 0) {
      return;
    }
    const walls = floorState.explodingWalls;
    const nowSec = (this.lastTime || 0) / 1000;
    for (let i = 0; i < walls.length; i++) {
      const entry = walls[i];
      const progress = entry.getProgress();
      const seed = (entry.row * 31 + entry.col * 17) * 0.73;
      const x = entry.col * TILE_SIZE;
      const y = entry.row * TILE_SIZE;
      const ep = this.extrudePoint(x, y, WALL_EXTRUDE);
      const rw = TILE_SIZE * (1 + WALL_EXTRUDE);
      const rh = TILE_SIZE * (1 + WALL_EXTRUDE);
      const cx = ep.x + rw * 0.5;
      const cy = ep.y + rh * 0.5;
      const maxRadius = Math.max(rw, rh) * 0.65;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ep.x, ep.y, rw, rh);
      ctx.clip();

      // Glowing molten pool expanding from the middle of the tile
      const coreRadius = maxRadius * (0.35 + 0.5 * progress + 0.08 * Math.sin(nowSec * 7 + seed));
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, coreRadius);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      grad.addColorStop(0.32, 'rgba(249, 115, 22, 0.85)');
      grad.addColorStop(0.7, 'rgba(220, 38, 38, 0.55)');
      grad.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(ep.x, ep.y, rw, rh);

      // Molten lava fissures radiating from the center
      const veinCount = 6;
      const veinReach = maxRadius * (0.38 + 0.52 * progress);
      for (let v = 0; v < veinCount; v++) {
        const baseAngle = (v / veinCount) * Math.PI * 2 + (seed % 1.2);
        const midAngle = baseAngle + 0.25 * Math.sin(seed + v * 2.1);
        const mx = cx + Math.cos(midAngle) * veinReach * 0.52;
        const my = cy + Math.sin(midAngle) * veinReach * 0.52;
        const ex = cx + Math.cos(baseAngle) * veinReach;
        const ey = cy + Math.sin(baseAngle) * veinReach;
        const veinPulse = 0.55 + 0.45 * Math.sin(nowSec * 9 + v + seed);
        ctx.strokeStyle = `rgba(251, 146, 60, ${veinPulse.toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }

      // Continuous outward molten lava ripples starting from the center
      for (let w = 0; w < 3; w++) {
        const wavePhase = (nowSec * 1.15 + seed * 0.19 + w / 3) % 1;
        const waveRadius = 2 + wavePhase * maxRadius * 0.85;
        const waveAlpha = (1 - wavePhase) * (0.55 + 0.3 * progress);
        ctx.strokeStyle = wavePhase < 0.35
          ? `rgba(254, 240, 138, ${waveAlpha.toFixed(2)})`
          : `rgba(249, 115, 22, ${waveAlpha.toFixed(2)})`;
        ctx.lineWidth = 2.5 - wavePhase * 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, waveRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bright molten core at the center of the tile
      const centerRadius = 3 + 2.2 * progress + 0.8 * Math.sin(nowSec * 11 + seed);
      ctx.fillStyle = 'rgba(254, 249, 195, 0.92)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.5, centerRadius), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

}
