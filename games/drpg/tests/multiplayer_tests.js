/**
 * DRPG — Multiplayer Unit Tests
 */
import { assert, createTestMap } from './test_utilities.js';
import { FloorSprite } from '../src/data/render_constants.js';
import { createMockMultiplayerPair } from './mock_multiplayer_client.js';
import { GameEngine } from '../src/game_engine.js';
import { EngineWorkerHost } from '../src/engine_worker_host.js';
import { GameState, FloorState } from '../src/game_state.js';
import { ExplodingWall } from '../src/floor_state.js';
import { PlayerAction } from '../src/player_action.js';
import { multiplayerClient } from '../src/multiplayer.js';
import { MultiplayerSession } from '../src/multiplayer_session.js';
import { Player, Projectile, createEnemy } from '../src/entities.js';
import { FloorEngine } from '../src/floor_engine.js';
import { DungeonMap, Tile } from '../src/map.js';
import { TILE_SIZE } from '../src/room.js';
import { NOOP_MULTIPLAYER_DIFFERENCE_UPDATER } from '../src/multiplayer_interfaces.js';

function createWalkableMap(cols = 10, rows = 10) {
  return createTestMap(cols, rows, 1, false);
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
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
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
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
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
  const engine = new GameEngine(state, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  const session = new MultiplayerSession(state, engine, {
    applyLoadedState() { },
    updateHeadsUpDisplay() { },
    startMainLoop() { },
    endSessionToBlankScreen() { }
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

function testGuestEquipItemSyncsViaStateDifference() {
  const { host: hostClient, guest: guestClient } = createMockMultiplayerPair();
  const hostState = new GameState();
  const guestState = new GameState();
  hostState.localPlayerId = 'host';
  guestState.localPlayerId = 'guest';

  const hostPlayer = new Player(100, 100, 'host');
  hostPlayer.floor = 0;
  hostState.players.set('host', hostPlayer);
  const guestPlayerOnHost = new Player(120, 100, 'guest');
  guestPlayerOnHost.floor = 0;
  guestPlayerOnHost.inventoryData.items.push({ id: 'bone_charm', name: 'Bone Charm', slot: 'amulet', stats: { hp: 10 } });
  hostState.players.set('guest', guestPlayerOnHost);

  const townMap = createWalkableMap(10, 10);
  hostState.floorStates.set(0, new FloorState(townMap));
  guestState.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  guestState.players.set('guest', new Player(120, 100, 'guest'));

  const hostEngine = new GameEngine(hostState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  hostEngine.maybeBuildFloorEngine(0);
  const guestEngine = new GameEngine(guestState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });

  let guestHudUpdates = 0;
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState() { },
    updateHeadsUpDisplay() { },
    startMainLoop() { },
    endSessionToBlankScreen() { }
  });
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState() { },
    updateHeadsUpDisplay() { guestHudUpdates++; },
    startMainLoop() { },
    endSessionToBlankScreen() { }
  });

  hostSession.connectionToPlayer.set(1, 'guest');
  hostEngine.context.multiplayerDifferenceUpdater = hostSession;
  hostClient.setHandlers({ onMessage: (msg) => hostSession.handleMessage(msg) });
  guestClient.setHandlers({
    onMessage: (msg) => {
      if (msg['type'] === 'targeted_messages' && msg['targets'] && msg['targets']['1']) {
        guestSession.handleMessage(msg['targets']['1']);
        return;
      }
      guestSession.handleMessage(msg);
    }
  });

  // Initial sync pushes Bone Charm into guest's inventory.
  const initialDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(initialDiff !== null, 'host should build initial state_difference');
  guestSession.handleStateDifference(initialDiff);
  assert(guestState.getPlayer().inventoryData.items.length === 1, 'guest should receive initial inventory item');

  // Guest sends consumeInventoryItem action to equip Bone Charm.
  hostSession.handlePlayerActions({
    id: 'guest',
    actions: [{ type: 'consumeInventoryItem', index: 0 }]
  });
  const drained = hostSession.drainRemoteActions();
  hostEngine.update(0.016, Object.assign({ host: [] }, drained));
  const equipDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(equipDiff !== null, 'host should build state_difference after equip');
  guestSession.handleStateDifference(equipDiff);

  assert(guestPlayerOnHost.inventoryData.items.length === 0, 'host should remove equipped item from guest inventory');
  assert(guestPlayerOnHost.inventoryData.equipped['amulet'] && guestPlayerOnHost.inventoryData.equipped['amulet'].name === 'Bone Charm', 'host should equip Bone Charm');
  assert(guestState.getPlayer().inventoryData.items.length === 0, 'guest inventory should be empty after equip');
  assert(guestState.getPlayer().inventoryData.equipped['amulet'] && guestState.getPlayer().inventoryData.equipped['amulet'].name === 'Bone Charm', 'guest should receive equipped Bone Charm');
  assert(guestHudUpdates >= 2, 'guest HUD should update after equip');
}

