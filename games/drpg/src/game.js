import { SpriteCache } from './sprites.js';
import { DungeonMap, Tile, MAP_COLS, MAP_ROWS } from './map.js';
import { WALL_EXTRUDE } from './data/render_constants.js';
import { TILE_SIZE } from './room.js';
import { inventory, MAX_INVENTORY_SIZE } from './inventory.js';
import { controlPanel } from './control_panel.js';
import { statsPanel } from './stats_panel.js';
import { heroStatsPanel } from './hero_stats_panel.js';
import { USE_TEST_DUNGEON, buildTestDungeon } from './test_dungeon.js';
import { TileObject } from './tile_object.js';
import { Player, Enemy, createEnemy, Projectile, FloatingText } from './entities.js';
import { LootItem, rollEnemyLoot } from './loot_item.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { HERO_QUOTES } from './data/hero_quotes.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { computeDamage } from './combat.js';
import { functionToDomElement } from './javascript_dom_printer.js';
import { multiplayerClient } from './multiplayer.js';
import { GameState } from './game_state.js';
import { PlayerInput } from './player_input.js';
import { GameEngine, SWORD_REACH } from './game_engine.js';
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
    /** @type {Map<number, string>} */
    this.connectionToPlayer = new Map();
    /** @type {GameEngine} */
    this.engine = new GameEngine(this.state, this);
    /** @type {Renderer} */
    this.renderer = new Renderer(this.state);
    /** @type {HTMLCanvasElement|null} */
    this.lightCanvas = null;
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
    this.renderer.camera.x = 0;
    this.renderer.camera.y = 0;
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

  get floor() { return this.player && this.player.floor !== undefined ? this.player.floor : 0; }
  set floor(v) {
    if (this.player) {
      this.player.floor = v;
    }
  }
  get isGameOver() { return this.state.isGameOver; }
  set isGameOver(v) { this.state.isGameOver = v; }
  get map() {
    const fs = this.state.getFloorState(this.floor);
    return fs ? fs.map : null;
  }
  set map(v) { this.state.getOrCreateFloorState(this.floor).map = v; }
  set players(v) { this.state.players = v; }
  get enemies() {
    const fs = this.state.getFloorState(this.floor);
    return fs ? fs.enemies : [];
  }
  set enemies(v) { this.state.getOrCreateFloorState(this.floor).enemies = v; }
  get corpses() {
    const fs = this.state.getFloorState(this.floor);
    return fs ? fs.corpses : [];
  }
  set corpses(v) { this.state.getOrCreateFloorState(this.floor).corpses = v; }
  get loot() {
    const fs = this.state.getFloorState(this.floor);
    return fs ? fs.loot : [];
  }
  set loot(v) { this.state.getOrCreateFloorState(this.floor).loot = v; }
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
    try {
      const existing = sessionStorage.getItem('drpg_tab_player_id');
      if (existing) {
        return existing;
      }
      const created = `player_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem('drpg_tab_player_id', created);
      return created;
    } catch (e) {
      return `player_${Math.random().toString(36).slice(2, 10)}`;
    }
  }

  /**
   * @return {Player|null}
   */
  get canvas() { return this.renderer.canvas; }
  get ctx() { return this.renderer.context; }
  setCamera(x, y) {
    this.renderer.setCamera(x, y);
  }

  addFloatingTextAboveLocalPlayer(text, color, life = 1.0) {
    this.renderer.addFloatingTextAboveLocalPlayer(text, color, life);
  }

  addNovaEffect(x, y, radius, maxRadius, life) {
    this.renderer.addNovaEffect(x, y, radius, maxRadius, life);
  }
  get showEnemyPaths() { return this.renderer.showEnemyPaths; }
  set showEnemyPaths(value) { this.renderer.showEnemyPaths = value; }
  get sprites() { return this.renderer.sprites; }
  get minimapCanvas() { return this.renderer.minimapCanvas; }
  set minimapCanvas(value) { this.renderer.minimapCanvas = value; }
  get minimapCtx() { return this.renderer.minimapContext; }
  get floatingTexts() { return this.renderer.floatingTexts; }
  set floatingTexts(value) { this.renderer.floatingTexts = value; }
  get lastTime() { return this.renderer.lastTime; }
  set lastTime(value) { this.renderer.lastTime = value; }

  get localPlayerId() { return this.state.localPlayerId; }
  set localPlayerId(value) { this.state.localPlayerId = value; }
  get player() {
    return this.state.player;
  }

  async initializeAndStartMainLoop() {
    await this.initialize();
    if (!multiplayerClient.isJoiningOnline) {
      this.startMainLoop();
    }
  }

  async initialize() {
    await this.resolveLocalPlayerIdentity();
    this.initializeUi();
    this.initializeMultiplayer();
    if (!multiplayerClient.isJoiningOnline) {
      this.initializeGameState();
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
    this.state.players.delete(this.localPlayerId);
    this.localPlayerId = email;
    if (current) {
      this.state.players.set(this.localPlayerId, current);
    }
  }

  initializeUi() {
    if (!this.canvas) {
      this.renderer.initializeCanvas(document.getElementById('gameCanvas'));
      this.registerEnemySprites();
    }

    this.floor = 0;
    this.returnFloor = 1;
    this.townTeleportCost = TOWN_TELEPORT_COST;
    this.keys = {};
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, leftDown: false, rightDown: false };
    this.framesSinceMoveInput = 0;
    this.stuckFrames = 0;
    this.renderer.camera.x = 0;
    this.renderer.camera.y = 0;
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

    this.bindUI();
    inventory.onToggle = () => heroStatsPanel.syncWithInventory(this.player);
    inventory.initialize([], [], (i) => this.consumeInventoryItem(i));
  }

  initializeMultiplayer() {
    multiplayerClient.setHandlers({
      playerId: this.localPlayerId,
      onOpen: (role) => {
        if (role === 'guest') {
          multiplayerClient.send({ type: 'list_players' });
        }
      },
      onMessage: (msg) => this.handleMultiplayerMessage(msg)
    });
    multiplayerClient.initialize();
  }

  updateHostPlayersTable() {
    if (multiplayerClient.role !== 'host') {
      return;
    }
    const playerToConn = new Map();
    for (const [connId, playerId] of this.connectionToPlayer.entries()) {
      playerToConn.set(playerId, connId);
    }
    const connectedList = Array.from(this.state.players.entries()).map(([id, p]) => ({
      id,
      connectionId: id === this.localPlayerId ? 0 : (playerToConn.has(id) ? playerToConn.get(id) : null),
      floor: p.floor ?? 0,
      level: p.level,
      hp: p.hp,
      maxHp: p.maxHp,
      connected: true
    }));
    const disconnectedList = Array.from(this.state.disconnectedPlayers.entries()).map(([id, p]) => ({
      id,
      connectionId: null,
      floor: p.floor ?? 0,
      level: p.level,
      hp: p.hp,
      maxHp: p.maxHp,
      connected: false
    }));
    multiplayerClient.renderHostPlayersTable(connectedList.concat(disconnectedList));
  }

  handleGuestDisconnected(connectionId) {
    const playerId = this.connectionToPlayer.get(connectionId);
    this.connectionToPlayer.delete(connectionId);
    const leftPlayer = playerId ? this.state.players.get(playerId) : null;
    if (leftPlayer) {
      this.state.players.delete(playerId);
      this.state.disconnectedPlayers.set(playerId, leftPlayer);
      multiplayerClient.guestCount = Math.max(0, this.state.players.size - 1);
      multiplayerClient.updateUiState();
    }
    this.updateHostPlayersTable();
  }

  handlePlayerState(msg) {
    const remote = this.state.players.get(msg.playerId);
    if (!remote) {
      return;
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
  }

  handleListPlayers() {
    const mapEntry = ([id, p]) => ({
      id,
      floor: p.floor ?? 0,
      level: p.level,
      hp: p.hp,
      maxHp: p.maxHp,
      isHost: id === this.localPlayerId
    });
    const players = Array.from(this.state.players.entries()).map(mapEntry)
      .concat(Array.from(this.state.disconnectedPlayers.entries()).map(mapEntry));
    multiplayerClient.send({ type: 'player_list', players });
  }

  handlePlayerList(msg) {
    multiplayerClient.renderPlayerList(msg.players || [], this.localPlayerId, (chosenId) => {
      this.localPlayerId = chosenId;
      this.state.localPlayerId = chosenId;
      try {
        sessionStorage.setItem('drpg_tab_player_id', chosenId);
      } catch (e) {}
      multiplayerClient.hideModal();
      multiplayerClient.send({ type: 'join_request', playerId: chosenId });
    });
  }

  handleJoinRequest(msg) {
    const guestId = msg.playerId;
    if (guestId && typeof msg._connectionId === 'number') {
      this.connectionToPlayer.set(msg._connectionId, guestId);
    }
    if (guestId && this.state.disconnectedPlayers.has(guestId)) {
      const rejoining = this.state.disconnectedPlayers.get(guestId);
      this.state.disconnectedPlayers.delete(guestId);
      this.state.players.set(guestId, rejoining);
    }
    if (guestId && this.state.players.has(guestId)) {
      const existing = this.state.players.get(guestId);
      multiplayerClient.guestCount = Math.max(0, this.state.players.size - 1);
      multiplayerClient.updateUiState();
      this.updateHostPlayersTable();
      const floorState = this.state.serializeSaveState(existing, false);
      multiplayerClient.send({
        type: 'floor_snapshot',
        playerId: guestId,
        floor: existing.floor ?? 0,
        x: existing.x,
        y: existing.y,
        state: floorState
      });
      return;
    }
    if (guestId && !this.state.players.has(guestId)) {
      const hostPlayer = this.player;
      const spawnX = hostPlayer ? hostPlayer.x : 0;
      const spawnY = hostPlayer ? hostPlayer.y : 0;
      const guest = new Player(spawnX, spawnY);
      guest.floor = this.floor;
      this.state.players.set(guestId, guest);
      multiplayerClient.guestCount = Math.max(0, this.state.players.size - 1);
      multiplayerClient.updateUiState();
      this.updateHostPlayersTable();
    }
    this.broadcastWorldSnapshot();
  }

  handlePlayerInput(msg) {
    this.remoteInputs = this.remoteInputs || {};
    this.remoteInputs[msg.id] = new PlayerInput(msg.input);
  }

  handlePlayersState(msg) {
    for (const entry of msg.players) {
      let p = this.state.players.get(entry.id);
      if (!p) {
        p = new Player(entry.x || 0, entry.y || 0);
        this.state.players.set(entry.id, p);
      }
      p.x = entry.x;
      p.y = entry.y;
      p.facing = entry.facing;
      if (entry.moveAngle !== undefined) {
        p.moveAngle = entry.moveAngle;
      }
      if (entry.floor !== undefined) {
        p.floor = entry.floor;
      }
      p.isMoving = entry.isMoving;
      p.hp = entry.hp;
      p.maxHp = entry.maxHp;
    }
  }

  handleFloorChangeRequest(msg) {
    const guestPlayer = this.state.players.get(msg.playerId);
    if (!guestPlayer) {
      return;
    }
    if (msg.direction === 'up') {
      this.engine.ascendStairs(guestPlayer);
    } else {
      this.engine.descendStairs(guestPlayer);
    }
    const floorState = this.state.serializeSaveState(guestPlayer, false);
    multiplayerClient.send({
      type: 'floor_snapshot',
      playerId: msg.playerId,
      floor: guestPlayer.floor,
      x: guestPlayer.x,
      y: guestPlayer.y,
      state: floorState
    });
  }

  handleFloorSnapshot(msg) {
    if (msg.state) {
      this.applyLoadedState(msg.state);
    }
    if (this.player) {
      this.player.floor = msg.floor;
      this.player.x = msg.x;
      this.player.y = msg.y;
      this.player.moveTarget = null;
    }
    this.updateHeadsUpDisplay();
  }

  handleWorldSnapshot(msg) {
    if (msg.state) {
      this.applyLoadedState(msg.state);
    }
    this.state.players.clear();
    if (Array.isArray(msg.players)) {
      for (const entry of msg.players) {
        const p = new Player(entry.x || 0, entry.y || 0);
        p.hp = entry.hp || p.hp;
        p.maxHp = entry.maxHp || p.maxHp;
        this.state.players.set(entry.id, p);
      }
    }
    if (!this.state.players.has(this.localPlayerId)) {
      const localPlayer = new Player(0, 0);
      localPlayer.floor = this.floor;
      this.state.players.set(this.localPlayerId, localPlayer);
    }
    this.startMainLoop();
  }

  handleMultiplayerMessage(msg) {
    if (msg.type === 'guest_message' && msg.payload && typeof msg.payload === 'object') {
      const connectionId = msg.connectionId;
      msg = msg.payload;
      if (typeof connectionId === 'number') {
        msg._connectionId = connectionId;
      }
    }
    if (msg.type === 'player_state' && msg.playerId && msg.playerId !== this.localPlayerId) {
      this.handlePlayerState(msg);
      return;
    }
    if (msg.type === 'list_players' && multiplayerClient.role === 'host') {
      this.handleListPlayers();
      return;
    }
    if (msg.type === 'player_list' && multiplayerClient.role === 'guest') {
      this.handlePlayerList(msg);
      return;
    }
    if (msg.type === 'guest_disconnected' && multiplayerClient.role === 'host') {
      this.handleGuestDisconnected(msg.connectionId);
      return;
    }
    if (msg.type === 'join_request' && multiplayerClient.role === 'host') {
      this.handleJoinRequest(msg);
      return;
    }
    if (msg.type === 'player_input' && multiplayerClient.role === 'host' && msg.id && msg.input) {
      this.handlePlayerInput(msg);
      return;
    }
    if (msg.type === 'players_state' && multiplayerClient.role === 'guest' && Array.isArray(msg.players)) {
      this.handlePlayersState(msg);
      return;
    }
    if (msg.type === 'floor_change_request' && multiplayerClient.role === 'host') {
      this.handleFloorChangeRequest(msg);
      return;
    }
    if (msg.type === 'floor_snapshot' && multiplayerClient.role === 'guest' && msg.playerId === this.localPlayerId) {
      this.handleFloorSnapshot(msg);
      return;
    }
    if (msg.type === 'world_snapshot' && multiplayerClient.role === 'guest') {
      this.handleWorldSnapshot(msg);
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
    this.resizeTo(window.innerWidth, window.innerHeight);
  }

  resizeTo(width, height) {
    this.renderer.resizeTo(width, height);
  }

  registerEnemySprites() {
    this.renderer.registerEnemySprites();
  }

  bindUI() {
    if (this.isBound) {
      return;
    }
    this.isBound = true;
    this.playerEffectsElement = document.getElementById('playerEffects');
    this.effectElements = {
      'burning': document.getElementById('effectBurning'),
      'poison': document.getElementById('effectPoison')
    };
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
        this.engine.performCleave(this.player);
      } else if (k === '1') {
        this.engine.performCleave(this.player);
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
      const worldX = this.mouse.x + this.renderer.camera.x;
      const worldY = this.mouse.y + this.renderer.camera.y;
      if (e.button === 2) {
        this.mouse.rightDown = true;
        this.castActiveSpell();
        return;
      }
      if (e.button === 0) {
        const clickedEnemy = this.findEnemyNear(worldX, worldY, 36);
        const inRange = clickedEnemy &&
          Math.hypot(clickedEnemy.x - this.player.x, clickedEnemy.y - this.player.y) <= SWORD_REACH;
        if (inRange) {
          this.engine.performCleave(this.player, worldX, worldY);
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
      onSave: () => this.saveGame(),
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

  closeNearbyDoors() {
    this.engine.closeNearbyDoors(this.player);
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

  saveGame(silent = false) {
    const saveKey = this.getSaveKey();
    if (!saveKey) {
      return;
    }
    const now = Date.now();
    if (now - this.lastSaveTime < 1500) {
      if (!silent) {
        this.heroQuoteToFloatingText(HERO_QUOTES.SAVE_SPAM);
      }
      return;
    }
    this.lastSaveTime = now;
    const state = this.serializeSaveState();
    try {
      localStorage.setItem(saveKey, JSON.stringify(state));
      if (!silent) {
        const msg = 'Game Saved!';
        this.floatingTexts.push(new FloatingText(this.player.x, this.player.y - 28, msg, USE_TEST_DUNGEON ? '#fbbf24' : '#38bdf8'));
      }
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  broadcastWorldSnapshot() {
    if (multiplayerClient.role !== 'host') {
      return;
    }
    const playersList = [];
    for (const [id, p] of this.state.players.entries()) {
      playersList.push({ id, x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp });
    }
    multiplayerClient.send({
      type: 'world_snapshot',
      state: this.serializeSaveState(),
      players: playersList
    });
  }

  onRequestFloorChange(direction) {
    if (multiplayerClient.role !== 'guest') {
      return false;
    }
    multiplayerClient.send({
      type: 'floor_change_request',
      playerId: this.localPlayerId,
      direction
    });
    return true;
  }

  onRemotePlayerFloorChange(remotePlayer) {
    if (multiplayerClient.role !== 'host' || !remotePlayer) {
      return;
    }
    let targetPlayerId = null;
    for (const [id, p] of this.state.players.entries()) {
      if (p === remotePlayer) {
        targetPlayerId = id;
        break;
      }
    }
    if (!targetPlayerId) {
      return;
    }
    const floorState = this.state.serializeSaveState(remotePlayer, false);
    multiplayerClient.send({
      type: 'floor_snapshot',
      playerId: targetPlayerId,
      floor: remotePlayer.floor,
      x: remotePlayer.x,
      y: remotePlayer.y,
      state: floorState
    });
  }

  onFloorChanged() {
    this.broadcastWorldSnapshot();
  }

  serializeSaveState() {
    const inventoryBody = document.getElementById('inventoryBody');
    const inventoryOpen = Boolean(inventoryBody && !inventoryBody.classList.contains('hidden'));
    return this.state.serializeSaveState(this.player, inventoryOpen);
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

    this.state.loadSaveState(state, this.localPlayerId, (ld) => this.jsonToLootItem(ld));
    this.loadMapObjects(state.map.objects);
    this.floatingTexts = [];
    this.bakeTorchLights();
    this.toggleInventory(Boolean(state.inventoryOpen));
    this.initMinimap();
    this.updateHeadsUpDisplay();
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
    this.state.players.clear();
    this.floorStates.clear();
    const localPlayer = new Player(0, 0);
    localPlayer.floor = USE_TEST_DUNGEON ? 1 : 0;
    this.state.players.set(this.localPlayerId, localPlayer);
    this.buildFloor();
    this.updateHeadsUpDisplay();
  }

  teleportToTown() {
    const returnFloor = this.engine.teleportToTown(this.player, this.townTeleportCost);
    if (returnFloor === null) {
      return;
    }
    this.returnFloor = returnFloor;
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
  }

  saveCurrentFloorState() {
    this.state.saveCurrentFloorState();
  }

  restoreFloorState(floor) {
    if (!this.state.restoreFloorState(floor, this.player)) {
      return false;
    }
    this.initMinimap();
    this.floatingTexts = [];
    return true;
  }

  clearEffects() {
    this.floatingTexts = [];
  }

  buildFloor() {
    this.engine.buildFloor(this.player);
  }

  findEnemyNear(wx, wy, maxDist) {
    return this.engine.findEnemyNear(wx, wy, maxDist);
  }

  cycleActiveSpell() {
    this.engine.cycleActiveSpell(this.player);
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
    this.engine.unequipSlot(this.player, slot);
  }

  dropInventoryItem(index) {
    this.engine.dropInventoryItem(this.player, index);
  }

  destroyInventoryItem(index) {
    this.engine.destroyInventoryItem(this.player, index);
  }

  consumeInventoryItem(index) {
    this.engine.consumeInventoryItem(this.player, index);
  }

  drinkPotion() {
    this.engine.drinkPotion(this.player);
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

  onGameOver(player) {
    this.isGameOver = true;
    document.getElementById('gameOverStats').textContent = `Reached Floor ${this.floor} • Level ${player.level} • Kills: ${player.kills}`;
    document.getElementById('gameOverOverlay').classList.remove('hidden');
  }

  buildEngineInput() {
    let moveX = 0;
    let moveY = 0;
    if (this.keys.w || this.keys.arrowup) {
      moveY -= 1;
    }
    if (this.keys.s || this.keys.arrowdown) {
      moveY += 1;
    }
    if (this.keys.a || this.keys.arrowleft) {
      moveX -= 1;
    }
    if (this.keys.d || this.keys.arrowright) {
      moveX += 1;
    }
    this.framesSinceMoveInput++;
    const moveTarget = this.mouse.leftDown
      ? { x: this.mouse.x + this.renderer.camera.x, y: this.mouse.y + this.renderer.camera.y }
      : null;
    return new PlayerInput({
      moveX,
      moveY,
      attackMelee: Boolean(this.keys[' ']),
      castSpell: Boolean(this.mouse.rightDown),
      moveTarget,
      isPointerDown: Boolean(this.mouse.leftDown),
      framesSinceMoveInput: this.framesSinceMoveInput
    });
  }

  update(dt) {
    if (multiplayerClient.role !== 'guest') {
      const inputs = Object.assign({ [this.localPlayerId]: this.buildEngineInput() }, this.remoteInputs || {});
      this.engine.update(dt, inputs);
      if (multiplayerClient.role === 'host') {
        const playersList = [];
        for (const [id, p] of this.state.players.entries()) {
          playersList.push({ id, x: p.x, y: p.y, floor: p.floor ?? 0, facing: p.facing, moveAngle: p.moveAngle, isMoving: p.isMoving, hp: p.hp, maxHp: p.maxHp });
        }
        multiplayerClient.send({ type: 'players_state', players: playersList });
      }
    } else if (this.player) {
      multiplayerClient.send({ type: 'player_input', id: this.localPlayerId, input: this.buildEngineInput() });
      this.setCamera(this.player.x, this.player.y);
    }
    if (this.isGameOver) {
      this.onGameOver(this.player);
    }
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

  updatePlayerEffectsHud(p) {
    if (!this.playerEffectsElement) {
      return;
    }
    if (!p.effects || p.effects.length === 0) {
      this.playerEffectsElement.style.display = 'none';
      return;
    }
    this.playerEffectsElement.style.display = 'flex';
    for (const kind in this.effectElements) {
      if (this.effectElements[kind]) {
        this.effectElements[kind].style.display = 'none';
      }
    }
    for (let i = 0; i < p.effects.length; i++) {
      const effect = p.effects[i];
      const effectElement = this.effectElements[effect.kind];
      if (effectElement) {
        effectElement.style.display = 'inline';
        effectElement.style.color = effect.color;
        effectElement.textContent = `${effect.kind.toUpperCase()} ${Math.round(effect.remaining)}s`;
      }
    }
  }

  updateHeadsUpDisplay() {
    const p = this.player;
    statsPanel.update({
      floor: this.floor,
      level: p.level,
      gold: p.gold,
      kills: p.kills
    });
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
    this.updatePlayerEffectsHud(p);
    document.getElementById('mpFill').style.height = `${(p.mp / p.maxMp) * 100}%`;
    document.getElementById('mpText').textContent = `${Math.floor(p.mp)}/${p.maxMp}`;
    const manaOrb = document.querySelector('.mana-orb');
    if (manaOrb) {
      manaOrb.classList.toggle('depleted', p.mp < 15);
    }

    document.getElementById('xpFill').style.width = `${(p.xp / p.xpToNext) * 100}%`;
    document.getElementById('xpText').textContent = `XP ${p.xp} / ${p.xpToNext}`;
  }

  /**
   * Recomputes visibility polygons for torches within `kTiles` of `(x, y)`.
   */
  rebakeTorchesNear(x, y, kTiles = 4) {
    this.renderer.rebakeTorchesNear(x, y, kTiles);
  }

  /**
   * Precomputes static raycasted visibility polygons for all room torches once per floor.
   */
  bakeTorchLights() {
    this.renderer.bakeTorchLights();
  }

  /**
   * Initializes the minimap state and reveals the starting area around the player.
   */
  initMinimap() {
    this.renderer.initializeMinimap();
    this.engine.lastMinimapTile = { c: -1, r: -1 };
    this.engine.revealMinimap(this.state.player);
  }

  revealMinimapTile(c, r, tileType) {
    this.renderer.revealMinimapTile(c, r, tileType);
  }

  syncLocalPlayerState(ts) {
    if (!multiplayerClient.role || !this.player) {
      return;
    }
    if (this.lastSyncSentAt && (ts - this.lastSyncSentAt) < 66) {
      return;
    }
    this.lastSyncSentAt = ts;
    const p = this.player;
    multiplayerClient.send({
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

  renderMinimap() {
    this.renderer.renderMinimap();
  }

  render() {
    this.renderer.render();
  }
}

export const game = new DRPGGame();
// Exposed for debugging live games only.
window.game = game;

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    game.initializeAndStartMainLoop();
  });
} else {
  game.initializeAndStartMainLoop();
}
