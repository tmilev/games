/**
 * DRPG — GameEngine (headless simulation & update loop operating on GameState)
 */
export class GameEngine {
  /**
   * @param {import('./game_state.js').GameState} state
   * @param {Object} game
   */
  constructor(state, game) {
    /** @type {import('./game_state.js').GameState} */
    this.state = state;
    /** @type {Object} */
    this.game = game;
  }

  /**
   * Advance the game simulation by dt seconds.
   * @param {number} dt
   */
  update(dt) {
    this.game.updateSimulation(dt);
  }
}