function testHostRevealMinimapSyncsToGuestViaStateDifference() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostMap = createTestMap(20, 20, 0, false);
  hostState.floorStates.set(1, new FloorState(hostMap));
  const hostPlayer = new Player(10 * TILE_SIZE, 10 * TILE_SIZE, 'host');
  hostPlayer.floor = 1;
  const guestPlayerOnHost = new Player(3 * TILE_SIZE, 3 * TILE_SIZE, 'guest');
  guestPlayerOnHost.floor = 1;
  hostState.players.set('host', hostPlayer);
  hostState.players.set('guest', guestPlayerOnHost);

  const hostEngine = new GameEngine(hostState, {
    player: hostPlayer,
    state: hostState,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  hostEngine.context.multiplayerDifferenceUpdater = hostSession;
  hostEngine.maybeBuildFloorEngine(1);
  hostSession.connectionToPlayer.set(1, 'guest');
  hostEngine.context.multiplayerDifferenceUpdater = hostSession;

  const guestState = new GameState();
  guestState.localPlayerId = 'guest';
  const guestMap = createTestMap(20, 20, 0, false);
  guestState.floorStates.set(1, new FloorState(guestMap));
  const guestLocalPlayer = new Player(3 * TILE_SIZE, 3 * TILE_SIZE, 'guest');
  guestLocalPlayer.floor = 1;
  guestState.players.set('guest', guestLocalPlayer);
  const guestEngine = new GameEngine(guestState, {
    player: guestLocalPlayer,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  guestEngine.maybeBuildFloorEngine(1);

  let minimapDirtied = 0;
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { },
    markMinimapDirty: () => {
      minimapDirtied++;
    }
  });

  // Establish initial baseline, then step host and reveal tiles around hostPlayer at (10, 10).
  hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  hostEngine.update(0.016, { host: [], guest: [] });
  const diff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(diff !== null, 'host should build state_difference with exploredTiles');
  guestSession.handleStateDifference(diff);

  assert(guestMap.tiles[10][10].explored, 'guest should see host-revealed tile (10, 10) on minimap');
  assert(minimapDirtied >= 1, 'guest should mark minimap dirty after receiving exploredTiles');
}

function testGuestKillGrantsXpToGuestViaStateDifference() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostMap = createWalkableMap(10, 10);
  hostMap.stairsPosition = null;
  hostMap.upStairsPosition = null;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      hostMap.tiles[r][c] = new Tile(0, false);
    }
  }
  const hostFloor = new FloorState(hostMap);
  const enemy = createEnemy(5 * TILE_SIZE + 20, 5 * TILE_SIZE, 'skeleton', 1);
  enemy.hp = 1;
  enemy.xpValue = 42;
  hostFloor.enemies.push(enemy);
  hostState.floorStates.set(1, hostFloor);

  const hostPlayer = new Player(1 * TILE_SIZE, 1 * TILE_SIZE, 'host');
  hostPlayer.floor = 1;
  const guestPlayerOnHost = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'guest');
  guestPlayerOnHost.floor = 1;
  guestPlayerOnHost.moveAngle = 0;
  hostState.players.set('host', hostPlayer);
  hostState.players.set('guest', guestPlayerOnHost);

  const hostEngine = new GameEngine(hostState, {
    player: hostPlayer,
    state: hostState,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  hostEngine.maybeBuildFloorEngine(1);
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  hostSession.connectionToPlayer.set(1, 'guest');

  const guestState = new GameState();
  guestState.localPlayerId = 'guest';
  guestState.floorStates.set(1, new FloorState(createWalkableMap(10, 10)));
  const guestLocalPlayer = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'guest');
  guestLocalPlayer.floor = 1;
  guestState.players.set('guest', guestLocalPlayer);
  const guestEngine = new GameEngine(guestState, {
    player: guestLocalPlayer,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  let guestHudUpdates = 0;
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { guestHudUpdates++; },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  // Establish baseline.
  hostSession.buildGuestStateDifference(1, guestPlayerOnHost);

  // Guest attacks and kills the skeleton.
  hostEngine.update(0.016, {
    host: [],
    guest: [new PlayerAction({ type: 'attackMelee' })]
  });
  const diff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(diff !== null, 'host should build state_difference after guest kill');
  guestSession.handleStateDifference(diff);

  assert(hostPlayer.xp === 0 && hostPlayer.kills === 0, 'host should not receive guest kill XP');
  assert(guestLocalPlayer.xp === 42 && guestLocalPlayer.kills === 1, `guest should receive 42 XP and 1 kill, got xp=${guestLocalPlayer.xp}, kills=${guestLocalPlayer.kills}`);
  assert(guestHudUpdates >= 1, 'guest HUD should update after XP gain');
}

function testGuestRejoinFromDisconnectedPlayersStartsMainLoop() {
  const { host: hostClient, guest: guestClient } = createMockMultiplayerPair();
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostMap = createWalkableMap(10, 10);
  hostState.floorStates.set(0, new FloorState(hostMap));
  const hostPlayer = new Player(100, 100, 'host');
  hostState.players.set('host', hostPlayer);
  const disconnectedGuest = new Player(140, 140, 'guest@gmail.com');
  disconnectedGuest.floor = 0;
  hostState.disconnectedPlayers.set('guest@gmail.com', disconnectedGuest);

  const hostEngine = new GameEngine(hostState, {
    player: hostPlayer,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  hostEngine.maybeBuildFloorEngine(0);
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  const guestState = new GameState();
  guestState.localPlayerId = 'guest@gmail.com';
  const guestEngine = new GameEngine(guestState, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  let guestMainLoopStarted = 0;
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState: (loaded) => {
      guestEngine.loadSaveState(loaded, guestState.localPlayerId);
    },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => {
      guestMainLoopStarted++;
    },
    endSessionToBlankScreen: () => { }
  });

  let sentSnapshot = null;
  const prevSend = multiplayerClient.send;
  multiplayerClient.send = (msg) => {
    if (msg && msg.type === 'floor_snapshot') {
      sentSnapshot = msg;
    }
  };
  try {
    hostSession.handleJoinRequest({ type: 'join_request', playerId: 'guest@gmail.com' });
  } finally {
    multiplayerClient.send = prevSend;
  }
  assert(sentSnapshot !== null, 'host should send floor_snapshot for rejoining disconnected guest');
  guestSession.handleFloorSnapshot(sentSnapshot);

  assert(guestMainLoopStarted === 1, 'guest rejoining from disconnectedPlayers via floor_snapshot should start main loop');
  assert(guestState.getPlayer().id === 'guest@gmail.com', 'guest should have its local player after floor_snapshot');
}

function testGuestBuyAndSellSyncsViaStateDifference() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostPlayer = new Player(100, 100, 'host');
  const guestPlayerOnHost = new Player(120, 100, 'guest');
  guestPlayerOnHost.gold = 100;
  const startPotions = guestPlayerOnHost.potions;
  const startManaPotions = guestPlayerOnHost.manaPotions;
  guestPlayerOnHost.inventoryData.add({
    id: 'rusty_dagger',
    name: 'Rusty Dagger',
    slot: 'weapon',
    rarity: 'common',
    stats: { damageBonus: 2 }
  });
  hostState.players.set('host', hostPlayer);
  hostState.players.set('guest', guestPlayerOnHost);

  const hostEngine = new GameEngine(hostState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  hostEngine.maybeBuildFloorEngine(0);
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  hostSession.connectionToPlayer.set(1, 'guest');
  hostEngine.context.multiplayerDifferenceUpdater = hostSession;

  const guestState = new GameState();
  guestState.localPlayerId = 'guest';
  const guestPlayer = new Player(120, 100, 'guest');
  guestPlayer.gold = 100;
  guestState.players.set('guest', guestPlayer);
  const guestEngine = new GameEngine(guestState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  guestEngine.maybeBuildFloorEngine(0);
  let hudUpdates = 0;
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { hudUpdates++; },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  // Establish initial baseline.
  const initialDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(initialDiff !== null, 'host should build initial state_difference');
  guestSession.handleStateDifference(initialDiff);

  // Guest buys a health potion (index 0) and a mana potion (index 1).
  hostSession.handlePlayerActions({
    id: 'guest',
    actions: [
      { type: 'buyShopItem', index: 0, timestamp: 1 },
      { type: 'buyShopItem', index: 1, timestamp: 2 }
    ]
  });
  hostEngine.update(0.05, hostSession.drainRemoteActions());

  const buyDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(buyDiff !== null, 'host should emit state_difference after guest buyShopItem');
  guestSession.handleStateDifference(buyDiff);
  assert(guestState.getPlayer().gold === 70, `guest gold should be 70 after buying both potions, got ${guestState.getPlayer().gold}`);
  assert(guestState.getPlayer().potions === startPotions + 1, 'guest potions should increment via state_difference');
  assert(guestState.getPlayer().manaPotions === startManaPotions + 1, 'guest manaPotions should increment via state_difference');
  assert(hudUpdates >= 1, 'guest HUD should update after buy diff');

  // Guest sells the inventory item (index 0).
  hostSession.handlePlayerActions({
    id: 'guest',
    actions: [{ type: 'sellInventoryItem', index: 0, timestamp: 3 }]
  });
  hostEngine.update(0.05, hostSession.drainRemoteActions());

  const sellDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(sellDiff !== null, 'host should emit state_difference after guest sellInventoryItem');
  guestSession.handleStateDifference(sellDiff);
  assert(guestState.getPlayer().inventoryData.items.length === 0, 'guest inventory should be empty after sell diff');
  assert(guestState.getPlayer().gold > 70, 'guest gold should increase after sell diff');
  const townDiff = sellDiff['floors'] && sellDiff['floors']['0'];
  assert(
    townDiff && Array.isArray(townDiff['floatingTexts']) &&
      townDiff['floatingTexts'].some((ft) => ft['playerId'] === 'guest'),
    'sell floating text should include playerId so guest logs stay scoped to local player'
  );
}

function testFrostNovaEffectSyncsToGuestViaStateDifference() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostPlayer = new Player(100, 100, 'host');
  hostPlayer.spells.knownSpells.push('frostnova');
  const guestPlayerOnHost = new Player(120, 100, 'guest');
  hostState.players.set('host', hostPlayer);
  hostState.players.set('guest', guestPlayerOnHost);

  const hostEngine = new GameEngine(hostState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  const hostFloorEngine = hostEngine.maybeBuildFloorEngine(0);
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  hostSession.connectionToPlayer.set(1, 'guest');
  hostEngine.context.multiplayerDifferenceUpdater = hostSession;

  const guestState = new GameState();
  guestState.localPlayerId = 'guest';
  guestState.players.set('guest', new Player(120, 100, 'guest'));
  const guestEngine = new GameEngine(guestState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  guestEngine.maybeBuildFloorEngine(0);
  const guestNovaEffects = [];
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { },
    addNovaEffect: (x, y, radius, maxRadius, life) => {
      guestNovaEffects.push({ x, y, radius, maxRadius, life });
    }
  });

  // Establish initial baseline.
  const initialDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(initialDiff !== null, 'host should build initial state_difference');
  guestSession.handleStateDifference(initialDiff);

  // Host casts Frost Nova.
  hostFloorEngine.castFrostNova(hostPlayer);
  const novaDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(novaDiff !== null && novaDiff.floors && novaDiff.floors['0'] && Array.isArray(novaDiff.floors['0'].novaEffects), 'host should include novaEffects in floor state_difference');
  assert(novaDiff.floors['0'].novaEffects.length === 1, 'novaEffects diff should contain 1 nova ring');

  guestSession.handleStateDifference(novaDiff);
  assert(guestNovaEffects.length === 1, 'guest should receive and trigger addNovaEffect');
  assert(guestNovaEffects[0].x === hostPlayer.x && guestNovaEffects[0].y === hostPlayer.y, 'guest nova effect should match caster position');
  assert(guestNovaEffects[0].maxRadius === 60 && guestNovaEffects[0].life === 0.35, 'guest nova effect should match radius and life');
}

function testMultiplayerChatRelaysAcrossHostAndGuests() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostEngine = new GameEngine(hostState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  const hostMessages = [];
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { },
    addChatMessage: (senderId, text) => {
      hostMessages.push({ senderId, text });
    }
  });

  const guestState = new GameState();
  guestState.localPlayerId = 'guest2';
  const guestEngine = new GameEngine(guestState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  const guestMessages = [];
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { },
    addChatMessage: (senderId, text) => {
      guestMessages.push({ senderId, text });
    }
  });

  const prevRole = multiplayerClient.role;
  const prevSend = multiplayerClient.send;
  const sentPayloads = [];
  try {
    multiplayerClient.role = 'host';
    multiplayerClient.send = (payload) => { sentPayloads.push(payload); };
    hostSession.handleMessage({ type: 'chat_message', senderId: 'guest1', text: 'hello dungeon!' });
    assert(hostMessages.length === 1 && hostMessages[0].senderId === 'guest1' && hostMessages[0].text === 'hello dungeon!', 'host should display guest chat message');
    assert(sentPayloads.length === 1 && sentPayloads[0].type === 'chat_message', 'host should relay chat_message to guests');

    multiplayerClient.role = 'guest';
    guestSession.handleMessage(sentPayloads[0]);
    assert(guestMessages.length === 1 && guestMessages[0].text === 'hello dungeon!', 'other guest should receive relayed chat message');

    // Originating guest should ignore its own echoed chat_message.
    guestState.localPlayerId = 'guest1';
    guestSession.handleMessage(sentPayloads[0]);
    assert(guestMessages.length === 1, 'originating guest should ignore echoed chat_message');
  } finally {
    multiplayerClient.role = prevRole;
    multiplayerClient.send = prevSend;
  }
}

