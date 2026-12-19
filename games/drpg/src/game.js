import { TILE_SIZE } from './room.js';
import { inventory } from './inventory.js';
import { controlPanel } from './control_panel.js';
import { statsPanel } from './stats_panel.js';
import { heroStatsPanel } from './hero_stats_panel.js';
import { USE_TEST_DUNGEON } from './test_dungeon.js';
import { Player, FloatingText } from './entities.js';
import { LootItem } from './loot_item.js';
import { HERO_QUOTES, HeroQuote } from './data/hero_quotes.js';
import { computeDamage } from './combat.js';
import { functionToDomElement } from './javascript_dom_printer.js';
import { multiplayerClient } from './multiplayer.js';
import { GameState } from './game_state.js';
import { PlayerInput } from './player_input.js';
import { GameEngine, SWORD_REACH } from './game_engine.js';
import { Renderer } from './renderer.js';
import { User } from '../../authentication/authentication.js';

const TOWN_TELEPORT_COST = 100;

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

export class DRPGGame {
  constructor() {
    this.profiler = new Profiler();
    /** @type {!GameState} */
    this.state = new GameState();
    /** @type {!Map<number, string>} */
    this.connectionToPlayer = new Map();
    /** @type {!GameEngine} */
    this.engine = new GameEngine(this.state, this);
    /** @type {!Renderer} */
    this.renderer = new Renderer(this.state);
    /** @type {!HTMLCanvasElement|null} */
    this.lightCanvas = null;
    /** @type {number} */
    this.returnFloor = 1;
    /** @type {number} */
    this.townTeleportCost = TOWN_TELEPORT_COST;
    /** @type {!Object<string, boolean>} */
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
    this.renderer.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    this.initDebugPanel();
    /** @type {number} */
    this.renderer.lastTime = 0;
    /** @type {boolean} */
    this.isBound = false;
    /** @type {boolean} */
    this.runUiInitialized = false;
    /** @type {boolean} */
    this.isLoopRunning = false;
    /** @type {!Object} */
    this.remoteInputs = {};
    /** @type {?number} */
    this.townFlashTimer = null;
    /** @type {?Element} */
    this.fpsLabel = null;
    /** @type {?Element} */
    this.playerEffectsElement = null;
    /** @type {!Object<string, !HTMLElement>} */
    this.effectElements = {};
    /** @type {number} */
    this.lastSyncSentAt = 0;

    this.renderer.floatingTexts.clear();
    /** @type {!Object<string, !HTMLImageElement>} */
    this.iconImages = {};
    /** @type {number} */
    this.lastSaveTime = 0;
    /** @type {!Map<!Object, number>} */
    this.lastQuoteTimes = new Map();
    /** @type {!Map<!Object, { x: number, y: number }>} */
    this.lastQuotePositions = new Map();
    /** @type {string} */
    this.state.localPlayerId = this.generatePlayerId();
    /** @type {!User} */
    this.user = new User();
  }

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

  setCamera(x, y) {
    this.renderer.setCamera(x, y);
  }

  addFloatingTextAboveLocalPlayer(text, color, life = 1.0) {
    this.renderer.addFloatingTextAboveLocalPlayer(text, color, life);
  }

  addNovaEffect(x, y, radius, maxRadius, life) {
    this.renderer.addNovaEffect(x, y, radius, maxRadius, life);
  }
  async initializeAndStartMainLoop() {
    await this.initialize();
    if (!multiplayerClient.isJoiningOnline) {
      this.startMainLoop();
    }
  }

  async initialize() {
    await this.resolveLocalPlayerIdentity();
    this.initializeMultiplayer();
    this.initializeGameUi();
    if (!multiplayerClient.isJoiningOnline) {
      this.initializeGameState();
      this.initializeRunUi();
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
    if (!email || email === this.state.localPlayerId) {
      return;
    }
    const current = this.state.getPlayer();
    this.state.players.delete(this.state.localPlayerId);
    this.state.localPlayerId = email;
    if (current) {
      current.id = this.state.localPlayerId;
      this.state.players.set(this.state.localPlayerId, current);
    }
  }

  initializeGameUi() {
    if (!this.renderer.canvas) {
      this.renderer.initializeCanvas(/** @type {!HTMLCanvasElement} */(document.getElementById('gameCanvas')));
      this.registerEnemySprites();
    }
    this.keys = {};
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, leftDown: false, rightDown: false };
    this.framesSinceMoveInput = 0;
    this.stuckFrames = 0;
    this.bindUI();
  }

