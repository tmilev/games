import { TILE_SIZE } from './room.js';
import { MAX_FLOOR_NUMBER } from './map.js';
import { inventory } from './inventory.js';
import { controlPanel } from './control_panel.js';
import { statsPanel } from './stats_panel.js';
import { heroStatsPanel } from './hero_stats_panel.js';
import { touchTooltip } from './touch_tooltip.js';
import { messageLog } from './message_log.js';
import { chatPanel } from './chat_panel.js';
import { USE_TEST_DUNGEON, TEST_START_LVL, createOpTestSword } from './test_dungeon.js';
import { onTutorialInventoryToggled, onTutorialMoveInput } from './tutorial_dungeon.js';
import { Player, FloatingText } from './entities.js';
import { LootItem, collectLootItem } from './loot_item.js';
import { HERO_QUOTES, HeroQuote } from './data/hero_quotes.js';
import { FINAL_QUEST_VICTORY_MESSAGE, getLoreEntry } from './data/quests.js';
import { ROOM_SPECS } from './data/room_specs.js';
import { TileObject } from './tile_object.js';
import { SPELL_FIREBALL, SPELL_FROST_NOVA, getSpellHudLabel, getSpellManaCost, formatSpellTooltip, getSpellDisplayName, calculateSpellLevelsLostOnDeath } from './data/spells.js';
import { SHOP_CATALOG } from './data/npcs.js';
import { CONTROL_OPTIONS, KEY_BINDING_DEFS, DEFAULT_KEY_BINDINGS, formatKeyCode } from './data/control_options.js';
import { computeMeleeDamage, getEffectiveStats } from './combat.js';
import { SWORD_REACH, HERO_MAX_LEVEL } from './data/hero.js';
import { functionToDomElement } from './javascript_dom_printer.js';
import { multiplayerClient } from './multiplayer.js';
import { MultiplayerSession } from './multiplayer_session.js';
import { GameState, decodeTiles } from './game_state.js';
import { FloorState } from './floor_state.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { PlayerAction } from './player_action.js';
import { LEVER_TRIGGER_RANGE } from './floor_engine.js';
import { EngineWorkerHost } from './engine_worker_host.js';
import { gameStorage } from './local_storage.js';
import { UrlUtilities } from './url_utilities.js';
import { soundManager } from './sound_manager.js';
import { MusicDebugPanel } from './music_debug_panel.js';
import { MultiplayerDifferenceUpdater } from './multiplayer_interfaces.js';
import { Renderer } from './renderer.js';
import { Profiler } from './profiler.js';
import { GraphicsQuality, GRAPHICS_QUALITY_LABELS, ScreenType, computeScreenType, computeWindowScreenType, formatPotionHudLabel } from './data/render_constants.js';
import { User } from '../../authentication/authentication.js';
import { npcPanel } from './npc_panel.js';

const ACTION_BATCH_INTERVAL_MS = 50;
const ENABLE_ACTION_COALESCING = true;
const BUNDLE_SCRIPT_URL = (typeof document !== 'undefined' && document.currentScript)
  ? (/** @type {!HTMLScriptElement} */ (document.currentScript)).src
  : 'drpg.bundle.js';

export class DRPGGame {
  constructor() {
    /** @type {boolean} */
    this.externallyHosted = false;
    /** @type {boolean} */
    this.paused = false;
    /** @type {!Object<string, function(*=): void>} */
    this.lifecycleHooks = {};
    /** @type {boolean} */
    this.loadingCompleted = false;
    /** @type {boolean} */
    this.domReadyMarked = false;
    this.profiler = new Profiler();
    // Main-thread GameState read by Renderer, UI, saveGame, and MultiplayerSession.
    // In Web Worker mode this is a synced mirror of the Worker's authoritative state;
    // in in-process mode (worker unchecked or `?test=auto`) it is shared directly with EngineWorkerHost.
    /** @type {!GameState} */
    this.state = new GameState();
    /** @type {boolean} */
    this.useEngineWorker = this.loadUseEngineWorkerSetting();
    /** @type {boolean} */
    this.inProcessWorker = false;
    /** @type {boolean} */
    this.workerTickInFlight = false;
    /** @type {number} */
    this.pendingWorkerDt = 0;
    /** @type {!Object<string, !Array<!PlayerAction>>} */
    this.pendingWorkerActions = {};
    /** @type {?{ postMessage: function(!Object): void, terminate: (function(): void|undefined) }} */
    this.workerBridge = null;
    /** @type {!Renderer} */
    this.renderer = new Renderer(this.state, this.profiler);
    /** @type {!MultiplayerSession} */
    this.multiplayerSession = new MultiplayerSession(this.state, null, {
      applyLoadedState: (state) => this.applyLoadedState(state),
      updateHeadsUpDisplay: () => this.updateHeadsUpDisplay(),
      startMainLoop: () => this.startMainLoop(),
      endSessionToBlankScreen: () => this.endSessionToBlankScreen(),
      onVictory: (player) => this.onVictory(player),
      onVictoryResumed: () => this.onVictoryResumed(),
      onTownPortalOpened: (playerId) => this.onTownPortalOpened(playerId),
      onDungeonReset: () => this.resetMainThreadDungeonFloors(),
      addFloatingText: this.addReplicatedFloatingText.bind(this),
      addNovaEffect: (x, y, radius, maxRadius, life, rgb) => {
        this.addNovaEffect(x, y, radius, maxRadius, life, rgb);
      },
      addChatMessage: (senderId, text) => {
        chatPanel.addMessage(senderId, text, senderId === this.state.localPlayerId);
      },
      markMinimapDirty: () => {
        this.renderer.minimapDirty = true;
      },
      onHostFloorChangeRequest: (guestPlayer, direction) => {
        this.postToWorker({
          'type': 'floor_change',
          'playerId': guestPlayer.id,
          'direction': direction
        });
      },
      onHostPlayerJoined: (guestPlayer) => {
        this.postToWorker({
          'type': 'add_player',
          'player': guestPlayer.serialize()
        });
      },
      onHostPlayerRemoved: (playerId) => {
        this.postToWorker({
          'type': 'remove_player',
          'playerId': playerId
        });
      }
    });
    /** @type {!MultiplayerDifferenceUpdater} */
    this.multiplayerDifferenceUpdater = this.multiplayerSession;
    /** @type {!Object<string, boolean>} */
    this.keys = {};
    /** @type {{x: number, y: number, worldX: number, worldY: number, leftDown: boolean, rightDown: boolean, hasPosition: boolean}} */
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, leftDown: false, rightDown: false, hasPosition: false };
    this.lastTouchTap = { time: 0, clientX: 0, clientY: 0 };
    /** @type {number} */
    this.framesSinceMoveInput = 0;
    /** @type {boolean} */
    this.shiftDown = false;
    /** @type {number} */
    this.lastHeldAttackAt = 0;
    /** @type {{ time: number, clientX: number, clientY: number }} */
    this.lastTouchTap = { time: 0, clientX: 0, clientY: 0 };
    /** @type {{x: number, y: number}} */
    this.renderer.camera.x = 0;
    this.renderer.camera.y = 0;
    this.wantEnemyPaths = gameStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.renderer.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    /** @type {number} */
    this.graphicsQuality = this.loadGraphicsQuality();
    /** @type {string} */
    this.screenType = ScreenType.WIDE_SCREEN;
    /** @type {!Object<string, string>} */
    this.keyBindings = this.loadKeyBindings();
    /** @type {?string} */
    this.listeningKeyBindActionId = null;
    this.renderer.graphicsQuality = this.graphicsQuality;
    /** @type {boolean} */
    this.halfResolution = gameStorage.getItem('drpg_half_resolution') === 'true';
    /** @type {boolean} */
    this.autoAttack = this.loadAutoAttackSetting();
    this.renderer.renderScale = this.halfResolution ? 0.5 : 1;
    /** @type {?Element} */
    this.fpsLabel = null;
    /** @type {?number} */
    this.orientationResizeTimer = null;
    /** @type {!MusicDebugPanel} */
    this.musicDebugPanel = new MusicDebugPanel();
    this.initDebugPanel();
    /** @type {number} */
    this.renderer.lastTime = 0;
    /** @type {boolean} */
    this.isBound = false;
    /** @type {boolean} */
    this.runUiInitialized = false;
    /** @type {boolean} */
    this.isLoopRunning = false;
    /** @type {boolean} */
    this.multiplayerSessionEnded = false;
    /** @type {?Object} */
    this.activeNpc = null;
    /** @type {?string} */
    this.activeSpell = this.loadActiveSpell();
    /** @type {!Array<!PlayerAction>} */
    this.pendingActions = [];
    /** @type {{ moveX: number, moveY: number, isMaintainingDesignatedMoveTarget: boolean }} */
    this.lastMoveState = { moveX: 0, moveY: 0, isMaintainingDesignatedMoveTarget: false };
    /** @type {number} */
    this.lastActionFlushAt = 0;
    /** @type {boolean} */
    this.deathHandledForGuest = false;
    /** @type {?Element} */
    this.playerEffectsElement = null;
    /** @type {!Object<string, !HTMLElement>} */
    this.effectElements = {};