function testWorldSnapshotPreservesGuestFloorAndInventory() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostPlayer = new Player(100, 100, 'host');
  hostPlayer.floor = 0;
  const guestPlayerOnHost = new Player(2757, 3556, 'guest');
  guestPlayerOnHost.floor = 1;
  guestPlayerOnHost.inventoryData.add({ id: 'iron_sword', name: 'Iron Sword', slot: 'weapon', stats: { damageBonus: 5 } });
  guestPlayerOnHost.spells.learnSpell('fireball');
  hostState.players.set('host', hostPlayer);
  hostState.players.set('guest', guestPlayerOnHost);

  const guestState = new GameState();
  guestState.localPlayerId = 'guest';
  const guestSession = new MultiplayerSession(guestState, new GameEngine(guestState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER }), {
    applyLoadedState: (loaded) => {
      guestState.loadSaveState(loaded, 'guest');
    },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  guestSession.handleWorldSnapshot({
    type: 'world_snapshot',
    state: hostState.serializeSaveStateForNetwork(),
    players: [
      { id: 'host', x: hostPlayer.x, y: hostPlayer.y, hp: hostPlayer.hp, maxHp: hostPlayer.maxHp },
      { id: 'guest', x: guestPlayerOnHost.x, y: guestPlayerOnHost.y, hp: guestPlayerOnHost.hp, maxHp: guestPlayerOnHost.maxHp }
    ]
  });

  const syncedGuest = guestState.getPlayer();
  assert(syncedGuest && syncedGuest.floor === 1, `guest floor should remain 1 after world_snapshot, got ${syncedGuest && syncedGuest.floor}`);
  assert(syncedGuest.x === 2757 && syncedGuest.y === 3556, 'guest coordinates should be preserved');
  assert(syncedGuest.inventoryData.items.length === 1, 'guest inventory should be preserved after world_snapshot');
  assert(syncedGuest.spells.knownSpells.includes('fireball'), 'guest spells should be preserved after world_snapshot');
  assert(guestState.players.get('host').floor === 0, 'host floor should be 0');
}