  initializeRunUi() {
    if (this.runUiInitialized) {
      return;
    }
    this.runUiInitialized = true;
    this.returnFloor = 1;
    this.townTeleportCost = TOWN_TELEPORT_COST;
    this.wantEnemyPaths = localStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.renderer.initializeRun(USE_TEST_DUNGEON && this.wantEnemyPaths);
    this.initDebugPanel();

    inventory.onToggle = () => {
      heroStatsPanel.syncWithInventory(this.state.getPlayer());
    };
    inventory.initialize([], [], (i) => this.consumeInventoryItem(i));
  }

  initializeMultiplayer() {
    multiplayerClient.setHandlers({
      playerId: this.state.localPlayerId,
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
      connectionId: id === this.state.localPlayerId ? 0 : (playerToConn.has(id) ? playerToConn.get(id) : null),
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
    const players = [];
    for (const entry of this.state.players.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      players.push({
        id,
        floor: p.floor ?? 0,
        level: p.level,
        hp: p.hp,
        maxHp: p.maxHp,
        connected: true,
        isHost: id === this.state.localPlayerId
      });
    }
    for (const entry of this.state.disconnectedPlayers.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      players.push({
        id,
        floor: p.floor ?? 0,
        level: p.level,
        hp: p.hp,
        maxHp: p.maxHp,
        connected: false,
        isHost: id === this.state.localPlayerId
      });
    }
    multiplayerClient.send({ type: 'player_list', players });
  }

  handlePlayerList(msg) {
    multiplayerClient.renderPlayerList(msg.players || [], this.state.localPlayerId, (chosenId) => {
      this.state.localPlayerId = chosenId;
      try {
        sessionStorage.setItem('drpg_tab_player_id', chosenId);
      } catch (e) { }
      multiplayerClient.hideModal();
      multiplayerClient.send({ type: 'join_request', playerId: chosenId });
    });
  }

  handleJoinRequest(msg) {
    const guestId = msg.playerId;
    if (!guestId) {
      return;
    }
    if (this.state.players.has(guestId)) {
      multiplayerClient.send({
        type: 'join_rejected',
        playerId: guestId,
        reason: `Player "${guestId}" is already connected.`
      });
      return;
    }
    if (typeof msg._connectionId === 'number') {
      // Unexpected in normal flow: a connection should only bind once, 
      // so disconnect any prior player
      // if a buggy or malicious client sends join_request again with a different playerId.
      if (this.connectionToPlayer.has(msg._connectionId)) {
        this.handleGuestDisconnected(msg._connectionId);
      }
      this.connectionToPlayer.set(msg._connectionId, guestId);
    }
    if (this.state.disconnectedPlayers.has(guestId)) {
      const rejoining = this.state.disconnectedPlayers.get(guestId);
      this.state.disconnectedPlayers.delete(guestId);
      rejoining.id = guestId;
      this.state.players.set(guestId, rejoining);
      multiplayerClient.guestCount = Math.max(0, this.state.players.size - 1);
      multiplayerClient.updateUiState();
      this.updateHostPlayersTable();
      const floorState = this.state.serializeSaveStateForNetwork();
      multiplayerClient.send({
        type: 'floor_snapshot',
        playerId: guestId,
        floor: rejoining.floor ?? 0,
        x: rejoining.x,
        y: rejoining.y,
        state: floorState
      });
      return;
    }
    const hostPlayer = this.state.getPlayer();
    const spawnX = hostPlayer ? hostPlayer.x : 0;
    const spawnY = hostPlayer ? hostPlayer.y : 0;
    const guest = new Player(spawnX, spawnY, guestId);
    guest.floor = (hostPlayer ? hostPlayer.floor : 0);
    this.state.players.set(guestId, guest);
    multiplayerClient.guestCount = Math.max(0, this.state.players.size - 1);
    multiplayerClient.updateUiState();
    this.updateHostPlayersTable();
    this.broadcastWorldSnapshot();
  }

  handleJoinRejected(msg) {
    multiplayerClient.openModal('join');
    multiplayerClient.setStatus(msg.reason || 'That player is already connected.', true);
    multiplayerClient.send({ type: 'list_players' });
  }

  handlePlayerInput(msg) {
    this.remoteInputs = this.remoteInputs || {};
    this.remoteInputs[msg.id] = new PlayerInput(msg.input);
  }

  handlePlayersState(msg) {
    for (const entry of msg.players) {
      let p = this.state.players.get(entry.id);
      if (!p) {
        p = new Player(entry.x || 0, entry.y || 0, entry.id);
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
    const floorState = this.state.serializeSaveStateForNetwork();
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
    if (this.state.getPlayer()) {
      this.state.getPlayer().floor = msg.floor;
      this.state.getPlayer().x = msg.x;
      this.state.getPlayer().y = msg.y;
      this.state.getPlayer().moveTarget = null;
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
        const p = new Player(entry.x || 0, entry.y || 0, entry.id);
        p.hp = entry.hp || p.hp;
        p.maxHp = entry.maxHp || p.maxHp;
        this.state.players.set(entry.id, p);
      }
    }
    if (!this.state.players.has(this.state.localPlayerId)) {
      const localPlayer = new Player(0, 0, this.state.localPlayerId);
      localPlayer.floor = (this.state.getPlayer() ? this.state.getPlayer().floor : 0);
      this.state.players.set(this.state.localPlayerId, localPlayer);
    }
    this.startMainLoop();
  }

  handleMultiplayerMessage(msg) {
    if (msg['type'] === 'guest_message' && msg['payload'] && typeof msg['payload'] === 'object') {
      const connectionId = msg['connectionId'];
      msg = msg['payload'];
      if (typeof connectionId === 'number') {
        msg['_connectionId'] = connectionId;
      }
    }
    if (msg.type === 'player_state' && msg.playerId && msg.playerId !== this.state.localPlayerId) {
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
    if (msg.type === 'join_rejected' && multiplayerClient.role === 'guest' && msg.playerId === this.state.localPlayerId) {
      this.handleJoinRejected(msg);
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
    if (msg.type === 'respawn_request' && multiplayerClient.role === 'host') {
      const target = this.state.players.get(msg.playerId);
      if (target && target.hp <= 0) {
        this.engine.respawnPlayerInTown(target);
      }
      return;
    }
    if (msg.type === 'floor_snapshot' && multiplayerClient.role === 'guest' && msg.playerId === this.state.localPlayerId) {
      this.handleFloorSnapshot(msg);
      return;
    }
    if (msg.type === 'world_snapshot' && multiplayerClient.role === 'guest') {
      this.handleWorldSnapshot(msg);
    }
  }

  initializeGameState() {
    if (!this.loadGame()) {
      this.startNewRun(USE_TEST_DUNGEON);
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
      const ke = /** @type {!KeyboardEvent} */ (e);
      const k = ke.key.toLowerCase();
      if ((ke.ctrlKey || ke.metaKey) && k === 's') {
        ke.preventDefault();
        this.saveGame();
        return;
      }
      this.keys[k] = true;
      if (ke.code === 'Space' || k === ' ') {
        ke.preventDefault();
        this.engine.performCleave(this.state.getPlayer());
      } else if (k === '1') {
        this.engine.performCleave(this.state.getPlayer());
      } else if (k === '2') {
        this.engine.castActiveSpell();
      } else if (ke.code === 'Tab') {
        ke.preventDefault();
        this.cycleActiveSpell();
      } else if (k === 'i') {
        this.toggleInventory();
      } else if (k === 'q') {
        this.drinkPotion();
      } else if (k === 'c') {
        this.closeNearbyDoors();
      }
    });

    window.addEventListener('keyup', (e) => {
      const ke = /** @type {!KeyboardEvent} */ (e);
      if (ke.code === 'Space' || ke.key === ' ') {
        ke.preventDefault();
      }
      this.keys[ke.key.toLowerCase()] = false;
    });

    this.renderer.canvas.addEventListener('mousemove', (e) => {
      const rect = this.renderer.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
      if (this.mouse.leftDown) {
        this.framesSinceMoveInput = 0;
        this.stuckFrames = 0;
      }
    });

    this.renderer.canvas.addEventListener('mousedown', (e) => {
      const worldX = this.mouse.x + this.renderer.camera.x;
      const worldY = this.mouse.y + this.renderer.camera.y;
      if (e.button === 2) {
        this.mouse.rightDown = true;
        this.engine.castActiveSpell();
        return;
      }
      if (e.button === 0) {
        const clickedEnemy = this.findEnemyNear(worldX, worldY, 36);
        const desiredDistance = SWORD_REACH - 10;
        const inRange = clickedEnemy &&
          Math.hypot(clickedEnemy.x - this.state.getPlayer().x, clickedEnemy.y - this.state.getPlayer().y) <= desiredDistance;
        if (inRange) {
          this.engine.performCleave(this.state.getPlayer(), worldX, worldY);
        } else {
          this.mouse.leftDown = true;
          this.framesSinceMoveInput = 0;
          this.stuckFrames = 0;
          if (!this.state.getPlayer()) {
            return;
          }
          this.state.getPlayer().moveTarget = { x: worldX, y: worldY };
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

    this.renderer.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    const equipSlots = document.querySelectorAll('.equipment-slot[data-slot]');
    for (let i = 0; i < equipSlots.length; i++) {
      const slotEl = /** @type {!HTMLElement} */ (equipSlots[i]);
      slotEl.addEventListener('click', () => {
        this.unequipSlot(slotEl.dataset['slot']);
      });
    }

    const saveBtn = document.getElementById('saveBtn');
    if (USE_TEST_DUNGEON) {
      saveBtn.textContent = '💾 SAVE[TEST]';
    }
    controlPanel.initialize({
      onSave: () => this.saveGame(),
      onNewRun: () => this.startNewRun(USE_TEST_DUNGEON)
    });
    const closeDoorsBtn = document.getElementById('closeDoorsBtn');
    if (closeDoorsBtn) {
      closeDoorsBtn.onclick = () => {
        this.closeNearbyDoors();
        closeDoorsBtn.blur();
      };
    }
    document.getElementById('respawnBtn').onclick = () => {
      document.getElementById('gameOverOverlay').classList.add('hidden');
      if (multiplayerClient.role === 'guest') {
        multiplayerClient.send({ type: 'respawn_request', playerId: this.state.localPlayerId });
      } else {
        this.engine.respawnPlayerInTown(this.state.getPlayer());
      }
    };
    document.getElementById('spellBtn').onclick = () => {
      this.engine.castActiveSpell();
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
    this.engine.closeNearbyDoors(this.state.getPlayer());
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
        this.heroQuoteToFloatingText(HERO_QUOTES['SAVE_SPAM']);
      }
      return;
    }
    this.lastSaveTime = now;
    const inventoryBody = document.getElementById('inventoryBody');
    const inventoryOpen = Boolean(inventoryBody && !inventoryBody.classList.contains('hidden'));
    const state = this.serializeSaveStateLocally(inventoryOpen);
    try {
      localStorage.setItem(saveKey, JSON.stringify(state));
      if (!silent) {
        const msg = 'Game Saved!';
        this.renderer.getFloatingTexts(this.state.getPlayer().floor).push(new FloatingText(this.state.getPlayer().x, this.state.getPlayer().y - 28, msg, USE_TEST_DUNGEON ? '#fbbf24' : '#38bdf8'));
      }
    } catch (e) {
      console.error('[saveGame]', e);
    }
  }

  broadcastWorldSnapshot() {
    if (multiplayerClient.role !== 'host') {
      return;
    }
    const playersList = [];
    for (const entry of this.state.players.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      playersList.push({ id, x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp });
    }
    multiplayerClient.send({
      type: 'world_snapshot',
      state: this.state.serializeSaveStateForNetwork(),
      players: playersList
    });
  }

  onRequestFloorChange(direction) {
    if (multiplayerClient.role !== 'guest') {
      return false;
    }
    multiplayerClient.send({
      type: 'floor_change_request',
      playerId: this.state.localPlayerId,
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
    const floorState = this.state.serializeSaveStateForNetwork();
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

  /**
   * @param {boolean} inventoryOpen
   * @return {!Object}
   */
  serializeSaveStateLocally(inventoryOpen) {
    return this.state.serializeSaveStateLocally(inventoryOpen);
  }

  loadGame() {
    const saveKey = this.getSaveKey();
    if (!saveKey) {
      return false;
    }
    try {
      return this.loadGameOrThrow(saveKey);
    } catch (e) {
      console.error('[loadGame]', e);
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
    this.wantEnemyPaths = localStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.renderer.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    this.initDebugPanel();
    document.getElementById('gameOverOverlay').classList.add('hidden');

    this.engine.loadSaveState(state, this.state.localPlayerId);
    this.renderer.floatingTexts.clear();
    this.bakeTorchLights();
    this.toggleInventory(Boolean(state.inventoryOpen));
    this.renderer.minimapDirty = true;
    this.updateHeadsUpDisplay();
  }

  jsonToLootItem(data) {
    const item = new LootItem(data.x, data.y, data.kind, data.amount);
    if (data.equipment) {
      item.equipment = data.equipment;
    }
    return item;
  }

  resetUiForNewRun() {
    this.wantEnemyPaths = localStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.renderer.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    this.initDebugPanel();
    document.getElementById('gameOverOverlay').classList.add('hidden');
  }

  /**
   * @param {boolean} useTestDungeon
   */
  startNewRun(useTestDungeon) {
    if (typeof useTestDungeon !== 'boolean') {
      throw new Error('startNewRun: useTestDungeon (boolean) is required');
    }
    let startingFloorNumber = useTestDungeon ? 1 : 0;
    this.returnFloor = 1;
    this.townTeleportCost = TOWN_TELEPORT_COST;
    this.resetUiForNewRun();
    this.state.clear();
    this.engine.clear();
    const localPlayer = new Player(0, 0, this.state.localPlayerId);
    localPlayer.floor = startingFloorNumber;
    this.state.players.set(this.state.localPlayerId, localPlayer);
    this.engine.maybeBuildFloorEngine(startingFloorNumber);
    const startFloorState = this.state.getFloorState(startingFloorNumber);
    const startRoom = startFloorState.map.rooms[0];
    localPlayer.x = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
    localPlayer.y = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    this.updateHeadsUpDisplay();
  }

  saveCurrentFloorState() {
    this.state.saveCurrentFloorState();
  }

  restoreFloorState(floor) {
    if (!this.state.restoreFloorState(floor, this.state.getPlayer())) {
      return false;
    }
    this.renderer.minimapDirty = true;
    this.renderer.floatingTexts.clear();
    return true;
  }

  clearEffects() {
    this.renderer.floatingTexts.clear();
  }


  findEnemyNear(wx, wy, maxDist) {
    return this.engine.findEnemyNear(wx, wy, maxDist);
  }

  cycleActiveSpell() {
    this.engine.cycleActiveSpell(this.state.getPlayer());
  }

  toggleInventory(forceState = null) {
    inventory.configure(
      this.state.getPlayer().inventory,
      this.state.getPlayer().knownSpells,
      (i) => this.consumeInventoryItem(i),
      (i) => this.dropInventoryItem(i),
      (i) => this.destroyInventoryItem(i)
    );
    inventory.toggle(forceState);
    this.renderEquippedSlots();
    heroStatsPanel.syncWithInventory(this.state.getPlayer());
  }

  renderInventory() {
    inventory.configure(
      this.state.getPlayer().inventory,
      this.state.getPlayer().knownSpells,
      (i) => this.consumeInventoryItem(i),
      (i) => this.dropInventoryItem(i),
      (i) => this.destroyInventoryItem(i)
    );
    inventory.render(this.state.getPlayer().knownSpells, (i) => this.consumeInventoryItem(i));
    this.renderEquippedSlots();
    heroStatsPanel.syncWithInventory(this.state.getPlayer());
  }

  renderEquippedSlots() {
    const labels = { weapon: 'Weapon', armor: 'Armor', ring: 'Ring', amulet: 'Amulet' };
    const slots = document.querySelectorAll('.equipment-slot[data-slot]');
    for (let i = 0; i < slots.length; i++) {
      const el = /** @type {!HTMLElement} */ (slots[i]);
      const slot = el.dataset['slot'];
      const item = this.state.getPlayer().equipped ? this.state.getPlayer().equipped[slot] : null;
      el.textContent = item ? item.name : labels[slot];
    }
  }

  unequipSlot(slot) {
    this.engine.unequipSlot(this.state.getPlayer(), slot);
  }

  dropInventoryItem(index) {
    this.engine.dropInventoryItem(this.state.getPlayer(), index);
  }

  destroyInventoryItem(index) {
    this.engine.destroyInventoryItem(this.state.getPlayer(), index);
  }

  consumeInventoryItem(index) {
    this.engine.consumeInventoryItem(this.state.getPlayer(), index);
  }

  drinkPotion() {
    this.engine.drinkPotion(this.state.getPlayer());
  }

  loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.renderer.lastTime) / 1000 || 0.016);
    this.renderer.lastTime = timestamp;

    this.profiler.recordStart();
    this.update(dt);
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

    const checkbox = /** @type {!HTMLInputElement} */ (document.createElement('input'));
    checkbox.type = 'checkbox';
    checkbox.checked = this.wantEnemyPaths;
    checkbox.addEventListener('change', () => {
      this.wantEnemyPaths = checkbox.checked;
      this.renderer.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
      localStorage.setItem('drpg_show_enemy_paths', String(this.wantEnemyPaths));
    });

    const text = document.createElement('span');
    text.textContent = 'Show enemy paths';

    label.appendChild(checkbox);
    label.appendChild(text);
    panel.appendChild(label);
    document.body.appendChild(panel);
  }

  /**
   * @param {!Player} player
   */
  onHeroDied(player) {
    document.getElementById('gameOverStats').textContent = `Reached Floor ${player.floor ?? 0} • Level ${player.level} • Kills: ${player.kills}`;
    document.getElementById('gameOverOverlay').classList.remove('hidden');
  }

  buildEngineInput() {
    let moveX = 0;
    let moveY = 0;
    if (this.keys['w'] || this.keys['arrowup']) {
      moveY -= 1;
    }
    if (this.keys['s'] || this.keys['arrowdown']) {
      moveY += 1;
    }
    if (this.keys['a'] || this.keys['arrowleft']) {
      moveX -= 1;
    }
    if (this.keys['d'] || this.keys['arrowright']) {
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
      const inputs = Object.assign({ [this.state.localPlayerId]: this.buildEngineInput() }, this.remoteInputs || {});
      this.engine.update(dt, inputs);
      if (multiplayerClient.role === 'host') {
        const playersList = [];
        for (const entry of this.state.players.entries()) {
          const id = /** @type {string} */ (entry[0]);
          const p = /** @type {!Player} */ (entry[1]);
          playersList.push({ id, x: p.x, y: p.y, floor: p.floor ?? 0, facing: p.facing, moveAngle: p.moveAngle, isMoving: p.isMoving, hp: p.hp, maxHp: p.maxHp });
        }
        multiplayerClient.send({ type: 'players_state', players: playersList });
      }
    } else if (this.state.getPlayer()) {
      const localPlayer = this.state.getPlayer();
      if (localPlayer.hp <= 0 && !localPlayer.isDead) {
        localPlayer.isDead = true;
        this.onHeroDied(localPlayer);
      }
      multiplayerClient.send({ type: 'player_input', id: this.state.localPlayerId, input: this.buildEngineInput() });
      this.setCamera(localPlayer.x, localPlayer.y);
    }
  }

  /** @param {!HeroQuote} quote */
  heroQuoteToFloatingText(quote) {
    if (quote.requireMoveToRepeat) {
      const lastPosition = this.lastQuotePositions.get(quote);
      if (lastPosition && Math.hypot(this.state.getPlayer().x - lastPosition.x, this.state.getPlayer().y - lastPosition.y) < 1) {
        return;
      }
      this.lastQuotePositions.set(quote, { x: this.state.getPlayer().x, y: this.state.getPlayer().y });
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
    this.renderer.getFloatingTexts(this.state.getPlayer().floor).push(new FloatingText(
      this.state.getPlayer().x + offsetX,
      this.state.getPlayer().y + offsetY,
      msg,
      quote.color
    ));
  }

  maybeExclaim(item) {
    const equipment = item.equipment || item.equipmentItem;
    if (item.kind === 'equipment' && equipment && equipment.rarity && equipment.rarity !== 'common') {
      this.heroQuoteToFloatingText(HERO_QUOTES['RARE_LOOT_FOUND']);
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
    const p = this.state.getPlayer();
    statsPanel.update({
      floor: p.floor,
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
    this.renderer.renderMinimapTiles();
  }


  syncLocalPlayerState(ts) {
    if (!multiplayerClient.role || !this.state.getPlayer()) {
      return;
    }
    if (this.lastSyncSentAt && (ts - this.lastSyncSentAt) < 66) {
      return;
    }
    this.lastSyncSentAt = ts;
    const p = this.state.getPlayer();
    multiplayerClient.send({
      type: 'player_state',
      playerId: this.state.localPlayerId,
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
window['game'] = game;

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    game.initializeAndStartMainLoop();
  });
} else {
  game.initializeAndStartMainLoop();
}
