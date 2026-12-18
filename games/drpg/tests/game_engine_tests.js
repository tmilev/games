/**
 * DRPG — GameEngine Unit Tests
 */
import { assert } from './test_utilities.js';
import { GameEngine } from '../src/game_engine.js';
import { GameState, FloorState } from '../src/game_state.js';
import { PlayerInput } from '../src/player_input.js';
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

function testGameEngineGuestStairTransitionWithoutPingPong() {
  const state = new GameState();
  const townMap = createWalkableMap(10, 10);
  townMap.stairsPosition = { x: 5 * TILE_SIZE, y: 5 * TILE_SIZE };
  state.floorStates.set(0, new FloorState(townMap));

  const floor1Map = createWalkableMap(10, 10);
  floor1Map.upStairsPosition = { x: 2 * TILE_SIZE, y: 2 * TILE_SIZE };
  floor1Map.stairsPosition = { x: 8 * TILE_SIZE, y: 8 * TILE_SIZE };
  state.floorStates.set(1, new FloorState(floor1Map));

  const host = new Player(4 * TILE_SIZE, 4 * TILE_SIZE, 'host');
  host.floor = 1;
  const guest = new Player(5 * TILE_SIZE, 5 * TILE_SIZE, 'guest');
  guest.floor = 0;
  state.players.set('host', host);
  state.players.set('guest', guest);
  state.localPlayerId = 'host';

  let remoteFloorChanges = 0;
  const engine = new GameEngine(state, {
    player: host,
    onRemotePlayerFloorChange: (p) => {
      if (p === guest) {
        remoteFloorChanges++;
      }
    }
  });
  engine.maybeBuildFloorEngine(0);
  engine.maybeBuildFloorEngine(1);

  const inputs = { host: new PlayerInput(), guest: new PlayerInput() };
  engine.update(0.016, inputs);
  assert(host.floor === 1, 'host floor should remain 1 when guest descends');
  assert(guest.floor === 1, 'guest should descend to floor 1');
  assert(remoteFloorChanges === 1, 'onRemotePlayerFloorChange should fire once for guest');

  engine.update(0.016, inputs);
  assert(guest.floor === 1, 'guest should not ping-pong back to floor 0 on next frame');
  assert(remoteFloorChanges === 1, 'onRemotePlayerFloorChange should not fire again during cooldown');
}

export function runGameEngineTests() {
  testGameEngineGuestStairTransitionWithoutPingPong();
}