function testHostAscendStairsKeepsGuestOnFloor1WithConsistentState() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const townMap = createWalkableMap(10, 10);
  townMap.stairsPosition = { x: 100, y: 100 };
  const floor1Map = createWalkableMap(10, 10);
  floor1Map.upStairsPosition = { x: 100, y: 100 };
  floor1Map.stairsPosition = { x: 300, y: 300 };
  hostState.floorStates.set(0, new FloorState(townMap));
  hostState.floorStates.set(1, new FloorState(floor1Map));

  const hostPlayer = new Player(100, 100, 'host');
  hostPlayer.floor = 1;
  const guestPlayerOnHost = new Player(240, 240, 'guest');
  guestPlayerOnHost.floor = 1;
  hostState.players.set('host', hostPlayer);
  hostState.players.set('guest', guestPlayerOnHost);

  const guestState = new GameState();
  guestState.localPlayerId = 'guest';
  guestState.loadSaveState(hostState.serializeSaveStateForNetwork(), 'guest');

  const hostEngine = new GameEngine(hostState, {
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER,
    onRemotePlayerFloorChange: () => { }
  });
  hostEngine.maybeBuildFloorEngine(0);
  hostEngine.maybeBuildFloorEngine(1);
  const hostSession = new MultiplayerSession(hostState, hostEngine, {
    applyLoadedState: () => { },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  hostSession.connectionToPlayer.set(1, 'guest');
  hostEngine.context.multiplayerDifferenceUpdater = hostSession;

  const guestEngine = new GameEngine(guestState, { multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER });
  const guestSession = new MultiplayerSession(guestState, guestEngine, {
    applyLoadedState: (loaded) => {
      guestState.loadSaveState(loaded, 'guest');
    },
    updateHeadsUpDisplay: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  // Establish baseline diff on Floor 1.
  const baselineDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  if (baselineDiff) {
    guestSession.handleStateDifference(baselineDiff);
  }

  // Host ascends from Floor 1 to Town (Floor 0); guest stays on Floor 1.
  hostEngine.ascendStairs(hostPlayer);
  assert(hostPlayer.floor === 0, 'host should ascend to floor 0');
  assert(guestPlayerOnHost.floor === 1, 'guest on host should remain on floor 1');

  const ascendDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(ascendDiff !== null, 'host should emit state_difference after ascending stairs');
  guestSession.handleStateDifference(ascendDiff);

  const syncedGuest = guestState.getPlayer();
  assert(syncedGuest && syncedGuest.floor === 1, `guest should remain on floor 1, got ${syncedGuest && syncedGuest.floor}`);
  assert(syncedGuest.x === 240 && syncedGuest.y === 240, 'guest position on floor 1 should be unchanged');
  assert(guestState.players.get('host').floor === 0, 'guest should see host moved to floor 0');
  assert(Boolean(guestState.getFloorState(1)?.map), 'guest floor 1 map should remain intact');
}

function testDestroyWallsSyncsExplodingAndBrokenTilesToGuest() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  hostState.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  const hostFloor1Map = createWalkableMap(20, 20);
  hostFloor1Map.tiles[5][6].type = 1;
  hostFloor1Map.tiles[5][7].type = 1;
  const hostFloor1 = new FloorState(hostFloor1Map);
  hostState.floorStates.set(1, hostFloor1);

  const hostPlayer = new Player(5 * TILE_SIZE + TILE_SIZE / 2, 5 * TILE_SIZE + TILE_SIZE / 2, 'host');
  hostPlayer.floor = 1;
  const guestPlayerOnHost = new Player(5 * TILE_SIZE + TILE_SIZE / 2, 5 * TILE_SIZE + TILE_SIZE / 2, 'guest_1');
  guestPlayerOnHost.floor = 1;
  hostState.players.set(hostPlayer.id, hostPlayer);
  hostState.players.set(guestPlayerOnHost.id, guestPlayerOnHost);

  const guestState = new GameState();
  guestState.localPlayerId = 'guest_1';
  guestState.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  const guestFloor1Map = createWalkableMap(20, 20);
  guestFloor1Map.tiles[5][6].type = 1;
  guestFloor1Map.tiles[5][7].type = 1;
  let guestRebakes = 0;
  guestFloor1Map.onWallDestroyed = () => {
    guestRebakes++;
  };
  const guestFloor1 = new FloorState(guestFloor1Map);
  guestState.floorStates.set(1, guestFloor1);
  guestState.players.set('host', new Player(hostPlayer.x, hostPlayer.y, 'host'));
  guestState.players.set('guest_1', new Player(guestPlayerOnHost.x, guestPlayerOnHost.y, 'guest_1'));

  const hostSession = new MultiplayerSession(hostState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  const guestSession = new MultiplayerSession(guestState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  // 1. Host marks walls for exploding
  hostFloor1.explodingWalls.push(new ExplodingWall(5, 6, 2.0, 2.0));
  const markDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(markDiff !== null, 'host should emit state_difference when walls are marked');
  guestSession.handleStateDifference(markDiff);
  assert(guestFloor1.explodingWalls.length === 1 && guestFloor1.explodingWalls[0].col === 6,
    'guest should receive explodingWalls marker');

  // 2. Host destroys the wall and records the broken tile via recordBrokenTile
  hostFloor1.explodingWalls = [];
  if (hostFloor1Map.destroyWallTile(5, 6)) {
    hostSession.recordBrokenTile(1, 5, 6);
  }
  const boomDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(boomDiff !== null, 'host should emit state_difference when wall explodes');
  guestSession.handleStateDifference(boomDiff);

  assert(guestFloor1.explodingWalls.length === 0, 'guest explodingWalls should clear after explosion');
  assert(guestFloor1Map.tiles[5][6].type === 0 && guestFloor1Map.tiles[5][6].floorSprite === FloorSprite.BROKEN,
    'guest destroyed wall should become broken floor');
  assert(guestRebakes === 1, `guest torchlight recompute should fire, got ${guestRebakes}`);

  // 3. Destroying a wall earlier in row-major order than (5, 6) must still sync!
  hostFloor1Map.tiles[4][6].type = 1;
  guestFloor1Map.tiles[4][6].type = 1;
  if (hostFloor1Map.destroyWallTile(4, 6)) {
    hostSession.recordBrokenTile(1, 4, 6);
  }
  const earlierDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(earlierDiff !== null, 'host should emit state_difference for earlier-row broken wall');
  guestSession.handleStateDifference(earlierDiff);
  assert(guestFloor1Map.tiles[4][6].type === 0 && guestFloor1Map.tiles[4][6].floorSprite === FloorSprite.BROKEN,
    'guest should receive broken tile even when earlier in row-major order');
}

function testFloorEngineDestroyWallsSyncsBrokenTilesToGuest() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  hostState.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  const hostFloor1Map = createWalkableMap(20, 20);
  for (let r = 2; r < 18; r++) {
    for (let c = 2; c < 18; c++) {
      hostFloor1Map.tiles[r][c].type = 0;
    }
  }
  hostFloor1Map.stairsPosition = { x: 18 * TILE_SIZE, y: 18 * TILE_SIZE };
  hostFloor1Map.tiles[5][6].type = 1;
  const hostFloor1 = new FloorState(hostFloor1Map);
  hostState.floorStates.set(1, hostFloor1);

  const hostPlayer = new Player(5 * TILE_SIZE + TILE_SIZE / 2, 5 * TILE_SIZE + TILE_SIZE / 2, 'host');
  hostPlayer.floor = 1;
  const guestPlayerOnHost = new Player(3 * TILE_SIZE, 5 * TILE_SIZE, 'guest_1');
  guestPlayerOnHost.floor = 1;
  hostState.players.set('host', hostPlayer);
  hostState.players.set('guest_1', guestPlayerOnHost);

  const guestState = new GameState();
  guestState.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  const guestFloor1Map = createWalkableMap(20, 20);
  for (let r = 2; r < 18; r++) {
    for (let c = 2; c < 18; c++) {
      guestFloor1Map.tiles[r][c].type = 0;
    }
  }
  guestFloor1Map.tiles[5][6].type = 1;
  const guestFloor1 = new FloorState(guestFloor1Map);
  guestState.floorStates.set(1, guestFloor1);
  guestState.players.set('host', new Player(hostPlayer.x, hostPlayer.y, 'host'));
  guestState.players.set('guest_1', new Player(guestPlayerOnHost.x, guestPlayerOnHost.y, 'guest_1'));

  const hostSession = new MultiplayerSession(hostState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  const guestSession = new MultiplayerSession(guestState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  const hostEngine = new GameEngine(hostState, /** @type {!Object} */({
    state: hostState,
    multiplayerDifferenceUpdater: hostSession,
    addFloatingTextAboveLocalPlayer: () => { },
    addNovaEffect: () => { },
    updateHeadsUpDisplay: () => { },
    onRemotePlayerFloorChange: () => { }
  }));
  hostEngine.buildFloorEngine(1);

  // Prime guest baseline on floor 1
  const initialDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  if (initialDiff) {
    guestSession.handleStateDifference(initialDiff);
  }

  // Mark wall and tick FloorEngine until fuse expires
  hostFloor1.explodingWalls.push(new ExplodingWall(5, 6, 0.5, 0.5));
  hostEngine.update(0.6, {});

  assert(hostFloor1Map.tiles[5][6].type === 0 && hostFloor1Map.tiles[5][6].floorSprite === FloorSprite.BROKEN,
    'host FloorEngine should destroy marked wall when timer expires');

  const boomDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(boomDiff !== null, 'host should emit state_difference after FloorEngine explodes wall');
  guestSession.handleStateDifference(boomDiff);

  assert(guestFloor1Map.tiles[5][6].type === 0 && guestFloor1Map.tiles[5][6].floorSprite === FloorSprite.BROKEN,
    'guest should receive broken wall tile from FloorEngine -> MultiplayerSession pipeline');
}

function testLockedQuestDoorSyncsToGuestViaStateDifference() {
  const roomSpec = {
    id: 'sync_door_room',
    layout: [
      '#####',
      '#...#',
      '##Q##'
    ]
  };
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostMap = createWalkableMap(12, 12);
  const hostPlacement = hostMap.stampRoomSpec(roomSpec, 3, 3);
  const hostDoor = hostPlacement.doors[0];
  const hostFloor1 = new FloorState(hostMap);
  hostState.floorStates.set(1, hostFloor1);
  const guestPlayerOnHost = new Player(4 * TILE_SIZE, 6 * TILE_SIZE, 'guest1');
  guestPlayerOnHost.floor = 1;
  hostState.players.set('guest1', guestPlayerOnHost);

  const guestState = new GameState();
  guestState.localPlayerId = 'guest1';
  const guestMap = createWalkableMap(12, 12);
  const guestPlacement = guestMap.stampRoomSpec(roomSpec, 3, 3);
  const guestDoor = guestPlacement.doors[0];
  guestState.floorStates.set(1, new FloorState(guestMap));
  const guestPlayer = new Player(4 * TILE_SIZE, 6 * TILE_SIZE, 'guest1');
  guestPlayer.floor = 1;
  guestState.players.set('guest1', guestPlayer);

  assert(hostDoor.locked === true && guestDoor.locked === true, 'both doors should start locked');

  const hostSession = new MultiplayerSession(hostState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  hostSession.connectionToPlayer.set(1, 'guest1');

  const guestSession = new MultiplayerSession(guestState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  // Prime baseline
  const initialDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  if (initialDiff) {
    guestSession.handleStateDifference(initialDiff);
  }

  // Unlock quest door on host and sync to guest
  hostDoor.locked = false;
  const unlockDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(unlockDiff !== null, 'host should emit state_difference when quest door unlocks');
  guestSession.handleStateDifference(unlockDiff);
  assert(guestDoor.locked === false, 'guest door should unlock via state_difference');

  // Open door on host and sync to guest
  hostDoor.isOpen = true;
  hostDoor.solid = false;
  hostDoor.blocksLight = false;
  const openDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(openDiff !== null, 'host should emit state_difference when unlocked door opens');
  guestSession.handleStateDifference(openDiff);
  assert(guestDoor.isOpen === true && guestDoor.solid === false, 'guest door should open via state_difference');
}

function testProjectileDamageFloatingTextSyncsToGuestViaStateDifference() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const hostMap0 = createWalkableMap(10, 10);
  const hostMap1 = createWalkableMap(10, 10);
  hostState.floorStates.set(0, new FloorState(hostMap0));
  const hostFloor1 = new FloorState(hostMap1);
  hostState.floorStates.set(1, hostFloor1);
  const hostPlayer = new Player(2 * TILE_SIZE, 2 * TILE_SIZE, 'host');
  hostPlayer.floor = 0;
  hostState.players.set('host', hostPlayer);
  const guestPlayerOnHost = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'guest1');
  guestPlayerOnHost.floor = 1;
  hostState.players.set('guest1', guestPlayerOnHost);

  const guestState = new GameState();
  guestState.localPlayerId = 'guest1';
  guestState.floorStates.set(1, new FloorState(createWalkableMap(10, 10)));
  const guestPlayer = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'guest1');
  guestPlayer.floor = 1;
  guestState.players.set('guest1', guestPlayer);

  const hostSession = new MultiplayerSession(hostState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });
  hostSession.connectionToPlayer.set(1, 'guest1');

  const guestFloatingTexts = [];
  const guestSession = new MultiplayerSession(guestState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: (floor, x, y, text, color, life, playerId) => {
      guestFloatingTexts.push({ floor, x, y, text, color, life, playerId });
    },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  const initialDiff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  if (initialDiff) {
    guestSession.handleStateDifference(initialDiff);
  }

  const floorEngine = new FloorEngine(hostFloor1, {
    state: hostState,
    multiplayerDifferenceUpdater: NOOP_MULTIPLAYER_DIFFERENCE_UPDATER
  });
  const enemyProj = new Projectile(guestPlayerOnHost.x, guestPlayerOnHost.y, 0, 0, 12, 'arrow', 'enemy');
  hostFloor1.projectiles.push(enemyProj);
  floorEngine.handleEnemyProjectileHit(enemyProj, 0, [guestPlayerOnHost]);

  const diff = hostSession.buildGuestStateDifference(1, guestPlayerOnHost);
  assert(diff !== null, 'host should emit state_difference when projectile hits guest');
  guestSession.handleStateDifference(diff);
  assert(
    guestFloatingTexts.some((ft) => ft.floor === 1 && ft.text === '-12'),
    'guest should receive projectile damage floating text (-12) via state_difference'
  );
}

function testGuestRejoinDifferentPlayerIdFromPendingJoinProcessesFloorSnapshot() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  hostState.floorStates.set(1, new FloorState(createWalkableMap(10, 10)));
  const hostPlayer = new Player(2 * TILE_SIZE, 2 * TILE_SIZE, 'host');
  hostPlayer.floor = 1;
  hostState.players.set('host', hostPlayer);
  const savedGuest = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'player_saved_guest');
  savedGuest.floor = 1;
  hostState.disconnectedPlayers.set('player_saved_guest', savedGuest);

  const guestState = new GameState();
  guestState.localPlayerId = 'player_initial_tab_id';

  const { host, guest } = createMockMultiplayerPair();
  host.role = 'host';
  host.updateUiState = () => { };
  host.renderHostPlayersTable = () => { };
  const guestInbox = [];
  guest.onMessage = (msg) => {
    guestInbox.push(msg);
  };
  const hostSession = new MultiplayerSession(hostState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  }, host);

  let startMainLoopCount = 0;
  const guestSession = new MultiplayerSession(guestState, null, {
    applyLoadedState: (loaded) => {
      guestState.loadSaveState(loaded, guestState.localPlayerId);
    },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => {
      startMainLoopCount += 1;
    },
    endSessionToBlankScreen: () => { }
  }, guest);
  guest.role = 'guest';
  guestSession.pendingJoinPlayerId = 'player_saved_guest';

  hostSession.handleJoinRequest({
    type: 'join_request',
    playerId: 'player_saved_guest',
    _connectionId: 1
  });

  for (const msg of guestInbox) {
    guestSession.handleMessage(msg);
  }

  assert(startMainLoopCount === 1, 'guest should start main loop when rejoining via pendingJoinPlayerId');
  assert(guestState.localPlayerId === 'player_saved_guest', 'guest localPlayerId should update to pendingJoinPlayerId');
  assert(guestState.players.has('player_saved_guest'), 'guest state.players should contain rejoined player');
}

function testVictoryBroadcastsToGuestInMultiplayer() {
  const hostState = new GameState();
  hostState.localPlayerId = 'host';
  const guestState = new GameState();
  guestState.localPlayerId = 'guest1';
  const guestPlayer = new Player(2 * TILE_SIZE, 2 * TILE_SIZE, 'guest1');
  guestPlayer.level = 28;
  guestPlayer.kills = 200;
  guestPlayer.gold = 1400;
  guestState.players.set('guest1', guestPlayer);

  const { host, guest } = createMockMultiplayerPair();
  host.role = 'host';
  guest.role = 'guest';
  const guestInbox = [];
  guest.onMessage = (msg) => {
    guestInbox.push(msg);
  };

  const hostSession = new MultiplayerSession(hostState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  }, host);

  let guestVictoryPlayer = null;
  const guestSession = new MultiplayerSession(guestState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { },
    onVictory: (player) => {
      guestVictoryPlayer = player;
    }
  }, guest);

  hostSession.broadcastVictory('guest1');
  for (const msg of guestInbox) {
    guestSession.handleMessage(msg);
  }
  assert(guestVictoryPlayer === guestPlayer, 'guest should trigger onVictory with its local player');
}

