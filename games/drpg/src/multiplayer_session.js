/**
 * DRPG — MultiplayerSession (coordinates host/guest state sync and protocol messages)
 */
import { Player, Projectile, Enemy } from './entities.js';
import { TileObject } from './tile_object.js';
import { LootItem } from './loot_item.js';
import { FloorState } from './floor_state.js';
import { GameState } from './game_state.js';
import { GameEngine } from './game_engine.js';
import { PlayerAction } from './player_action.js';
import { multiplayerClient, MultiplayerClient } from './multiplayer.js';
import { MultiplayerSessionCallbacks } from './multiplayer_interfaces.js';

const PLAYERS_STATE_BROADCAST_INTERVAL_MS = 20;

/**
 * Per-floor baseline of last dynamic state sent to a guest.
 */
class LastSentFloorState {
  constructor() {
    /** @type {!Map<string|number, !Object>} Last serialized Enemy.serializeForNetwork() snapshots. */
    this.enemies = new Map();
    /** @type {string} */
    this.projectilesJson = '[]';
    /** @type {string} */
    this.lootJson = '[]';
    /** @type {number} */
    this.corpsesCount = 0;
    /** @type {!Array<{ isOpen: boolean, locked: boolean }>} */
    this.toggleableObjects = [];
    /** @type {!Array<!Array<number>>} */
    this.pendingExploredTiles = [];
    /** @type {string} */
    this.markedWallsJson = '[]';
    /** @type {!Array<!Array<number>>} */
    this.pendingBrokenTiles = [];
    /** @type {number} */
    this.loweredWallsCount = 0;
    /** @type {!Set<string>} */
    this.completedLoweredWallKeys = new Set();
  }
}

/**
 * Per-guest baseline of last player and floor states sent to that connection.
 */
class LastSentGuestState {
  constructor() {
    /** @type {!Map<string|number, !Object>} Last serialized Player.serializeForNetwork() snapshots. */
    this.players = new Map();
    /** @type {!Map<number, !LastSentFloorState>} */
    this.floors = new Map();
    /** @type {string} */
    this.townPortalsJson = '[]';
    /** @type {string} */
    this.unlockedQuestsJson = '[]';
  }

  /**
   * @param {number} floorNumber
   * @return {!LastSentFloorState}
   */
  getOrCreateFloor(floorNumber) {
    if (!this.floors.has(floorNumber)) {
      this.floors.set(floorNumber, new LastSentFloorState());
    }
    return /** @type {!LastSentFloorState} */ (this.floors.get(floorNumber));
  }
}

export class MultiplayerSession {
  /**
   * @param {!GameState} state
   * @param {?GameEngine} engine
   * @param {!MultiplayerSessionCallbacks} callbacks
   * @param {!MultiplayerClient=} client
   */
  constructor(state, engine, callbacks, client = multiplayerClient) {
    /** @type {!GameState} */
    this.state = state;
    /** @type {?GameEngine} */
    this.engine = engine;
    /** @type {!MultiplayerSessionCallbacks} */
    this.callbacks = callbacks;
    /** @type {!MultiplayerClient} */
    this.client = client;
    /** @type {boolean} */
    this.isSignedIn = false;
    /** @type {?string} */
    this.pendingJoinPlayerId = null;
    /** @type {!Map<number, string>} Host-only map from server-assigned WebSocket connectionId to playerId. */
    this.connectionToPlayer = new Map();
    /** @type {!Object<string, !Array<!PlayerAction>>} */
    this.remoteActions = {};
    /** @type {number} */
    this.lastSyncSentAt = 0;
    /** @type {number} */
    this.sentMessages = 0;
    /** @type {number} */
    this.sentBytes = 0;
    /** @type {number} */
    this.receivedMessages = 0;
    /** @type {number} */
    this.receivedBytes = 0;
    /** @type {number} */
    this.recentSentMessages = 0;
    /** @type {number} */
    this.recentSentBytes = 0;
    /** @type {number} */
    this.recentReceivedMessages = 0;
    /** @type {number} */
    this.recentReceivedBytes = 0;
    /** @type {number} */
    this.sentMsgsPerSec = 0;
    /** @type {number} */
    this.sentKbPerSec = 0;
    /** @type {number} */
    this.receivedMsgsPerSec = 0;
    /** @type {number} */
    this.receivedKbPerSec = 0;
    /** @type {!Map<string, { sentMessages: number, sentBytes: number, receivedMessages: number, receivedBytes: number, recentMessages: number, recentBytes: number, msgsPerSec: number, kbPerSec: number }>} */
    this.playerTraffic = new Map();
    /** @type {number} */
    this.lastTrafficUiAt = 0;
    /** @type {number} */
    this.lastRateAt = 0;
    /** @type {string} */
    this.lastBroadcastPlayersJson = '';
    /** @type {number} */
    this.lastPlayersBroadcastAt = 0;
    /** @type {!Map<number, !LastSentGuestState>} */
    this.lastSentByConnectionId = new Map();
  }

  reset() {
    this.connectionToPlayer.clear();
    this.pendingJoinPlayerId = null;
    this.remoteActions = {};
    this.lastSyncSentAt = 0;
    this.sentMessages = 0;
    this.sentBytes = 0;
    this.receivedMessages = 0;
    this.receivedBytes = 0;
    this.recentSentMessages = 0;
    this.recentSentBytes = 0;
    this.recentReceivedMessages = 0;
    this.recentReceivedBytes = 0;
    this.sentMsgsPerSec = 0;
    this.sentKbPerSec = 0;
    this.receivedMsgsPerSec = 0;
    this.receivedKbPerSec = 0;
    this.playerTraffic.clear();
    this.lastTrafficUiAt = 0;
    this.lastRateAt = 0;
    this.lastBroadcastPlayersJson = '';
    this.lastPlayersBroadcastAt = 0;
    this.lastSentByConnectionId.clear();
  }

  /**
   * @param {string} playerId
   * @return {{ sentMessages: number, sentBytes: number, receivedMessages: number, receivedBytes: number, recentMessages: number, recentBytes: number, msgsPerSec: number, kbPerSec: number }}
   */
  getOrCreatePlayerTraffic(playerId) {
    if (!this.playerTraffic.has(playerId)) {
      this.playerTraffic.set(playerId, {
        sentMessages: 0,
        sentBytes: 0,
        receivedMessages: 0,
        receivedBytes: 0,
        recentMessages: 0,
        recentBytes: 0,
        msgsPerSec: 0,
        kbPerSec: 0
      });
    }
    return /** @type {{ sentMessages: number, sentBytes: number, receivedMessages: number, receivedBytes: number, recentMessages: number, recentBytes: number, msgsPerSec: number, kbPerSec: number }} */ (
      this.playerTraffic.get(playerId)
    );
  }

