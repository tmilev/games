import { SpriteCache } from './sprites.js';
import { DungeonMap, Tile, MAP_COLS, MAP_ROWS, WALL_EXTRUDE } from './map.js';
import { TILE_SIZE } from './room.js';
import { inventory, MAX_INVENTORY_SIZE } from './inventory.js';
import { controlPanel } from './control_panel.js';
import { statsPanel } from './stats_panel.js';
import { heroStatsPanel } from './hero_stats_panel.js';
import { USE_TEST_DUNGEON, buildTestDungeon } from './test_dungeon.js';
import { TileObject } from './tile_object.js';
import { Player, Enemy, createEnemy, Projectile, FloatingText } from './entities.js';
import { LootItem, rollEnemyLoot, collectLootItem } from './loot_item.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { HERO_QUOTES } from './data/hero_quotes.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { computeDamage } from './combat.js';
import { functionToDomElement } from './javascript_dom_printer.js';
import { multiplayer } from './multiplayer.js';
import { GameState } from './game_state.js';
import { GameEngine } from './engine.js';
import { Renderer } from './renderer.js';
import { User } from '../../authentication/authentication.js';

const STUCK_FRAMES_THRESHOLD = 36;
const STUCK_EPSILON = 0.5;
const TOWN_TELEPORT_COST = 100;
const MAX_FLOOR = 20;

export class Profiler {
  constructor() {
    this.tickStart = 0;
    this.afterUpdate = 0;
    this.lastUpdateMs = 0;
    this.lastRenderMs = 0;
    this.lastTickMs = 0;
    this.fpsFrames = 0;
    this.fpsLastTime = 0;
    this.fps = 0;
  }

  recordStart() {
    if (!USE_TEST_DUNGEON) {
      return;
    }
    this.tickStart = performance.now();
  }

  recordAfterUpdate() {
    if (!USE_TEST_DUNGEON) {
      return;
    }
    this.afterUpdate = performance.now();
  }

  recordEnd(timestamp, fpsLabel) {
    if (!USE_TEST_DUNGEON) {
      return;
    }
    const tickEnd = performance.now();
    this.lastUpdateMs = this.afterUpdate - this.tickStart;
    this.lastRenderMs = tickEnd - this.afterUpdate;
    this.lastTickMs = tickEnd - this.tickStart;
    this.fpsFrames += 1;
    if (!this.fpsLastTime) {
      this.fpsLastTime = timestamp;
      this.fps = 0;
      return;
    }
    if (timestamp - this.fpsLastTime < 500) {
      return;
    }
    this.fps = Math.round((this.fpsFrames * 1000) / (timestamp - this.fpsLastTime));
    this.fpsFrames = 0;
    this.fpsLastTime = timestamp;
    if (fpsLabel) {
      fpsLabel.textContent =
        `FPS: ${this.fps} | upd: ${this.lastUpdateMs.toFixed(1)}ms | rnd: ${this.lastRenderMs.toFixed(1)}ms | tick: ${this.lastTickMs.toFixed(1)}ms`;
    }
  }
}

class DRPGGame {
  constructor() {
    this.profiler = new Profiler();
    /** @type {GameState} */
    this.state = new GameState();
    /** @type {GameEngine} */
    this.engine = new GameEngine(this.state, this);
    /** @type {Renderer} */
    this.renderer = new Renderer(this.state, this);
    /** @type {HTMLCanvasElement|null} */
    this.canvas = null;
    /** @type {CanvasRenderingContext2D|null} */
    this.ctx = null;
    /** @type {HTMLCanvasElement|null} */
    this.lightCanvas = null;
    /** @type {CanvasRenderingContext2D|null} */
    this.lightCtx = null;
    /** @type {SpriteCache|null} */
    this.sprites = null;

    /** @type {number} */
    this.returnFloor = 1;
    /** @type {number} */
    this.townTeleportCost = TOWN_TELEPORT_COST;
    /** @type {Record<string, boolean>} */
    this.keys = {};
    /** @type {{x: number, y: number, worldX: number, worldY: number, leftDown: boolean, rightDown: boolean}} */
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, leftDown: false, rightDown: false };
    /** @type {number} */
    this.framesSinceMoveInput = 0;
    /** @type {number} */
    this.stuckFrames = 0;
    /** @type {{x: number, y: number}} */
    this.camera = { x: 0, y: 0 };
    this.wantEnemyPaths = localStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    this.initDebugPanel();
    /** @type {number} */
    this.lastTime = 0;
    /** @type {boolean} */
    this.isBound = false;
    /** @type {boolean} */
    this.isLoopRunning = false;