function testEngineWorkerHostSyncsLoweredWallsToMainThread() {
  const hostMessages = [];
  const workerHost = new EngineWorkerHost((msg) => {
    hostMessages.push(msg);
  });
  const workerState = workerHost.state;
  workerState.localPlayerId = 'host';
  const map = createWalkableMap(10, 10);
  map.tiles[3][3].type = 1;
  map.tiles[3][3].indestructible = true;
  map.tiles[3][3].lowerable = true;
  workerState.floorStates.set(1, new FloorState(map));
  const player = new Player(2 * TILE_SIZE, 2 * TILE_SIZE, 'host');
  player.floor = 1;
  workerState.players.set('host', player);
  workerHost.sentFloors.add(1);
  workerHost.lastPlayerIds.add('host');

  const mirrorState = new GameState();
  mirrorState.localPlayerId = 'host';
  const mirrorMap = createWalkableMap(10, 10);
  mirrorMap.tiles[3][3].type = 1;
  mirrorMap.tiles[3][3].indestructible = true;
  mirrorMap.tiles[3][3].lowerable = true;
  mirrorState.floorStates.set(1, new FloorState(mirrorMap));
  const mirrorSession = new MultiplayerSession(mirrorState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { }
  });

  const floorEngine = workerHost.engine.maybeBuildFloorEngine(1);
  map.lowerWallTile(3, 3);
  workerHost.handleTick({ dt: 0.016, actionsByPlayerId: {} });
  const firstTick = hostMessages.pop();
  assert(firstTick && firstTick.type === 'tick_result', 'worker should emit tick_result');
  mirrorSession.handleStateDifference(firstTick.stateDifference);
  assert(mirrorMap.tiles[3][3].lowering === true, 'mirror tile should start lowering');

  floorEngine.loweringWalls.push({ row: 3, col: 3, remaining: 0.01 });
  workerHost.handleTick({ dt: 0.05, actionsByPlayerId: {} });
  const secondTick = hostMessages.pop();
  mirrorSession.handleStateDifference(secondTick.stateDifference);
  assert(
    mirrorMap.tiles[3][3].lowered === true && mirrorMap.tiles[3][3].lowering === false,
    'mirror tile should become lowered=true, lowering=false'
  );
}