  /**
   * Resolves which playerId a sent/received network message belongs to for traffic accounting.
   * @param {string} direction 'sent' or 'recv'
   * @param {!Object} payload
   * @return {string}
   */
  resolveTrafficPlayerId(direction, payload) {
    if (direction === 'sent') {
      return this.state.localPlayerId;
    }
    if (payload['type'] === 'guest_message' && typeof payload['connectionId'] === 'number') {
      const mapped = this.connectionToPlayer.get(payload['connectionId']);
      if (mapped) {
        return mapped;
      }
      const inner = payload['payload'];
      if (inner && typeof inner === 'object') {
        return inner['id'] || inner['playerId'] || this.state.localPlayerId;
      }
    }
    return payload['id'] || payload['playerId'] || this.state.localPlayerId;
  }

  /**
   * Records sent or received message counts and byte sizes, and refreshes traffic UI periodically.
   * @param {string} direction 'sent' or 'recv'
   * @param {number} byteLength
   * @param {!Object} payload
   */
  recordTraffic(direction, byteLength, payload) {
    const playerId = this.resolveTrafficPlayerId(direction, payload);
    const entry = playerId ? this.getOrCreatePlayerTraffic(playerId) : null;
    if (direction === 'sent') {
      this.sentMessages++;
      this.sentBytes += byteLength;
      this.recentSentMessages++;
      this.recentSentBytes += byteLength;
      if (entry) {
        entry.sentMessages++;
        entry.sentBytes += byteLength;
        entry.recentMessages++;
        entry.recentBytes += byteLength;
      }
    } else {
      this.receivedMessages++;
      this.receivedBytes += byteLength;
      this.recentReceivedMessages++;
      this.recentReceivedBytes += byteLength;
      if (entry) {
        entry.receivedMessages++;
        entry.receivedBytes += byteLength;
        entry.recentMessages++;
        entry.recentBytes += byteLength;
      }
    }
    const now = Date.now();
    this.updateTrafficRates(now);
    if (now - this.lastTrafficUiAt >= 500) {
      this.lastTrafficUiAt = now;
      this.refreshTrafficUi();
    }
  }

  /**
   * Updates per-player msgs/sec and KB/sec over a 1-second tumbling window.
   * @param {number} now
   */
  updateTrafficRates(now) {
    if (!this.lastRateAt) {
      this.lastRateAt = now;
      return;
    }
    const elapsedMs = now - this.lastRateAt;
    if (elapsedMs < 1000) {
      return;
    }
    const elapsedSec = elapsedMs / 1000;
    this.sentMsgsPerSec = this.recentSentMessages / elapsedSec;
    this.sentKbPerSec = (this.recentSentBytes / 1024) / elapsedSec;
    this.receivedMsgsPerSec = this.recentReceivedMessages / elapsedSec;
    this.receivedKbPerSec = (this.recentReceivedBytes / 1024) / elapsedSec;
    this.recentSentMessages = 0;
    this.recentSentBytes = 0;
    this.recentReceivedMessages = 0;
    this.recentReceivedBytes = 0;
    for (const entry of this.playerTraffic.values()) {
      entry.msgsPerSec = entry.recentMessages / elapsedSec;
      entry.kbPerSec = (entry.recentBytes / 1024) / elapsedSec;
      entry.recentMessages = 0;
      entry.recentBytes = 0;
    }
    this.lastRateAt = now;
  }

  refreshTrafficUi() {
    if (this.client.role === 'host') {
      this.updateHostPlayersTable();
    } else if (this.client.role === 'guest') {
      this.client.renderGuestTraffic({
        sentMessages: this.sentMessages,
        sentBytes: this.sentBytes,
        sentMsgsPerSec: this.sentMsgsPerSec,
        sentKbPerSec: this.sentKbPerSec,
        receivedMessages: this.receivedMessages,
        receivedBytes: this.receivedBytes,
        receivedMsgsPerSec: this.receivedMsgsPerSec,
        receivedKbPerSec: this.receivedKbPerSec
      });
    }
  }

  updateHostPlayersTable() {
    if (this.client.role !== 'host') {
      return;
    }
    const playerToConn = new Map();
    for (const [connId, playerId] of this.connectionToPlayer.entries()) {
      playerToConn.set(playerId, connId);
    }
    const connectedList = [];
    for (const entry of this.state.players.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      const traffic = this.playerTraffic.get(id);
      const msgs = traffic ? (traffic.sentMessages + traffic.receivedMessages) : 0;
      const bytes = traffic ? (traffic.sentBytes + traffic.receivedBytes) : 0;
      connectedList.push({
        id,
        isLocal: id === this.state.localPlayerId,
        connectionId: id === this.state.localPlayerId ? 0 : (playerToConn.has(id) ? playerToConn.get(id) : null),
        floor: p.floor ?? 0,
        msgs,
        bytes,
        msgsPerSec: traffic ? traffic.msgsPerSec : 0,
        kbPerSec: traffic ? traffic.kbPerSec : 0,
        connected: true
      });
    }
    const disconnectedList = [];
    for (const entry of this.state.disconnectedPlayers.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      const traffic = this.playerTraffic.get(id);
      const msgs = traffic ? (traffic.sentMessages + traffic.receivedMessages) : 0;
      const bytes = traffic ? (traffic.sentBytes + traffic.receivedBytes) : 0;
      disconnectedList.push({
        id,
        isLocal: false,
        connectionId: null,
        floor: p.floor ?? 0,
        msgs,
        bytes,
        msgsPerSec: traffic ? traffic.msgsPerSec : 0,
        kbPerSec: traffic ? traffic.kbPerSec : 0,
        connected: false
      });
    }
    this.client.renderHostPlayersTable(connectedList.concat(disconnectedList));
  }

