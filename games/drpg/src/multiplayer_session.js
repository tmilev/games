/**
 * DRPG — MultiplayerSession (coordinates host/guest state sync and protocol messages)
 */
import { Player } from './entities.js';
import { GameState } from './game_state.js';
import { GameEngine } from './game_engine.js';
import { PlayerAction } from './player_action.js';
import { multiplayerClient } from './multiplayer.js';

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
  }

  reset() {
    this.connectionToPlayer.clear();
    this.remoteActions = {};
    this.lastSyncSentAt = 0;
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
      connectedList.push({
        id,
        connectionId: id === this.state.localPlayerId ? 0 : (playerToConn.has(id) ? playerToConn.get(id) : null),
        floor: p.floor ?? 0,
        level: p.level,
        hp: p.hp,
        maxHp: p.maxHp,
        connected: true
      });
    }
    const disconnectedList = [];
    for (const entry of this.state.disconnectedPlayers.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      disconnectedList.push({
        id,
        connectionId: null,
        floor: p.floor ?? 0,
        level: p.level,
        hp: p.hp,
        maxHp: p.maxHp,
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
      multiplayerClient.hideModal();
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

  handlePlayersState(message) {
    for (const entry of message.players) {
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
      if (entry.walkTimer !== undefined) {
        p.walkTimer = entry.walkTimer;
      }
      if (entry.slashTimer !== undefined) {
        p.slashTimer = entry.slashTimer;
      }
      if (entry.slashAngle !== undefined) {
        p.slashAngle = entry.slashAngle;
      }
      p.hp = entry.hp;
      p.maxHp = entry.maxHp;
    }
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
    if (multiplayerClient.role !== 'host') {
      return;
    }
    const playersList = [];
    for (const entry of this.state.players.entries()) {
      const id = /** @type {string} */ (entry[0]);
      const p = /** @type {!Player} */ (entry[1]);
      playersList.push({
        id,
        x: p.x,
        y: p.y,
        floor: p.floor ?? 0,
        facing: p.facing,
        moveAngle: p.moveAngle,
        isMoving: p.isMoving,
        walkTimer: p.walkTimer,
        slashTimer: p.slashTimer,
        slashAngle: p.slashAngle,
        hp: p.hp,
        maxHp: p.maxHp
      });
    }
    multiplayerClient.send({ type: 'players_state', players: playersList });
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