function testDungeonResetClearsWorkerSyncAndBroadcastsToGuest() {
  const workerMessages = [];
  const workerHost = new EngineWorkerHost((msg) => {
    workerMessages.push(msg);
  });
  const workerState = workerHost.state;
  workerState.localPlayerId = 'host';
  workerState.unlockQuest('bram_floor_6_reward');

  const host = new Player(100, 100, 'host');
  host.floor = 0;
  host.gold = 1500;
  const guestOnHost = new Player(120, 100, 'guest1');
  guestOnHost.floor = 0;
  guestOnHost.gold = 1500;
  workerState.players.set(host.id, host);
  workerState.players.set(guestOnHost.id, guestOnHost);

  workerState.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  workerState.floorStates.set(1, new FloorState(createWalkableMap(10, 10)));
  workerHost.engine.maybeBuildFloorEngine(0);
  workerHost.engine.maybeBuildFloorEngine(1);
  workerHost.sentFloors.add(0);
  workerHost.sentFloors.add(1);
  workerHost.sentLoweredWallsCountByFloor.set(1, 2);
  workerHost.completedLoweredWallKeysByFloor.set(1, new Set(['3,3']));

  const guestInbox = [];
  const { host: hostTransport, guest: guestTransport } = createMockMultiplayerPair();
  hostTransport.role = 'host';
  guestTransport.role = 'guest';
  guestTransport.onMessage = (msg) => {
    guestInbox.push(msg);
  };
  workerHost.multiplayerSession.client = hostTransport;

  const guestState = new GameState();
  guestState.localPlayerId = 'guest1';
  guestState.floorStates.set(0, new FloorState(createWalkableMap(10, 10)));
  guestState.floorStates.set(1, new FloorState(createWalkableMap(10, 10)));
  let guestDungeonResetCount = 0;
  const guestSession = new MultiplayerSession(guestState, null, {
    applyLoadedState: () => { },
    markMinimapDirty: () => { },
    updateHeadsUpDisplay: () => { },
    addFloatingText: () => { },
    addNovaEffect: () => { },
    startMainLoop: () => { },
    endSessionToBlankScreen: () => { },
    onDungeonReset: () => {
      guestDungeonResetCount += 1;
    }
  }, guestTransport);

  // Guest cannot reset dungeon.
  workerHost.engine.handlePlayerAction(guestOnHost, new PlayerAction({ type: 'resetDungeon' }));
  assert(workerState.floorStates.has(1), 'guest must not be able to reset dungeon floors');
  assert(guestOnHost.gold === 1500, 'guest gold must not be deducted');

  // Host resets dungeon -> worker sync state cleared, onDungeonReset event emitted, guest notified.
  workerHost.handleTick({
    dt: 0.016,
    actionsByPlayerId: {
      host: [new PlayerAction({ type: 'resetDungeon' })]
    }
  });
  const tickMsg = workerMessages.pop();
  assert(!workerState.floorStates.has(1), 'worker should delete floor 1 on dungeon reset');
  assert(!workerHost.sentFloors.has(1), 'workerHost should clear sentFloors for floor 1');
  assert(!workerHost.sentLoweredWallsCountByFloor.has(1), 'workerHost should clear sentLoweredWallsCountByFloor for floor 1');
  assert(!workerHost.completedLoweredWallKeysByFloor.has(1), 'workerHost should clear completedLoweredWallKeysByFloor for floor 1');
  assert(
    tickMsg && Array.isArray(tickMsg.events) && tickMsg.events.some((ev) => ev.event === 'onDungeonReset'),
    'worker tick should emit onDungeonReset event to main thread'
  );

  for (const msg of guestInbox) {
    guestSession.handleMessage(msg);
  }
  assert(!guestState.floorStates.has(1) && guestState.floorStates.has(0), 'guest should clear dungeon floor 1 and keep town floor 0');
  assert(guestDungeonResetCount === 1, 'guest should invoke onDungeonReset callback');
}