  handleGuestDisconnected(connectionId) {
    const playerId = this.connectionToPlayer.get(connectionId);
    this.connectionToPlayer.delete(connectionId);
    this.lastSentByConnectionId.delete(connectionId);
    const leftPlayer = playerId ? this.state.players.get(playerId) : null;
    if (leftPlayer) {
      this.state.players.delete(playerId);
      this.state.disconnectedPlayers.set(playerId, leftPlayer);
      if (this.callbacks.onHostPlayerRemoved) {
        this.callbacks.onHostPlayerRemoved(playerId);
      }
      this.client.guestCount = Math.max(0, this.state.players.size - 1);
      this.client.updateUiState();
    }
    this.updateHostPlayersTable();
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
    this.client.send({ type: 'player_list', players });
  }

  handlePlayerList(message) {
    const players = message.players || [];
    const currentId = this.pendingJoinPlayerId || this.state.localPlayerId;
    const onRandomize = this.isSignedIn
      ? null
      : () => {
        const nextId = `player_${Math.random().toString(36).slice(2, 10)}`;
        this.pendingJoinPlayerId = nextId;
        this.client.setLocalPlayerId(nextId);
        try {
          sessionStorage.setItem('drpg_tab_player_id', nextId);
        } catch (e) { }
        this.handlePlayerList({ players });
      };
    this.client.renderPlayerList(players, currentId, (chosenId) => {
      this.pendingJoinPlayerId = chosenId;
      this.client.setLocalPlayerId(chosenId);
      try {
        sessionStorage.setItem('drpg_tab_player_id', chosenId);
      } catch (e) { }
      this.client.clearPlayerList();
      this.client.send({ type: 'join_request', playerId: chosenId });
    }, onRandomize);
  }