    /** @type {Array<Object>} */
    this.floatingTexts = [];
    /** @type {Array<Object>} */
    this.novaEffects = [];
    /** @type {Record<string, HTMLImageElement>} */
    this.iconImages = {};
    /** @type {number} */
    this.lastSaveTime = 0;
    /** @type {Map<Object, number>} */
    this.lastQuoteTimes = new Map();
    /** @type {Map<Object, { x: number, y: number }>} */
    this.lastQuotePositions = new Map();
    /** @type {string} */
    this.localPlayerId = this.generatePlayerId();
    /** @type {User} */
    this.user = new User();
  }

  get floor() { return this.state.floor; }
  set floor(v) { this.state.floor = v; }
  get isGameOver() { return this.state.isGameOver; }
  set isGameOver(v) { this.state.isGameOver = v; }
  get map() { return this.state.map; }
  set map(v) { this.state.map = v; }
  get players() { return this.state.players; }
  set players(v) { this.state.players = v; }
  get enemies() { return this.state.enemies; }
  set enemies(v) { this.state.enemies = v; }
  get corpses() { return this.state.corpses; }
  set corpses(v) { this.state.corpses = v; }
  get loot() { return this.state.loot; }
  set loot(v) { this.state.loot = v; }
  get projectiles() { return this.state.projectiles; }
  set projectiles(v) { this.state.projectiles = v; }
  get lootRng() { return this.state.lootRng; }
  set lootRng(v) { this.state.lootRng = v; }
  get floorStates() { return this.state.floorStates; }
  set floorStates(v) { this.state.floorStates = v; }

  /**
   * @return {string}
   */
  generatePlayerId() {
    return `player_${Math.random().toString(36).slice(2, 10)}`;
  }

  /**
   * @return {Player|null}
   */
  get player() {
    return this.players.get(this.localPlayerId) || null;
  }

  async initialize() {
    await this.resolveLocalPlayerIdentity();
    this.initializeUi();
    this.initializeMultiplayer();
    if (!multiplayer.isJoiningOnline) {
      this.initializeGameState();
      this.startMainLoop();
    }
  }

  async resolveLocalPlayerIdentity() {
    const email = await this.user.fetchSession();
    const userBadge = document.getElementById('userBadge');
    if (userBadge) {
      if (email) {
        userBadge.textContent = `👤 ${email}`;
        userBadge.classList.remove('hidden');
      } else {
        userBadge.textContent = '';
        userBadge.classList.add('hidden');
      }
    }
    if (!email || email === this.localPlayerId) {
      return;
    }
    const current = this.player;
    this.players.delete(this.localPlayerId);
    this.localPlayerId = email;
    if (current) {
      this.players.set(this.localPlayerId, current);
    }
  }

  initializeUi() {
    if (!this.canvas) {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.lightCanvas = document.createElement('canvas');
      this.lightCtx = this.lightCanvas.getContext('2d');
      this.sprites = new SpriteCache();
      this.registerEnemySprites();
    }

    this.floor = 0;
    this.returnFloor = 1;
    this.townTeleportCost = TOWN_TELEPORT_COST;
    this.keys = {};
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, leftDown: false, rightDown: false };
    this.framesSinceMoveInput = 0;
    this.stuckFrames = 0;
    this.camera = { x: 0, y: 0 };
    this.isGameOver = false;
    this.wantEnemyPaths = localStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    this.initDebugPanel();
    this.lastTime = 0;

    this.enemies = [];
    this.corpses = [];
    this.projectiles = [];
    this.loot = [];
    this.floatingTexts = [];
    this.novaEffects = [];

    this.bindUI();
    inventory.onToggle = () => heroStatsPanel.syncWithInventory(this.player);
    inventory.initialize([], [], (i) => this.consumeInventoryItem(i));
  }

  initializeMultiplayer() {
    multiplayer.setHandlers({
      playerId: this.localPlayerId,
      onMessage: (msg) => this.handleMultiplayerMessage(msg)
    });
    multiplayer.initialize();
  }

  handleMultiplayerMessage(msg) {
    if (multiplayer.role && msg.type !== 'player_state') {
    }
    if (multiplayer.role) {
    }
    if (msg.type === 'guest_message' && msg.payload && typeof msg.payload === 'object') {
      msg = msg.payload;
    }
    if (msg.type === 'player_state' && msg.playerId && msg.playerId !== this.localPlayerId) {
      let remote = this.players.get(msg.playerId);
      if (!remote) {
        remote = new Player(msg.x || 0, msg.y || 0);
        this.players.set(msg.playerId, remote);
      }
      remote.x = msg.x;
      remote.y = msg.y;
      remote.moveAngle = msg.moveAngle || 0;
      remote.isMoving = Boolean(msg.isMoving);
      remote.walkTimer = msg.walkTimer || 0;
      remote.slashTimer = msg.slashTimer || 0;
      remote.slashAngle = msg.slashAngle || 0;
      if (typeof msg.hp === 'number') {
        remote.hp = msg.hp;
      }
      if (typeof msg.maxHp === 'number') {
        remote.maxHp = msg.maxHp;
      }
      return;
    }

    if (msg.type === 'join_request' && multiplayer.role === 'host') {
      const guestId = msg.playerId;
      if (guestId && !this.players.has(guestId)) {
        const hostPlayer = this.player;
        const spawnX = hostPlayer ? hostPlayer.x : 0;
        const spawnY = hostPlayer ? hostPlayer.y : 0;
        this.players.set(guestId, new Player(spawnX, spawnY));
        multiplayer.guestCount = Math.max(0, this.players.size - 1);
        multiplayer.updateUiState();
      }
      const playersList = [];
      for (const [id, p] of this.players.entries()) {
        playersList.push({ id, x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp });
      }
      const snapshot = {
        type: 'world_snapshot',
        state: this.serializeSaveState(),
        players: playersList
      };
      multiplayer.send(snapshot);
      return;
    }

    if (msg.type === 'world_snapshot' && multiplayer.role === 'guest') {
      if (msg.state) {
        this.applyLoadedState(msg.state);
      }
      this.players.clear();
      this.floorStates.clear();
      if (Array.isArray(msg.players)) {
        for (const entry of msg.players) {
          const p = new Player(entry.x || 0, entry.y || 0);
          p.hp = entry.hp || p.hp;
          p.maxHp = entry.maxHp || p.maxHp;
          this.players.set(entry.id, p);
        }
      }
      if (!this.players.has(this.localPlayerId)) {
        this.players.set(this.localPlayerId, new Player(0, 0));
      }
      this.startMainLoop();
    }
  }

  initializeGameState() {
    if (!this.loadGame()) {
      this.startNewRun();
    }
  }

  startMainLoop() {
    this.resize();
    if (this.isLoopRunning) {
      return;
    }
    this.isLoopRunning = true;
    window.addEventListener('resize', () => {
      this.resize();
    });
    requestAnimationFrame((ts) => {
      this.loop(ts);
    });
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    // Quarter-resolution light buffer for 16x faster rendering + free bilinear smoothing
    this.lightScale = 0.25;
    this.lightCanvas.width = Math.max(1, Math.floor(this.canvas.width * this.lightScale));
    this.lightCanvas.height = Math.max(1, Math.floor(this.canvas.height * this.lightScale));
    this.ctx.imageSmoothingEnabled = false;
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
      const img = new Image();
      img.src = `assets/enemies/${src}`;
      const spriteKey = key === 'idle' ? config.kind : `${config.kind}_${key}`;
      this.sprites.sprites[spriteKey] = img;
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

  bindUI() {
    if (this.isBound) {
      return;
    }
    this.isBound = true;
    this.bindHelpTabs();
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 's') {
        e.preventDefault();
        this.saveGame();
        return;
      }
      this.keys[k] = true;
      if (e.code === 'Space' || k === ' ') {
        e.preventDefault();
        this.performCleave();
      } else if (k === '1') {
        this.performCleave();
      } else if (k === '2') {
        this.castActiveSpell();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.cycleActiveSpell();
      } else if (k === 'i') {
        this.toggleInventory();
      } else if (k === 'q') {
        this.drinkPotion();
      } else if (k === 'c') {
        this.closeNearbyDoors();
      }
      if (e.key === 't' || e.key === 'T') {
        this.teleportToTown();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
      }
      this.keys[e.key.toLowerCase()] = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
      if (this.mouse.leftDown) {
        this.framesSinceMoveInput = 0;
        this.stuckFrames = 0;
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.isGameOver) {
        return;
      }
      const worldX = this.mouse.x + this.camera.x;
      const worldY = this.mouse.y + this.camera.y;
      if (e.button === 2) {
        this.mouse.rightDown = true;
        this.castActiveSpell();
        return;
      }
      if (e.button === 0) {
        const clickedEnemy = this.findEnemyNear(worldX, worldY, 36);
        const inRange = clickedEnemy &&
          Math.hypot(clickedEnemy.x - this.player.x, clickedEnemy.y - this.player.y) <= 68;
        if (inRange) {
          this.performCleave(worldX, worldY);
        } else {
          this.mouse.leftDown = true;
          this.framesSinceMoveInput = 0;
          this.stuckFrames = 0;
          if (!this.player) {
            return;
          }
          this.player.moveTarget = { x: worldX, y: worldY };
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouse.leftDown = false;
      } else if (e.button === 2) {
        this.mouse.rightDown = false;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    document.getElementById('townBtn').onclick = () => {
      this.teleportToTown();
    };
    const equipSlots = document.querySelectorAll('.equipment-slot[data-slot]');
    for (let i = 0; i < equipSlots.length; i++) {
      const slotEl = equipSlots[i];
      slotEl.addEventListener('click', () => {
        this.unequipSlot(slotEl.dataset.slot);
      });
    }

    const saveBtn = document.getElementById('saveBtn');
    if (USE_TEST_DUNGEON) {
      saveBtn.textContent = '💾 SAVE[TEST]';
    }
    controlPanel.initialize({
      onSave: () => this.saveGame(true),
      onNewRun: () => this.startNewRun()
    });
    const closeDoorsBtn = document.getElementById('closeDoorsBtn');
    if (closeDoorsBtn) {
      closeDoorsBtn.onclick = () => {
        this.closeNearbyDoors();
        closeDoorsBtn.blur();
      };
    }
    document.getElementById('respawnBtn').onclick = () => {
      this.startNewRun();
    };
    document.getElementById('spellBtn').onclick = () => {
      this.castActiveSpell();
      document.getElementById('spellBtn').blur();
    };
    document.getElementById('cycleSpellBtn').onclick = () => {
      this.cycleActiveSpell();
      document.getElementById('cycleSpellBtn').blur();
    };
    document.getElementById('potionBtn').onclick = () => {
      this.drinkPotion();
    };
  }

  holdsReachableDoor(r, c) {
    const tile = this.map.tiles[r] && this.map.tiles[r][c];
    const obj = tile ? tile.object : null;
    const hasDoor = Boolean(obj && obj.kind === 'door');
    if (!hasDoor) {
      return { holdsDoor: false, isBlockedByPlayer: false, inReach: false, door: null };
    }
    const pc = Math.floor(this.player.x / TILE_SIZE);
    const pr = Math.floor(this.player.y / TILE_SIZE);
    const isBlockedByPlayer = r === pr && c === pc;
    const rotated = Math.abs(Math.sin(obj.angle || 0)) > 0.5;
    const tx = obj.isOpen ? obj.x + (rotated ? TILE_SIZE / 2 - 4 : -TILE_SIZE / 2 + 4) : obj.x;
    const ty = obj.isOpen ? obj.y + (rotated ? -TILE_SIZE / 2 + 4 : TILE_SIZE / 2 - 4) : obj.y;
    const dx = tx - this.player.x;
    const dy = ty - this.player.y;
    const inReach = dx * dx + dy * dy <= (TILE_SIZE * 1.5) * (TILE_SIZE * 1.5);
    return {
      holdsDoor: true,
      isBlockedByPlayer: isBlockedByPlayer,
      inReach: inReach,
      door: obj
    };
  }

  closeNearbyDoors() {
    const pc = Math.floor(this.player.x / TILE_SIZE);
    const pr = Math.floor(this.player.y / TILE_SIZE);
    let toggled = false;
    let blockedByPlayer = false;
    for (let dr = -1; dr <= 1 && !toggled; dr++) {
      for (let dc = -1; dc <= 1 && !toggled; dc++) {
        const info = this.holdsReachableDoor(pr + dr, pc + dc);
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
          this.rebakeTorchesNear(info.door.x, info.door.y);
          toggled = true;
        }
      }
    }
    if (!toggled && blockedByPlayer) {
      this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 28, "Doorway's blocked—step aside!", '#fbbf24'));
    }
  }

  bindHelpTabs() {
    const helpControlsTabBtn = document.getElementById('helpControlsTabBtn');
    const helpFormulaTabBtn = document.getElementById('helpFormulaTabBtn');
    const helpTabControls = document.getElementById('helpTabControls');
    const helpTabFormula = document.getElementById('helpTabFormula');
    if (helpTabFormula) {
      while (helpTabFormula.firstChild) {
        helpTabFormula.removeChild(helpTabFormula.firstChild);
      }
      helpTabFormula.appendChild(functionToDomElement(computeDamage));
    }
    if (helpControlsTabBtn && helpFormulaTabBtn && helpTabControls && helpTabFormula) {
      helpControlsTabBtn.addEventListener('click', () => {
        helpControlsTabBtn.classList.add('active');
        helpFormulaTabBtn.classList.remove('active');
        helpTabControls.classList.remove('hidden');
        helpTabFormula.classList.add('hidden');
      });
      helpFormulaTabBtn.addEventListener('click', () => {
        helpFormulaTabBtn.classList.add('active');
        helpControlsTabBtn.classList.remove('active');
        helpTabFormula.classList.remove('hidden');
        helpTabControls.classList.add('hidden');
      });
    }
  }

  getSaveKey() {
    const testMode = new URLSearchParams(window.location.search).get('test');
    if (testMode === 'auto') {
      return null;
    }
    if (testMode === 'manual') {
      return 'drpg_save_manual_v1';
    }
    return 'drpg_save_v1';
  }

  saveGame() {
    const saveKey = this.getSaveKey();
    if (!saveKey) {
      return;
    }
    const now = Date.now();
    if (now - this.lastSaveTime < 1500) {
      this.heroQuoteToFloatingText(HERO_QUOTES.SAVE_SPAM);
      return;
    }
    this.lastSaveTime = now;
    const state = this.serializeSaveState();
    try {
      localStorage.setItem(saveKey, JSON.stringify(state));
      const msg = 'Game Saved!';
      this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 28, msg, USE_TEST_DUNGEON ? '#fbbf24' : '#38bdf8'));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  serializeSaveState() {
    const inventoryBody = document.getElementById('inventoryBody');
    return {
      floor: this.floor,
      inventoryOpen: Boolean(inventoryBody && !inventoryBody.classList.contains('hidden')),
      player: {
        x: this.player.x,
        y: this.player.y,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        mp: this.player.mp,
        maxMp: this.player.maxMp,
        level: this.player.level,
        xp: this.player.xp,
        xpToNext: this.player.xpToNext,
        gold: this.player.gold,
        kills: this.player.kills,
        potions: this.player.potions,
        knownSpells: this.player.knownSpells,
        activeSpell: this.player.activeSpell,
        inventory: this.player.inventory,
        equipped: this.player.equipped
      },
      map: {
        seed: this.map.seed,
        mapSeed: this.map.pseudoRandomGenerator.serialize(),
        tiles: this.map.tiles.map((row) => row.map((t) => (t ? { type: t.type, explored: t.explored } : null))),
        rooms: this.map.rooms,
        stairsPos: this.map.stairsPos,
        houses: this.map.houses || [],
        torches: this.map.torches.map((t) => ({ x: t.x, y: t.y })),
        objects: this.map.objects
      },
      lootSeed: this.lootRng.serialize(),
      enemies: this.enemies.map((e) => ({
        x: e.x, y: e.y, kind: e.kind, hp: e.hp, maxHp: e.maxHp,
        damage: e.damage, speed: e.speed, xpValue: e.xpValue
      })),
      corpses: this.corpses,
      loot: this.loot.map((l) => ({
        x: l.x, y: l.y, kind: l.kind, amount: l.amount,
        equipment: l.equipment || null
      }))
    };
  }

  loadGame() {
    const saveKey = this.getSaveKey();
    if (!saveKey) {
      return false;
    }
    try {
      return this.loadGameOrThrow(saveKey);
    } catch (e) {
      return false;
    }
  }

  loadGameOrThrow(saveKey) {
    const raw = localStorage.getItem(saveKey);
    if (!raw) {
      return false;
    }
    const state = JSON.parse(raw);
    this.applyLoadedState(state);
    return true;
  }

  applyLoadedState(state) {
    this.floor = state.floor ?? 1;
    this.isGameOver = false;
    this.wantEnemyPaths = localStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    this.initDebugPanel();
    document.getElementById('gameOverOverlay').classList.add('hidden');

    const initialMapSeed = state.map.mapSeed ? state.map.mapSeed.state : state.map.seed;
    this.map = new DungeonMap(MAP_COLS, MAP_ROWS, initialMapSeed);
    this.map.isTown = (this.floor === 0);
    if (state.map.mapSeed) {
      this.map.pseudoRandomGenerator = PseudoRandomGenerator.deserialize(state.map.mapSeed);
    }
    this.lootRng = PseudoRandomGenerator.deserialize(state.lootSeed);
    this.map.tiles = state.map.tiles.map((row) =>
      row.map((t) => (t ? new Tile(t.type, Boolean(t.explored)) : null))
    );
    this.map.rooms = state.map.rooms;
    this.map.stairsPos = state.map.stairsPos;
    this.map.houses = state.map.houses || [];
    if (state.map.torches) {
      this.map.torches = state.map.torches.map((t) => ({ x: t.x, y: t.y }));
    }
    this.loadMapObjects(state.map.objects);

    this.players.clear();
    this.floorStates.clear();
    this.players.set(this.localPlayerId, new Player(state.player.x, state.player.y));
    Object.assign(this.player, state.player);

    this.enemies = (state.enemies || []).map((ed) => {
      const e = createEnemy(ed.x, ed.y, ed.kind, this.floor);
      e.hp = ed.hp;
      e.maxHp = ed.maxHp;
      return e;
    });
    this.corpses = state.corpses || [];
    this.loot = (state.loot || []).map((ld) => this.jsonToLootItem(ld));
    this.projectiles = [];
    this.floatingTexts = [];
    this.novaEffects = [];
    this.bakeTorchLights();
    this.toggleInventory(Boolean(state.inventoryOpen));
    this.initMinimap();
    this.updateHUD();
  }

  jsonToLootItem(data) {
    const item = new LootItem(data.x, data.y, data.kind, data.amount);
    if (data.equipment) {
      item.equipment = data.equipment;
    }
    return item;
  }

  loadMapObjects(serializedObjects) {
    this.map.objects = [];
    if (!serializedObjects) {
      return;
    }
    for (let i = 0; i < serializedObjects.length; i++) {
      const o = serializedObjects[i];
      const obj = new TileObject(o.kind, o.x, o.y, o.tileIndices, o.angle);
      if (obj.kind === 'door') {
        obj.isOpen = Boolean(o.isOpen);
        obj.solid = !obj.isOpen;
        obj.blocksLight = !obj.isOpen;
      }
      this.map.placeTileObject(obj);
    }
  }

  startNewRun() {
    this.floor = USE_TEST_DUNGEON ? 1 : 0;
    this.returnFloor = 1;
    this.townTeleportCost = TOWN_TELEPORT_COST;
    this.isGameOver = false;
    this.wantEnemyPaths = localStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    this.initDebugPanel();
    document.getElementById('gameOverOverlay').classList.add('hidden');
    this.players.clear();
    this.floorStates.clear();
    this.players.set(this.localPlayerId, new Player(0, 0));
    this.buildFloor();
    this.updateHUD();
  }

  teleportToTown() {
    if (this.isGameOver || this.floor === 0) {
      return;
    }
    if (this.player.gold < this.townTeleportCost) {
      this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 26, `Need ${this.townTeleportCost} Gold!`, '#ef4444'));
      return;
    }
    this.saveCurrentFloorState();
    this.player.gold -= this.townTeleportCost;
    this.returnFloor = this.floor;
    this.floor = 0;
    this.buildFloor();
    this.camera.x = this.player.x - this.canvas.width / 2;
    this.camera.y = this.player.y - this.canvas.height / 2;
    this.heroQuoteToFloatingText(HERO_QUOTES.WELCOME_TO_TOWN);
    const flash = document.getElementById('townFlash');
    if (flash) {
      flash.textContent = `Teleported! Costed: ${this.townTeleportCost}g`;
      flash.classList.add('visible');
      clearTimeout(this.townFlashTimer);
      this.townFlashTimer = setTimeout(() => {
        flash.classList.remove('visible');
      }, 2000);
    }
    this.updateHUD();
    this.saveGame();
  }

  saveCurrentFloorState() {
    if (!this.map) {
      return;
    }
    this.floorStates.set(this.floor, {
      map: this.map,
      enemies: this.enemies,
      corpses: this.corpses,
      loot: this.loot
    });
  }

  restoreFloorState(floor) {
    const saved = this.floorStates.get(floor);
    if (!saved) {
      return false;
    }
    this.map = saved.map;
    this.enemies = saved.enemies;
    this.corpses = saved.corpses || [];
    this.loot = saved.loot;
    this.initMinimap();
    const startRoom = this.map.rooms[0];
    this.player.x = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
    this.player.y = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    this.player.moveTarget = null;
    this.projectiles = [];
    this.floatingTexts = [];
    this.novaEffects = [];
    return true;
  }

  buildFloor() {
    if (this.floor > MAX_FLOOR) {
      this.floor = MAX_FLOOR;
    }
    if (this.restoreFloorState(this.floor)) {
      return;
    }
    this.map = new DungeonMap(MAP_COLS, MAP_ROWS);
    this.map.generate(this.floor === 0);
    this.initMinimap();
    const startRoom = this.map.rooms[0];
    this.player.x = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
    this.player.y = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    this.player.moveTarget = null;

    this.enemies = [];
    this.corpses = [];
    this.projectiles = [];
    this.loot = [];
    this.floatingTexts = [];
    this.novaEffects = [];

    if (this.floor === 1 && USE_TEST_DUNGEON) {
      buildTestDungeon(this.map, this.player, this.enemies, this.loot);
      this.bakeTorchLights();
      this.initMinimap();
      return;
    }

    const pool = Object.values(ENEMY_TYPES)
      .filter((c) => c.kind !== 'boss' && (c.minFloor || 1) <= this.floor)
      .map((c) => c.kind);
    for (let i = 1; i < this.map.rooms.length; i++) {
      const room = this.map.rooms[i];
      const count = 2 + Math.floor(Math.random() * 5);
      for (let j = 0; j < count; j++) {
        const ex = (room.x + 1 + Math.random() * (room.w - 2)) * TILE_SIZE;
        const ey = (room.y + 1 + Math.random() * (room.h - 2)) * TILE_SIZE;
        const kind = (i === this.map.rooms.length - 1 && j === 0)
          ? 'boss'
          : pool[Math.floor(Math.random() * pool.length)];
        this.enemies.push(createEnemy(ex, ey, kind, this.floor));
      }
    }
  }

  findEnemyNear(wx, wy, maxDist) {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (Math.hypot(e.x - wx, e.y - wy) <= maxDist) {
        return e;
      }
    }
    return null;
  }

  performCleave(targetX = null, targetY = null) {
    if (this.isGameOver || this.player.attackCooldown > 0) {
      return;
    }
    this.player.moveTarget = null;
    this.player.isMoving = false;
    const angle = (targetX !== null && targetY !== null)
      ? Math.atan2(targetY - this.player.y, targetX - this.player.x)
      : this.player.moveAngle;
    this.player.moveAngle = angle;
    this.player.facing = Math.cos(angle) >= 0 ? 1 : -1;
    this.player.slashAngle = angle;
    this.player.slashTimer = 0.18;
    this.player.attackCooldown = 0.35;

    const dmg = 22;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 68) {
        const enemyAngle = Math.atan2(dy, dx);
        const angleDiff = Math.atan2(Math.sin(enemyAngle - angle), Math.cos(enemyAngle - angle));
        if (distance <= 32 || Math.abs(angleDiff) <= Math.PI / 2) {
          const hit = computeDamage(this.player, dmg, e);
          this.damageEnemy(e, i, hit.damage);
        }
      }
    }
  }

  castActiveSpell() {
    if (!this.player.activeSpell) {
      return;
    }
    if (this.player.activeSpell === 'fireball') {
      this.castFireball();
    } else if (this.player.activeSpell === 'frostnova') {
      this.castFrostNova();
    }
  }

  cycleActiveSpell() {
    if (this.player.knownSpells.length < 2) {
      return;
    }
    const idx = this.player.knownSpells.indexOf(this.player.activeSpell);
    const nextIdx = (idx + 1) % this.player.knownSpells.length;
    this.player.activeSpell = this.player.knownSpells[nextIdx];
    const label = this.player.activeSpell === 'fireball' ? 'Fireball' : 'Frost Nova';
    this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 28, `Active: ${label}`, '#38bdf8'));
    this.updateHUD();
  }

  toggleInventory(forceState = null) {
    inventory.configure(
      this.player.inventory,
      this.player.knownSpells,
      (i) => this.consumeInventoryItem(i),
      (i) => this.dropInventoryItem(i),
      (i) => this.destroyInventoryItem(i)
    );
    inventory.toggle(forceState);
    this.renderEquippedSlots();
    heroStatsPanel.syncWithInventory(this.player);
  }

  renderInventory() {
    inventory.configure(
      this.player.inventory,
      this.player.knownSpells,
      (i) => this.consumeInventoryItem(i),
      (i) => this.dropInventoryItem(i),
      (i) => this.destroyInventoryItem(i)
    );
    inventory.render(this.player.knownSpells, (i) => this.consumeInventoryItem(i));
    this.renderEquippedSlots();
    heroStatsPanel.syncWithInventory(this.player);
  }

  renderEquippedSlots() {
    const labels = { weapon: 'Weapon', armor: 'Armor', ring: 'Ring', amulet: 'Amulet' };
    const slots = document.querySelectorAll('.equipment-slot[data-slot]');
    for (let i = 0; i < slots.length; i++) {
      const el = slots[i];
      const slot = el.dataset.slot;
      const item = this.player.equipped ? this.player.equipped[slot] : null;
      el.textContent = item ? item.name : labels[slot];
    }
  }

  unequipSlot(slot) {
    if (!this.player.equipped || !this.player.equipped[slot]) {
      return;
    }
    if (this.player.inventory.length >= MAX_INVENTORY_SIZE) {
      this.heroQuoteToFloatingText(HERO_QUOTES.INVENTORY_FULL);
      return;
    }
    const item = this.player.equipped[slot];
    this.player.equipped[slot] = null;
    this.player.inventory.push(item);
    this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 24, `Unequipped ${item.name}`, '#94a3b8'));
    this.renderInventory();
    this.updateHUD();
  }

  dropInventoryItem(index) {
    const item = this.player.inventory[index];
    if (!item) {
      return;
    }
    this.player.inventory.splice(index, 1);
    const angle = Math.random() * Math.PI * 2;
    const dropDist = 44;
    const dx = this.player.x + Math.cos(angle) * dropDist;
    const dy = this.player.y + Math.sin(angle) * dropDist;
    const kind = item.slot ? 'equipment' : item.kind;
    const lootDrop = new LootItem(dx, dy, kind, 1);
    if (item.slot) {
      lootDrop.equipment = item;
    }
    this.loot.push(lootDrop);
    this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 24, `Dropped ${item.name}`, '#94a3b8'));
    this.renderInventory();
    this.updateHUD();
  }

  destroyInventoryItem(index) {
    const item = this.player.inventory[index];
    if (!item) {
      return;
    }
    this.player.inventory.splice(index, 1);
    this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 24, `Destroyed ${item.name}`, '#ef4444'));
    this.renderInventory();
    this.updateHUD();
  }

  consumeInventoryItem(index) {
    const item = this.player.inventory[index];
    if (!item) {
      return;
    }
    if (item.slot && this.player.equipped) {
      const previous = this.player.equipped[item.slot] || null;
      this.player.equipped[item.slot] = item;
      this.player.inventory.splice(index, 1);
      if (previous) {
        this.player.inventory.push(previous);
      }
      this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 24, `Equipped ${item.name}`, '#a78bfa'));
      this.renderInventory();
      this.updateHUD();
      return;
    }
    if (this.player.knownSpells.includes(item.spell)) {
      this.heroQuoteToFloatingText(HERO_QUOTES.DUPLICATE_SPELLBOOK);
      return;
    }
    this.player.knownSpells.push(item.spell);
    if (!this.player.activeSpell) {
      this.player.activeSpell = item.spell;
    }
    this.player.inventory.splice(index, 1);
    const label = item.spell === 'fireball' ? 'Fireball' : 'Frost Nova';
    this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 28, `Learned ${label}!`, '#38bdf8'));
    this.updateHUD();
    this.renderInventory();
  }

  castFireball() {
    if (this.isGameOver || this.player.mp < 15) {
      return;
    }
    this.player.moveTarget = null;
    this.player.isMoving = false;
    this.player.mp -= 15;
    const tx = this.mouse.x + this.camera.x;
    const ty = this.mouse.y + this.camera.y;
    const angle = Math.atan2(ty - this.player.y, tx - this.player.x);
    const speed = 420;
    const dmg = 34 + (this.player.level - 1) * 8;
    this.projectiles.push(new Projectile(
      this.player.x,
      this.player.y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      dmg,
      '#f97316'
    ));
    this.updateHUD();
  }

  castFrostNova() {
    if (this.isGameOver || this.player.mp < 25) {
      return;
    }
    this.player.moveTarget = null;
    this.player.isMoving = false;
    this.player.mp -= 25;
    this.novaEffects.push({
      x: this.player.x,
      y: this.player.y,
      radius: 10,
      maxRadius: 120,
      life: 0.35
    });
    const dmg = 26;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 120) {
        e.chillTimer = 2.5;
        const hit = computeDamage(this.player, dmg, e);
        this.damageEnemy(e, i, hit.damage);
      }
    }
    this.updateHUD();
  }

  drinkPotion() {
    if (
      this.isGameOver ||
      this.player.potions <= 0 ||
      this.player.hp >= this.player.maxHp
    ) {
      return;
    }
    this.player.potions--;
    const heal = 45;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
    this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 20, `+${heal} HP`, '#4ade80'));
    this.updateHUD();
  }

  damageEnemy(enemy, index, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.floatingTexts.push(new FloatingText(enemy.x, enemy.y - 18, `-${amount}`, '#fbbf24'));

    if (enemy.hp <= 0) {
      this.corpses.push({
        x: enemy.x,
        y: enemy.y,
        kind: enemy.kind,
        facingAngle: enemy.facingAngle + Math.PI * 0.5 + Math.random() * Math.PI
      });
      this.enemies.splice(index, 1);
      this.player.kills++;
      if (this.player.gainXp(enemy.xpValue)) {
        this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 32, 'LEVEL UP!', '#c084fc'));
      }
      const drops = rollEnemyLoot(enemy, this.lootRng, this.floor);
      for (let i = 0; i < drops.length; i++) {
        this.loot.push(drops[i]);
      }
      this.updateHUD();
    }
  }

  loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000 || 0.016);
    this.lastTime = timestamp;

    this.profiler.recordStart();
    if (!this.isGameOver) {
      this.update(dt);
    }
    this.profiler.recordAfterUpdate();
    this.render();
    this.syncLocalPlayerState(timestamp);
    this.profiler.recordEnd(timestamp, this.fpsLabel);

    requestAnimationFrame((ts) => {
      this.loop(ts);
    });
  }

  initDebugPanel() {
    if (!USE_TEST_DUNGEON) {
      return;
    }
    const panel = document.createElement('div');
    panel.style.position = 'fixed';
    panel.style.right = '16px';
    panel.style.bottom = '16px';
    panel.style.zIndex = '50';
    panel.style.background = 'rgba(15, 23, 42, 0.9)';
    panel.style.border = '1px solid #334155';
    panel.style.borderRadius = '8px';
    panel.style.padding = '8px 12px';
    panel.style.color = '#e2e8f0';
    panel.style.font = '12px system-ui, sans-serif';

    this.fpsLabel = document.createElement('div');
    this.fpsLabel.textContent = 'FPS: --';
    this.fpsLabel.style.marginBottom = '6px';
    this.fpsLabel.style.color = '#38bdf8';
    this.fpsLabel.style.fontFamily = 'monospace';
    panel.appendChild(this.fpsLabel);

    const label = document.createElement('label');
    label.style.display = 'flex';
    label.style.alignItems = 'center';
    label.style.gap = '6px';
    label.style.cursor = 'pointer';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = this.wantEnemyPaths;
    checkbox.addEventListener('change', () => {
      this.wantEnemyPaths = checkbox.checked;
      this.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
      localStorage.setItem('drpg_show_enemy_paths', String(this.wantEnemyPaths));
    });

    const text = document.createElement('span');
    text.textContent = 'Show enemy paths';

    label.appendChild(checkbox);
    label.appendChild(text);
    panel.appendChild(label);
    document.body.appendChild(panel);
  }

  updateOneEnemy(e, dt) {
    const p = this.player;
    if (e.hitFlash > 0) {
      e.hitFlash -= dt;
    }
    if (e.chillTimer > 0) {
      e.chillTimer -= dt;
    }
    if (e.attackCooldown > 0) {
      e.attackCooldown -= dt;
    }
    if (e.attackAnimTimer > 0) {
      e.attackAnimTimer -= dt;
    }

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const distance = Math.hypot(dx, dy);
    const speedMult = e.chillTimer > 0 ? 0.45 : 1;
    e.aggro = distance < 320;
    if (e.aggro) {
      e.facingAngle = Math.atan2(dy, dx);
    }

    e.isMoving = false;
    e.pathTimer -= dt;
    if (e.aggro && e.pathTimer <= 0) {
      e.pathTimer = 0.45;
      e.path = this.map.findPath(e.x, e.y, p.x, p.y, 8);
      e.pathExpiryTimer = 4.0;
    }

    let moveDx = dx;
    let moveDy = dy;
    let moveDist = distance;
    if (e.path.length > 0) {
      e.pathExpiryTimer = (e.pathExpiryTimer || 0) - dt;
      if (e.pathExpiryTimer <= 0) {
        e.path = [];
      }
    }
    if (e.path.length > 0) {
      const wp = e.path[0];
      const wdx = wp.x - e.x;
      const wdy = wp.y - e.y;
      const wdist = Math.hypot(wdx, wdy);
      if (wdist < 10) {
        e.path.shift();
        if (e.path.length > 0) {
          moveDx = e.path[0].x - e.x;
          moveDy = e.path[0].y - e.y;
          moveDist = Math.hypot(moveDx, moveDy);
        }
      } else {
        moveDx = wdx;
        moveDy = wdy;
        moveDist = wdist;
      }
    }

    if (e.attackType === 'ranged') {
      if ((distance < 320 || e.path.length > 0) && distance > e.attackRange && moveDist > 0) {
        e.isMoving = true;
        e.walkTimer += dt * 10 * speedMult;
        e.moveWithCollision((moveDx / moveDist) * e.speed * speedMult * dt, (moveDy / moveDist) * e.speed * speedMult * dt, this.map);
        e.facing = moveDx >= 0 ? 1 : -1;
        if (!e.aggro) {
          e.facingAngle = Math.atan2(moveDy, moveDx);
        }
      } else if (distance <= e.attackRange && distance > 0 && e.attackCooldown <= 0) {
        e.facing = dx >= 0 ? 1 : -1;
        e.attackCooldown = 1.4;
        e.attackAnimTimer = 0.22;
        const proj = new Projectile(
          e.x,
          e.y,
          (dx / distance) * e.projectileSpeed,
          (dy / distance) * e.projectileSpeed,
          e.damage,
          e.projectileColor
        );
        proj.fromEnemy = true;
        this.projectiles.push(proj);
      }
    } else if ((distance < 320 || e.path.length > 0) && distance > e.radius + p.radius + 4 && moveDist > 0) {
      e.isMoving = true;
      e.walkTimer += dt * 10 * speedMult;
      e.moveWithCollision((moveDx / moveDist) * e.speed * speedMult * dt, (moveDy / moveDist) * e.speed * speedMult * dt, this.map);
      e.facing = moveDx >= 0 ? 1 : -1;
      if (!e.aggro) {
        e.facingAngle = Math.atan2(moveDy, moveDx);
      }
    } else if (distance <= e.radius + p.radius + 10 && e.attackCooldown <= 0) {
      const hit = computeDamage(e, e.damage, p, { canCrit: false });
      p.hp -= hit.damage;
      p.hitFlash = 0.16;
      e.attackCooldown = 1.0;
      e.attackAnimTimer = 0.22;
      this.floatingTexts.push(new FloatingText(p.x, p.y - 20, `-${hit.damage}`, '#ef4444'));
      if (p.hp <= 0) {
        p.hp = 0;
        this.isGameOver = true;
        document.getElementById('gameOverStats').textContent = `Reached Floor ${this.floor} • Level ${p.level} • Kills: ${p.kills}`;
        document.getElementById('gameOverOverlay').classList.remove('hidden');
      }
    }
  }

  updateEnemies(dt) {
    for (let i = 0; i < this.enemies.length; i++) {
      this.updateOneEnemy(this.enemies[i], dt);
    }
  }

  update(dt) {
    this.engine.update(dt);
  }

  updateSimulation(dt) {
    const p = this.player;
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

    let mx = 0;
    let my = 0;
    if (this.keys.w || this.keys.arrowup) {
      my -= 1;
    }
    if (this.keys.s || this.keys.arrowdown) {
      my += 1;
    }
    if (this.keys.a || this.keys.arrowleft) {
      mx -= 1;
    }
    if (this.keys.d || this.keys.arrowright) {
      mx += 1;
    }

    this.framesSinceMoveInput++;
    if (this.mouse.leftDown) {
      p.moveTarget = {
        x: this.mouse.x + this.camera.x,
        y: this.mouse.y + this.camera.y
      };
    }

    p.isMoving = false;
    if (this.keys[' '] || this.mouse.rightDown || p.slashTimer > 0) {
      p.moveTarget = null;
    } else if (mx !== 0 || my !== 0) {
      p.moveTarget = null;
      p.isMoving = true;
      p.moveAngle = Math.atan2(my, mx);
      const len = Math.hypot(mx, my);
      p.moveWithCollision((mx / len) * p.speed * dt, (my / len) * p.speed * dt, this.map);
      if (mx !== 0) {
        p.facing = mx > 0 ? 1 : -1;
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
        p.moveWithCollision((dx / distance) * p.speed * dt, (dy / distance) * p.speed * dt, this.map);
        p.facing = dx >= 0 ? 1 : -1;

        const moved = Math.hypot(p.x - prevX, p.y - prevY);
        if (moved <= STUCK_EPSILON && !this.mouse.leftDown && this.framesSinceMoveInput > STUCK_FRAMES_THRESHOLD) {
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

    // Check stairs to next floor (or back to dungeon from Town)
    if (Math.hypot(p.x - this.map.stairsPos.x, p.y - this.map.stairsPos.y) < 24) {
      this.saveCurrentFloorState();
      if (this.floor === 0) {
        this.floor = this.returnFloor || 1;
      } else if (this.floor < MAX_FLOOR) {
        this.floor++;
      }
      this.buildFloor();
      this.floatingTexts.push(new FloatingText(p.x, p.y - 26, `Floor ${this.floor}`, '#38bdf8'));
      this.updateHUD();
      return;
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;
      if (proj.life <= 0 || this.map.isSolidAtPixel(proj.x, proj.y)) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (proj.fromEnemy) {
        if (Math.hypot(p.x - proj.x, p.y - proj.y) <= p.radius + proj.radius) {
          const hit = computeDamage({ attack: 0 }, proj.damage, p, { canCrit: false });
          p.hp -= hit.damage;
          p.hitFlash = 0.16;
          this.floatingTexts.push(new FloatingText(p.x, p.y - 20, `-${hit.damage}`, '#ef4444'));
          if (p.hp <= 0) {
            p.hp = 0;
            this.isGameOver = true;
            document.getElementById('gameOverStats').textContent = `Reached Floor ${this.floor} • Level ${p.level} • Kills: ${p.kills}`;
            document.getElementById('gameOverOverlay').classList.remove('hidden');
          }
          this.projectiles.splice(i, 1);
        }
        continue;
      }
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (Math.hypot(e.x - proj.x, e.y - proj.y) <= e.radius + proj.radius) {
          const hit = computeDamage(this.player, proj.damage, e);
          this.damageEnemy(e, j, hit.damage);
          this.projectiles.splice(i, 1);
          break;
        }
      }
    }

    this.updateEnemies(dt);

    // Pick up loot
    let lootPickedUp = false;
    for (let i = this.loot.length - 1; i >= 0; i--) {
      const item = this.loot[i];
      item.bobTimer += dt * 4;
      if (Math.hypot(item.x - p.x, item.y - p.y) < 28) {
        const goesToBag = item.kind === 'equipment' || item.kind.startsWith('spellbook_');
        if (goesToBag && p.inventory.length >= MAX_INVENTORY_SIZE) {
          this.heroQuoteToFloatingText(HERO_QUOTES.INVENTORY_FULL);
          continue;
        }
        const feedback = collectLootItem(p, item);
        this.floatingTexts.push(new FloatingText(p.x, p.y - 20, feedback.text, feedback.color));
        this.maybeExclaim(item);
        this.loot.splice(i, 1);
        lootPickedUp = true;
      }
    }
    if (lootPickedUp) {
      this.renderInventory();
    }

    // Floating texts & nova effects
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].y -= 28 * dt;
      this.floatingTexts[i].life -= dt;
      if (this.floatingTexts[i].life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    for (let i = this.novaEffects.length - 1; i >= 0; i--) {
      const n = this.novaEffects[i];
      n.life -= dt;
      n.radius = n.maxRadius * (1 - n.life / 0.35);
      if (n.life <= 0) {
        this.novaEffects.splice(i, 1);
      }
    }

    this.camera.x = p.x - this.canvas.width / 2;
    this.camera.y = p.y - this.canvas.height / 2;
    this.updateHUD();
  }

  getItemIconImage(iconName) {
    if (!this.iconImages[iconName]) {
      const img = new Image();
      try {
        img.src = require(iconName).default;
      } catch (e) {
        img.src = `assets/items/${iconName}`;
      }
      this.iconImages[iconName] = img;
    }
    return this.iconImages[iconName];
  }

  /** @param {import('./data/hero_quotes.js').HeroQuote} quote */
  heroQuoteToFloatingText(quote) {
    if (quote.requireMoveToRepeat) {
      const lastPosition = this.lastQuotePositions.get(quote);
      if (lastPosition && Math.hypot(this.player.x - lastPosition.x, this.player.y - lastPosition.y) < 1) {
        return;
      }
      this.lastQuotePositions.set(quote, { x: this.player.x, y: this.player.y });
    }
    if (quote.cooldownMs > 0) {
      const now = Date.now();
      const last = this.lastQuoteTimes.get(quote) || 0;
      if (now - last < quote.cooldownMs) {
        return;
      }
      this.lastQuoteTimes.set(quote, now);
    }
    const msg = quote.texts
      ? quote.texts[Math.floor(Math.random() * quote.texts.length)]
      : quote.text;
    const offsetX = quote.offsetX !== undefined ? quote.offsetX : 0;
    const offsetY = quote.offsetY !== undefined ? quote.offsetY : -28;
    this.floatingTexts.push(new FloatingText(
      this.player.x + offsetX,
      this.player.y + offsetY,
      msg,
      quote.color
    ));
  }

  maybeExclaim(item) {
    const equipment = item.equipment || item.equipmentItem;
    if (item.kind === 'equipment' && equipment && equipment.rarity && equipment.rarity !== 'common') {
      this.heroQuoteToFloatingText(HERO_QUOTES.RARE_LOOT_FOUND);
    }
  }

  updateHUD() {
    const p = this.player;
    statsPanel.update({
      floor: this.floor,
      level: p.level,
      gold: p.gold,
      kills: p.kills
    });
    document.getElementById('townLabel').textContent = `🏘️ Town (${this.townTeleportCost}g)`;
    document.getElementById('potionCount').textContent = `🧪 Potions: ${p.potions}`;
    document.getElementById('inventoryCount').textContent = `Inventory (${p.inventory.length})`;

    const spellBtn = document.getElementById('spellBtn');
    const cycleBtn = document.getElementById('cycleSpellBtn');
    if (p.knownSpells.length >= 1) {
      spellBtn.classList.remove('hidden');
      document.getElementById('spellName').textContent = p.activeSpell === 'frostnova' ? 'Frost Nova' : 'Fireball';
    } else {
      spellBtn.classList.add('hidden');
    }
    if (p.knownSpells.length >= 2) {
      cycleBtn.classList.remove('hidden');
    } else {
      cycleBtn.classList.add('hidden');
    }

    document.getElementById('hpFill').style.height = `${(p.hp / p.maxHp) * 100}%`;
    document.getElementById('hpText').textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
    document.getElementById('mpFill').style.height = `${(p.mp / p.maxMp) * 100}%`;
    document.getElementById('mpText').textContent = `${Math.floor(p.mp)}/${p.maxMp}`;
    const manaOrb = document.querySelector('.mana-orb');
    if (manaOrb) {
      manaOrb.classList.toggle('depleted', p.mp < 15);
    }

    document.getElementById('xpFill').style.width = `${(p.xp / p.xpToNext) * 100}%`;
    document.getElementById('xpText').textContent = `XP ${p.xp} / ${p.xpToNext}`;
  }

  drawSprite(spriteName, x, y, size, angleOrFacing, flash, isRotated = false, filter = null) {
    const img = this.sprites.get(spriteName);
    if (!img) {
      return;
    }
    const ctx = this.ctx;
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

  /**
   * Casts a single ray using DDA grid traversal on `this.map.tiles`.
   * Returns hit coordinates, distance traveled, and surface normal for bouncing.
   */
  /**
   * Slab-method ray-vs-AABB (Axis-Aligned Bounding Box) intersection test.
   *
   * @param {number} ox - Ray origin X in world pixels.
   * @param {number} oy - Ray origin Y in world pixels.
   * @param {number} dx - Normalized ray direction X.
   * @param {number} dy - Normalized ray direction Y.
   * @param {number} minX - Left edge of the AABB in world pixels.
   * @param {number} minY - Top edge of the AABB in world pixels.
   * @param {number} maxX - Right edge of the AABB in world pixels.
   * @param {number} maxY - Bottom edge of the AABB in world pixels.
   * @returns {number|null} Distance along the ray to the hit, or null if missed.
   */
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

  castLightRay(startX, startY, dx, dy, maxDist, includeAllSolid = false) {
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
      const tile = this.map.tiles[mapRow] && this.map.tiles[mapRow][mapCol];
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
      } else if (this.map.blocksLight(mapRow, mapCol)) {
        return {
          x: startX + dx * distance,
          y: startY + dy * distance,
          distance: distance,
          nx: side === 0 ? -stepX : 0,
          ny: side === 1 ? -stepY : 0,
          hit: true
        };
      }
      if (includeAllSolid && this.map.tiles[mapRow] && this.map.tiles[mapRow][mapCol]) {
        const obj = this.map.tiles[mapRow][mapCol].object;
        if (obj && obj.solid) {
          const tHit = this.intersectRayAxisAlignedBoundingBox(
            startX, startY, dx, dy,
            obj.x - obj.w / 2, obj.y - obj.h / 2,
            obj.x + obj.w / 2, obj.y + obj.h / 2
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
   * Appends ray angles (+/- 0.0005 rad) aimed at exposed corners of nearby solid wall tiles
   * so the visibility polygon hugs doorway and wall corners cleanly.
   *
   * @param {number} px
   * @param {number} py
   * @param {number} maxDist
   * @param {number[]} angles
   */
  collectCornerRayAngles(px, py, maxDist, angles, includeAllSolid = false) {
    const minCol = Math.max(0, Math.floor((px - maxDist) / TILE_SIZE));
    const maxCol = Math.min(this.map.cols - 1, Math.floor((px + maxDist) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor((py - maxDist) / TILE_SIZE));
    const maxRow = Math.min(this.map.rows - 1, Math.floor((py + maxDist) / TILE_SIZE));
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const isBlocker = includeAllSolid
          ? this.map.isSolidTile(r, c)
          : this.map.blocksLight(r, c);
        if (!isBlocker || !this.map.hasNeighborFloor(r, c)) {
          continue;
        }
        const tile = this.map.tiles[r] && this.map.tiles[r][c];
        const obj = includeAllSolid && tile && tile.object ? tile.object : null;
        const corners = obj
          ? [
            [obj.x - obj.w / 2, obj.y - obj.h / 2],
            [obj.x + obj.w / 2, obj.y - obj.h / 2],
            [obj.x - obj.w / 2, obj.y + obj.h / 2],
            [obj.x + obj.w / 2, obj.y + obj.h / 2]
          ]
          : [
            [c * TILE_SIZE, r * TILE_SIZE],
            [(c + 1) * TILE_SIZE, r * TILE_SIZE],
            [c * TILE_SIZE, (r + 1) * TILE_SIZE],
            [(c + 1) * TILE_SIZE, (r + 1) * TILE_SIZE]
          ];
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
   */
  computeVisibilityPolygon(x, y, maxDist, numRays = 150, includeAllSolid = false) {
    const angles = [];
    for (let i = 0; i < numRays; i++) {
      angles.push((i / numRays) * Math.PI * 2 - Math.PI);
    }
    this.collectCornerRayAngles(x, y, maxDist, angles, includeAllSolid);
    const poly = [];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      poly.push(this.castLightRay(x, y, Math.cos(a), Math.sin(a), maxDist, includeAllSolid));
    }
    return poly;
  }

  rebakeTorchesNear(x, y, kTiles = 4) {
    const maxDist = kTiles * TILE_SIZE;
    const maxDist2 = maxDist * maxDist;
    for (let i = 0; i < this.map.torches.length; i++) {
      const t = this.map.torches[i];
      const dx = t.x - x;
      const dy = t.y - y;
      if (dx * dx + dy * dy <= maxDist2) {
        t.poly = this.computeVisibilityPolygon(t.x, t.y + 6, 140, 64);
      }
    }
  }

  /**
   * Precomputes static raycasted visibility polygons for all room torches once per floor.
   */
  bakeTorchLights() {
    this.map.onDoorToggle = (door) => this.rebakeTorchesNear(door.x, door.y);
    for (let i = 0; i < this.map.torches.length; i++) {
      const t = this.map.torches[i];
      t.poly = this.computeVisibilityPolygon(t.x, t.y + 6, 140, 64);
    }
  }

  /**
   * Clips ctx to a world-space visibility polygon radially extruded by WALL_EXTRUDE
   * around the viewport center so light boundaries align with 2.5D wall roofs.
   */
  clipExtrudedPolygon(ctx, poly, scale) {
    if (!poly || poly.length === 0) {
      return;
    }
    const centerX = this.camera.x + this.canvas.width / 2;
    const centerY = this.camera.y + this.canvas.height / 2;
    const extrudeScale = 1 + WALL_EXTRUDE;
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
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

  carvePlayerLight(lctx, scale, w, h) {
    const maxDist = 440;
    const px = this.player.x;
    const py = this.player.y;
    const screenPx = (px - this.camera.x) * scale;
    const screenPy = (py - this.camera.y) * scale;

    const passes = [
      { includeAllSolid: false, alpha: 0.65 },
      { includeAllSolid: true, alpha: 0.35 }
    ];
    for (let p = 0; p < passes.length; p++) {
      const pass = passes[p];
      const hits = this.computeVisibilityPolygon(px, py, maxDist, 150, pass.includeAllSolid);
      lctx.save();
      lctx.globalCompositeOperation = 'destination-out';
      lctx.filter = 'blur(1.5px)';
      this.clipExtrudedPolygon(lctx, hits, scale);

      const grad = lctx.createRadialGradient(screenPx, screenPy, 70 * scale, screenPx, screenPy, maxDist * scale);
      grad.addColorStop(0, `rgba(255, 255, 255, ${pass.alpha})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lctx.fillStyle = grad;
      lctx.fillRect(0, 0, w, h);
      lctx.restore();
    }
  }

  extrudePoint(x, y, factor = WALL_EXTRUDE * 0.5) {
    const centerX = this.camera.x + this.canvas.width / 2;
    const centerY = this.camera.y + this.canvas.height / 2;
    return {
      x: centerX + (x - centerX) * (1 + factor),
      y: centerY + (y - centerY) * (1 + factor)
    };
  }

  carveTorchLights(lctx, scale, w, h) {
    const torchRadius = 140 * scale;
    const warmTorches = [];
    for (let i = 0; i < this.map.torches.length; i++) {
      const t = this.map.torches[i];
      const ep = this.extrudePoint(t.x, t.y);
      const tx = (ep.x - this.camera.x) * scale;
      const ty = (ep.y - this.camera.y) * scale;
      if (tx < -torchRadius || tx > w + torchRadius || ty < -torchRadius || ty > h + torchRadius) {
        continue;
      }
      warmTorches.push(t);

      lctx.save();
      lctx.globalCompositeOperation = 'destination-out';
      lctx.filter = 'blur(1.5px)';
      this.clipExtrudedPolygon(lctx, t.poly, scale);
      const tGrad = lctx.createRadialGradient(tx, ty, 8 * scale, tx, ty, torchRadius);
      tGrad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
      tGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lctx.fillStyle = tGrad;
      lctx.fillRect(tx - torchRadius, ty - torchRadius, torchRadius * 2, torchRadius * 2);
      lctx.restore();
    }
    return warmTorches;
  }

  renderWarmTorchTints(warmTorches) {
    for (let i = 0; i < warmTorches.length; i++) {
      const t = warmTorches[i];
      const ep = this.extrudePoint(t.x, t.y);
      const tx = ep.x - this.camera.x;
      const ty = ep.y - this.camera.y;
      const r = 140;
      this.ctx.save();
      this.clipExtrudedPolygon(this.ctx, t.poly, 1);
      const wGrad = this.ctx.createRadialGradient(tx, ty, 6, tx, ty, r);
      wGrad.addColorStop(0, 'rgba(250, 204, 21, 0.22)');
      wGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.14)');
      wGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      this.ctx.fillStyle = wGrad;
      this.ctx.fillRect(tx - r, ty - r, r * 2, r * 2);
      this.ctx.restore();
    }
  }

  renderTorchlight() {
    const lctx = this.lightCtx;
    const scale = this.lightScale || 0.25;
    const w = this.lightCanvas.width;
    const h = this.lightCanvas.height;

    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, w, h);
    lctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
    lctx.fillRect(0, 0, w, h);

    this.carvePlayerLight(lctx, scale, w, h);
    const warmTorches = this.carveTorchLights(lctx, scale, w, h);

    this.ctx.save();
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.drawImage(this.lightCanvas, 0, 0, this.canvas.width, this.canvas.height);
    this.renderWarmTorchTints(warmTorches);
    this.ctx.restore();
  }

  initMinimap() {
    if (!this.minimapCanvas) {
      this.minimapCanvas = document.createElement('canvas');
      this.minimapCanvas.width = MAP_COLS;
      this.minimapCanvas.height = MAP_ROWS;
      this.minimapCtx = this.minimapCanvas.getContext('2d');
    }
    this.minimapCtx.clearRect(0, 0, MAP_COLS, MAP_ROWS);
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const tile = this.map.tiles[r][c];
        if (tile && tile.explored) {
          this.minimapCtx.fillStyle = tile.type === 0 ? '#334155' : '#111827';
          this.minimapCtx.fillRect(c, r, 1, 1);
        }
      }
    }
    this.lastMinimapTile = { c: -1, r: -1 };
    this.revealMinimap();
  }

  revealMinimap() {
    if (!this.player || !this.map) {
      return;
    }
    const pc = Math.floor(this.player.x / TILE_SIZE);
    const pr = Math.floor(this.player.y / TILE_SIZE);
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
          const tile = this.map.tiles[r][c];
          if (tile && !tile.explored) {
            tile.explored = true;
            this.minimapCtx.fillStyle = tile.type === 0 ? '#334155' : '#111827';
            this.minimapCtx.fillRect(c, r, 1, 1);
          }
        }
      }
    }
  }

  renderMinimap() {
    if (!this.player || !this.map) {
      return;
    }
    if (!this.minimapCanvas) {
      this.initMinimap();
    }
    this.revealMinimap();

    const ctx = this.ctx;
    const scale = 1.5;
    const w = MAP_COLS * scale;
    const h = MAP_ROWS * scale;
    const x = 16;
    const y = this.canvas.height - h - 16;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 9, 14, 0.82)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.minimapCanvas, x, y, w, h);

    // Stairs indicator (if explored)
    const sc = Math.floor(this.map.stairsPos.x / TILE_SIZE);
    const sr = Math.floor(this.map.stairsPos.y / TILE_SIZE);
    if (sc >= 0 && sc < MAP_COLS && sr >= 0 && sr < MAP_ROWS && this.map.tiles[sr][sc]?.explored) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x + sc * scale - 1, y + sr * scale - 1, 3, 3);
    }

    // Enemy indicators (if explored)
    ctx.fillStyle = '#ef4444';
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const ec = Math.floor(e.x / TILE_SIZE);
      const er = Math.floor(e.y / TILE_SIZE);
      if (ec >= 0 && ec < MAP_COLS && er >= 0 && er < MAP_ROWS && this.map.tiles[er][ec]?.explored) {
        ctx.fillRect(x + (e.x / TILE_SIZE) * scale - 1, y + (e.y / TILE_SIZE) * scale - 1, 2, 2);
      }
    }

    // Player indicator
    const px = x + (this.player.x / TILE_SIZE) * scale;
    const py = y + (this.player.y / TILE_SIZE) * scale;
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

  isFullHeightOccluder(row, col, excludeObj = null) {
    if (this.map.tiles[row] && this.map.tiles[row][col] && this.map.tiles[row][col].type === 1) {
      return true;
    }
    return this.map.objects.some(
      (other) => other !== excludeObj && other.kind === 'bookshelf' &&
        Math.floor(other.y / TILE_SIZE) === row && Math.floor(other.x / TILE_SIZE) === col
    );
  }

  renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor) {
    const rotated = Math.abs(Math.sin(obj.angle || 0)) > 0.5;
    const rawW = obj.kind === 'bookshelf' ? TILE_SIZE : obj.w;
    const rawH = obj.kind === 'bookshelf' ? TILE_SIZE : obj.h;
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
      const isBookshelf = obj.kind === 'bookshelf';

      if (!skipClosedDoorY && y2 < centerY && !(isBookshelf && this.isFullHeightOccluder(tr + 1, tc, obj))) {
        this.map.drawQuad(ctx, x1, y2, x2, y2, rx2, ry2, rx1, ry2, '#5c280a');
      }
      if (!skipClosedDoorY && y1 > centerY && !(isBookshelf && this.isFullHeightOccluder(tr - 1, tc, obj))) {
        this.map.drawQuad(ctx, x1, y1, x2, y1, rx2, ry1, rx1, ry1, '#5c280a');
      }
      if (!skipClosedDoorX && x1 > centerX && !(isBookshelf && this.isFullHeightOccluder(tr, tc - 1, obj))) {
        this.map.drawQuad(ctx, x1, y1, x1, y2, rx1, ry2, rx1, ry1, '#451a03');
      }
      if (!skipClosedDoorX && x2 < centerX && !(isBookshelf && this.isFullHeightOccluder(tr, tc + 1, obj))) {
        this.map.drawQuad(ctx, x2, y1, x2, y2, rx2, ry2, rx2, ry1, '#451a03');
      }
      const sprite = this.sprites.get('door_open');
      if (sprite) {
        const s = TILE_SIZE * (1 + factor);
        ctx.save();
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
    const isBookshelf = obj.kind === 'bookshelf';

    if (!skipClosedDoorY && y2 < centerY && !(isBookshelf && this.isFullHeightOccluder(tr + 1, tc, obj))) {
      this.map.drawQuad(ctx, x1, y2, x2, y2, rx2, ry2, rx1, ry2, '#5c280a');
      if (obj.kind === 'door') {
        const sideSprite = this.sprites.get('door_side');
        const h = Math.max(2, y2 - ry2);
        const w = rx2 - rx1;
        if (sideSprite && w > 0) {
          const skewX = (x1 - rx1) / h;
          ctx.save();
          ctx.translate(rx1, ry2);
          ctx.transform(1, 0, skewX, 1, 0, 0);
          ctx.drawImage(sideSprite, 0, 0, w, h);
          ctx.restore();
        }
      } else if (obj.kind === 'bookshelf') {
        const sideSprite = this.sprites.get('bookshelf_side');
        const h = Math.max(2, y2 - ry2);
        const w = rx2 - rx1;
        if (sideSprite && w > 0) {
          const skewX = (x1 - rx1) / h;
          ctx.save();
          ctx.translate(rx1, ry2);
          ctx.transform(1, 0, skewX, 1, 0, 0);
          ctx.drawImage(sideSprite, 0, 0, w, h);
          ctx.restore();
        }
      }
    }
    if (!skipClosedDoorY && y1 > centerY && !(isBookshelf && this.isFullHeightOccluder(tr - 1, tc, obj))) {
      this.map.drawQuad(ctx, x1, y1, x2, y1, rx2, ry1, rx1, ry1, '#5c280a');
      if (obj.kind === 'door') {
        const sideSprite = this.sprites.get('door_side');
        const h = Math.max(2, ry1 - y1);
        const w = x2 - x1;
        if (sideSprite && w > 0) {
          const skewX = (rx1 - x1) / h;
          ctx.save();
          ctx.translate(x1, y1);
          ctx.transform(1, 0, skewX, 1, 0, 0);
          ctx.drawImage(sideSprite, 0, 0, w, h);
          ctx.restore();
        }
      }
    }
    if (!skipClosedDoorX && x1 > centerX && !(isBookshelf && this.isFullHeightOccluder(tr, tc - 1, obj))) {
      this.map.drawQuad(ctx, x1, y1, x1, y2, rx1, ry2, rx1, ry1, '#451a03');
      if (obj.kind === 'door') {
        const sideSprite = this.sprites.get('door_side');
        const w = Math.max(2, rx1 - x1);
        const h = y2 - y1;
        if (sideSprite && h > 0) {
          const skewY = (ry1 - y1) / w;
          ctx.save();
          ctx.translate(x1, y1);
          ctx.transform(1, skewY, 0, 1, 0, 0);
          ctx.translate(w, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(sideSprite, 0, 0, h, w);
          ctx.restore();
        }
      }
    }
    if (!skipClosedDoorX && x2 < centerX && !(isBookshelf && this.isFullHeightOccluder(tr, tc + 1, obj))) {
      this.map.drawQuad(ctx, x2, y1, x2, y2, rx2, ry2, rx2, ry1, '#451a03');
      if (obj.kind === 'door') {
        const sideSprite = this.sprites.get('door_side');
        const w = Math.max(2, x2 - rx2);
        const h = ry2 - ry1;
        if (sideSprite && h > 0) {
          const skewY = (y1 - ry1) / w;
          ctx.save();
          ctx.translate(rx2, ry1);
          ctx.transform(1, skewY, 0, 1, 0, 0);
          ctx.translate(w, 0);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(sideSprite, 0, 0, h, w);
          ctx.restore();
        }
      }
    }
  }

  syncLocalPlayerState(ts) {
    if (!multiplayer.role || !this.player) {
      return;
    }
    if (this.lastSyncSentAt && (ts - this.lastSyncSentAt) < 66) {
      return;
    }
    this.lastSyncSentAt = ts;
    const p = this.player;
    multiplayer.send({
      type: 'player_state',
      playerId: this.localPlayerId,
      x: p.x,
      y: p.y,
      moveAngle: p.moveAngle,
      isMoving: p.isMoving,
      walkTimer: p.walkTimer,
      slashTimer: p.slashTimer,
      slashAngle: p.slashAngle,
      hp: p.hp,
      maxHp: p.maxHp
    });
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

  render() {
    this.renderer.render();
  }

  renderFrame() {
    const ctx = this.ctx;
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.save();
    ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));

    this.map.renderFloorViewport(ctx, this.camera.x, this.camera.y, this.canvas.width, this.canvas.height);

    // Loot
    for (let i = 0; i < this.loot.length; i++) {
      const item = this.loot[i];
      const bob = Math.sin(item.bobTimer) * 3;
      if (item.kind === 'equipment' && item.equipment && item.equipment.icon) {
        const img = this.getItemIconImage(item.equipment.icon);
        if (img.complete) {
          ctx.drawImage(img, item.x - 12, item.y + bob - 12, 24, 24);
        }
      } else {
        this.drawSprite(item.kind, item.x, item.y + bob, 24, 1, false);
      }
    }

    // Fallen enemy corpses
    for (let i = 0; i < this.corpses.length; i++) {
      const c = this.corpses[i];
      const cfg = ENEMY_TYPES[c.kind];
      const base = cfg?.spriteBase || c.kind;
      const size = (c.kind === 'boss') ? 48 : 34;
      const filter = cfg?.spriteFilter || null;
      this.drawSprite(`${base}_corpse`, c.x, c.y, size, c.facingAngle, false, true, filter);
    }

    // Enemies (pure top-down rotated toward player with walk animation)
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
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
      this.drawSprite(eSprite, e.x, e.y, size, eAngle + sway, e.hitFlash > 0, true, filter);
    }

    // Players (pure top-down rotated along moveAngle with attack & walk animation)
    for (const [id, p] of this.players.entries()) {
      this.drawHero(ctx, p, id !== this.localPlayerId, id);
    }

    // Frost nova rings
    for (let i = 0; i < this.novaEffects.length; i++) {
      const n = this.novaEffects[i];
      ctx.strokeStyle = `rgba(56, 189, 248, ${n.life / 0.35})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Projectiles
    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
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

    const centerX = this.camera.x + this.canvas.width / 2;
    const centerY = this.camera.y + this.canvas.height / 2;
    const doorByTile = new Map();
    for (let i = 0; i < this.map.objects.length; i++) {
      const obj = this.map.objects[i];
      if (obj.kind === 'door' &&
        obj.x >= this.camera.x - 48 && obj.x <= this.camera.x + this.canvas.width + 48 &&
        obj.y >= this.camera.y - 48 && obj.y <= this.camera.y + this.canvas.height + 48) {
        const dr = Math.floor(obj.y / TILE_SIZE);
        const dc = Math.floor(obj.x / TILE_SIZE);
        doorByTile.set(dr * this.map.cols + dc, obj);
      }
    }

    this.map.renderWallSidesViewport(ctx, this.camera.x, this.camera.y, this.canvas.width, this.canvas.height, (r, c) => {
      const obj = doorByTile.get(r * this.map.cols + c);
      if (!obj) {
        return;
      }
      const factor = WALL_EXTRUDE * obj.extrudeFactor;
      const ep = this.extrudePoint(obj.x, obj.y, factor);
      this.renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor);
      if (!obj.isOpen) {
        this.drawSprite('door_closed', ep.x, ep.y, TILE_SIZE * (1 + factor), obj.angle, false, true);
      }
    });

    // TileObjects (tables, chairs, bookshelves) drawn after wall sides so walls don't cut across them
    for (let i = 0; i < this.map.objects.length; i++) {
      const obj = this.map.objects[i];
      if (obj.kind !== 'door' &&
        obj.x >= this.camera.x - 48 && obj.x <= this.camera.x + this.canvas.width + 48 &&
        obj.y >= this.camera.y - 48 && obj.y <= this.camera.y + this.canvas.height + 48) {
        const factor = WALL_EXTRUDE * obj.extrudeFactor;
        const ep = this.extrudePoint(obj.x, obj.y, factor);
        this.renderTileObjectSides(ctx, obj, ep, centerX, centerY, factor);
        if (obj.kind !== 'bookshelf') {
          this.drawSprite(obj.kind, ep.x, ep.y, 40, obj.angle, false, true);
        }
      }
    }

    // Draw wall-mounted torches on top of wall sides (before roofs and lighting)
    const torchSprite = (Math.floor(this.lastTime / 180) % 2 === 0) ? 'torch1' : 'torch2';
    for (let i = 0; i < this.map.torches.length; i++) {
      const t = this.map.torches[i];
      if (t.x >= this.camera.x - 32 && t.x <= this.camera.x + this.canvas.width + 32 &&
        t.y >= this.camera.y - 32 && t.y <= this.camera.y + this.canvas.height + 32) {
        const ep = this.extrudePoint(t.x, t.y);
        this.drawSprite(torchSprite, ep.x, ep.y, 26, 1, false, false);
      }
    }

    ctx.restore();

    if (this.floor !== 0) {
      this.renderTorchlight();
    }

    ctx.save();
    ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));
    this.map.renderWallRoofsViewport(ctx, this.camera.x, this.camera.y, this.canvas.width, this.canvas.height);

    // Draw bookshelf tops in the roof phase as clean wooden roofs
    for (let i = 0; i < this.map.objects.length; i++) {
      const obj = this.map.objects[i];
      if (obj.kind === 'bookshelf' &&
        obj.x >= this.camera.x - 48 && obj.x <= this.camera.x + this.canvas.width + 48 &&
        obj.y >= this.camera.y - 48 && obj.y <= this.camera.y + this.canvas.height + 48) {
        const factor = WALL_EXTRUDE * obj.extrudeFactor;
        const ep = this.extrudePoint(obj.x, obj.y, factor);
        const rw = TILE_SIZE * (1 + factor);
        const rh = TILE_SIZE * (1 + factor);
        ctx.fillStyle = '#1a0d05';
        ctx.fillRect(ep.x - rw / 2, ep.y - rh / 2, rw, rh);
        ctx.strokeStyle = '#2e1708';
        ctx.lineWidth = 1;
        ctx.strokeRect(ep.x - rw / 2 + 0.5, ep.y - rh / 2 + 0.5, rw - 1, rh - 1);
      }
    }

    if (this.floor === 0) {
      this.map.renderHouseRoofs(ctx, Math.floor(this.player.x / TILE_SIZE), Math.floor(this.player.y / TILE_SIZE), (wx, wy) => this.extrudePoint(wx, wy, WALL_EXTRUDE));
    }

    // Draw enemy health bars and floating combat text on top of everything in the world
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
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

    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();

    this.renderMinimap();
  }
}

export const game = new DRPGGame();

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    game.initialize();
  });
} else {
  game.initialize();
}