    this.renderer.floatingTexts.clear();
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
    messageLog.add(text, color);
  }

  /**
   * @param {string} text
   * @param {string=} color
   */
  addLogMessage(text, color = '#e2e8f0') {
    messageLog.add(text, color);
  }

  /**
   * Plays a sound effect matching a log/floating-text message when applicable.
   * @param {*} text
   */
  playSoundForMessage(text) {
    const msgText = String(text || '');
    if (msgText.indexOf('Level up') !== -1 || msgText.indexOf('LEVEL UP') !== -1) {
      soundManager.playLevelUp();
    } else if (msgText.indexOf('Learned ') !== -1 || msgText.indexOf(' Lv.') !== -1) {
      soundManager.playLearnSpell();
    } else if (msgText.indexOf('Picked up') !== -1 || msgText.indexOf('Equipped') !== -1) {
      soundManager.playLootPickup();
    } else if (msgText.indexOf('gold') !== -1 && msgText.indexOf('+') !== -1) {
      soundManager.playGoldPickup();
    }
  }

  /**
   * Renders and logs replicated floating text if it is global or targets the local player.
   * @param {number} floor
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   * @param {number} life
   * @param {string=} playerId
   */
  addReplicatedFloatingText(floor, x, y, text, color, life, playerId = undefined) {
    if (!playerId || playerId === this.state.localPlayerId) {
      this.renderer.addFloatingText(floor, x, y, text, color, life);
      messageLog.add(text, color);
      this.playSoundForMessage(text);
    }
  }

  /**
   * Shows world-space floating text at `(x, y)` on `floor` and appends it to the message log.
   * @param {number} floor
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string=} color
   * @param {number=} life
   */
  addFloatingTextAndLog(floor, x, y, text, color = '#facc15', life = 1.2) {
    this.renderer.addFloatingText(floor, x, y, text, color, life);
    messageLog.add(text, color);
  }

  addNovaEffect(x, y, radius, maxRadius, life, rgb = undefined) {
    this.renderer.addNovaEffect(x, y, radius, maxRadius, life, rgb);
  }

  /**
   * @param {!Object<string, function(*=): void>} hooks
   */
  setLifecycleHooks(hooks) {
    this.lifecycleHooks = hooks || {};
    if (this.loadingCompleted) {
      this.notifyLifecycle('onLoadingStop');
    }
  }

  /**
   * @param {string} eventName
   * @param {*=} detail
   */
  notifyLifecycle(eventName, detail = undefined) {
    const callback = this.lifecycleHooks && this.lifecycleHooks[eventName];
    if (typeof callback === 'function') {
      callback(detail);
    }
  }

  async initializeAndStartMainLoop() {
    this.notifyLifecycle('onLoadingStart');
    messageLog.initialize();
    chatPanel.initialize((text) => {
      if (multiplayerClient.role === 'host') {
        this.postToWorker({ 'type': 'mp_chat', 'text': text });
      } else {
        this.multiplayerSession.sendChatMessage(text);
      }
    });
    npcPanel.initialize(
      (index) => this.queueAction('buyShopItem', { index }),
      (index) => this.queueAction('sellInventoryItem', { index }),
      () => this.queueAction('resetDungeon'),
      () => this.queueAction('healAtInn'),
      (index) => this.queueAction('buyMaxShopItem', { index })
    );
    npcPanel.onDialogueRead = (dialogKey) => {
      this.queueAction('updatePlayerMetadata', { metadata: { readDialogue: dialogKey } });
    };
    npcPanel.onQuestUnlock = (questId, consumeArtifacts = []) => {
      const metadata = { unlockQuest: questId };
      if (Array.isArray(consumeArtifacts) && consumeArtifacts.length > 0) {
        metadata['consumeArtifacts'] = consumeArtifacts.slice();
      }
      this.queueAction('updatePlayerMetadata', { metadata });
    };
    npcPanel.onUpgradeItem = (slot, index) => {
      this.queueAction('upgradeItem', { slot, index });
    };
    npcPanel.onUndoUpgradeItem = (slot, index) => {
      this.queueAction('undoUpgradeItem', { slot, index });
    };
    chatPanel.setVisible(multiplayerClient.role === 'host' || multiplayerClient.role === 'guest');
    await this.initializeWithoutGameState();
    if (!multiplayerClient.enteredThroughJoinLink) {
      this.initializeGameState();
      this.startMainLoop();
    } else {
      multiplayerClient.clearStartingLinkState();
    }
  }

  async initialize() {
    await this.resolveLocalPlayerIdentity();
    this.initializeMultiplayer();
    this.initializeGameUi();
    this.initializeRunUi();
    this.initializeGameState();
  }


  async initializeWithoutGameState() {
    await this.resolveLocalPlayerIdentity();
    this.initializeMultiplayer();
    this.initializeGameUi();
    this.initializeRunUi();
  }

  async resolveLocalPlayerIdentity() {
    const userBadge = document.getElementById('userBadge');
    if (this.externallyHosted) {
      this.multiplayerSession.isSignedIn = false;
      if (userBadge) {
        userBadge.textContent = '';
        userBadge.classList.add('hidden');
      }
      return;
    }
    const email = await this.user.fetchSession();
    this.multiplayerSession.isSignedIn = this.user.isSignedIn();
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
    const current = this.state.players.get(this.state.localPlayerId);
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
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, leftDown: false, rightDown: false, hasPosition: false };
    this.lastTouchTap = { time: 0, clientX: 0, clientY: 0 };
    this.framesSinceMoveInput = 0;
    this.bindUI();
    if (this.externallyHosted) {
      const externalHiddenIds = ['backHomeLink', 'hostBtn', 'joinBtn'];
      for (let i = 0; i < externalHiddenIds.length; i++) {
        const el = document.getElementById(externalHiddenIds[i]);
        if (el) {
          el.classList.add('hidden');
        }
      }
    }
  }

  initializeRunUi() {
    if (this.runUiInitialized) {
      return;
    }
    this.runUiInitialized = true;
    this.wantEnemyPaths = gameStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.renderer.initializeRun(USE_TEST_DUNGEON && this.wantEnemyPaths);
    this.initDebugPanel();
    this.graphicsQuality = this.loadGraphicsQuality();
    this.renderer.graphicsQuality = this.graphicsQuality;
    const settingGraphicsQuality = /** @type {?HTMLInputElement} */ (document.getElementById('settingGraphicsQuality'));
    const settingGraphicsQualityLabel = document.getElementById('settingGraphicsQualityLabel');
    const syncGraphicsUi = (quality) => {
      if (settingGraphicsQuality) {
        settingGraphicsQuality.value = String(quality);
      }
      if (settingGraphicsQualityLabel) {
        settingGraphicsQualityLabel.textContent = GRAPHICS_QUALITY_LABELS[quality] || GRAPHICS_QUALITY_LABELS[GraphicsQuality.BEST];
      }
    };
    syncGraphicsUi(this.graphicsQuality);
    if (settingGraphicsQuality) {
      const onGraphicsChange = () => {
        const parsed = parseInt(settingGraphicsQuality.value, 10);
        const clamped = Number.isNaN(parsed)
          ? GraphicsQuality.BEST
          : Math.max(GraphicsQuality.LOWEST, Math.min(GraphicsQuality.BEST, parsed));
        this.graphicsQuality = clamped;
        this.renderer.graphicsQuality = clamped;
        gameStorage.setItem('drpg_graphics_quality', String(clamped));
        syncGraphicsUi(clamped);
      };
      settingGraphicsQuality.oninput = onGraphicsChange;
      settingGraphicsQuality.onchange = onGraphicsChange;
    }
    const settingHalfResolution = /** @type {?HTMLInputElement} */ (document.getElementById('settingHalfResolution'));
    const settingHalfResolutionLabel = document.getElementById('settingHalfResolutionLabel');
    const syncResolutionUi = (isHalf) => {
      if (settingHalfResolution) {
        settingHalfResolution.value = isHalf ? '0' : '1';
      }
      if (settingHalfResolutionLabel) {
        settingHalfResolutionLabel.textContent = isHalf ? '50%' : '100%';
      }
    };
    syncResolutionUi(this.halfResolution);
    if (settingHalfResolution) {
      const onResolutionChange = () => {
        const isHalf = settingHalfResolution.value === '0';
        this.halfResolution = isHalf;
        gameStorage.setItem('drpg_half_resolution', String(isHalf));
        this.renderer.setRenderScale(isHalf ? 0.5 : 1);
        syncResolutionUi(isHalf);
      };
      settingHalfResolution.oninput = onResolutionChange;
      settingHalfResolution.onchange = onResolutionChange;
    }

    this.bindSoundControls();

    const settingAutoAttack = /** @type {?HTMLInputElement} */ (document.getElementById('settingAutoAttack'));
    if (settingAutoAttack) {
      settingAutoAttack.onchange = this.onAutoAttackSettingChange.bind(this);
    }
    const hudAutoAttackCheckbox = /** @type {?HTMLInputElement} */ (document.getElementById('hudAutoAttackCheckbox'));
    if (hudAutoAttackCheckbox) {
      hudAutoAttackCheckbox.onchange = this.onHudAutoAttackChange.bind(this);
    }
    this.syncAutoAttackUi();

    const settingUseEngineWorker = /** @type {?HTMLInputElement} */ (document.getElementById('settingUseEngineWorker'));
    if (settingUseEngineWorker) {
      settingUseEngineWorker.checked = this.useEngineWorker;
      settingUseEngineWorker.onchange = () => {
        this.setUseEngineWorker(settingUseEngineWorker.checked);
      };
    }

    this.keyBindings = this.loadKeyBindings();
    this.listeningKeyBindActionId = null;
    this.renderKeyBindingsSettings();
    const resetKeyBindingsBtn = document.getElementById('resetKeyBindingsBtn');
    if (resetKeyBindingsBtn) {
      resetKeyBindingsBtn.onclick = () => this.resetKeyBindings();
    }

    inventory.onToggle = (isOpen) => {
      if (!this.state.players.has(this.state.localPlayerId)) {
        return;
      }
      if (isOpen) {
        this.renderInventory();
      } else {
        heroStatsPanel.syncWithInventory(this.state.getPlayer());
      }
      if (this.state.tutorial.active) {
        onTutorialInventoryToggled(
          this.state.tutorial,
          isOpen,
          (q) => this.heroQuoteToFloatingText(q)
        );
      }
    };
    inventory.initialize(
      (i) => this.queueAction('consumeInventoryItem', { index: i }),
      (i) => this.queueAction('dropInventoryItem', { index: i }),
      (i) => this.queueAction('destroyInventoryItem', { index: i }),
      (amount) => this.queueAction('dropGold', { index: amount })
    );
  }

  initializeMultiplayer() {
    multiplayerClient.setLocalPlayerId(this.state.localPlayerId);
    multiplayerClient.setWorkerHostTransport({
      isEnabled: () => this.useEngineWorker && !this.isAutomatedTestMode() && typeof Worker !== 'undefined',
      connect: (wsUrl, sessionCode) => {
        this.postToWorker({
          'type': 'mp_connect',
          'wsUrl': wsUrl,
          'sessionCode': sessionCode,
          'isSignedIn': this.user.isSignedIn()
        });
      },
      send: (payload) => {
        this.postToWorker({
          'type': 'mp_send',
          'payload': payload
        });
        return true;
      },
      disconnect: () => {
        if (this.workerBridge) {
          this.postToWorker({ 'type': 'mp_disconnect' });
        }
      }
    });
    multiplayerClient.setHandlers({
      onOpen: (role) => {
        if (role === 'host') {
          this.syncHostRoleToWorker('host');
        } else {
          this.multiplayerSession.handleOpen(role);
        }
      },
      onMessage: (msg) => {
        if (multiplayerClient.role === 'host') {
          this.postToWorker({ 'type': 'mp_message', 'message': msg });
        } else {
          this.multiplayerSession.handleMessage(msg);
        }
      },
      onTraffic: (direction, byteLength, payload) => {
        if (multiplayerClient.role === 'host') {
          this.postToWorker({
            'type': 'mp_record_traffic',
            'direction': direction,
            'byteLength': byteLength,
            'payload': payload
          });
        } else {
          this.multiplayerSession.recordTraffic(direction, byteLength, payload);
        }
      }
    });
    multiplayerClient.initialize();
  }

  applyInventoryUrlOverride() {
    const param = UrlUtilities.getQueryParameter('inventory');
    if (param === '1' || param === 'true') {
      this.setInventoryOpen(true);
      this.saveGame(true);
    } else if (param === '0' || param === 'false') {
      this.setInventoryOpen(false);
      this.saveGame(true);
    }
  }

  initializeGameState() {
    if (!this.loadGame()) {
      this.startNewRun(USE_TEST_DUNGEON);
      this.maybeShowFirstVisitTutorial();
    }
    this.applyInventoryUrlOverride();
  }

  /** @return {boolean} */
  shouldSkipFirstVisitTutorial() {
    return USE_TEST_DUNGEON ||
      gameStorage.getItem('drpg_tutorial_seen') === 'true' ||
      UrlUtilities.getQueryParameter('skip_tutorial') === '1';
  }

  maybeShowFirstVisitTutorial() {
    if (this.shouldSkipFirstVisitTutorial()) {
      return;
    }
    const overlay = document.getElementById('tutorialOverlay');
    const startBtn = document.getElementById('startTutorialBtn');
    const skipBtn = document.getElementById('skipTutorialBtn');
    if (!overlay || !startBtn || !skipBtn) {
      return;
    }
    const markSeenAndClose = () => {
      try {
        gameStorage.setItem('drpg_tutorial_seen', 'true');
      } catch (e) { }
      overlay.classList.add('hidden');
      this.notifyLifecycle('onTutorialClosed');
    };
    startBtn.onclick = () => {
      markSeenAndClose();
      this.startNewRun(false, true);
    };
    skipBtn.onclick = () => {
      markSeenAndClose();
    };
    overlay.classList.remove('hidden');
    this.notifyLifecycle('onTutorialShown');
  }

  startMainLoop() {
    this.resize();
    if (!this.loadingCompleted) {
      this.loadingCompleted = true;
      this.notifyLifecycle('onLoadingStop');
      const tutorialOverlay = document.getElementById('tutorialOverlay');
      const tutorialModalOpen = Boolean(tutorialOverlay && !tutorialOverlay.classList.contains('hidden'));
      this.notifyLifecycle('onMainLoopStarted', { tutorialModalOpen });
    }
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

  onOrientationChange() {
    if (this.orientationResizeTimer !== null) {
      clearTimeout(this.orientationResizeTimer);
    }
    this.orientationResizeTimer = setTimeout(this.runOrientationResize.bind(this), 150);
  }

  runOrientationResize() {
    this.orientationResizeTimer = null;
    this.resize();
  }

  resize() {
    this.resizeTo(window.innerWidth, window.innerHeight);
  }

  resizeTo(width, height) {
    this.renderer.resizeTo(width, height);
    this.applyScreenType(width, height);
  }

  registerEnemySprites() {
    this.renderer.registerEnemySprites();
  }

  onNewRun() {
    this.startNewRun(USE_TEST_DUNGEON);
    multiplayerClient.hideModal();
    this.startMainLoop();
    this.notifyLifecycle('onNewRun');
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
    this.bindSettingsTabs();
    touchTooltip.initialize();
    this.updateScreenType();
    window.addEventListener('resize', this.resize.bind(this));
    window.addEventListener('orientationchange', this.onOrientationChange.bind(this));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this.resize.bind(this));
    }
    window.addEventListener('keydown', (e) => this.handleKeyDown(e));
    window.addEventListener('keyup', (e) => this.handleKeyUp(e));
    this.renderer.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
    this.renderer.canvas.addEventListener('mouseleave', () => {
      this.mouse.hasPosition = false;
    });
    this.renderer.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
    window.addEventListener('mouseup', (e) => this.handleMouseUp(e));
    this.renderer.canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e), { passive: false });
    this.renderer.canvas.addEventListener('touchmove', (e) => this.handleTouchMove(e), { passive: false });
    window.addEventListener('touchend', (e) => this.handleTouchEnd(e));
    window.addEventListener('touchcancel', (e) => this.handleTouchEnd(e));
    this.renderer.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const equipSlots = document.querySelectorAll('.equipment-slot[data-slot]');
    for (let i = 0; i < equipSlots.length; i++) {
      const slotEl = /** @type {!HTMLElement} */ (equipSlots[i]);
      slotEl.addEventListener('click', () => {
        this.queueAction('unequipSlot', { slot: slotEl.dataset['slot'] });
      });
    }

    const saveBtn = document.getElementById('saveBtn');
    if (USE_TEST_DUNGEON) {
      saveBtn.textContent = '💾 SAVE[TEST]';
    }
    controlPanel.initialize({
      onSave: () => this.saveGame(),
      onNewRun: () => this.onNewRun()
    });
    const inventoryBtn = document.getElementById('inventoryBtn');
    if (inventoryBtn) {
      inventoryBtn.onclick = () => {
        this.toggleInventory();
        inventoryBtn.blur();
      };
    }
    const closeDoorsBtn = document.getElementById('closeDoorsBtn');
    if (closeDoorsBtn) {
      closeDoorsBtn.onclick = () => {
        this.queueAction('toggleObject');
        closeDoorsBtn.blur();
      };
    }
    const closeNpcBtn = document.getElementById('closeNpcBtn');
    if (closeNpcBtn) {
      closeNpcBtn.onclick = () => this.closeNpcDialog();
    }
    const npcChatBtn = document.getElementById('npcChatBtn');
    if (npcChatBtn) {
      npcChatBtn.onclick = () => npcPanel.openChat();
    }
    const npcChatBackBtn = document.getElementById('npcChatBackBtn');
    if (npcChatBackBtn) {
      npcChatBackBtn.onclick = () => npcPanel.backToShop();
    }
    const closeNpcChatBtn = document.getElementById('closeNpcChatBtn');
    if (closeNpcChatBtn) {
      closeNpcChatBtn.onclick = () => this.closeNpcDialog();
    }
    const npcChatOverlay = document.getElementById('npcChatOverlay');
    if (npcChatOverlay) {
      npcChatOverlay.addEventListener('click', (event) => {
        if (event.target === npcChatOverlay) {
          this.closeNpcDialog();
        }
      });
    }
    const npcOverlay = document.getElementById('npcOverlay');
    if (npcOverlay) {
      npcOverlay.addEventListener('click', (event) => {
        if (event.target === npcOverlay) {
          this.closeNpcDialog();
        }
      });
    }
    document.getElementById('respawnBtn').onclick = () => {
      this.keys = {};
      document.getElementById('gameOverOverlay').classList.add('hidden');
      this.notifyLifecycle('onRespawn');
      if (this.state.tutorial.active) {
        this.startNewRun(false, true);
        return;
      }
      this.queueAction('respawn');
    };
    const victoryKeepBtn = document.getElementById('victoryKeepExploringBtn');
    if (victoryKeepBtn) {
      victoryKeepBtn.onclick = () => {
        document.getElementById('victoryOverlay').classList.add('hidden');
        this.setPaused(false);
        if (multiplayerClient.role === 'host') {
          this.postToWorker({ 'type': 'mp_victory_resumed' });
        }
      };
    }
    const victoryNewRunBtn = document.getElementById('victoryNewRunBtn');
    if (victoryNewRunBtn) {
      victoryNewRunBtn.onclick = () => {
        document.getElementById('victoryOverlay').classList.add('hidden');
        this.setPaused(false);
        this.onNewRun();
      };
    }
    const loreCloseBtn = document.getElementById('loreCloseBtn');
    if (loreCloseBtn) {
      loreCloseBtn.onclick = () => this.closeLoreModal();
    }
    const loreOverlay = document.getElementById('loreOverlay');
    if (loreOverlay) {
      loreOverlay.onclick = (e) => {
        if (e.target === loreOverlay) {
          this.closeLoreModal();
        }
      };
    }
    document.getElementById('spellBtn').onclick = () => {
      this.tryCastSpell();
      document.getElementById('spellBtn').blur();
    };
    document.getElementById('cycleSpellBtn').onclick = () => {
      this.cycleActiveSpell();
      document.getElementById('cycleSpellBtn').blur();
    };
    document.getElementById('potionBtn').onclick = () => {
      this.queueAction('drinkPotion');
    };
    const manaPotionBtn = document.getElementById('manaPotionBtn');
    if (manaPotionBtn) {
      manaPotionBtn.onclick = () => {
        this.queueAction('drinkManaPotion');
      };
    }
  }

  /** @param {!Event} e */
  handleKeyDown(e) {
    const ke = /** @type {!KeyboardEvent} */ (e);
    if (this.listeningKeyBindActionId) {
      ke.preventDefault();
      ke.stopPropagation();
      const actionId = this.listeningKeyBindActionId;
      this.listeningKeyBindActionId = null;
      if (ke.code !== 'Escape') {
        this.setKeyBinding(actionId, ke.code);
      } else {
        this.renderKeyBindingsSettings();
      }
      return;
    }
    if (ke.target && (/** @type {!HTMLElement} */ (ke.target)).tagName === 'INPUT') {
      return;
    }
    const code = ke.code;
    if ((ke.ctrlKey || ke.metaKey) && code === 'KeyS') {
      ke.preventDefault();
      this.saveGame();
      return;
    }
    const gameOverOverlay = document.getElementById('gameOverOverlay');
    if (gameOverOverlay && !gameOverOverlay.classList.contains('hidden')) {
      return;
    }
    this.keys[code] = true;
    this.shiftDown = Boolean(ke.shiftKey);
    if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
      if (!ke.ctrlKey && !ke.metaKey && !ke.altKey) {
        ke.preventDefault();
      }
    }
    if (this.isLoreModalOpen() && (code === 'Escape' || code === this.keyBindings['interact'] || code === CONTROL_OPTIONS.npc_modal_close_shortcut)) {
      ke.preventDefault();
      this.closeLoreModal();
      return;
    }
    if (npcPanel.isOpen() && code === CONTROL_OPTIONS.npc_modal_close_shortcut) {
      ke.preventDefault();
      this.closeNpcDialog();
    } else if (code === this.keyBindings['attack']) {
      ke.preventDefault();
      this.lastHeldAttackAt = Date.now();
      const { aimX, aimY } = this.getKeyboardAimVector();
      this.queueDirectionalMeleeAttack(aimX, aimY);
    } else if (code === 'Digit1' || code === this.keyBindings['drinkPotion']) {
      this.queueAction('drinkPotion');
    } else if (code === 'Digit2' || code === this.keyBindings['drinkManaPotion']) {
      this.queueAction('drinkManaPotion');
    } else if (code === this.keyBindings['cycleSpell']) {
      ke.preventDefault();
      this.cycleActiveSpell();
    } else if (code === this.keyBindings['castNova'] || (this.keyBindings['castNova'] === 'Comma' && (ke.key === ',' || ke.key === '<'))) {
      ke.preventDefault();
      this.tryCastSpecificSpell(SPELL_FROST_NOVA, {});
    } else if (code === this.keyBindings['castFireball'] || (this.keyBindings['castFireball'] === 'Period' && (ke.key === '.' || ke.key === '>'))) {
      ke.preventDefault();
      this.tryCastSpecificSpell(SPELL_FIREBALL, this.getSpellCastTargetParams());
    } else if (code === this.keyBindings['toggleInventory']) {
      this.toggleInventory();
    } else if (code === this.keyBindings['toggleDoor']) {
      this.queueAction('toggleObject');
    } else if (code === this.keyBindings['interact']) {
      const p = this.state.getPlayer();
      const npc = p ? this.findNpcNear(p.x, p.y, 80) : null;
      if (npc) {
        this.openNpcDialog(npc);
      } else {
        const lectern = p ? this.findTileObjectNear('lectern', p.x, p.y, 80) : null;
        if (lectern && lectern.loreId) {
          this.openLoreModal(lectern.loreId);
        } else {
          const lever = p ? this.findTileObjectNear('lever', p.x, p.y, LEVER_TRIGGER_RANGE) : null;
          if (lever && !lever.isOpen) {
            this.queueAction('toggleObject', { targetX: lever.x, targetY: lever.y });
          }
        }
      }
    } else if (code === this.keyBindings['focusChat'] || code === 'NumpadEnter') {
      ke.preventDefault();
      chatPanel.focusInput();
    }
  }

  /** @param {!Event} e */
  handleKeyUp(e) {
    const ke = /** @type {!KeyboardEvent} */ (e);
    if (ke.code === this.keyBindings['attack']) {
      ke.preventDefault();
    }
    this.keys[ke.code] = false;
    this.shiftDown = Boolean(ke.shiftKey);
    if (!this.isAttackModifierDown()) {
      this.lastHeldAttackAt = 0;
    }
  }

  /**
   * @param {number} clientX
   * @param {number} clientY
   */
  updatePointerPosition(clientX, clientY) {
    const rect = this.renderer.canvas.getBoundingClientRect();
    this.mouse.x = clientX - rect.left;
    this.mouse.y = clientY - rect.top;
    this.mouse.hasPosition = true;
    if (this.mouse.leftDown) {
      this.framesSinceMoveInput = 0;
    }
  }

  /** @param {!Event} e */
  handleMouseMove(e) {
    const me = /** @type {!MouseEvent} */ (e);
    this.shiftDown = Boolean(me.shiftKey);
    this.updatePointerPosition(me.clientX, me.clientY);
  }

  /**
   * @param {number} worldX
   * @param {number} worldY
   */
  handleRightMouseDown(worldX, worldY) {
    this.mouse.rightDown = true;
    this.tryCastSpell({ targetX: worldX, targetY: worldY });
  }

  /**
   * Loads the last selected active spell from `localStorage`.
   * @return {?string}
   */
  loadActiveSpell() {
    try {
      const saved = gameStorage.getItem('drpg_active_spell');
      return saved ? saved : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Updates and persists the selected active spell to `localStorage`.
   * @param {?string} spellId
   */
  setActiveSpell(spellId) {
    this.activeSpell = spellId;
    try {
      if (spellId) {
        gameStorage.setItem('drpg_active_spell', spellId);
      } else {
        gameStorage.removeItem('drpg_active_spell');
      }
    } catch (e) { }
  }

  /**
   * Returns the UI's currently selected spell for `player`, defaulting to their first known spell.
   * @param {!Player} player
   * @return {?string}
   */
  getActiveSpell(player) {
    if (player.spells.knownSpells.length === 0) {
      this.activeSpell = null;
      return null;
    }
    if (!this.activeSpell || !player.spells.knownSpells.includes(this.activeSpell)) {
      this.activeSpell = player.spells.knownSpells[0];
    }
    return this.activeSpell;
  }

  /**
   * Returns world-space target coordinates under the mouse cursor if available, or an empty object.
   * @return {!Object}
   */
  getSpellCastTargetParams() {
    if (this.mouse.hasPosition) {
      return {
        targetX: this.mouse.x + this.renderer.camera.x,
        targetY: this.mouse.y + this.renderer.camera.y
      };
    }
    return {};
  }

  /**
   * Queues a spell cast if the player has enough mana, otherwise flashes the mana orb once.
   * @param {{ targetX: (number|undefined), targetY: (number|undefined) }=} params Optional world-space cast target coordinates (`targetX`, `targetY`).
   */
  tryCastSpell(params = {}) {
    const player = this.state.getPlayer();
    if (!player) {
      return;
    }
    const activeSpell = this.getActiveSpell(player);
    if (!activeSpell) {
      return;
    }
    this.tryCastSpecificSpell(activeSpell, params);
  }

  /**
   * Queues casting `spellId` if the player knows it and has enough mana, otherwise flashes the mana orb once.
   * @param {string} spellId
   * @param {!Object} params
   */
  tryCastSpecificSpell(spellId, params) {
    const player = this.state.getPlayer();
    if (!player || !spellId || !player.spells.knownSpells.includes(spellId)) {
      return;
    }
    if (player.spellCooldowns[spellId] > 0) {
      return;
    }
    const manaCost = getSpellManaCost(spellId, player.spells.getSpellLevel(spellId));
    if (manaCost > getEffectiveStats(player).maxMp) {
      this.heroQuoteToFloatingText(HERO_QUOTES['MAX_MANA_TOO_LOW']);
      this.flashManaOrbBorder();
      return;
    }
    if (player.mp < manaCost) {
      this.flashManaOrbBorder();
      return;
    }

    this.queueAction('castSpell', Object.assign({ spell: spellId }, params));
  }

  flashManaOrbBorder() {
    const manaOrb = /** @type {?HTMLElement} */ (document.querySelector('.mana-orb'));
    if (!manaOrb) {
      return;
    }
    manaOrb.classList.remove('depleted-flash');
    void manaOrb.offsetWidth;
    manaOrb.classList.add('depleted-flash');
  }

  /**
   * @param {number} worldX
   * @param {number} worldY
   * @param {boolean=} forceAttack
   */
  handleLeftMouseDown(worldX, worldY, forceAttack = false) {
    if (forceAttack) {
      this.mouse.leftDown = true;
      this.lastHeldAttackAt = Date.now();
      this.queueAction('attackMelee', { targetX: worldX, targetY: worldY });
      return;
    }
    const p = this.state.getPlayer();
    const clickedNpc = this.findNpcNear(worldX, worldY, 32);
    if (clickedNpc && p && Math.hypot(clickedNpc['x'] - p.x, clickedNpc['y'] - p.y) <= 80) {
      this.openNpcDialog(clickedNpc);
      return;
    }
    const clickedLectern = this.findTileObjectNear('lectern', worldX, worldY, 32);
    if (clickedLectern && clickedLectern.loreId && p && Math.hypot(clickedLectern.x - p.x, clickedLectern.y - p.y) <= 80) {
      this.openLoreModal(clickedLectern.loreId);
      return;
    }
    const clickedLever = this.findTileObjectNear('lever', worldX, worldY, 32);
    if (clickedLever && !clickedLever.isOpen && p && Math.hypot(clickedLever.x - p.x, clickedLever.y - p.y) <= LEVER_TRIGGER_RANGE) {
      this.queueAction('toggleObject', { targetX: clickedLever.x, targetY: clickedLever.y });
      return;
    }
    const inRangeEnemy = this.findEnemyInMeleeRangeAt(worldX, worldY);
    if (inRangeEnemy) {
      this.mouse.leftDown = true;
      this.lastHeldAttackAt = Date.now();
      this.queueAction('attackMelee', { targetX: worldX, targetY: worldY });
      return;
    }
    this.mouse.leftDown = true;
    this.framesSinceMoveInput = 0;
    this.queueAction('moveTarget', { targetX: worldX, targetY: worldY });
  }

  /**
   * Returns an enemy near `(worldX, worldY)` if it is also within melee strike range of the player.
   * @param {number} worldX
   * @param {number} worldY
   * @return {?Object}
   */
  findEnemyInMeleeRangeAt(worldX, worldY) {
    const player = this.state.getPlayer();
    const enemy = this.findEnemyNear(worldX, worldY, 36);
    if (!player || !enemy) {
      return null;
    }
    const desiredDistance = SWORD_REACH - 10;
    return Math.hypot(enemy.x - player.x, enemy.y - player.y) <= desiredDistance ? enemy : null;
  }

  /**
   * Returns true while holding the primary mouse/touch button over an in-range enemy.
   * @return {boolean}
   */
  isHoldingMouseAttackOnEnemy() {
    if (!this.mouse.leftDown) {
      return false;
    }
    const worldX = this.mouse.x + this.renderer.camera.x;
    const worldY = this.mouse.y + this.renderer.camera.y;
    return Boolean(this.findEnemyInMeleeRangeAt(worldX, worldY));
  }

  /** @return {boolean} */
  isAttackModifierDown() {
    return this.shiftDown || Boolean(this.keys[this.keyBindings['attack']]);
  }

  /** @param {!Event} e */
  handleMouseDown(e) {
    if (this.dismissInventoryOnSmallScreen()) {
      return;
    }
    const me = /** @type {!MouseEvent} */ (e);
    this.shiftDown = Boolean(me.shiftKey);
    this.updatePointerPosition(me.clientX, me.clientY);
    const worldX = this.mouse.x + this.renderer.camera.x;
    const worldY = this.mouse.y + this.renderer.camera.y;
    if (me.button === 2) {
      this.handleRightMouseDown(worldX, worldY);
    } else if (me.button === 0) {
      this.handleLeftMouseDown(worldX, worldY, this.isAttackModifierDown());
    }
  }

  /** @param {!Event} e */
  handleMouseUp(e) {
    const me = /** @type {!MouseEvent} */ (e);
    if (me.button === 0) {
      this.mouse.leftDown = false;
      this.lastHeldAttackAt = 0;
    } else if (me.button === 2) {
      this.mouse.rightDown = false;
    }
  }

  /** @param {!Event} e */
  handleTouchStart(e) {
    const te = /** @type {!TouchEvent} */ (e);
    if (!te.touches || te.touches.length === 0) {
      return;
    }
    te.preventDefault();
    if (this.dismissInventoryOnSmallScreen()) {
      return;
    }
    const touch = te.touches[0];
    this.updatePointerPosition(touch.clientX, touch.clientY);
    const worldX = this.mouse.x + this.renderer.camera.x;
    const worldY = this.mouse.y + this.renderer.camera.y;
    const now = Date.now();
    const isDoubleTap = te.touches.length === 1 &&
      (now - this.lastTouchTap.time) <= 300 &&
      Math.hypot(touch.clientX - this.lastTouchTap.clientX, touch.clientY - this.lastTouchTap.clientY) <= 32;
    if (isDoubleTap) {
      this.lastTouchTap.time = 0;
      this.tryCastSpell({ targetX: worldX, targetY: worldY });
      return;
    }
    this.lastTouchTap = { time: now, clientX: touch.clientX, clientY: touch.clientY };
    this.handleLeftMouseDown(worldX, worldY, this.isAttackModifierDown());
  }

  /** @param {!Event} e */
  handleTouchMove(e) {
    const te = /** @type {!TouchEvent} */ (e);
    if (!te.touches || te.touches.length === 0) {
      return;
    }
    te.preventDefault();
    if (this.dismissInventoryOnSmallScreen()) {
      return;
    }
    const touch = te.touches[0];
    this.updatePointerPosition(touch.clientX, touch.clientY);
  }

  /** @param {!Event} e */
  handleTouchEnd(e) {
    const te = /** @type {!TouchEvent} */ (e);
    if (!te.touches || te.touches.length === 0) {
      this.mouse.leftDown = false;
      this.lastHeldAttackAt = 0;
    }
  }

  closeNearbyDoors() {
    this.queueAction('toggleObject');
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
      helpTabFormula.appendChild(functionToDomElement(computeMeleeDamage));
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

  /**
   * Wires tab switching inside the Settings modal between Sound & Graphics and Key Bindings.
   */
  bindSettingsTabs() {
    const soundGraphicsBtn = document.getElementById('settingsSoundGraphicsTabBtn');
    const keyBindingsBtn = document.getElementById('settingsKeyBindingsTabBtn');
    const soundGraphicsTab = document.getElementById('settingsTabSoundGraphics');
    const keyBindingsTab = document.getElementById('settingsTabKeyBindings');
    if (soundGraphicsBtn && keyBindingsBtn && soundGraphicsTab && keyBindingsTab) {
      soundGraphicsBtn.addEventListener('click', () => {
        soundGraphicsBtn.classList.add('active');
        keyBindingsBtn.classList.remove('active');
        soundGraphicsTab.classList.remove('hidden');
        keyBindingsTab.classList.add('hidden');
      });
      keyBindingsBtn.addEventListener('click', () => {
        keyBindingsBtn.classList.add('active');
        soundGraphicsBtn.classList.remove('active');
        keyBindingsTab.classList.remove('hidden');
        soundGraphicsTab.classList.add('hidden');
      });
    }
  }

  getSaveKey() {
    const testMode = UrlUtilities.getQueryParameter('test');
    if (testMode === 'auto') {
      return null;
    }
    if (testMode === 'manual') {
      return 'drpg_save_manual_v1';
    }
    return 'drpg_save_v1';
  }

  saveGame(silent = false) {
    if (this.state.tutorial.active) {
      return;
    }
    if (multiplayerClient.role === 'guest') {
      if (!silent) {
        this.heroQuoteToFloatingText(HERO_QUOTES['GUEST_CANNOT_SAVE']);
      }
      return;
    }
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
    if (!this.inProcessWorker && this.workerBridge) {
      this.postToWorker({
        'type': 'request_save',
        'silent': silent,
        'inventoryOpen': inventoryOpen
      });
      return;
    }
    const state = this.serializeSaveStateLocally(inventoryOpen);
    this.writeSaveState(saveKey, state, silent);
  }

  /**
   * Writes `state` to `localStorage` under `saveKey` and shows a save confirmation if not silent.
   * @param {string} saveKey
   * @param {!Object} state
   * @param {boolean} silent
   */
  writeSaveState(saveKey, state, silent) {
    try {
      gameStorage.setItem(saveKey, JSON.stringify(state));
      if (!silent) {
        const msg = 'Game Saved!';
        const player = this.state.getPlayer();
        if (player) {
          this.renderer.getFloatingTexts(player.floor).push(new FloatingText(player.x, player.y - 28, msg, USE_TEST_DUNGEON ? '#fbbf24' : '#38bdf8'));
        }
      }
    } catch (e) {
      console.error('[saveGame]', e);
    }
  }

  onRequestFloorChange(direction) {
    return this.multiplayerSession.requestFloorChange(direction);
  }

  onRemotePlayerFloorChange(remotePlayer) {
    this.multiplayerSession.onRemotePlayerFloorChange(remotePlayer);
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
    const raw = gameStorage.getItem(saveKey);
    if (!raw) {
      return false;
    }
    const state = JSON.parse(raw);
    this.applyLoadedState(state);
    return true;
  }

  applyLoadedState(state) {
    this.multiplayerSessionEnded = false;
    this.wantEnemyPaths = gameStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.renderer.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    /** @type {number} */
    this.graphicsQuality = this.loadGraphicsQuality();
    /** @type {string} */
    this.screenType = ScreenType.WIDE_SCREEN;
    /** @type {!Object<string, string>} */
    this.keyBindings = this.loadKeyBindings();
    /** @type {?string} */
    this.listeningKeyBindActionId = null;
    this.renderer.graphicsQuality = this.graphicsQuality;
    /** @type {boolean} */
    this.halfResolution = gameStorage.getItem('drpg_half_resolution') === 'true';
    /** @type {boolean} */
    this.autoAttack = this.loadAutoAttackSetting();
    this.renderer.renderScale = this.halfResolution ? 0.5 : 1;
    this.initDebugPanel();
    messageLog.clear();
    this.renderer.floatingTexts.clear();
    document.getElementById('gameOverOverlay').classList.add('hidden');
    const victoryOverlay = document.getElementById('victoryOverlay');
    if (victoryOverlay) {
      victoryOverlay.classList.add('hidden');
    }

    this.state.loadSaveState(state, this.state.localPlayerId);
    if (this.user.isSignedIn() && this.state.localPlayerId !== this.user.email) {
      const email = /** @type {string} */ (this.user.email);
      const previousId = this.state.localPlayerId;
      const localPlayer = this.state.players.get(previousId);
      if (localPlayer && !this.state.players.has(email)) {
        this.state.players.delete(previousId);
        localPlayer.id = email;
        this.state.players.set(email, localPlayer);
      }
      this.state.disconnectedPlayers.delete(email);
      this.state.localPlayerId = email;
    }
    if (multiplayerClient.role === 'guest') {
      this.terminateWorkerBridge();
    } else {
      this.workerTickInFlight = false;
      this.pendingWorkerDt = 0;
      this.pendingWorkerActions = {};
      this.postToWorker({
        'type': 'load_state',
        'state': this.state.serializeSaveStateLocally(Boolean(state.inventoryOpen)),
        'localPlayerId': this.state.localPlayerId
      });
    }
    multiplayerClient.setLocalPlayerId(this.state.localPlayerId);
    this.renderer.floatingTexts.clear();
    this.bakeTorchLights();
    this.setInventoryOpen(Boolean(state.inventoryOpen));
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
    this.wantEnemyPaths = gameStorage.getItem('drpg_show_enemy_paths') === 'true';
    this.renderer.showEnemyPaths = USE_TEST_DUNGEON && this.wantEnemyPaths;
    /** @type {number} */
    this.graphicsQuality = this.loadGraphicsQuality();
    /** @type {string} */
    this.screenType = ScreenType.WIDE_SCREEN;
    /** @type {!Object<string, string>} */
    this.keyBindings = this.loadKeyBindings();
    /** @type {?string} */
    this.listeningKeyBindActionId = null;
    this.renderer.graphicsQuality = this.graphicsQuality;
    /** @type {boolean} */
    this.halfResolution = gameStorage.getItem('drpg_half_resolution') === 'true';
    /** @type {boolean} */
    this.autoAttack = this.loadAutoAttackSetting();
    this.renderer.renderScale = this.halfResolution ? 0.5 : 1;
    this.initDebugPanel();
    messageLog.clear();
    this.renderer.floatingTexts.clear();
    document.getElementById('gameOverOverlay').classList.add('hidden');
    const victoryOverlay = document.getElementById('victoryOverlay');
    if (victoryOverlay) {
      victoryOverlay.classList.add('hidden');
    }
  }

  /**
   * @param {boolean} useTestDungeon
   * @param {boolean=} isTutorial
   */
  startNewRun(useTestDungeon, isTutorial = false) {
    if (typeof useTestDungeon !== 'boolean') {
      throw new Error('startNewRun: useTestDungeon (boolean) is required');
    }
    this.multiplayerSessionEnded = false;
    const startingFloorNumber = useTestDungeon
      ? (TEST_START_LVL !== null ? TEST_START_LVL : MAX_FLOOR_NUMBER)
      : (isTutorial ? 1 : 0);
    if (multiplayerClient.role !== null || multiplayerClient.socket !== null) {
      multiplayerClient.disconnect();
    }
    this.multiplayerSession.reset();
    this.pendingActions = [];
    this.lastMoveState = { moveX: 0, moveY: 0, isMaintainingDesignatedMoveTarget: false };
    this.lastActionFlushAt = 0;
    this.deathHandledForGuest = false;
    this.resetUiForNewRun();
    this.state.clear();
    this.state.tutorial.active = isTutorial;
    this.workerTickInFlight = false;
    this.pendingWorkerDt = 0;
    this.pendingWorkerActions = {};
    this.postToWorker({ 'type': 'clear' });
    const localPlayer = new Player(0, 0, this.state.localPlayerId);
    if (isTutorial) {
      localPlayer.inventoryData.equipped['weapon'] = null;
      localPlayer.gold = 0;
    } else if (useTestDungeon) {
      localPlayer.inventoryData.equipped['weapon'] = createOpTestSword();
      if (TEST_START_LVL !== null) {
        collectLootItem(localPlayer, new LootItem(0, 0, 'spellbook_townportal', 1));
      }
    }
    localPlayer.floor = startingFloorNumber;
    localPlayer.maxFloorReached = Math.max(localPlayer.maxFloorReached || 0, startingFloorNumber);
    this.state.players.set(this.state.localPlayerId, localPlayer);
    this.multiplayerSession.updateHostPlayersTable();
    this.postToWorker({
      'type': 'start_new_run',
      'state': this.state.serializeSaveStateForNetwork(),
      'localPlayerId': this.state.localPlayerId,
      'startingFloorNumber': startingFloorNumber
    });
    const startPlayer = this.state.getPlayer();
    if (startPlayer) {
      this.setCamera(startPlayer.x, startPlayer.y);
    }
    multiplayerClient.clearStartingLinkState();
    this.updateHeadsUpDisplay();
    if (isTutorial) {
      this.heroQuoteToFloatingText(HERO_QUOTES['TUTORIAL_START']);
      messageLog.flashTutorial();
    } else if (startingFloorNumber === 0) {
      this.heroQuoteToFloatingText(HERO_QUOTES['WELCOME_TO_TOWN']);
    }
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
    const player = this.state.getPlayer();
    if (!player || !this.state.floorStates.has(player.floor)) {
      return null;
    }
    const enemies = this.state.getFloorState(player.floor).enemies;
    let best = null;
    let bestDist = maxDist;
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      const dist = Math.hypot(enemy.x - wx, enemy.y - wy);
      if (dist <= bestDist) {
        best = enemy;
        bestDist = dist;
      }
    }
    return best;
  }

  cycleActiveSpell() {
    const player = this.state.getPlayer();
    if (!player || !player.spells || player.spells.knownSpells.length < 2) {
      return;
    }
    const knownSpells = player.spells.knownSpells;
    const current = this.getActiveSpell(player);
    const idx = current ? knownSpells.indexOf(current) : -1;
    const nextSpell = knownSpells[(idx + 1) % knownSpells.length];
    this.setActiveSpell(nextSpell);
    const label = getSpellDisplayName(nextSpell);
    this.addFloatingTextAboveLocalPlayer(`Active: ${label}`, '#38bdf8', 1.0);
    this.updateHeadsUpDisplay();
  }

  /**
   * @param {boolean} isOpen
   */
  /** @return {boolean} */
  isInventoryOpen() {
    const inventoryBody = document.getElementById('inventoryBody');
    return Boolean(inventoryBody && !inventoryBody.classList.contains('hidden'));
  }

  /** @return {boolean} */
  dismissInventoryOnSmallScreen() {
    if (this.screenType === ScreenType.WIDE_SCREEN || !this.isInventoryOpen()) {
      return false;
    }
    this.setInventoryOpen(false);
    return true;
  }

  setInventoryOpen(isOpen) {
    inventory.setOpen(isOpen);
  }

  toggleInventory() {
    inventory.toggle();
  }

  renderInventory() {
    const player = this.state.getPlayer();
    inventory.render(player.inventoryData.items, player.spells.knownSpells, player.inventoryData.equipped, player.spells.spellLevels, player.gold);
    heroStatsPanel.syncWithInventory(player);
  }

  unequipSlot(slot) {
    this.queueAction('unequipSlot', { slot });
  }

  dropInventoryItem(index) {
    this.queueAction('dropInventoryItem', { index });
  }

  destroyInventoryItem(index) {
    this.queueAction('destroyInventoryItem', { index });
  }

  consumeInventoryItem(index) {
    this.queueAction('consumeInventoryItem', { index });
  }

  drinkPotion() {
    this.queueAction('drinkPotion');
  }

  /** @param {boolean} paused */
  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) {
      this.keys = {};
      this.mouse.leftDown = false;
      this.mouse.rightDown = false;
    }
    if (this.workerBridge && !this.inProcessWorker && multiplayerClient.role !== 'guest') {
      this.postToWorker({ 'type': 'set_paused', 'paused': this.paused });
    }
  }

  loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.renderer.lastTime) / 1000 || 0.016);
    this.renderer.lastTime = timestamp;

    this.profiler.recordStart();
    if (!this.multiplayerSessionEnded) {
      if (!this.paused) {
        this.update(dt);
      }
      this.profiler.recordAfterUpdate();
      this.render();
    }
    this.profiler.recordEnd(timestamp, this.fpsLabel);
    this.musicDebugPanel.update();

    requestAnimationFrame((ts) => {
      this.loop(ts);
    });
  }

  /**
   * Loads custom key bindings from localStorage, falling back to DEFAULT_KEY_BINDINGS.
   * @return {!Object<string, string>}
   */
  loadKeyBindings() {
    const bindings = Object.assign({}, DEFAULT_KEY_BINDINGS);
    try {
      const raw = gameStorage.getItem('drpg_key_bindings');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (let i = 0; i < KEY_BINDING_DEFS.length; i++) {
            const id = KEY_BINDING_DEFS[i].id;
            if (typeof parsed[id] === 'string' && parsed[id].length > 0) {
              bindings[id] = parsed[id];
            }
          }
        }
      }
    } catch (err) {
      // Ignore malformed localStorage data.
    }
    return bindings;
  }

  /**
   * Assigns `code` to `actionId`, swapping if another action already uses `code`, and persists.
   * @param {string} actionId
   * @param {string} code
   */
  setKeyBinding(actionId, code) {
    if (!actionId || !code || !(actionId in this.keyBindings)) {
      return;
    }
    const previousCode = this.keyBindings[actionId];
    for (let i = 0; i < KEY_BINDING_DEFS.length; i++) {
      const otherId = KEY_BINDING_DEFS[i].id;
      if (otherId !== actionId && this.keyBindings[otherId] === code) {
        this.keyBindings[otherId] = previousCode;
      }
    }
    this.keyBindings[actionId] = code;
    gameStorage.setItem('drpg_key_bindings', JSON.stringify(this.keyBindings));
    this.renderKeyBindingsSettings();
  }

  resetKeyBindings() {
    this.listeningKeyBindActionId = null;
    this.keyBindings = Object.assign({}, DEFAULT_KEY_BINDINGS);
    gameStorage.removeItem('drpg_key_bindings');
    this.renderKeyBindingsSettings();
  }

  renderKeyBindingsSettings() {
    const listEl = document.getElementById('settingsKeyBindingsList');
    if (!listEl) {
      return;
    }
    listEl.textContent = '';
    for (let i = 0; i < KEY_BINDING_DEFS.length; i++) {
      const def = KEY_BINDING_DEFS[i];
      const row = document.createElement('div');
      row.className = 'settings-keybind-row';

      const labelEl = document.createElement('span');
      labelEl.textContent = def.label;
      row.appendChild(labelEl);

      const btn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
      btn.type = 'button';
      const isListening = this.listeningKeyBindActionId === def.id;
      btn.className = isListening ? 'hud-btn settings-keybind-btn listening' : 'hud-btn settings-keybind-btn';
      btn.textContent = isListening ? 'Press a key...' : formatKeyCode(this.keyBindings[def.id]);
      btn.onclick = () => {
        this.listeningKeyBindActionId = def.id;
        this.renderKeyBindingsSettings();
        btn.blur();
      };
      row.appendChild(btn);
      listEl.appendChild(row);
    }
  }

  updateScreenType() {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const height = typeof window !== 'undefined' ? window.innerHeight : 800;
    this.applyScreenType(width, height);
  }

  /**
   * Updates `screenType` on game, renderer, and `#gameRoot` for `(width, height)`.
   * @param {number} width
   * @param {number} height
   */
  applyScreenType(width, height) {
    const screenType = computeScreenType(width, height);
    this.screenType = screenType;
    this.renderer.screenType = screenType;
    const root = typeof document !== 'undefined'
      ? /** @type {?HTMLElement} */ (document.getElementById('gameRoot'))
      : null;
    if (root) {
      root.dataset['screenType'] = screenType;
    }
    this.updateHeadsUpDisplay();
  }

  /**
   * Loads the GraphicsQuality tier from localStorage (defaults to GraphicsQuality.BEST).
   * @return {number}
   */
  loadGraphicsQuality() {
    const raw = gameStorage.getItem('drpg_graphics_quality');
    if (raw === null) {
      return GraphicsQuality.BEST;
    }
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      return GraphicsQuality.BEST;
    }
    return Math.max(GraphicsQuality.LOWEST, Math.min(GraphicsQuality.BEST, parsed));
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
      gameStorage.setItem('drpg_show_enemy_paths', String(this.wantEnemyPaths));
    });

    const text = document.createElement('span');
    text.textContent = 'Show enemy paths';

    label.appendChild(checkbox);
    label.appendChild(text);
    panel.appendChild(label);
    document.body.appendChild(panel);

    this.musicDebugPanel.initialize();
  }

  endSessionToBlankScreen() {
    this.multiplayerSessionEnded = true;
    this.pendingActions = [];
    this.lastMoveState = { moveX: 0, moveY: 0, isMaintainingDesignatedMoveTarget: false };
    this.lastActionFlushAt = 0;
    this.deathHandledForGuest = false;
    this.state.clear();
    this.terminateWorkerBridge();
    this.renderer.floatingTexts.clear();
    if (this.renderer.context && this.renderer.canvas) {
      this.renderer.context.fillStyle = '#07090e';
      this.renderer.context.fillRect(0, 0, this.renderer.canvas.width, this.renderer.canvas.height);
    }
    multiplayerClient.openModal('join');
    multiplayerClient.setStatus('Host ended the session.', true);
  }

  /**
   * @param {!Player} player
   */
  onVictory(player) {
    this.setPaused(true);
    const messageEl = document.getElementById('victoryMessage');
    if (messageEl) {
      messageEl.textContent = FINAL_QUEST_VICTORY_MESSAGE;
    }
    const statsEl = document.getElementById('victoryStats');
    if (statsEl) {
      statsEl.textContent = `Level ${player.level} • Kills: ${player.kills} • Gold: ${player.gold}`;
    }
    const isGuest = multiplayerClient.role === 'guest';
    const victoryActions = document.getElementById('victoryActions');
    if (victoryActions) {
      victoryActions.classList.toggle('hidden', isGuest);
      victoryActions.style.display = isGuest ? 'none' : '';
    }
    const victoryGuestStatus = document.getElementById('victoryGuestStatus');
    if (victoryGuestStatus) {
      victoryGuestStatus.classList.toggle('hidden', !isGuest);
    }
    const victoryOverlay = document.getElementById('victoryOverlay');
    if (victoryOverlay) {
      victoryOverlay.classList.remove('hidden');
    }
    this.notifyLifecycle('onVictory', {
      floor: player.floor ?? 0,
      level: player.level,
      kills: player.kills,
      gold: player.gold
    });
  }

  /**
   * Hides the victory overlay and unpauses when the host resumes play.
   */
  onVictoryResumed() {
    const victoryOverlay = document.getElementById('victoryOverlay');
    if (victoryOverlay) {
      victoryOverlay.classList.add('hidden');
    }
    this.setPaused(false);
  }

  /**
   * @param {!Player} player
   */
  onHeroDied(player) {
    this.keys = {};
    let statsText = `Reached Floor ${player.floor ?? 0} • Level ${player.level} • Kills: ${player.kills}`;
    if (!this.state.tutorial.active) {
      const lostSpellLevels = calculateSpellLevelsLostOnDeath(player.spells.knownSpells, player.spells.spellLevels);
      statsText += lostSpellLevels > 0
        ? ` • Lost ${lostSpellLevels} spell level${lostSpellLevels === 1 ? '' : 's'}`
        : ' • No spell levels lost';
    }
    document.getElementById('gameOverStats').textContent = statsText;
    document.getElementById('respawnBtn').textContent = this.state.tutorial.active ? 'Restart Tutorial' : 'Respawn in Town';
    document.getElementById('gameOverOverlay').classList.remove('hidden');
    this.notifyLifecycle('onHeroDeath', {
      floor: player.floor ?? 0,
      level: player.level,
      kills: player.kills,
      tutorial: this.state.tutorial.active
    });
  }

  /**
   * Queues a timestamped PlayerAction with the local player's current pose.
   * @param {string} type
   * @param {!Object=} payload
   */
  queueAction(type, payload = {}) {
    const player = this.state && this.state.players.size > 0 ? this.state.getPlayer() : null;
    const action = new PlayerAction({
      type,
      timestamp: Date.now(),
      locationX: player ? player.x : null,
      locationY: player ? player.y : null,
      facingAngle: player ? player.moveAngle : null
    });
    Object.assign(action, payload);
    this.pendingActions.push(action);
    this.playSoundForAction(type);
  }

  /**
   * Binds audio unlock, the HUD mute button, and the Settings sound checkbox.
   */
  bindSoundControls() {
    soundManager.bindUnlockOnUserGesture();
    this.syncSoundControls();
    const soundToggleBtn = /** @type {?HTMLButtonElement} */ (document.getElementById('soundToggleBtn'));
    if (soundToggleBtn) {
      soundToggleBtn.onclick = this.onSoundToggleClick.bind(this);
    }
    const settingSoundEnabled = /** @type {?HTMLInputElement} */ (document.getElementById('settingSoundEnabled'));
    if (settingSoundEnabled) {
      settingSoundEnabled.onchange = this.onSoundSettingChange.bind(this);
    }
    const settingMusicEnabled = /** @type {?HTMLInputElement} */ (document.getElementById('settingMusicEnabled'));
    if (settingMusicEnabled) {
      settingMusicEnabled.onchange = this.onMusicSettingChange.bind(this);
    }
  }

  /**
   * Synchronizes the HUD mute button and Settings checkboxes with soundManager.
   */
  syncSoundControls() {
    const enabled = soundManager.enabled;
    const settingSoundEnabled = /** @type {?HTMLInputElement} */ (document.getElementById('settingSoundEnabled'));
    if (settingSoundEnabled) {
      settingSoundEnabled.checked = enabled;
    }
    const settingMusicEnabled = /** @type {?HTMLInputElement} */ (document.getElementById('settingMusicEnabled'));
    if (settingMusicEnabled) {
      settingMusicEnabled.checked = soundManager.musicEnabled;
    }
    const soundToggleBtn = /** @type {?HTMLButtonElement} */ (document.getElementById('soundToggleBtn'));
    if (soundToggleBtn) {
      const muted = soundManager.isMuted();
      soundToggleBtn.textContent = muted ? '🔇' : '🔊';
      soundToggleBtn.title = muted ? 'Unmute All' : 'Mute All';
      soundToggleBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
  }

  /**
   * Toggles master mute for both sound effects and music from the top-bar button.
   */
  onSoundToggleClick() {
    soundManager.setMasterMuted(!soundManager.masterMuted);
    this.syncSoundControls();
  }

  /**
   * Applies an external host mute override and refreshes the HUD mute button.
   * @param {boolean} isMuted
   */
  setMutedByExternalHost(isMuted) {
    soundManager.setMutedByExternalHost(isMuted);
    this.syncSoundControls();
  }

  /**
   * Sets the user master mute state and refreshes the HUD mute button.
   * @param {boolean} isMuted
   */
  setMasterMuted(isMuted) {
    soundManager.setMasterMuted(isMuted);
    this.syncSoundControls();
  }

  /**
   * Updates sound effects state from the Settings checkbox.
   */
  onSoundSettingChange() {
    const settingSoundEnabled = /** @type {?HTMLInputElement} */ (document.getElementById('settingSoundEnabled'));
    if (settingSoundEnabled) {
      soundManager.setEnabled(settingSoundEnabled.checked);
    }
    this.syncSoundControls();
  }

  /**
   * Updates auto-attack state from the Settings checkbox and persists it.
   */
  onAutoAttackSettingChange() {
    const settingAutoAttack = /** @type {?HTMLInputElement} */ (document.getElementById('settingAutoAttack'));
    if (settingAutoAttack) {
      this.setAutoAttack(settingAutoAttack.checked);
    }
  }

  /**
   * Updates auto-attack state from the HUD checkbox and persists it.
   */
  onHudAutoAttackChange() {
    const hudAutoAttackCheckbox = /** @type {?HTMLInputElement} */ (document.getElementById('hudAutoAttackCheckbox'));
    if (hudAutoAttackCheckbox) {
      this.setAutoAttack(hudAutoAttackCheckbox.checked);
      hudAutoAttackCheckbox.blur();
    }
  }

  /**
   * Sets auto-attack state, persists it, and updates Settings + HUD checkbox.
   * @param {boolean} enabled
   */
  setAutoAttack(enabled) {
    this.autoAttack = Boolean(enabled);
    gameStorage.setItem('drpg_auto_attack', String(this.autoAttack));
    UrlUtilities.setQueryParameter('autoAttack', this.autoAttack ? '1' : '0');
    this.syncAutoAttackUi();
  }

  /**
   * Synchronizes the Settings checkbox and HUD auto-attack checkbox.
   */
  syncAutoAttackUi() {
    const settingAutoAttack = /** @type {?HTMLInputElement} */ (document.getElementById('settingAutoAttack'));
    if (settingAutoAttack) {
      settingAutoAttack.checked = this.autoAttack;
    }
    const hudAutoAttackCheckbox = /** @type {?HTMLInputElement} */ (document.getElementById('hudAutoAttackCheckbox'));
    if (hudAutoAttackCheckbox) {
      hudAutoAttackCheckbox.checked = this.autoAttack;
    }
  }

  /**
   * Updates background music state from the Settings checkbox.
   */
  onMusicSettingChange() {
    const settingMusicEnabled = /** @type {?HTMLInputElement} */ (document.getElementById('settingMusicEnabled'));
    if (settingMusicEnabled) {
      soundManager.setMusicEnabled(settingMusicEnabled.checked);
    }
    this.syncSoundControls();
  }

  /**
   * Plays immediate local audio feedback for queued player actions.
   * @param {string} type
   */
  playSoundForAction(type) {
    if (type === 'attackMelee') {
      soundManager.playSwordSwing();
    } else if (type === 'drinkPotion' || type === 'drinkManaPotion') {
      soundManager.playPotion();
    } else if (type === 'toggleObject') {
      soundManager.playDoor();
    } else if (type === 'buyShopItem' || type === 'sellInventoryItem' || type === 'upgradeItem') {
      soundManager.playGoldPickup();
    }
  }

  /**
   * Returns the current WASD/Arrow aim direction vector.
   * @return {{ aimX: number, aimY: number }}
   */
  getKeyboardAimVector() {
    let aimX = 0;
    let aimY = 0;
    if (this.keys[this.keyBindings['moveUp']] || this.keys['ArrowUp']) {
      aimY -= 1;
    }
    if (this.keys[this.keyBindings['moveDown']] || this.keys['ArrowDown']) {
      aimY += 1;
    }
    if (this.keys[this.keyBindings['moveLeft']] || this.keys['ArrowLeft']) {
      aimX -= 1;
    }
    if (this.keys[this.keyBindings['moveRight']] || this.keys['ArrowRight']) {
      aimX += 1;
    }
    return { aimX, aimY };
  }

  /**
   * Queues a melee attack aimed at the mouse cursor (if held) or keyboard aim vector.
   * @param {number} aimX
   * @param {number} aimY
   */
  queueDirectionalMeleeAttack(aimX, aimY) {
    if (this.mouse.leftDown) {
      this.queueAction('attackMelee', {
        targetX: this.mouse.x + this.renderer.camera.x,
        targetY: this.mouse.y + this.renderer.camera.y
      });
      return;
    }
    if (aimX !== 0 || aimY !== 0) {
      const p = this.state.getPlayer();
      if (p) {
        this.queueAction('attackMelee', {
          targetX: p.x + aimX * 64,
          targetY: p.y + aimY * 64
        });
        return;
      }
    }
    this.queueAction('attackMelee');
  }

  /**
   * Samples continuous movement state when active or changed, queueing a 'move' PlayerAction.
   */
  sampleMovementAction() {
    const { aimX, aimY } = this.getKeyboardAimVector();
    let moveX = aimX;
    let moveY = aimY;
    this.framesSinceMoveInput++;
    const attackHeld = Boolean(this.keys[this.keyBindings['attack']]);
    if (this.state.tutorial.active) {
      onTutorialMoveInput(
        this.state.tutorial,
        this.mouse.leftDown,
        attackHeld,
        (q) => this.heroQuoteToFloatingText(q)
      );
    }
    const isStandSlashing = attackHeld ||
      Boolean(this.mouse.leftDown && (this.isAttackModifierDown() || this.isHoldingMouseAttackOnEnemy()));
    if (isStandSlashing) {
      moveX = 0;
      moveY = 0;
    }
    const isMaintainingDesignatedMoveTarget = Boolean(this.mouse.leftDown && !isStandSlashing);
    const moveChanged = moveX !== this.lastMoveState.moveX ||
      moveY !== this.lastMoveState.moveY ||
      isMaintainingDesignatedMoveTarget !== this.lastMoveState.isMaintainingDesignatedMoveTarget;
    if (moveX !== 0 || moveY !== 0 || isMaintainingDesignatedMoveTarget || moveChanged) {
      this.lastMoveState = { moveX, moveY, isMaintainingDesignatedMoveTarget };
      const moveTarget = isMaintainingDesignatedMoveTarget
        ? { x: this.mouse.x + this.renderer.camera.x, y: this.mouse.y + this.renderer.camera.y }
        : null;
      this.queueAction('move', {
        moveX,
        moveY,
        moveTarget,
        isMaintainingDesignatedMoveTarget,
        framesSinceMoveInput: this.framesSinceMoveInput
      });
    }
    if (isStandSlashing) {
      const now = Date.now();
      if (now - this.lastHeldAttackAt >= 120) {
        this.lastHeldAttackAt = now;
        this.queueDirectionalMeleeAttack(aimX, aimY);
      }
    } else if (this.autoAttack) {
      this.maybeQueueAutoAttack();
    }
  }

  /**
   * Loads the auto-attack setting (URL query param overrides `localStorage`; 
   * defaults to true on mobile/portrait tablet).
   * @return {boolean}
   */
  loadAutoAttackSetting() {
    const urlValue = UrlUtilities.getQueryParameter('autoAttack');
    if (urlValue === '1' || urlValue === 'true') {
      gameStorage.setItem('drpg_auto_attack', 'true');
      return true;
    }
    if (urlValue === '0' || urlValue === 'false') {
      gameStorage.setItem('drpg_auto_attack', 'false');
      return false;
    }
    const stored = gameStorage.getItem('drpg_auto_attack');
    if (stored === 'true') {
      return true;
    }
    if (stored === 'false') {
      return false;
    }
    const screenType = computeWindowScreenType();
    return screenType === ScreenType.STANDING_PHONE ||
      screenType === ScreenType.LANDSCAPE_PHONE ||
      screenType === ScreenType.SMALL_WINDOW_PORTRAIT;
  }

  /**
   * Automatically queues a melee swing at the nearest enemy within `SWORD_REACH` when `autoAttack` is enabled.
   */
  maybeQueueAutoAttack() {
    const p = this.state.getPlayer();
    if (p.isDead || p.attackCooldown > 0) {
      return;
    }
    const now = Date.now();
    if (now - this.lastHeldAttackAt < 120) {
      return;
    }
    const floorState = this.state.getFloorState(p.floor);
    let nearestEnemy = null;
    let nearestDist = SWORD_REACH;
    const map = floorState.map;
    for (let i = 0; i < floorState.enemies.length; i++) {
      const enemy = floorState.enemies[i];
      const dist = Math.hypot(enemy.x - p.x, enemy.y - p.y);
      if (dist <= nearestDist && map.hasClearLine(p.x, p.y, enemy.x, enemy.y)) {
        nearestDist = dist;
        nearestEnemy = enemy;
      }
    }
    if (nearestEnemy) {
      this.lastHeldAttackAt = now;
      this.queueAction('attackMelee', {
        targetX: nearestEnemy.x,
        targetY: nearestEnemy.y
      });
    }
  }

  /**
   * @return {!Array<!PlayerAction>}
   */
  drainPendingActions() {
    this.sampleMovementAction();
    const actions = this.pendingActions;
    this.pendingActions = [];
    return actions;
  }

  /**
   * Coalesces consecutive 'move' actions into the latest one when ENABLE_ACTION_COALESCING is enabled.
   * @param {!Array<!PlayerAction>} actions
   * @return {!Array<!PlayerAction>}
   */
  coalesceActions(actions) {
    if (!ENABLE_ACTION_COALESCING || actions.length <= 1) {
      return actions;
    }
    const result = [];
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      const last = result.length > 0 ? result[result.length - 1] : null;
      if (action.type === 'move' && last && last.type === 'move') {
        result[result.length - 1] = action;
      } else {
        result.push(action);
      }
    }
    return result;
  }

  /**
   * Flushes guest actions every ACTION_BATCH_INTERVAL_MS, or immediately on discrete/stop actions.
   * @param {number} now
   * @return {boolean}
   */
  shouldFlushGuestActions(now) {
    if (this.pendingActions.length === 0) {
      return false;
    }
    if (now - this.lastActionFlushAt >= ACTION_BATCH_INTERVAL_MS) {
      return true;
    }
    for (let i = 0; i < this.pendingActions.length; i++) {
      const action = this.pendingActions[i];
      if (action.type !== 'move') {
        return true;
      }
      if (action.moveX === 0 && action.moveY === 0 && !action.isMaintainingDesignatedMoveTarget) {
        return true;
      }
    }
    return false;
  }

  /**
   * Loads the `useEngineWorker` preference (URL `?worker=0|1` > `localStorage` > default `true`).
   * @return {boolean}
   */
  loadUseEngineWorkerSetting() {
    const urlValue = UrlUtilities.getQueryParameter('worker');
    if (urlValue === '0' || urlValue === 'false') {
      gameStorage.setItem('drpg_use_engine_worker', 'false');
      return false;
    }
    if (urlValue === '1' || urlValue === 'true') {
      gameStorage.setItem('drpg_use_engine_worker', 'true');
      return true;
    }
    const stored = gameStorage.getItem('drpg_use_engine_worker');
    if (stored === 'false') {
      return false;
    }
    return true;
  }

  /**
   * Terminates the active Worker (if any) and clears pending tick state.
   */
  terminateWorkerBridge() {
    if (this.workerBridge && typeof this.workerBridge.terminate === 'function') {
      this.workerBridge.terminate();
    }
    this.workerBridge = null;
    this.inProcessWorker = false;
    this.workerTickInFlight = false;
    this.pendingWorkerDt = 0;
    this.pendingWorkerActions = {};
  }

  /**
   * Persists `useEngineWorker` to `localStorage` and URL, and hot-swaps the active engine bridge.
   * @param {boolean} enabled
   */
  setUseEngineWorker(enabled) {
    if (multiplayerClient.role === 'host') {
      multiplayerClient.disconnect();
    }
    this.useEngineWorker = enabled;
    gameStorage.setItem('drpg_use_engine_worker', String(enabled));
    UrlUtilities.setQueryParameter('worker', enabled ? '1' : '0');
    this.terminateWorkerBridge();
    if (multiplayerClient.role !== 'guest' && this.state.floorStates.size > 0) {
      this.postToWorker({
        'type': 'load_state',
        'state': this.state.serializeSaveStateLocally(false),
        'localPlayerId': this.state.localPlayerId
      });
      if (multiplayerClient.role === 'host') {
        this.syncHostRoleToWorker('host');
      }
    }
  }

  /**
   * Returns true when running under `?test=auto` (where synchronous in-process execution is required).
   * @return {boolean}
   */
  isAutomatedTestMode() {
    return UrlUtilities.getQueryParameter('test') === 'auto';
  }

  /**
   * Creates either a real Web Worker (in live browser play) or a synchronous in-process bridge (in `test=auto`).
   * @return {{ postMessage: function(!Object): void, terminate: (function(): void|undefined) }}
   */
  createWorkerBridge() {
    if (this.useEngineWorker && !this.isAutomatedTestMode() && typeof Worker !== 'undefined') {
      try {
        const worker = new Worker(BUNDLE_SCRIPT_URL);
        worker.onmessage = (event) => {
          this.handleWorkerMessage(/** @type {!Object} */(event.data));
        };
        worker.postMessage({ 'type': 'set_auto_tick', 'enabled': true });
        if (this.paused) {
          worker.postMessage({ 'type': 'set_paused', 'paused': true });
        }
        return worker;
      } catch (err) {
        // Fall back to in-process execution if Worker construction fails.
      }
    }
    this.inProcessWorker = true;
    const host = new EngineWorkerHost((msg) => {
      this.handleWorkerMessage(msg);
    }, this.state);
    return {
      postMessage: (msg) => {
        host.handleMessage(msg);
      },
      terminate: undefined
    };
  }

  /**
   * Sends a command message to the engine worker.
   * @param {!Object} message
   */
  postToWorker(message) {
    if (!this.workerBridge) {
      this.workerBridge = this.createWorkerBridge();
    }
    this.workerBridge.postMessage(message);
  }

  /**
   * Syncs the active multiplayer host role and sign-in state to the Worker's `MultiplayerSession`.
   * @param {?string} role
   */
  syncHostRoleToWorker(role) {
    this.postToWorker({
      'type': 'mp_role',
      'role': role,
      'isSignedIn': this.user.isSignedIn()
    });
  }

  /**
   * Handles a snapshot, tick result, or multiplayer event sent back from the engine worker.
   * @param {!Object} message
   */
  handleWorkerMessage(message) {
    const type = message['type'];
    if (type === 'world_snapshot') {
      if (!this.inProcessWorker) {
        this.state.loadSaveState(message['state'], message['localPlayerId'] || this.state.localPlayerId);
      }
      this.dispatchWorkerEvents(message['events']);
      this.renderer.minimapDirty = true;
      this.updateHeadsUpDisplay();
    } else if (type === 'tick_result') {
      this.workerTickInFlight = false;
      if (!this.inProcessWorker) {
        this.applyWorkerTickResult(message);
      }
      this.dispatchWorkerEvents(message['events']);
    } else if (type === 'mp_send') {
      multiplayerClient.send(message['payload']);
    } else if (type === 'mp_ui') {
      this.handleWorkerMultiplayerUi(message);
    } else if (type === 'save_state_ready') {
      const saveKey = this.getSaveKey();
      if (saveKey && message['state']) {
        this.writeSaveState(saveKey, /** @type {!Object} */(message['state']), Boolean(message['silent']));
      }
    }
  }

  /**
   * Applies host multiplayer UI updates emitted by the Worker's `MultiplayerSession`.
   * @param {!Object} message
   */
  handleWorkerMultiplayerUi(message) {
    const action = message['action'];
    if (action === 'updateUiState') {
      multiplayerClient.guestCount = Number(message['guestCount'] || 0);
      multiplayerClient.updateUiState();
    } else if (action === 'renderHostPlayersTable') {
      multiplayerClient.renderHostPlayersTable(message['players'] || []);
    } else if (action === 'setStatus') {
      multiplayerClient.setStatus(String(message['text'] || ''), Boolean(message['isError']));
    } else if (action === 'setPingLatency') {
      multiplayerClient.setPingLatency(Number(message['rttMs'] || 0));
    } else if (action === 'onHostOpen') {
      multiplayerClient.setStatus(`Session "${String(message['sessionCode'] || '')}" is open.`, false);
      multiplayerClient.updateUiState();
    } else if (action === 'onHostClosed') {
      multiplayerClient.resetConnectionState();
      multiplayerClient.setStatus(`Disconnected${String(message['reason'] || '')}.`, Boolean(message['isError']));
    }
  }

  /**
   * Applies newly created floors and delegates state delta application to `MultiplayerSession.handleStateDifference`.
   * @param {!Object} message
   */
  applyWorkerTickResult(message) {
    const newFloors = message['newFloors'] || {};
    for (const [floorKey, floorData] of Object.entries(newFloors)) {
      const floorNumber = Number(floorKey);
      this.state.floorStates.set(floorNumber, FloorState.deserialize(floorNumber, floorData, decodeTiles));
      this.renderer.minimapDirty = true;
    }
    if (message['lootSeed'] !== undefined) {
      this.state.randomGenerator = PseudoRandomGenerator.deserialize(message['lootSeed']);
    }
    const stateDifference = message['stateDifference'];
    if (stateDifference) {
      this.multiplayerSession.handleStateDifference(stateDifference);
    }
  }

  /**
   * Dispatches UI and renderer callbacks emitted by `EngineWorkerHost` during a tick.
   * @param {?Array<!Object>} events
   */
  dispatchWorkerEvents(events) {
    if (!Array.isArray(events)) {
      return;
    }
    const pageHidden = typeof document !== 'undefined' && Boolean(document.hidden);
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const name = ev['event'];
      const args = ev['args'] || [];
      if (name === 'markMinimapDirty') {
        this.renderer.minimapDirty = true;
      } else if (name === 'clearFloatingTexts') {
        this.renderer.floatingTexts.clear();
      } else if (name === 'addFloatingText') {
        if (!pageHidden) {
          this.renderer.addFloatingText(args[0], args[1], args[2], args[3], args[4], args[5]);
          const text = String(args[3] || '');
          const color = String(args[4] || '');
          if (text.startsWith('-')) {
            if (color === '#ef4444') {
              soundManager.playPlayerHurt();
            } else {
              soundManager.playHit();
            }
          }
        }
      } else if (name === 'addFloatingTextAboveLocalPlayer') {
        if (!pageHidden) {
          this.addFloatingTextAboveLocalPlayer(args[0], args[1], args[2]);
          this.playSoundForMessage(args[0]);
        }
      } else if (name === 'addNovaEffect') {
        if (!pageHidden) {
          this.addNovaEffect(args[0], args[1], args[2], args[3], args[4], args[5]);
          const rgb = String(args[5] || '');
          if (rgb.indexOf('249') !== -1) {
            soundManager.playFireball();
          } else {
            soundManager.playFrostNova();
          }
        }
      } else if (name === 'rebakeTorchesNear') {
        this.renderer.rebakeTorchesNear(args[0], args[1], args[2]);
      } else if (name === 'addLogMessage') {
        this.addLogMessage(args[0], args[1]);
        this.playSoundForMessage(args[0]);
      } else if (name === 'heroQuoteToFloatingText') {
        if (!pageHidden) {
          this.heroQuoteToFloatingText(this.resolveHeroQuote(/** @type {!Object} */(args[0])));
        }
      } else if (name === 'updateHeadsUpDisplay') {
        this.updateHeadsUpDisplay();
      } else if (name === 'renderInventory') {
        this.renderInventory();
      } else if (name === 'renderNpcTradeList') {
        this.renderNpcTradeList();
      } else if (name === 'setCamera') {
        this.setCamera(args[0], args[1]);
      } else if (name === 'saveGame') {
        this.saveGame(args[0]);
      } else if (name === 'startNewRun') {
        this.startNewRun(args[0]);
      } else if (name === 'onHeroDied') {
        const p = this.state.players.get(args[0]) || this.state.getPlayer();
        if (p) {
          this.onHeroDied(p);
          soundManager.playDeath();
        }
      } else if (name === 'onVictory') {
        const p = this.state.players.get(args[0]) || this.state.getPlayer();
        if (p) {
          this.onVictory(p);
          soundManager.playVictory();
        }
      } else if (name === 'onTownPortalOpened') {
        this.onTownPortalOpened(String(args[0] || ''));
      } else if (name === 'onDungeonReset') {
        this.resetMainThreadDungeonFloors();
      } else if (name === 'addChatMessage') {
        chatPanel.addMessage(args[0], args[1], args[0] === this.state.localPlayerId);
      } else if (name === 'onRemotePlayerFloorChange') {
        const p = this.state.players.get(args[0]);
        if (p) {
          this.onRemotePlayerFloorChange(p);
        }
      }
    }
  }

  /**
   * Advances the local simulation and broadcasts state when acting as solo or host.
   * @param {number} dt
   */
  updateHostOrSolo(dt) {
    if (this.state.floorStates.size === 0) {
      return;
    }
    if (!this.workerBridge) {
      this.workerBridge = this.createWorkerBridge();
    }
    const localActions = this.drainPendingActions();
    const localId = this.state.localPlayerId;
    if (!this.inProcessWorker) {
      if (localActions.length > 0) {
        this.postToWorker({
          'type': 'actions',
          'playerId': localId,
          'actions': localActions
        });
      }
      return;
    }
    if (!this.pendingWorkerActions[localId]) {
      this.pendingWorkerActions[localId] = [];
    }
    this.pendingWorkerActions[localId].push(...localActions);
    this.pendingWorkerDt += dt;
    if (this.workerTickInFlight) {
      return;
    }
    const tickDt = this.pendingWorkerDt;
    const tickActions = this.pendingWorkerActions;
    this.pendingWorkerDt = 0;
    this.pendingWorkerActions = {};
    this.workerTickInFlight = true;
    this.postToWorker({
      'type': 'tick',
      'dt': tickDt,
      'actionsByPlayerId': tickActions
    });
  }

  /**
   * Samples guest input, flushes queued actions, and updates local camera/minimap.
   * @param {!Player} localPlayer
   */
  updateGuest(localPlayer) {
    if (localPlayer.hp <= 0 || localPlayer.isDead) {
      if (!this.deathHandledForGuest) {
        this.deathHandledForGuest = true;
        this.onHeroDied(localPlayer);
      }
    } else {
      this.deathHandledForGuest = false;
    }
    this.sampleMovementAction();
    const now = Date.now();
    if (this.shouldFlushGuestActions(now)) {
      const actions = this.coalesceActions(this.pendingActions);
      this.pendingActions = [];
      this.lastActionFlushAt = now;
      multiplayerClient.send({ type: 'player_actions', id: this.state.localPlayerId, actions });
    }
    this.setCamera(localPlayer.x, localPlayer.y);
    this.revealGuestMinimap(localPlayer);
  }

  /**
   * Reveals minimap tiles around the local guest player for immediate UI feedback.
   * @param {!Player} localPlayer
   */
  revealGuestMinimap(localPlayer) {
    if (!this.state.floorStates.has(localPlayer.floor)) {
      return;
    }
    const map = this.state.getFloorState(localPlayer.floor).map;
    if (!map || !map.tiles || map.tiles.length === 0) {
      return;
    }
    const pc = Math.floor(localPlayer.x / TILE_SIZE);
    const pr = Math.floor(localPlayer.y / TILE_SIZE);
    const radius = 8;
    const r2 = radius * radius;
    const cols = map.cols || (map.tiles[0] ? map.tiles[0].length : 0);
    const rows = map.rows || map.tiles.length;
    const minC = Math.max(0, pc - radius);
    const maxC = Math.min(cols - 1, pc + radius);
    const minR = Math.max(0, pr - radius);
    const maxR = Math.min(rows - 1, pr + radius);
    let revealed = false;
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if ((r - pr) * (r - pr) + (c - pc) * (c - pc) <= r2 && !map.tiles[r][c].explored) {
          map.tiles[r][c].explored = true;
          revealed = true;
        }
      }
    }
    if (revealed) {
      this.renderer.minimapDirty = true;
    }
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    if (multiplayerClient.role !== 'guest') {
      this.updateHostOrSolo(dt);
    } else {
      const localPlayer = this.state.getPlayer();
      if (localPlayer) {
        this.updateGuest(localPlayer);
      }
    }
    const localPlayer = this.state.getPlayer();
    if (localPlayer) {
      this.renderer.updateVisualEffects(dt, localPlayer.floor);
      soundManager.setMusicMode(localPlayer.floor === 0 ? 'town' : 'dungeon');
    }
  }

  /**
   * Plays the town portal sound effect when the local player opens a portal.
   * @param {string} playerId
   */
  onTownPortalOpened(playerId) {
    if (playerId === this.state.localPlayerId) {
      soundManager.playTownPortal();
    }
  }

  /**
   * Resolves a `HeroQuote` instance (or structured-cloned plain object from the Worker) to its canonical `HeroQuote`.
   * @param {!Object} rawQuote
   * @return {!HeroQuote}
   */
  resolveHeroQuote(rawQuote) {
    if (rawQuote instanceof HeroQuote) {
      return rawQuote;
    }
    const rawFirst = Array.isArray(rawQuote['texts']) ? rawQuote['texts'][0] : null;
    for (const candidate of Object.values(HERO_QUOTES)) {
      const candidateFirst = candidate.texts ? candidate.texts[0] : null;
      if (candidate.text === (rawQuote['text'] || null) && candidateFirst === rawFirst) {
        return candidate;
      }
    }
    return new HeroQuote({
      text: rawQuote['text'] || undefined,
      texts: rawQuote['texts'] || undefined,
      color: String(rawQuote['color'] || '#ffffff'),
      offsetX: rawQuote['offsetX'],
      offsetY: rawQuote['offsetY'],
      cooldownMs: rawQuote['cooldownMs'],
      requireMoveToRepeat: Boolean(rawQuote['requireMoveToRepeat'])
    });
  }

  /**
   * @param {!HeroQuote} quote
   * @param {!Object<string, *>=} params
   */
  heroQuoteToFloatingText(quote, params = {}) {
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
    const msg = quote.format(params);
    messageLog.add(msg, quote.color);
    const offsetX = quote.offsetX !== undefined ? quote.offsetX : 0;
    const offsetY = quote.offsetY !== undefined ? quote.offsetY : -28;
    this.renderer.getFloatingTexts(this.state.getPlayer().floor).push(new FloatingText(
      this.state.getPlayer().x + offsetX,
      this.state.getPlayer().y + offsetY,
      msg,
      quote.color,
      3.0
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
    chatPanel.setVisible(multiplayerClient.role === 'host' || multiplayerClient.role === 'guest');
    if (!this.state || !this.state.localPlayerId || !this.state.players.has(this.state.localPlayerId)) {
      return;
    }
    const p = this.state.getPlayer();
    statsPanel.update({
      floor: p.floor,
      level: p.level,
      gold: p.gold,
      kills: p.kills
    });
    document.getElementById('potionCount').textContent = formatPotionHudLabel(this.screenType, 'Potions', p.potions);
    const manaPotionCount = document.getElementById('manaPotionCount');
    if (manaPotionCount) {
      manaPotionCount.textContent = formatPotionHudLabel(this.screenType, 'Mana', p.manaPotions);
    }
    document.getElementById('inventoryCount').textContent = `Inventory (${p.inventoryData.items.length})`;
    if (inventory.isOpen()) {
      inventory.renderIfChanged(p.inventoryData.items, p.spells.knownSpells, p.inventoryData.equipped, p.spells.spellLevels, p.gold);
      heroStatsPanel.syncWithInventory(p);
    }
    if (this.activeNpc) {
      this.renderNpcTradeList();
    }

    const spellBtn = document.getElementById('spellBtn');
    const cycleBtn = document.getElementById('cycleSpellBtn');
    if (p.spells.knownSpells.length >= 1) {
      spellBtn.classList.remove('hidden');
      const activeSpell = this.getActiveSpell(p);
      const spellLvl = activeSpell ? p.spells.getSpellLevel(activeSpell) : 1;
      document.getElementById('spellName').textContent = getSpellHudLabel(activeSpell, spellLvl);
      spellBtn.setAttribute('title', activeSpell ? formatSpellTooltip(activeSpell, spellLvl) : '');
    } else {
      this.activeSpell = null;
      spellBtn.classList.add('hidden');
    }
    if (p.spells.knownSpells.length >= 2) {
      cycleBtn.classList.remove('hidden');
    } else {
      cycleBtn.classList.add('hidden');
    }

    const effectiveStats = getEffectiveStats(p);
    document.getElementById('hpFill').style.height = `${(p.hp / effectiveStats.maxHp) * 100}%`;
    document.getElementById('hpText').textContent = `${Math.ceil(p.hp)}/${effectiveStats.maxHp}`;
    this.updatePlayerEffectsHud(p);
    document.getElementById('mpFill').style.height = `${(p.mp / effectiveStats.maxMp) * 100}%`;
    document.getElementById('mpText').textContent = `${Math.floor(p.mp)}/${effectiveStats.maxMp}`;

    if (p.level >= HERO_MAX_LEVEL) {
      document.getElementById('xpFill').style.width = '100%';
      document.getElementById('xpText').textContent = 'XP MAX';
    } else {
      document.getElementById('xpFill').style.width = `${(p.xp / p.xpToNext) * 100}%`;
      document.getElementById('xpText').textContent = `XP ${p.xp} / ${p.xpToNext}`;
    }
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

  renderMinimap() {
    this.renderer.renderMinimap();
  }

  /**
   * Marks `.game-root` with `data-ready="1"` once all sprites are decoded and rendered,
   * so headless screenshot unit tests (`test_runner --wait-for`) capture a painted frame.
   */
  markDomReadyForScreenshotTests() {
    if (this.domReadyMarked || typeof document === 'undefined') {
      return;
    }
    if (this.renderer.sprites.hasPendingImageLoads()) {
      return;
    }
    if (this.renderer.camera.x === 0 && this.renderer.camera.y === 0) {
      return;
    }
    const player = this.state.players.get(this.state.localPlayerId);
    const floorState = player ? this.state.floorStates.get(player.floor) : null;
    if (!floorState || !floorState.map) {
      return;
    }
    const gameRoot = document.querySelector('.game-root');
    if (gameRoot) {
      gameRoot.setAttribute('data-ready', '1');
    }
    this.domReadyMarked = true;
  }

  render() {
    this.renderer.render();
    this.markDomReadyForScreenshotTests();
  }

  /**
   * Finds the nearest Town NPC within `maxDist` pixels of `(x, y)`.
   * @param {number} x
   * @param {number} y
   * @param {number} maxDist
   * @return {?Object}
   */
  findNpcNear(x, y, maxDist) {
    const p = this.state.getPlayer();
    const fs = p && this.state.getFloorState ? this.state.getFloorState(p.floor) : null;
    const npcs = fs && fs.map && fs.map.npcs ? fs.map.npcs : [];
    let best = null;
    let bestDist = maxDist;
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      const d = Math.hypot(npc.x - x, npc.y - y);
      if (d <= bestDist) {
        best = npc;
        bestDist = d;
      }
    }
    return best;
  }

  /** @param {!Object} npc */
  openNpcDialog(npc) {
    this.activeNpc = npc;
    const player = this.state.getPlayer();
    const maxFloor = Math.max(player.maxFloorReached || 0, player.floor || 0);
    npcPanel.open(npc, maxFloor, player.readDialogues, this.state.unlockedQuests, this.state.getPartyItems());
    this.renderNpcTradeList();
  }

  closeNpcDialog() {
    this.activeNpc = null;
    npcPanel.close();
  }

  /**
   * @param {string} kind
   * @param {number} x
   * @param {number} y
   * @param {number} maxDist
   * @return {?TileObject}
   */
  findTileObjectNear(kind, x, y, maxDist) {
    const p = this.state.getPlayer();
    const fs = p && this.state.getFloorState ? this.state.getFloorState(p.floor) : null;
    const objects = fs && fs.map
      ? (kind === 'lever' ? fs.map.getLevers() : (fs.map.objects || []))
      : [];
    /** @type {?TileObject} */
    let best = null;
    let bestDist = maxDist;
    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      if (obj.kind !== kind) {
        continue;
      }
      if (kind === 'lectern' && !obj.loreId) {
        continue;
      }
      const d = Math.hypot(obj.x - x, obj.y - y);
      if (d <= bestDist) {
        best = obj;
        bestDist = d;
      }
    }
    return best;
  }

  /** @return {boolean} */
  isLoreModalOpen() {
    const loreOverlay = document.getElementById('loreOverlay');
    return Boolean(loreOverlay && !loreOverlay.classList.contains('hidden'));
  }

  /** @return {boolean} */
  isMultiplayerActive() {
    return multiplayerClient.role === 'host' || multiplayerClient.role === 'guest';
  }

  /** @param {string} loreId */
  openLoreModal(loreId) {
    const entry = getLoreEntry(loreId);
    if (!entry) {
      return;
    }
    const titleEl = document.getElementById('loreTitle');
    const subtitleEl = document.getElementById('loreSubtitle');
    const textEl = document.getElementById('loreText');
    const overlayEl = document.getElementById('loreOverlay');
    if (titleEl) {
      titleEl.textContent = entry.title;
    }
    if (subtitleEl) {
      subtitleEl.textContent = entry.subtitle;
    }
    if (textEl) {
      textEl.textContent = entry.text;
    }
    if (overlayEl) {
      overlayEl.classList.remove('hidden');
      this.keys = {};
      if (!this.isMultiplayerActive()) {
        this.setPaused(true);
      }
    }
    this.applyLoreQuestTriggers(loreId);
  }

  /**
   * Unlocks any RoomSpec `'lore'` unlock steps matching `loreId`.
   * @param {string} loreId
   */
  applyLoreQuestTriggers(loreId) {
    const player = this.state.getPlayer();
    if (!player) {
      return;
    }
    const unlocked = Array.isArray(this.state.unlockedQuests) ? this.state.unlockedQuests : [];
    for (const spec of Object.values(ROOM_SPECS)) {
      const steps = spec.unlockSteps;
      if (!steps) {
        continue;
      }
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        if (step.type !== 'lore' || !step.questId || unlocked.includes(step.questId)) {
          continue;
        }
        const matchesLore = (step.loreId && loreId === step.loreId) ||
          (step.lorePrefix && loreId.startsWith(step.lorePrefix));
        if (!matchesLore) {
          continue;
        }
        this.queueAction('updatePlayerMetadata', { metadata: { unlockQuest: step.questId } });
        if (step.toastText) {
          this.addFloatingTextAndLog(
            player.floor, player.x, player.y - 24, step.toastText, '#facc15', 1.2);
        }
      }
    }
  }

  closeLoreModal() {
    const overlayEl = document.getElementById('loreOverlay');
    if (overlayEl) {
      overlayEl.classList.add('hidden');
      if (!this.isMultiplayerActive()) {
        this.setPaused(false);
      }
    }
  }

  resetMainThreadDungeonFloors() {
    for (const floorNumber of Array.from(this.state.floorStates.keys())) {
      if (floorNumber > 0) {
        this.state.floorStates.delete(floorNumber);
      }
    }
    this.state.townPortals = [];
    this.renderer.minimapDirty = true;
  }

  renderNpcTradeList() {
    const p = this.state.getPlayer();
    if (!p || !this.activeNpc) {
      return;
    }
    const allPlayersInTown = Array.from(this.state.players.values()).every((player) => player.floor === 0);
    const canLeaveTown = multiplayerClient.role !== 'guest';
    npcPanel.renderTradeList(p.gold, p.inventoryData.items, allPlayersInTown, p.inventoryData.equipped, canLeaveTown);
  }

  /** @param {!Object} entry */
  buyShopItem(entry) {
    const catalogIndex = SHOP_CATALOG.findIndex((item) => item.id === entry['id']);
    if (catalogIndex >= 0) {
      this.queueAction('buyShopItem', { index: catalogIndex });
    }
  }

  /** @param {number} index */
  sellInventoryItem(index) {
    this.queueAction('sellInventoryItem', { index });
  }
}

export const game = (typeof window !== 'undefined')
  ? new DRPGGame()
  : /** @type {!DRPGGame} */ (/** @type {*} */ (null));
if (typeof window !== 'undefined') {
  // Exposed for debugging live games only.
  window['game'] = game;
}

/** @param {boolean=} externallyHosted */
export function startGame(externallyHosted = false) {
  if (typeof window === 'undefined') {
    const host = new EngineWorkerHost((msg) => self.postMessage(msg));
    self.addEventListener('message', /** @param {!Event} event */(event) => {
      const messageEvent = /** @type {!MessageEvent} */ (event);
      host.handleMessage(/** @type {!Object} */(messageEvent.data));
    });
    return;
  }
  game.externallyHosted = externallyHosted;
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => {
      game.initializeAndStartMainLoop();
    });
  } else {
    game.initializeAndStartMainLoop();
  }
}
