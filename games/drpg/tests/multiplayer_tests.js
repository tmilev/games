/**
 * DRPG — Multiplayer Unit Tests
 */
import { assert } from './test_utilities.js';
import { createMockMultiplayerPair } from './mock_multiplayer_client.js';
import { GameEngine } from '../src/game_engine.js';
import { GameState, FloorState } from '../src/game_state.js';
import { PlayerAction } from '../src/player_action.js';
import { MultiplayerSession } from '../src/multiplayer_session.js';
import { Player } from '../src/entities.js';
import { DungeonMap, Tile } from '../src/map.js';
import { TILE_SIZE } from '../src/room.js';

function createWalkableMap(cols = 10, rows = 10) {
  const map = new DungeonMap(cols, rows, 1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      map.tiles[r][c] = new Tile(1, false);
    }
  }
  return map;
}

function testMockMultiplayerPairMessageDelivery() {
  const { host, guest } = createMockMultiplayerPair();
  const hostInbox = [];
  const guestInbox = [];
  host.setHandlers({ onMessage: (msg) => hostInbox.push(msg) });
  guest.setHandlers({ onMessage: (msg) => guestInbox.push(msg) });

  host.send({ type: 'ping', value: 42 });
  guest.send({ type: 'pong', value: 99 });

  assert(guestInbox.length === 1 && guestInbox[0].type === 'ping' && guestInbox[0].value === 42,
    'guest should receive message sent by host');
  assert(hostInbox.length === 1 && hostInbox[0].type === 'pong' && hostInbox[0].value === 99,
    'host should receive message sent by guest');
}

function testHostSendsFloorSnapshotOnRemotePlayerFloorChange() {
  const { host: hostClient, guest: guestClient } = createMockMultiplayerPair();
  const guestInbox = [];
  guestClient.setHandlers({ onMessage: (msg) => guestInbox.push(msg) });

  const state = new GameState();
  const townMap = createWalkableMap(10, 10);
  townMap.stairsPosition = { x: 5 * TILE_SIZE, y: 5 * TILE_SIZE };
  state.floorStates.set(0, new FloorState(townMap));

  const floor1Map = createWalkableMap(10, 10);
  floor1Map.upStairsPosition = { x: 2 * TILE_SIZE, y: 2 * TILE_SIZE };
  floor1Map.stairsPosition = { x: 8 * TILE_SIZE, y: 8 * TILE_SIZE };
  state.floorStates.set(1, new FloorState(floor1Map));

  const hostPlayer = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'host');
  hostPlayer.floor = 1;
  const guestPlayer = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'guest');
  guestPlayer.floor = 0;
  state.players.set('host', hostPlayer);
  state.players.set('guest', guestPlayer);
  state.localPlayerId = 'host';

  const engine = new GameEngine(state, {
    player: hostPlayer,
    onRemotePlayerFloorChange: (remotePlayer) => {
      hostClient.send({
        type: 'floor_snapshot',
        playerId: remotePlayer === guestPlayer ? 'guest' : 'unknown',
        floor: remotePlayer.floor,
        x: remotePlayer.x,
        y: remotePlayer.y
      });
    }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  engine.update(0.016, { host: [], guest: [] });

  assert(guestInbox.length === 1, 'guest should receive 1 floor_snapshot message');
  assert(guestInbox[0].type === 'floor_snapshot', 'message type should be floor_snapshot');
  assert(guestInbox[0].playerId === 'guest', 'floor_snapshot should target guest');
  assert(guestInbox[0].floor === 1, 'floor_snapshot should report floor 1');
}

function testMultiplayerE2EBothPlayersDescendToSameMap() {
  const { host: hostClient, guest: guestClient } = createMockMultiplayerPair();

  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const townMap = createWalkableMap(10, 10);
  townMap.stairsPosition = { x: 5 * TILE_SIZE, y: 5 * TILE_SIZE };
  hostState.floorStates.set(0, new FloorState(townMap));
  const player1 = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'host');
  player1.floor = 0;
  hostState.players.set('host', player1);

  const guestState = new GameState();
  guestState.localPlayerId = 'guest';
  guestClient.setHandlers({
    onMessage: (msg) => {
      if (msg.type === 'floor_snapshot' && msg.playerId === 'guest') {
        guestState.loadSaveState(msg.state, 'guest');
        const guestLocal = guestState.getPlayer();
        if (guestLocal) {
          guestLocal.floor = msg.floor;
          guestLocal.x = msg.x;
          guestLocal.y = msg.y;
        }
      }
    }
  });

  // Player 2 connects in town.
  const player2 = new Player(3 * TILE_SIZE, 3 * TILE_SIZE, 'guest');
  player2.floor = 0;
  hostState.players.set('guest', player2);

  const hostEngine = new GameEngine(hostState, {
    player: player1,
    onRemotePlayerFloorChange: (remotePlayer) => {
      if (remotePlayer !== player2) {
        return;
      }
      const snapshot = hostState.serializeSaveStateForNetwork();
      hostClient.send({
        type: 'floor_snapshot',
        playerId: 'guest',
        floor: remotePlayer.floor,
        x: remotePlayer.x,
        y: remotePlayer.y,
        state: snapshot
      });
    }
  });
  hostEngine.maybeBuildFloorEngine(0);

  // Player 1 descends to floor 1.
  player1.floor = 1;
  const floor1State = new FloorState(createWalkableMap(10, 10));
  hostState.floorStates.set(1, floor1State);
  floor1State.map.upStairsPosition = { x: 2 * TILE_SIZE, y: 2 * TILE_SIZE };
  floor1State.map.stairsPosition = { x: 8 * TILE_SIZE, y: 8 * TILE_SIZE };
  hostEngine.maybeBuildFloorEngine(1);
  assert(player1.floor === 1, 'player1 should be on floor 1');
  assert(player2.floor === 0, 'player2 should still be in town (floor 0)');

  // Player 2 walks onto town's down staircase and descends.
  player2.x = townMap.stairsPosition.x;
  player2.y = townMap.stairsPosition.y;
  hostEngine.update(0.016, { host: [], guest: [] });

  assert(player2.floor === 1, 'player2 on host should now be on floor 1');
  assert(guestState.getPlayer().floor === 1, 'guest client player should now be on floor 1');
  const guestFloor1Map = guestState.getFloorState(1)?.map;
  const hostFloor1Map = hostState.getFloorState(1)?.map;
  assert(
    guestFloor1Map && hostFloor1Map &&
    guestFloor1Map.stairsPosition?.x === hostFloor1Map.stairsPosition?.x &&
    guestFloor1Map.stairsPosition?.y === hostFloor1Map.stairsPosition?.y,
    'player1 and player2 should be on the same floor 1 map'
  );
}

