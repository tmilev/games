/**
 * DRPG — EngineWorkerHost (runs GameEngine + GameState in a Web Worker or in-process test bridge)
 */
import { GameState, encodeTiles } from './game_state.js';
import { GameEngine } from './game_engine.js';
import { FloorState } from './floor_state.js';
import { TILE_SIZE } from './room.js';
import { Player, Projectile } from './entities.js';
import { PlayerAction } from './player_action.js';
import { EngineContext, MultiplayerDifferenceUpdater } from './multiplayer_interfaces.js';
import { MultiplayerClient } from './multiplayer.js';
import { MultiplayerSession } from './multiplayer_session.js';

export class EngineWorkerHost {
  /**
   * @param {function(!Object): void} postMessage
   * @param {?GameState=} initialState
   */
  constructor(postMessage, initialState = null) {
    /** @type {function(!Object): void} */
    this.postMessage = postMessage;
    // When running in a Web Worker (`initialState === null`), this is a separate authoritative
    // simulation GameState kept in sync with the main thread's mirror via snapshots and stateDifference.
    // When running in-process (`initialState` provided), both sides share that single GameState instance.
    /** @type {!GameState} */
    this.state = initialState || new GameState();
    /** @type {!Set<number>} */
    this.sentFloors = new Set();
    /** @type {!Set<string>} */
    this.lastPlayerIds = new Set();
    /** @type {!Array<!Object>} */
    this.pendingEvents = [];
    /** @type {!Map<number, !Array<!Array<number>>>} */
    this.pendingExploredTiles = new Map();
    /** @type {!Map<number, !Array<!Array<number>>>} */
    this.pendingBrokenTiles = new Map();
    /** @type {!MultiplayerDifferenceUpdater} */
    this.differenceUpdater = {
      recordExploredTile: (floorNumber, row, col) => {
        this.recordTileChange(this.pendingExploredTiles, floorNumber, row, col);
        if (this.multiplayerSession) {
          this.multiplayerSession.recordExploredTile(floorNumber, row, col);
        }
      },
      recordBrokenTile: (floorNumber, row, col) => {
        this.recordTileChange(this.pendingBrokenTiles, floorNumber, row, col);
        if (this.multiplayerSession) {
          this.multiplayerSession.recordBrokenTile(floorNumber, row, col);
        }
      }
    };
    /** @type {!GameEngine} */
    this.engine = new GameEngine(this.state, this.createEngineContext());
    /** @type {!MultiplayerClient} */
    this.workerMultiplayerClient = this.createWorkerMultiplayerClient();
    /** @type {!MultiplayerSession} */
    this.multiplayerSession = new MultiplayerSession(this.state, this.engine, {
      applyLoadedState: () => {},
      updateHeadsUpDisplay: () => this.emitEvent('updateHeadsUpDisplay'),
      startMainLoop: () => {},
      endSessionToBlankScreen: () => {},
      addFloatingText: (floor, x, y, text, color, life) => {
        this.emitEvent('addFloatingText', floor, x, y, text, color, life);
      },
      addNovaEffect: (x, y, radius, maxRadius, life, rgb) => {
        this.emitEvent('addNovaEffect', x, y, radius, maxRadius, life, rgb);
      },
      addChatMessage: (senderId, text) => {
        this.emitEvent('addChatMessage', senderId, text);
      },
      markMinimapDirty: () => this.emitEvent('markMinimapDirty')
    }, this.workerMultiplayerClient);
  }

  /**
   * Builds a Worker-side `MultiplayerClient` adapter that forwards outbound packets and host UI updates via `postMessage`.
   * @return {!MultiplayerClient}
   */
  createWorkerMultiplayerClient() {
    const host = this;
    return /** @type {!MultiplayerClient} */ (/** @type {*} */ ({
      role: null,
      guestCount: 0,
      send(payload) {
        host.postMessage({ 'type': 'mp_send', 'payload': payload });
      },
      updateUiState() {
        host.postMessage({
          'type': 'mp_ui',
          'action': 'updateUiState',
          'guestCount': this.guestCount
        });
      },
      renderHostPlayersTable(players) {
        host.postMessage({
          'type': 'mp_ui',
          'action': 'renderHostPlayersTable',
          'players': players
        });
      },
      setLocalPlayerId() {},
      openModal() {},
      setStatus() {},
      renderPlayerList() {},
      clearPlayerList() {},
      renderGuestTraffic() {}
    }));
  }

