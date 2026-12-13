/**
 * DRPG — GameEngine Unit Tests
 */
import { GameState } from '../src/game_state.js';
import { GameEngine } from '../src/engine.js';
import { assert } from './test_utilities.js';

function testEngineConstructionAndUpdate() {
  const state = new GameState();
  let receivedDt = null;
  const mockGame = {
    updateSimulation(dt) {
      receivedDt = dt;
    }
  };
  const engine = new GameEngine(state, mockGame);
  assert(engine.state === state, 'engine stores state reference');
  assert(engine.game === mockGame, 'engine stores game reference');

  engine.update(0.016);
  assert(receivedDt === 0.016, 'engine.update forwards dt to updateSimulation');
}

export function runEngineTests() {
  testEngineConstructionAndUpdate();
}