function testMultiplayerSessionBuffersMultipleActionBatches() {
  const state = new GameState();
  const engine = new GameEngine(state, {});
  const session = new MultiplayerSession(state, engine, {
    applyLoadedState() {},
    updateHeadsUpDisplay() {},
    startMainLoop() {},
    endSessionToBlankScreen() {}
  });

  session.handlePlayerActions({
    id: 'guest1',
    actions: [
      { type: 'move', timestamp: 10, moveX: 1 },
      { type: 'attackMelee', timestamp: 15, targetX: 120, targetY: 80 }
    ]
  });
  session.handlePlayerActions({
    id: 'guest1',
    actions: [
      { type: 'drinkPotion', timestamp: 20 }
    ]
  });

  const drained = session.drainRemoteActions();
  assert(Array.isArray(drained['guest1']) && drained['guest1'].length === 3, 'expected all 3 actions from both batches to be buffered');
  assert(drained['guest1'][0] instanceof PlayerAction && drained['guest1'][0].type === 'move', 'expected first action to be move');
  assert(drained['guest1'][1].type === 'attackMelee' && drained['guest1'][2].type === 'drinkPotion', 'expected subsequent actions in order');
  assert(Object.keys(session.drainRemoteActions()).length === 0, 'expected drainRemoteActions to clear the buffer');
}

export function runMultiplayerTests() {
  testMockMultiplayerPairMessageDelivery();
  testHostSendsFloorSnapshotOnRemotePlayerFloorChange();
  testMultiplayerE2EBothPlayersDescendToSameMap();
  testMultiplayerSessionBuffersMultipleActionBatches();
}
