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
import { multiplayerClient } from './multiplayer.js';

const PLAYERS_STATE_BROADCAST_INTERVAL_MS = 20;

/**
 * @typedef {{
 *   applyLoadedState: function(!Object): void,
 *   updateHeadsUpDisplay: function(): void,
 *   startMainLoop: function(): void,
 *   endSessionToBlankScreen: function(): void
 * }}
 */
export let MultiplayerSessionCallbacks;

export class MultiplayerSession {
  /**
   * @param {!GameState} state
   * @param {!GameEngine} engine
   * @param {!MultiplayerSessionCallbacks} callbacks
   */
  constructor(state, engine, callbacks) {
    /** @type {!GameState} */
    this.state = state;
    /** @type {!GameEngine} */
    this.engine = engine;
    /** @type {!MultiplayerSessionCallbacks} */
    this.callbacks = callbacks;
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
  }

  reset() {
    this.connectionToPlayer.clear();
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
    if (multiplayerClient.role === 'host') {
      this.updateHostPlayersTable();
    } else if (multiplayerClient.role === 'guest') {
      multiplayerClient.renderGuestTraffic({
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
    if (multiplayerClient.role !== 'host') {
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
        connectionId: null,
        floor: p.floor ?? 0,
        msgs,
        bytes,
        msgsPerSec: traffic ? traffic.msgsPerSec : 0,
        kbPerSec: traffic ? traffic.kbPerSec : 0,
        connected: false
      });
    }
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

  handlePlayerList(message) {
    multiplayerClient.renderPlayerList(message.players || [], this.state.localPlayerId, (chosenId) => {
      this.state.localPlayerId = chosenId;
      try {
        sessionStorage.setItem('drpg_tab_player_id', chosenId);
      } catch (e) { }
      multiplayerClient.clearPlayerList();
      multiplayerClient.send({ type: 'join_request', playerId: chosenId });
    });
  }

  handleJoinRequest(message) {
    const guestId = message.playerId;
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

  handleJoinRejected(message) {
    multiplayerClient.openModal('join');
    multiplayerClient.setStatus(message.reason || 'That player is already connected.', true);
    multiplayerClient.send({ type: 'list_players' });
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
   * @param {!FloorState} floorState
   * @param {!TileObject} tileObject
   * @param {boolean} isOpen
   */
  applyDynamicDoorState(floorState, tileObject, isOpen) {
    if (tileObject.isOpen === isOpen) {
      return;
    }
    tileObject.isOpen = isOpen;
    tileObject.solid = !isOpen;
    tileObject.blocksLight = !isOpen;
    if (floorState.map && floorState.map.onDoorToggle) {
      floorState.map.onDoorToggle(tileObject);
    }
  }

  /**
   * @param {!FloorState} floorState
   * @param {!Array<boolean>} doorStates
   */
  applyDynamicDoors(floorState, doorStates) {
    if (!floorState.map || !floorState.map.objects) {
      return;
    }
    let doorIndex = 0;
    for (let i = 0; i < floorState.map.objects.length && doorIndex < doorStates.length; i++) {
      const tileObject = floorState.map.objects[i];
      if (tileObject.kind === 'door') {
        this.applyDynamicDoorState(floorState, tileObject, Boolean(doorStates[doorIndex++]));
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
    if (Array.isArray(floorData['doors'])) {
      this.applyDynamicDoors(floorState, floorData['doors']);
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

  handleFloorChangeRequest(message) {
    const guestPlayer = this.state.players.get(message.playerId);
    if (!guestPlayer) {
      return;
    }
    if (message.direction === 'up') {
      this.engine.ascendStairs(guestPlayer);
    } else {
      this.engine.descendStairs(guestPlayer);
    }
    const floorState = this.state.serializeSaveStateForNetwork();
    multiplayerClient.send({
      type: 'floor_snapshot',
      playerId: message.playerId,
      floor: guestPlayer.floor,
      x: guestPlayer.x,
      y: guestPlayer.y,
      state: floorState
    });
  }

  handleFloorSnapshot(message) {
    if (message.state) {
      this.callbacks.applyLoadedState(message.state);
    }
    if (this.state.getPlayer()) {
      this.state.getPlayer().floor = message.floor;
      this.state.getPlayer().x = message.x;
      this.state.getPlayer().y = message.y;
      this.state.getPlayer().moveTarget = null;
    }
    this.callbacks.updateHeadsUpDisplay();
  }

  handleWorldSnapshot(message) {
    if (message.state) {
      this.callbacks.applyLoadedState(message.state);
    }
    this.state.players.clear();
    if (Array.isArray(message.players)) {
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
    this.callbacks.startMainLoop();
  }

  handleMessage(message) {
    if (message['type'] === 'guest_message' && message['payload'] && typeof message['payload'] === 'object') {
      const connectionId = message['connectionId'];
      message = message['payload'];
      if (typeof connectionId === 'number') {
        message['_connectionId'] = connectionId;
      }
    }
    if (message.type === 'list_players' && multiplayerClient.role === 'host') {
      this.handleListPlayers();
      return;
    }
    if (message.type === 'player_list' && multiplayerClient.role === 'guest') {
      this.handlePlayerList(message);
      return;
    }
    if (message.type === 'guest_disconnected' && multiplayerClient.role === 'host') {
      this.handleGuestDisconnected(message.connectionId);
      return;
    }
    if (message.type === 'join_request' && multiplayerClient.role === 'host') {
      this.handleJoinRequest(message);
      return;
    }
    if (message.type === 'join_rejected' && multiplayerClient.role === 'guest' && message.playerId === this.state.localPlayerId) {
      this.handleJoinRejected(message);
      return;
    }
    if (message.type === 'player_actions' && multiplayerClient.role === 'host' && message.id && Array.isArray(message.actions)) {
      this.handlePlayerActions(message);
      return;
    }
    if (message.type === 'players_state' && multiplayerClient.role === 'guest' && Array.isArray(message.players)) {
      this.handlePlayersState(message);
      return;
    }
    if (message.type === 'floor_change_request' && multiplayerClient.role === 'host') {
      this.handleFloorChangeRequest(message);
      return;
    }
    if (message.type === 'floor_snapshot' && multiplayerClient.role === 'guest' && message.playerId === this.state.localPlayerId) {
      this.handleFloorSnapshot(message);
      return;
    }
    if (message.type === 'world_snapshot' && multiplayerClient.role === 'guest') {
      this.handleWorldSnapshot(message);
      return;
    }
    if (message.type === 'host_left') {
      this.callbacks.endSessionToBlankScreen();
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

  broadcastPlayersState() {
    // In single-player mode, multiplayerClient.role is null, so this is a no-op.
    if (multiplayerClient.role !== 'host' || this.connectionToPlayer.size === 0) {
      return;
    }
    const now = Date.now();
    if (now - this.lastPlayersBroadcastAt < PLAYERS_STATE_BROADCAST_INTERVAL_MS) {
      return;
    }
    const playersList = [];
    for (const player of this.state.players.values()) {
      playersList.push(player.serializeForNetwork());
    }
    const floors = {};
    for (const floorNumber of this.engine.floorsWithPlayers().keys()) {
      const floorState = this.state.getFloorState(floorNumber);
      if (!floorState) {
        continue;
      }
      floors[String(floorNumber)] = {
        enemies: floorState.enemies.map((enemy) => enemy.serializeForNetwork()),
        projectiles: floorState.projectiles.map((projectile) => projectile.serializeForNetwork()),
        loot: floorState.loot.map((lootItem) => lootItem.serialize()),
        corpses: floorState.corpses,
        doors: floorState.map && floorState.map.objects
          ? floorState.map.objects.filter((tileObject) => tileObject.kind === 'door').map((tileObject) => Boolean(tileObject.isOpen))
          : []
      };
    }
    const payload = { players: playersList, floors };
    const serialized = JSON.stringify(payload);
    if (serialized === this.lastBroadcastPlayersJson) {
      return;
    }
    this.lastBroadcastPlayersJson = serialized;
    this.lastPlayersBroadcastAt = now;
    multiplayerClient.send({ type: 'players_state', players: playersList, floors });
  }

  requestFloorChange(direction) {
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
}
