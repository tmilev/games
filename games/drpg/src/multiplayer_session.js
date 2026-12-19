/**
 * DRPG — MultiplayerSession (coordinates host/guest state sync and protocol messages)
 */
import { Player } from './entities.js';
import { GameState } from './game_state.js';
import { GameEngine } from './game_engine.js';
import { PlayerInput } from './player_input.js';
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
    /** @type {!Object<string, !PlayerInput>} */
    this.remoteInputs = {};
    /** @type {number} */
    this.lastSyncSentAt = 0;
  }

  reset() {
    this.connectionToPlayer.clear();
    this.remoteInputs = {};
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
      // Unexpected in normal flow: a connection should only bind once, so disconnect any prior player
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
      this.callbacks.applyLoadedState(msg.state);
    }
    if (this.state.getPlayer()) {
      this.state.getPlayer().floor = msg.floor;
      this.state.getPlayer().x = msg.x;
      this.state.getPlayer().y = msg.y;
      this.state.getPlayer().moveTarget = null;
    }
    this.callbacks.updateHeadsUpDisplay();
  }

  handleWorldSnapshot(msg) {
    if (msg.state) {
      this.callbacks.applyLoadedState(msg.state);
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
    this.callbacks.startMainLoop();
  }

  handleMessage(msg) {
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
      return;
    }
    if (msg.type === 'host_left') {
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
}
