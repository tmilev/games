/**
 * DRPG — Renderer (canvas rendering decoupled from GameState & GameEngine)
 */
export class Renderer {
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
   * Render the current GameState to the canvas.
   */
  render() {
    this.game.renderFrame();
  }
}