  /**
   * Records a tile coordinate change for the current tick's delta payload.
   * @param {!Map<number, !Array<!Array<number>>>} targetMap
   * @param {number} floorNumber
   * @param {number} row
   * @param {number} col
   */
  recordTileChange(targetMap, floorNumber, row, col) {
    let list = targetMap.get(floorNumber);
    if (!list) {
      list = [];
      targetMap.set(floorNumber, list);
    }
    list.push([row, col]);
  }

  /**
   * Queues a UI/renderer event to be dispatched on the main thread.
   * @param {string} event
   * @param {...*} args
   */
  emitEvent(event, ...args) {
    this.pendingEvents.push({ event, args });
  }

  /**
   * Builds the `EngineContext` that forwards UI/renderer callbacks over `emitEvent`.
   * @return {!EngineContext}
   */
  createEngineContext() {
    return {
      state: this.state,
      multiplayerDifferenceUpdater: this.differenceUpdater,
      markMinimapDirty: () => this.emitEvent('markMinimapDirty'),
      clearFloatingTexts: () => this.emitEvent('clearFloatingTexts'),
      addFloatingText: (floor, x, y, text, color, life) => {
        this.emitEvent('addFloatingText', floor, x, y, text, color, life);
      },
      addFloatingTextAboveLocalPlayer: (text, color, life) => {
        this.emitEvent('addFloatingTextAboveLocalPlayer', text, color, life);
      },
      addNovaEffect: (x, y, radius, maxRadius, life, rgb) => {
        this.emitEvent('addNovaEffect', x, y, radius, maxRadius, life, rgb);
      },
      rebakeTorchesNear: (wx, wy, radiusTiles) => {
        this.emitEvent('rebakeTorchesNear', wx, wy, radiusTiles);
      },
      addLogMessage: (text, color) => {
        this.emitEvent('addLogMessage', text, color);
      },
      heroQuoteToFloatingText: (quote) => {
        this.emitEvent('heroQuoteToFloatingText', quote);
      },
      updateHeadsUpDisplay: () => this.emitEvent('updateHeadsUpDisplay'),
      renderInventory: () => this.emitEvent('renderInventory'),
      renderNpcTradeList: () => this.emitEvent('renderNpcTradeList'),
      setCamera: (x, y) => this.emitEvent('setCamera', x, y),
      saveGame: (silent) => this.emitEvent('saveGame', silent),
      startNewRun: (useTestDungeon) => this.emitEvent('startNewRun', useTestDungeon),
      onHeroDied: (player) => this.emitEvent('onHeroDied', player ? player.id : this.state.localPlayerId),
      onVictory: (player) => this.emitEvent('onVictory', player ? player.id : this.state.localPlayerId),
      onRemotePlayerFloorChange: (player) => {
        this.multiplayerSession.onRemotePlayerFloorChange(player);
        this.emitEvent('onRemotePlayerFloorChange', player ? player.id : null);
      }
    };
  }

  /**
   * Handles a command message sent from the main thread.
   * @param {!Object} message
   */
  handleMessage(message) {
    const type = message['type'];
    if (type === 'load_state') {
      this.handleLoadState(message);
    } else if (type === 'start_new_run') {
      this.handleStartNewRun(message);
    } else if (type === 'clear') {
      this.handleClear();
    } else if (type === 'tick') {
      this.handleTick(message);
    } else if (type === 'respawn_local_player') {
      this.handleRespawnLocalPlayer();
    } else if (type === 'add_player') {
      this.handleAddPlayer(message);
    } else if (type === 'remove_player') {
      this.handleRemovePlayer(message);
    } else if (type === 'floor_change') {
      this.handleFloorChange(message);
    } else if (type === 'mp_role') {
      this.workerMultiplayerClient.role = message['role'] || null;
      this.multiplayerSession.isSignedIn = Boolean(message['isSignedIn']);
      if (this.workerMultiplayerClient.role === 'host') {
        this.multiplayerSession.updateHostPlayersTable();
      }
    } else if (type === 'mp_message') {
      this.multiplayerSession.handleMessage(message['message']);
    } else if (type === 'mp_chat') {
      this.multiplayerSession.sendChatMessage(String(message['text'] || ''));
    } else if (type === 'mp_record_traffic') {
      this.multiplayerSession.recordTraffic(message['direction'], Number(message['byteLength'] || 0), message['payload']);
    }
  }