  handleJoinRequest(message) {
    const guestId = message.playerId;
    if (!guestId) {
      return;
    }
    if (this.state.players.has(guestId)) {
      this.client.send({
        type: 'join_rejected',
        playerId: guestId,
        reason: `Player "${guestId}" is already connected.`
      });
      return;
    }
    if (typeof message._connectionId === 'number') {
      // Unexpected in normal flow: a connection should only bind once, so disconnect any prior player
      // if a buggy or malicious client sends join_request again with a different playerId.
      if (this.connectionToPlayer.has(message._connectionId)) {
        this.handleGuestDisconnected(message._connectionId);
      }
      this.connectionToPlayer.set(message._connectionId, guestId);
    }
    if (this.state.disconnectedPlayers.has(guestId)) {
      const rejoining = this.state.disconnectedPlayers.get(guestId);
      this.state.disconnectedPlayers.delete(guestId);
      rejoining.id = guestId;
      this.state.players.set(guestId, rejoining);
      this.client.guestCount = Math.max(0, this.state.players.size - 1);
      this.client.updateUiState();
      this.updateHostPlayersTable();
      if (this.callbacks.onHostPlayerJoined) {
        this.callbacks.onHostPlayerJoined(rejoining);
      }
      const floorState = this.state.serializeSaveStateForNetwork();
      this.client.send({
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
    if (this.callbacks.onHostPlayerJoined) {
      this.callbacks.onHostPlayerJoined(guest);
    }
    this.client.guestCount = Math.max(0, this.state.players.size - 1);
    this.client.updateUiState();
    this.updateHostPlayersTable();
    this.broadcastWorldSnapshot();
  }

  handleJoinRejected(message) {
    this.client.openModal('join');
    this.client.setStatus(message.reason || 'That player is already connected.', true);
    this.client.send({ type: 'list_players' });
  }

  handlePlayerActions(message) {
    if (!this.remoteActions[message.id]) {
      this.remoteActions[message.id] = [];
    }
    const list = this.remoteActions[message.id];
    for (let i = 0; i < message.actions.length; i++) {
      list.push(new PlayerAction(message.actions[i]));
    }
  }

  /**
   * @return {!Object<string, !Array<!PlayerAction>>}
   */
  drainRemoteActions() {
    const drained = this.remoteActions;
    this.remoteActions = {};
    return drained;
  }

  /**
   * @param {!FloorState} floorState
   * @param {number} floorNumber
   * @param {!Array<!Object>} enemyDataList
   */
  applyDynamicEnemies(floorState, floorNumber, enemyDataList) {
    const enemies = [];
    for (const enemyData of enemyDataList) {
      enemies.push(Enemy.deserializeForNetwork(floorNumber, enemyData));
    }
    floorState.enemies = enemies;
  }

  /**
   * @param {!FloorState} floorState
   * @param {!Array<!Object>} projectileDataList
   */
  applyDynamicProjectiles(floorState, projectileDataList) {
    const projectiles = [];
    for (const projectileData of projectileDataList) {
      projectiles.push(Projectile.deserializeForNetwork(projectileData));
    }
    floorState.projectiles = projectiles;
  }

  /**
   * Returns true if a TileObject's `isOpen` state is synced as a toggleable object (door or lever).
   * @param {!TileObject} tileObject
   * @return {boolean}
   */
  static isToggleableObject(tileObject) {
    return tileObject.kind === 'door' || tileObject.kind === 'lever';
  }

  /**
   * Returns all toggleable TileObjects (doors and levers) on a floor in map order.
   * @param {!FloorState} floorState
   * @return {!Array<!TileObject>}
   */
  static getToggleableObjects(floorState) {
    if (!floorState.map || !floorState.map.objects) {
      return [];
    }
    const result = [];
    for (let i = 0; i < floorState.map.objects.length; i++) {
      const tileObject = floorState.map.objects[i];
      if (MultiplayerSession.isToggleableObject(tileObject)) {
        result.push(tileObject);
      }
    }
    return result;
  }

  /**
   * Applies replicated open/locked state to a toggleable TileObject (door or lever).
   * @param {!FloorState} floorState
   * @param {!TileObject} tileObject
   * @param {boolean} isOpen
   * @param {(boolean|undefined)=} locked
   */
  applyToggleableObjectState(floorState, tileObject, isOpen, locked = undefined) {
    if (locked !== undefined) {
      tileObject.locked = Boolean(locked);
    }
    if (tileObject.isOpen === isOpen) {
      return;
    }
    tileObject.isOpen = isOpen;
    if (tileObject.kind === 'door') {
      tileObject.solid = !isOpen;
      tileObject.blocksLight = !isOpen;
      if (floorState.map && floorState.map.onDoorToggle) {
        floorState.map.onDoorToggle(tileObject);
      }
    }
  }

  /**
   * Applies initial boolean `isOpen` states for all toggleable objects on a floor.
   * @param {!FloorState} floorState
   * @param {!Array<boolean>} objectStates
   */
  applyToggleableObjects(floorState, objectStates) {
    const toggleableObjects = MultiplayerSession.getToggleableObjects(floorState);
    const count = Math.min(toggleableObjects.length, objectStates.length);
    for (let i = 0; i < count; i++) {
      this.applyToggleableObjectState(floorState, toggleableObjects[i], Boolean(objectStates[i]));
    }
  }

  /**
   * Applies incremental diff patches to toggleable objects (doors and levers) on a guest floor.
   * @param {!FloorState} floorState
   * @param {!Array<!Object>} patches
   */
  applyToggleableObjectDiffs(floorState, patches) {
    const toggleableObjects = MultiplayerSession.getToggleableObjects(floorState);
    for (let i = 0; i < patches.length; i++) {
      const patch = patches[i];
      const targetObj = toggleableObjects[patch['index']];
      if (targetObj) {
        this.applyToggleableObjectState(floorState, targetObj, Boolean(patch['isOpen']), patch['locked']);
      }
    }
  }

  /**
   * Applies dynamic enemies, projectiles, loot, and corpses received from the host for a floor.
   * @param {number} floorNumber
   * @param {!Object} floorData
   */
  applyDynamicFloorEntities(floorNumber, floorData) {
    if (!this.state.floorStates.has(floorNumber)) {
      return;
    }
    const floorState = this.state.getFloorState(floorNumber);
    if (Array.isArray(floorData['enemies'])) {
      this.applyDynamicEnemies(floorState, floorNumber, floorData['enemies']);
    }
    if (Array.isArray(floorData['projectiles'])) {
      this.applyDynamicProjectiles(floorState, floorData['projectiles']);
    }
    if (Array.isArray(floorData['loot'])) {
      floorState.loot = floorData['loot'].map((lootData) => LootItem.deserialize(lootData));
    }
    if (Array.isArray(floorData['corpses'])) {
      floorState.corpses = floorData['corpses'];
    }
    if (Array.isArray(floorData['toggleableObjects'])) {
      this.applyToggleableObjects(floorState, floorData['toggleableObjects']);
    }
  }

  /**
   * Applies a single player state entry from a host players_state broadcast.
   * @param {!Object} entry
   */
  applyPlayerStateEntry(entry) {
    const id = String(entry['id']);
    let player = this.state.players.get(id);
    if (!player) {
      player = new Player(entry['x'] || 0, entry['y'] || 0, id);
      this.state.players.set(id, player);
    }
    player.applyNetworkState(entry);
  }

  handlePlayersState(message) {
    for (const entry of message.players) {
      this.applyPlayerStateEntry(entry);
    }
    if (message.floors && typeof message.floors === 'object') {
      const floors = /** @type {!Object} */ (message.floors);
      for (const floorKey of Object.keys(floors)) {
        this.applyDynamicFloorEntities(Number(floorKey), floors[floorKey]);
      }
    }
    this.callbacks.updateHeadsUpDisplay();
  }

  /**
   * Clears dungeon floors (`floor > 0`) on guest baselines and notifies guests of a dungeon reset.
   */
  broadcastDungeonReset() {
    if (this.client.role !== 'host') {
      return;
    }
    for (const baseline of this.lastSentByConnectionId.values()) {
      for (const floorNumber of Array.from(baseline.floors.keys())) {
        if (floorNumber > 0) {
          baseline.floors.delete(floorNumber);
        }
      }
      baseline.townPortalsJson = '[]';
    }
    this.client.send({
      type: 'dungeon_reset'
    });
  }

  handleDungeonReset() {
    for (const floorNumber of Array.from(this.state.floorStates.keys())) {
      if (floorNumber > 0) {
        this.state.floorStates.delete(floorNumber);
      }
    }
    this.state.townPortals = [];
    if (this.callbacks.onDungeonReset) {
      this.callbacks.onDungeonReset();
    }
  }

  /**
   * Resets the guest's diff baseline for `player`'s new floor and sends a `floor_snapshot`
   * carrying both world save state and live `Player.serializeForNetwork()` motion state.
   * @param {string} playerId
   * @param {!Player} player
   */
  sendFloorSnapshot(playerId, player) {
    for (const entry of this.connectionToPlayer.entries()) {
      const connectionId = /** @type {number} */ (entry[0]);
      const mappedPlayerId = /** @type {string} */ (entry[1]);
      if (mappedPlayerId === playerId && this.lastSentByConnectionId.has(connectionId)) {
        const baseline = this.lastSentByConnectionId.get(connectionId);
        baseline.floors.delete(player.floor);
        baseline.players.clear();
      }
    }
    const floorState = this.state.serializeSaveStateForNetwork();
    const playersNetwork = Array.from(this.state.players.values(), (p) => (/** @type {!Player} */ (p)).serializeForNetwork());
    this.client.send({
      type: 'floor_snapshot',
      playerId,
      floor: player.floor,
      x: player.x,
      y: player.y,
      state: floorState,
      playersNetwork
    });
  }

  handleFloorChangeRequest(message) {
    const guestPlayer = this.state.players.get(message.playerId);
    if (!guestPlayer) {
      return;
    }
    if (this.callbacks.onHostFloorChangeRequest) {
      this.callbacks.onHostFloorChangeRequest(guestPlayer, message.direction);
    } else if (message.direction === 'up') {
      this.engine.ascendStairs(guestPlayer);
    } else {
      this.engine.descendStairs(guestPlayer);
    }
    this.sendFloorSnapshot(message.playerId, guestPlayer);
  }

  handleFloorSnapshot(message) {
    if (this.pendingJoinPlayerId) {
      this.state.localPlayerId = this.pendingJoinPlayerId;
      this.pendingJoinPlayerId = null;
    }
    if (message.state) {
      this.callbacks.applyLoadedState(message.state);
    }
    if (Array.isArray(message['playersNetwork'])) {
      for (const entry of message['playersNetwork']) {
        this.applyPlayerStateEntry(entry);
      }
    }
    if (this.state.getPlayer()) {
      this.state.getPlayer().floor = message.floor;
      this.state.getPlayer().x = message.x;
      this.state.getPlayer().y = message.y;
      this.state.getPlayer().moveTarget = null;
    }
    this.callbacks.updateHeadsUpDisplay();
    this.callbacks.startMainLoop();
  }

  handleWorldSnapshot(message) {
    if (this.pendingJoinPlayerId) {
      this.state.localPlayerId = this.pendingJoinPlayerId;
      this.pendingJoinPlayerId = null;
    }
    if (message.state) {
      this.callbacks.applyLoadedState(message.state);
    } else if (Array.isArray(message.players)) {
      this.state.players.clear();
      for (const entry of message.players) {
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
    this.callbacks.updateHeadsUpDisplay();
    this.callbacks.startMainLoop();
  }

  /**
   * Handles WebSocket connection open for the active multiplayer role.
   * @param {string} role
   */
  handleOpen(role) {
    if (role === 'host') {
      this.updateHostPlayersTable();
    } else if (role === 'guest') {
      this.client.send({ type: 'list_players' });
    }
    this.callbacks.updateHeadsUpDisplay();
  }

  handleMessage(message) {
    if (message['type'] === 'guest_message' && message['payload'] && typeof message['payload'] === 'object') {
      const connectionId = message['connectionId'];
      message = message['payload'];
      if (typeof connectionId === 'number') {
        message['_connectionId'] = connectionId;
      }
    }
    if (message.type === 'list_players' && this.client.role === 'host') {
      this.handleListPlayers();
      return;
    }
    if (message.type === 'player_list' && this.client.role === 'guest') {
      this.handlePlayerList(message);
      return;
    }
    if (message.type === 'guest_disconnected' && this.client.role === 'host') {
      this.handleGuestDisconnected(message.connectionId);
      return;
    }
    if (message.type === 'join_request' && this.client.role === 'host') {
      this.handleJoinRequest(message);
      return;
    }
    if (message.type === 'join_rejected' && this.client.role === 'guest' && message.playerId === this.state.localPlayerId) {
      this.handleJoinRejected(message);
      return;
    }
    if (message.type === 'player_actions' && this.client.role === 'host' && message.id && Array.isArray(message.actions)) {
      this.handlePlayerActions(message);
      return;
    }
    if (message.type === 'state_difference' && this.client.role === 'guest') {
      this.handleStateDifference(message);
      return;
    }
    if (message.type === 'players_state' && this.client.role === 'guest' && Array.isArray(message.players)) {
      this.handlePlayersState(message);
      return;
    }
    if (message.type === 'floor_change_request' && this.client.role === 'host') {
      this.handleFloorChangeRequest(message);
      return;
    }
    if (
      message.type === 'floor_snapshot' &&
      this.client.role === 'guest' &&
      (message.playerId === this.state.localPlayerId || message.playerId === this.pendingJoinPlayerId)
    ) {
      this.handleFloorSnapshot(message);
      return;
    }
    if (message.type === 'world_snapshot' && this.client.role === 'guest') {
      this.handleWorldSnapshot(message);
      return;
    }
    if (message.type === 'chat_message') {
      this.handleChatMessage(message);
      return;
    }
    if (message.type === 'victory' && this.client.role === 'guest') {
      const localPlayer = this.state.players.get(this.state.localPlayerId) || this.state.getPlayer();
      if (this.callbacks.onVictory && localPlayer) {
        this.callbacks.onVictory(localPlayer);
      }
      return;
    }
    if (message.type === 'victory_resumed' && this.client.role === 'guest') {
      if (this.callbacks.onVictoryResumed) {
        this.callbacks.onVictoryResumed();
      }
      return;
    }
    if (message.type === 'dungeon_reset' && this.client.role === 'guest') {
      this.handleDungeonReset();
      return;
    }
    if (message.type === 'host_left') {
      this.callbacks.endSessionToBlankScreen();
    }
  }

  /**
   * Sends a chat message locally and broadcasts it across the multiplayer session.
   * @param {string} text
   */
  sendChatMessage(text) {
    const trimmed = String(text || '').trim().slice(0, 200);
    if (!trimmed) {
      return;
    }
    const senderId = this.state.localPlayerId || 'Player';
    if (this.callbacks.addChatMessage) {
      this.callbacks.addChatMessage(senderId, trimmed);
    }
    if (this.client.role === 'host' || this.client.role === 'guest') {
      this.client.send({
        'type': 'chat_message',
        'senderId': senderId,
        'text': trimmed
      });
    }
  }

  /**
   * @param {!Object} message
   */
  handleChatMessage(message) {
    const senderId = String(message['senderId'] || 'Player');
    const text = String(message['text'] || '').trim().slice(0, 200);
    if (!text) {
      return;
    }
    if (this.client.role === 'host') {
      if (this.callbacks.addChatMessage) {
        this.callbacks.addChatMessage(senderId, text);
      }
      this.client.send({
        'type': 'chat_message',
        'senderId': senderId,
        'text': text
      });
    } else if (this.client.role === 'guest' && senderId !== this.state.localPlayerId) {
      if (this.callbacks.addChatMessage) {
        this.callbacks.addChatMessage(senderId, text);
      }
    }
  }

  broadcastWorldSnapshot() {
    if (this.client.role !== 'host') {
      return;
    }
    const playersList = [];
    for (const entry of this.state.players.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      playersList.push({ id, x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp });
    }
    this.client.send({
      type: 'world_snapshot',
      state: this.state.serializeSaveStateForNetwork(),
      players: playersList
    });
  }

  /**
   * @param {number} connectionId
   * @return {!LastSentGuestState}
   */
  getOrCreateLastSentGuestState(connectionId) {
    if (!this.lastSentByConnectionId.has(connectionId)) {
      this.lastSentByConnectionId.set(connectionId, new LastSentGuestState());
    }
    return /** @type {!LastSentGuestState} */ (this.lastSentByConnectionId.get(connectionId));
  }

  /**
   * Computes a sparse difference object containing only changed keys (plus id) vs previous.
   * @param {?Object} previous
   * @param {!Object} current
   * @return {?Object}
   */
  computeEntityDifference(previous, current) {
    if (!previous) {
      return current;
    }
    let difference = null;
    for (const key of Object.keys(current)) {
      const currentValue = current[key];
      const previousValue = previous[key];
      const changed = (currentValue !== null && typeof currentValue === 'object')
        ? JSON.stringify(currentValue) !== JSON.stringify(previousValue)
        : currentValue !== previousValue;
      if (changed) {
        if (!difference) {
          difference = { 'id': current['id'] };
        }
        difference[key] = currentValue;
      }
    }
    return difference;
  }

  /**
   * Computes differences for a collection of entities (having id and serializeForNetwork) against previousMap.
   * @template T
   * @param {!Map<string|number, T>} previousMap
   * @param {!Iterable<!Player|!Enemy>} entities
   * @return {?Object}
   */
  computeEntityMapDifference(previousMap, entities) {
    const updated = [];
    const currentIds = new Set();
    for (const entity of entities) {
      const current = entity.serializeForNetwork();
      const id = current['id'];
      currentIds.add(id);
      const previous = /** @type {?Object} */ (previousMap.get(id) || null);
      const delta = this.computeEntityDifference(previous, current);
      if (delta) {
        updated.push(delta);
        previousMap.set(id, /** @type {T} */(current));
      }
    }
    const removed = [];
    for (const previousId of previousMap.keys()) {
      if (!currentIds.has(previousId)) {
        removed.push(previousId);
        previousMap.delete(previousId);
      }
    }
    if (updated.length === 0 && removed.length === 0) {
      return null;
    }
    return { 'updated': updated, 'removed': removed };
  }

  /**
   * Computes dynamic floor state differences for a single floor against the guest's previous baseline.
   * @param {!LastSentGuestState} baseline
   * @param {number} floorNumber
   * @param {!FloorState} floorState
   * @return {?Object}
   */
  computeFloorStateDifferenceForGuest(baseline, floorNumber, floorState) {
    const previousFloor = baseline.getOrCreateFloor(floorNumber);
    const floorDifference = {};
    let hasChanges = false;

    const enemiesDifference = this.computeEntityMapDifference(previousFloor.enemies, floorState.enemies);
    if (enemiesDifference) {
      floorDifference['enemies'] = enemiesDifference;
      hasChanges = true;
    }

    const projectiles = floorState.projectiles.map((projectile) => projectile.serializeForNetwork());
    const projectilesJson = JSON.stringify(projectiles);
    if (projectilesJson !== previousFloor.projectilesJson) {
      floorDifference['projectiles'] = projectiles;
      previousFloor.projectilesJson = projectilesJson;
      hasChanges = true;
    }

    const loot = floorState.loot.map((lootItem) => lootItem.serialize());
    const lootJson = JSON.stringify(loot);
    if (lootJson !== previousFloor.lootJson) {
      floorDifference['loot'] = loot;
      previousFloor.lootJson = lootJson;
      hasChanges = true;
    }

    if (floorState.corpses.length > previousFloor.corpsesCount) {
      floorDifference['addedCorpses'] = floorState.corpses.slice(previousFloor.corpsesCount);
      previousFloor.corpsesCount = floorState.corpses.length;
      hasChanges = true;
    } else if (floorState.corpses.length < previousFloor.corpsesCount) {
      floorDifference['corpses'] = floorState.corpses;
      previousFloor.corpsesCount = floorState.corpses.length;
      hasChanges = true;
    }

    const toggleableObjects = MultiplayerSession.getToggleableObjects(floorState);
    const currentToggleableStates = [];
    for (let i = 0; i < toggleableObjects.length; i++) {
      const tileObject = toggleableObjects[i];
      currentToggleableStates.push({ isOpen: Boolean(tileObject.isOpen), locked: Boolean(tileObject.locked) });
    }
    const changedToggleableObjects = [];
    for (let i = 0; i < currentToggleableStates.length; i++) {
      const prev = previousFloor.toggleableObjects[i];
      const curr = currentToggleableStates[i];
      if (!prev || prev.isOpen !== curr.isOpen || prev.locked !== curr.locked) {
        const patch = { 'index': i, 'isOpen': curr.isOpen };
        if (curr.locked || (prev && prev.locked)) {
          patch['locked'] = curr.locked;
        }
        changedToggleableObjects.push(patch);
      }
    }
    if (changedToggleableObjects.length > 0) {
      floorDifference['toggleableObjects'] = changedToggleableObjects;
      previousFloor.toggleableObjects = currentToggleableStates;
      hasChanges = true;
    }

    if (floorState.pendingFloatingTexts && floorState.pendingFloatingTexts.length > 0) {
      floorDifference['floatingTexts'] = floorState.pendingFloatingTexts;
      hasChanges = true;
    }

    if (floorState.pendingNovaEffects && floorState.pendingNovaEffects.length > 0) {
      floorDifference['novaEffects'] = floorState.pendingNovaEffects;
      hasChanges = true;
    }

    if (previousFloor.pendingExploredTiles.length > 0) {
      floorDifference['exploredTiles'] = previousFloor.pendingExploredTiles;
      previousFloor.pendingExploredTiles = [];
      hasChanges = true;
    }

    const markedWallCoords = floorState.getMarkedExplodingWallCoords();
    const markedWallsJson = JSON.stringify(markedWallCoords);
    if (markedWallsJson !== previousFloor.markedWallsJson) {
      floorDifference['markedExplodingWalls'] = markedWallCoords;
      previousFloor.markedWallsJson = markedWallsJson;
      hasChanges = true;
    }

    if (previousFloor.pendingBrokenTiles.length > 0) {
      floorDifference['brokenTiles'] = previousFloor.pendingBrokenTiles;
      previousFloor.pendingBrokenTiles = [];
      hasChanges = true;
    }

    if (floorState.map && floorState.map.loweredWallCoords.length > previousFloor.loweredWallsCount) {
      floorDifference['loweredWalls'] = floorState.map.loweredWallCoords.slice(previousFloor.loweredWallsCount);
      previousFloor.loweredWallsCount = floorState.map.loweredWallCoords.length;
      hasChanges = true;
    }

    if (floorState.map && floorState.map.loweredWallCoords.length > 0) {
      const completed = [];
      for (const pair of floorState.map.loweredWallCoords) {
        const key = `${pair[0]},${pair[1]}`;
        if (previousFloor.completedLoweredWallKeys.has(key)) {
          continue;
        }
        const tile = floorState.map.tiles[pair[0]] && floorState.map.tiles[pair[0]][pair[1]];
        if (tile && tile.lowered) {
          previousFloor.completedLoweredWallKeys.add(key);
          completed.push(pair);
        }
      }
      if (completed.length > 0) {
        floorDifference['completedLoweredWalls'] = completed;
        hasChanges = true;
      }
    }

    return hasChanges ? floorDifference : null;
  }

  /**
   * Records a newly destroyed (broken) tile into every connected guest's LastSentFloorState for that floor.
   * @param {number} floorNumber
   * @param {number} tileRow
   * @param {number} tileColumn
   */
  recordBrokenTile(floorNumber, tileRow, tileColumn) {
    for (const baseline of this.lastSentByConnectionId.values()) {
      const floorBaseline = baseline.getOrCreateFloor(floorNumber);
      floorBaseline.pendingBrokenTiles.push([tileRow, tileColumn]);
    }
  }

  /**
   * Records a newly explored tile into every connected guest's LastSentFloorState for that floor.
   * @param {number} floorNumber
   * @param {number} tileRow
   * @param {number} tileColumn
   */
  recordExploredTile(floorNumber, tileRow, tileColumn) {
    for (const baseline of this.lastSentByConnectionId.values()) {
      const floorBaseline = baseline.getOrCreateFloor(floorNumber);
      floorBaseline.pendingExploredTiles.push([tileRow, tileColumn]);
    }
  }

  /**
   * Builds a targeted state_difference message for a single guest connection, or null if unchanged.
   * @param {number} connectionId
   * @param {!Player} guestPlayer
   * @return {?Object}
   */
  buildGuestStateDifference(connectionId, guestPlayer) {
    const baseline = this.getOrCreateLastSentGuestState(connectionId);
    const playersDifference = this.computeEntityMapDifference(baseline.players, this.state.players.values());
    const floorNumber = guestPlayer.floor ?? 0;
    const floorState = this.state.floorStates.has(floorNumber) ? this.state.getFloorState(floorNumber) : null;
    const floorDifference = floorState ? this.computeFloorStateDifferenceForGuest(baseline, floorNumber, floorState) : null;
    const townPortalsJson = JSON.stringify(this.state.townPortals || []);
    const townPortalsChanged = townPortalsJson !== baseline.townPortalsJson;
    const unlockedQuestsJson = JSON.stringify(this.state.unlockedQuests || []);
    const unlockedQuestsChanged = unlockedQuestsJson !== baseline.unlockedQuestsJson;
    if (!playersDifference && !floorDifference && !townPortalsChanged && !unlockedQuestsChanged) {
      return null;
    }
    const payload = { 'type': 'state_difference' };
    if (playersDifference) {
      payload['players'] = playersDifference;
    }
    if (floorDifference) {
      payload['floors'] = { [String(floorNumber)]: floorDifference };
    }
    if (townPortalsChanged) {
      payload['townPortals'] = this.state.townPortals || [];
      baseline.townPortalsJson = townPortalsJson;
    }
    if (unlockedQuestsChanged) {
      payload['unlockedQuests'] = this.state.unlockedQuests || [];
      baseline.unlockedQuestsJson = unlockedQuestsJson;
    }
    return payload;
  }

  /**
   * Applies an enemies difference ({ updated, removed }) in-place on a guest FloorState.
   * @param {!FloorState} floorState
   * @param {number} floorNumber
   * @param {!Object} enemiesDifference
   */
  applyEnemiesDifference(floorState, floorNumber, enemiesDifference) {
    const byId = new Map();
    for (const enemy of floorState.enemies) {
      byId.set(enemy.id, enemy);
    }
    if (Array.isArray(enemiesDifference['removed'])) {
      for (const removedId of enemiesDifference['removed']) {
        byId.delete(removedId);
      }
    }
    if (Array.isArray(enemiesDifference['updated'])) {
      for (const enemyData of enemiesDifference['updated']) {
        const existing = byId.get(enemyData['id']);
        if (existing) {
          existing.applyNetworkState(enemyData);
        } else {
          const created = Enemy.deserializeForNetwork(floorNumber, enemyData);
          byId.set(created.id, created);
        }
      }
    }
    floorState.enemies = Array.from(byId.values());
  }

  /**
   * Applies a per-floor difference from a host state_difference message.
   * @param {number} floorNumber
   * @param {!Object} floorDifference
   */
  applyFloorDifference(floorNumber, floorDifference) {
    if (!this.state.floorStates.has(floorNumber)) {
      return;
    }
    const floorState = this.state.getFloorState(floorNumber);
    if (Array.isArray(floorDifference['enemies'])) {
      this.applyDynamicEnemies(floorState, floorNumber, floorDifference['enemies']);
    } else if (floorDifference['enemies']) {
      this.applyEnemiesDifference(floorState, floorNumber, floorDifference['enemies']);
    }
    if (Array.isArray(floorDifference['projectiles'])) {
      this.applyDynamicProjectiles(floorState, floorDifference['projectiles']);
    }
    if (Array.isArray(floorDifference['loot'])) {
      floorState.loot = floorDifference['loot'].map((lootData) => LootItem.deserialize(lootData));
    }
    if (Array.isArray(floorDifference['addedCorpses'])) {
      for (const corpse of floorDifference['addedCorpses']) {
        floorState.corpses.push(corpse);
      }
    } else if (Array.isArray(floorDifference['corpses'])) {
      floorState.corpses = floorDifference['corpses'];
    }
    if (Array.isArray(floorDifference['toggleableObjects'])) {
      this.applyToggleableObjectDiffs(floorState, floorDifference['toggleableObjects']);
    }
    if (Array.isArray(floorDifference['floatingTexts']) && this.callbacks.addFloatingText) {
      for (const ft of floorDifference['floatingTexts']) {
        this.callbacks.addFloatingText(
          floorNumber, ft['x'], ft['y'], ft['text'], ft['color'], ft['life'] || 0.9, ft['playerId']);
      }
    }
    if (Array.isArray(floorDifference['novaEffects']) && this.callbacks.addNovaEffect) {
      for (const ne of floorDifference['novaEffects']) {
        this.callbacks.addNovaEffect(ne['x'], ne['y'], ne['radius'], ne['maxRadius'], ne['life'], ne['rgb']);
      }
    }
    if (Array.isArray(floorDifference['exploredTiles']) && floorState.map && floorState.map.tiles) {
      let revealedAny = false;
      for (const pair of floorDifference['exploredTiles']) {
        const tileRow = pair[0];
        const tileColumn = pair[1];
        const row = floorState.map.tiles[tileRow];
        const tile = row && row[tileColumn];
        if (tile && !tile.explored) {
          tile.explored = true;
          revealedAny = true;
        }
      }
      if (revealedAny && this.callbacks.markMinimapDirty) {
        this.callbacks.markMinimapDirty();
      }
    }
    if (Array.isArray(floorDifference['markedExplodingWalls'])) {
      floorState.setMarkedExplodingWallCoords(floorDifference['markedExplodingWalls']);
    }
    if (Array.isArray(floorDifference['brokenTiles']) && floorState.map) {
      let destroyedAny = false;
      for (const pair of floorDifference['brokenTiles']) {
        if (floorState.map.destroyWallTile(pair[0], pair[1])) {
          destroyedAny = true;
        }
      }
      if (destroyedAny && this.callbacks.markMinimapDirty) {
        this.callbacks.markMinimapDirty();
      }
    }
    if (Array.isArray(floorDifference['loweredWalls']) && floorState.map) {
      let loweredAny = false;
      for (const pair of floorDifference['loweredWalls']) {
        if (floorState.map.lowerWallTile(pair[0], pair[1])) {
          loweredAny = true;
        }
      }
      if (loweredAny && this.callbacks.markMinimapDirty) {
        this.callbacks.markMinimapDirty();
      }
    }
    if (Array.isArray(floorDifference['completedLoweredWalls']) && floorState.map) {
      for (const pair of floorDifference['completedLoweredWalls']) {
        const tile = floorState.map.tiles[pair[0]] && floorState.map.tiles[pair[0]][pair[1]];
        if (tile) {
          tile.lowering = false;
          tile.lowered = true;
        }
      }
    }
  }

  /**
   * Applies a players difference ({ updated, removed }) to state.players.
   * @param {!Object} playersDifference
   * @return {boolean} Whether the local player's HUD needs an update.
   */
  applyPlayersDifference(playersDifference) {
    let hudNeedsUpdate = false;
    if (Array.isArray(playersDifference['removed'])) {
      for (const removedId of playersDifference['removed']) {
        this.state.players.delete(removedId);
      }
    }
    if (Array.isArray(playersDifference['updated'])) {
      for (const entry of playersDifference['updated']) {
        this.applyPlayerStateEntry(entry);
        if (entry['id'] === this.state.localPlayerId) {
          hudNeedsUpdate = true;
        }
      }
    }
    return hudNeedsUpdate;
  }

  /**
   * Applies per-floor differences keyed by floor number string.
   * @param {!Object} floorsDifference
   */
  applyFloorsDifference(floorsDifference) {
    for (const floorKey of Object.keys(floorsDifference)) {
      this.applyFloorDifference(Number(floorKey), floorsDifference[floorKey]);
    }
  }

  /**
   * Handles a targeted state_difference message on the guest.
   * @param {!Object} message
   */
  handleStateDifference(message) {
    const hudNeedsUpdate = message['players']
      ? this.applyPlayersDifference(/** @type {!Object} */(message['players']))
      : false;
    if (message['floors'] && typeof message['floors'] === 'object') {
      this.applyFloorsDifference(/** @type {!Object} */(message['floors']));
    }
    if (Array.isArray(message['townPortals'])) {
      const prevSig = this.getLocalTownPortalSignature(this.state.townPortals);
      this.state.townPortals = message['townPortals'];
      const nextSig = this.getLocalTownPortalSignature(this.state.townPortals);
      if (nextSig && nextSig !== prevSig && this.callbacks.onTownPortalOpened) {
        this.callbacks.onTownPortalOpened(this.state.localPlayerId);
      }
    }
    if (Array.isArray(message['unlockedQuests'])) {
      this.state.unlockedQuests = message['unlockedQuests'];
    }
    if (hudNeedsUpdate) {
      this.callbacks.updateHeadsUpDisplay();
    }
  }

  /**
   * Returns a signature for the local player's active town portal, or empty string if none.
   * @param {?Array<!Object>} portals
   * @return {string}
   */
  getLocalTownPortalSignature(portals) {
    if (!Array.isArray(portals) || portals.length === 0) {
      return '';
    }
    const localId = this.state.localPlayerId;
    for (let i = 0; i < portals.length; i++) {
      const portal = portals[i];
      if (portal && portal['ownerId'] === localId) {
        return `${portal['dungeonFloor']}:${portal['dungeonX']}:${portal['dungeonY']}`;
      }
    }
    return '';
  }

  broadcastPlayersState() {
    // In single-player mode, this.client.role is null, so this is a no-op.
    if (this.client.role !== 'host' || this.connectionToPlayer.size === 0) {
      return;
    }
    const now = Date.now();
    if (now - this.lastPlayersBroadcastAt < PLAYERS_STATE_BROADCAST_INTERVAL_MS) {
      return;
    }
    const targets = {};
    let hasTargets = false;
    for (const entry of this.connectionToPlayer.entries()) {
      const connectionId = /** @type {number} */ (entry[0]);
      const playerId = /** @type {string} */ (entry[1]);
      const guestPlayer = this.state.players.get(playerId);
      if (!guestPlayer) {
        continue;
      }
      const difference = this.buildGuestStateDifference(connectionId, guestPlayer);
      if (difference) {
        targets[String(connectionId)] = difference;
        hasTargets = true;
      }
    }
    if (!hasTargets) {
      for (const floorState of this.state.floorStates.values()) {
        floorState.pendingFloatingTexts = [];
        floorState.pendingNovaEffects = [];
      }
      return;
    }
    this.lastPlayersBroadcastAt = now;
    this.client.send({ 'type': 'targeted_messages', 'targets': targets });
    for (const floorState of this.state.floorStates.values()) {
      floorState.pendingFloatingTexts = [];
      floorState.pendingNovaEffects = [];
    }
  }

  requestFloorChange(direction) {
    if (this.client.role !== 'guest') {
      return false;
    }
    this.client.send({
      type: 'floor_change_request',
      playerId: this.state.localPlayerId,
      direction
    });
    return true;
  }

  /**
   * Broadcasts the victory event to all connected guests when hosting.
   * @param {string} victorPlayerId
   */
  broadcastVictory(victorPlayerId) {
    if (this.client.role !== 'host') {
      return;
    }
    this.client.send({
      type: 'victory',
      victorPlayerId
    });
  }

  /**
   * Broadcasts that the host chose to keep exploring after victory.
   */
  broadcastVictoryResumed() {
    if (this.client.role !== 'host') {
      return;
    }
    this.client.send({
      type: 'victory_resumed'
    });
  }

  onRemotePlayerFloorChange(remotePlayer) {
    if (this.client.role !== 'host' || !remotePlayer) {
      return;
    }
    /** @type {?string} */
    let targetPlayerId = null;
    for (const entry of this.state.players.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      if (p === remotePlayer) {
        targetPlayerId = id;
        break;
      }
    }
    if (!targetPlayerId) {
      return;
    }
    this.sendFloorSnapshot(targetPlayerId, remotePlayer);
  }
}