export function runMultiplayerTests() {
  testMockMultiplayerPairMessageDelivery();
  testHostSendsFloorSnapshotOnRemotePlayerFloorChange();
  testMultiplayerE2EBothPlayersDescendToSameMap();
  testMultiplayerSessionBuffersMultipleActionBatches();
  testGuestEquipItemSyncsViaStateDifference();
  testHostRevealMinimapSyncsToGuestViaStateDifference();
  testGuestKillGrantsXpToGuestViaStateDifference();
  testGuestRejoinFromDisconnectedPlayersStartsMainLoop();
  testGuestBuyAndSellSyncsViaStateDifference();
  testFrostNovaEffectSyncsToGuestViaStateDifference();
  testMultiplayerChatRelaysAcrossHostAndGuests();
  testWorldSnapshotPreservesGuestFloorAndInventory();
  testHostAscendStairsKeepsGuestOnFloor1WithConsistentState();
  testDestroyWallsSyncsExplodingAndBrokenTilesToGuest();
  testFloorEngineDestroyWallsSyncsBrokenTilesToGuest();
  testLockedQuestDoorSyncsToGuestViaStateDifference();
  testProjectileDamageFloatingTextSyncsToGuestViaStateDifference();
  testGuestRejoinDifferentPlayerIdFromPendingJoinProcessesFloorSnapshot();
  testVictoryBroadcastsToGuestInMultiplayer();
  testEngineWorkerHostSyncsLoweredWallsToMainThread();
  testDungeonResetClearsWorkerSyncAndBroadcastsToGuest();
}