  /**
   * @param {!Object} message
   */
  handleLoadState(message) {
    this.sentFloors.clear();
    this.lastPlayerIds.clear();
    this.pendingExploredTiles.clear();
    this.pendingBrokenTiles.clear();
    this.pendingEvents = [];
    this.engine.loadSaveState(message['state'], message['localPlayerId']);
    for (const floorNumber of this.state.floorStates.keys()) {
      this.sentFloors.add(floorNumber);
    }
    for (const playerId of this.state.players.keys()) {
      this.lastPlayerIds.add(playerId);
    }
    this.postWorldSnapshot();
  }

  /**
   * Loads initial new-run state, generates the starting floor, places the local player, and posts a snapshot.
   * @param {!Object} message
   */
  handleStartNewRun(message) {
    this.sentFloors.clear();
    this.lastPlayerIds.clear();
    this.pendingExploredTiles.clear();
    this.pendingBrokenTiles.clear();
    this.pendingEvents = [];
    this.engine.loadSaveState(message['state'], message['localPlayerId']);
    const startingFloorNumber = Number(message['startingFloorNumber'] || 0);
    this.engine.maybeBuildFloorEngine(startingFloorNumber);
    const startFloorState = this.state.getFloorState(startingFloorNumber);
    const startRoom = startFloorState.map.rooms[0];
    const localPlayer = this.state.getPlayer();
    if (localPlayer && startRoom) {
      localPlayer.x = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
      localPlayer.y = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    }
    for (const floorNumber of this.state.floorStates.keys()) {
      this.sentFloors.add(floorNumber);
    }
    for (const playerId of this.state.players.keys()) {
      this.lastPlayerIds.add(playerId);
    }
    this.postWorldSnapshot();
  }

  handleClear() {
    this.sentFloors.clear();
    this.lastPlayerIds.clear();
    this.pendingExploredTiles.clear();
    this.pendingBrokenTiles.clear();
    this.pendingEvents = [];
    this.engine.clear();
  }

  handleRespawnLocalPlayer() {
    const localPlayer = this.state.getPlayer();
    if (!localPlayer) {
      return;
    }
    this.engine.respawnPlayerInTown(localPlayer);
    this.postWorldSnapshot();
  }

  /**
   * @param {!Object} message
   */
  handleAddPlayer(message) {
    const playerData = message['player'];
    if (!playerData) {
      return;
    }
    const player = Player.deserialize(playerData);
    this.state.players.set(player.id, player);
    this.engine.maybeBuildFloorEngine(player.floor);
  }

  /**
   * @param {!Object} message
   */
  handleRemovePlayer(message) {
    const playerId = message['playerId'];
    const player = this.state.players.get(playerId);
    if (!player) {
      return;
    }
    this.state.disconnectedPlayers.set(playerId, player);
    this.state.players.delete(playerId);
  }

  /**
   * @param {!Object} message
   */
  handleFloorChange(message) {
    const player = this.state.players.get(message['playerId']);
    if (!player) {
      return;
    }
    if (message['direction'] === 'up') {
      this.engine.ascendStairs(player);
    } else if (message['direction'] === 'down') {
      this.engine.descendStairs(player);
    }
    this.postTickResult();
  }

  /**
   * @param {!Object} message
   */
  handleTick(message) {
    const dt = message['dt'];
    const rawActions = message['actionsByPlayerId'] || {};
    /** @type {!Object<string, !Array<!PlayerAction>>} */
    const typedActions = {};
    for (const [playerId, list] of Object.entries(rawActions)) {
      typedActions[playerId] = list.map((raw) => new PlayerAction(raw));
    }
    const remoteActions = this.multiplayerSession.drainRemoteActions();
    for (const entry of Object.entries(remoteActions)) {
      const playerId = String(entry[0]);
      const list = /** @type {!Array<!PlayerAction>} */ (entry[1]);
      if (!typedActions[playerId]) {
        typedActions[playerId] = [];
      }
      typedActions[playerId].push(...list);
    }
    this.engine.update(dt, typedActions);
    this.multiplayerSession.broadcastPlayersState();
    this.postTickResult();
  }

