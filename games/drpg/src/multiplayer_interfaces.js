/**
 * DRPG — Multiplayer Interfaces (Closure typedefs shared across engine, session, and UI)
 */

/**
 * @typedef {{
 *   recordExploredTile: function(number, number, number): void,
 *   recordBrokenTile: function(number, number, number): void
 * }}
 */
export let MultiplayerDifferenceUpdater;

/** @type {!MultiplayerDifferenceUpdater} */
export const NOOP_MULTIPLAYER_DIFFERENCE_UPDATER = {
  recordExploredTile: () => {},
  recordBrokenTile: () => {}
};

/**
 * @typedef {{
 *   applyLoadedState: function(!Object): void,
 *   updateHeadsUpDisplay: function(): void,
 *   startMainLoop: function(): void,
 *   endSessionToBlankScreen: function(): void,
 *   addFloatingText: (function(number, number, number, string, string, number): void|undefined),
 *   addNovaEffect: (function(number, number, number, number, number, string=): void|undefined),
 *   addChatMessage: (function(string, string): void|undefined),
 *   markMinimapDirty: (function(): void|undefined)
 * }}
 */
export let MultiplayerSessionCallbacks;