  postWorldSnapshot() {
    const events = this.pendingEvents;
    this.pendingEvents = [];
    this.postMessage({
      'type': 'world_snapshot',
      'state': this.state.serializeSaveStateForNetwork(),
      'localPlayerId': this.state.localPlayerId,
      'events': events
    });
  }

  postTickResult() {
    const activeFloors = new Set();
    for (const player of this.state.players.values()) {
      activeFloors.add(player.floor);
    }
    for (const floorNumber of this.pendingExploredTiles.keys()) {
      activeFloors.add(floorNumber);
    }
    for (const floorNumber of this.pendingBrokenTiles.keys()) {
      activeFloors.add(floorNumber);
    }

    /** @type {!Object<string, !Object>} */
    const newFloors = {};
    /** @type {!Object<string, !Object>} */
    const floorUpdates = {};

    for (const entry of this.state.floorStates.entries()) {
      const floorNumber = /** @type {number} */ (entry[0]);
      const floorState = /** @type {!FloorState} */ (entry[1]);
      if (!this.sentFloors.has(floorNumber)) {
        this.sentFloors.add(floorNumber);
        newFloors[String(floorNumber)] = floorState.serialize(encodeTiles);
      } else if (activeFloors.has(floorNumber)) {
        floorUpdates[String(floorNumber)] = this.buildFloorUpdate(floorNumber, floorState);
      }
    }

    const updatedPlayers = Array.from(this.state.players.values()).map((p) => p.serializeForNetwork());
    const removedPlayerIds = [];
    for (const prevId of this.lastPlayerIds) {
      if (!this.state.players.has(prevId)) {
        removedPlayerIds.push(prevId);
      }
    }
    this.lastPlayerIds = new Set(this.state.players.keys());

    const events = this.pendingEvents;
    this.pendingEvents = [];
    this.pendingExploredTiles.clear();
    this.pendingBrokenTiles.clear();

    this.postMessage({
      'type': 'tick_result',
      'newFloors': newFloors,
      'lootSeed': this.state.randomGenerator.serialize(),
      'stateDifference': {
        'players': {
          'updated': updatedPlayers,
          'removed': removedPlayerIds
        },
        'floors': floorUpdates,
        'townPortals': this.state.townPortals,
        'unlockedQuests': this.state.unlockedQuests
      },
      'events': events
    });
  }

  /**
   * Serializes dynamic entities and tile/object deltas for `floorNumber` in `state_difference` format.
   * @param {number} floorNumber
   * @param {!FloorState} floorState
   * @return {!Object}
   */
  buildFloorUpdate(floorNumber, floorState) {
    const explored = this.pendingExploredTiles.get(floorNumber) || [];
    const broken = this.pendingBrokenTiles.get(floorNumber) || [];
    const toggleableObjects = [];
    let toggleIndex = 0;
    for (let i = 0; i < floorState.map.objects.length; i++) {
      const obj = floorState.map.objects[i];
      if (obj.kind === 'door' || obj.kind === 'lever') {
        toggleableObjects.push({
          'index': toggleIndex,
          'isOpen': Boolean(obj.isOpen),
          'locked': Boolean(obj.locked)
        });
        toggleIndex++;
      }
    }
    const enemies = floorState.enemies.map((e) => e.serializeForNetwork());
    const projectiles = floorState.projectiles.map((p) => (/** @type {!Projectile} */ (p)).serializeForNetwork());
    const loot = FloorState.serializeList(floorState.loot);
    const corpses = floorState.corpses;
    const markedExplodingWalls = floorState.explodingWalls.map((w) => w.toCoords());
    return {
      'enemies': enemies,
      'projectiles': projectiles,
      'loot': loot,
      'corpses': corpses,
      'markedExplodingWalls': markedExplodingWalls,
      'exploredTiles': explored,
      'brokenTiles': broken,
      'toggleableObjects': toggleableObjects
    };
  }
}
