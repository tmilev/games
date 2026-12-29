/**
 * DRPG — Multiplayer & Engine Interfaces (Closure typedefs shared across engine, session, and UI)
 */
import { GameState } from './game_state.js';
import { Player } from './entities.js';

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
 * Explicit boundary between `GameEngine`/`FloorEngine` simulation and host UI/renderer callbacks.
 * @typedef {{
 *   state: (!GameState|undefined),
 *   multiplayerDifferenceUpdater: !MultiplayerDifferenceUpdater,
 *   markMinimapDirty: (function(): void|undefined),
 *   clearFloatingTexts: (function(): void|undefined),
 *   addFloatingText: (function(number, number, number, string, string, number, string=): void|undefined),
 *   addFloatingTextAboveLocalPlayer: (function(string, string, number): void|undefined),
 *   addNovaEffect: (function(number, number, number, number, number, string=): void|undefined),
 *   rebakeTorchesNear: (function(number, number, number=): void|undefined),
 *   addLogMessage: (function(string, string=): void|undefined),
 *   heroQuoteToFloatingText: (function(!Object): void|undefined),
 *   updateHeadsUpDisplay: (function(): void|undefined),
 *   renderInventory: (function(): void|undefined),
 *   renderNpcTradeList: (function(): void|undefined),
 *   setCamera: (function(number, number): void|undefined),
 *   saveGame: (function(boolean=): void|undefined),
 *   startNewRun: (function(boolean): void|undefined),
 *   onHeroDied: (function(!Player): void|undefined),
 *   onVictory: (function(!Player): void|undefined),
 *   onTownPortalOpened: (function(string): void|undefined),
 *   onDungeonReset: (function(): void|undefined),
 *   onRemotePlayerFloorChange: (function(!Player): void|undefined)
 * }}
 */
export let EngineContext;

/**
 * @typedef {{
 *   applyLoadedState: function(!Object): void,
 *   updateHeadsUpDisplay: function(): void,
 *   startMainLoop: function(): void,
 *   endSessionToBlankScreen: function(): void,
 *   addFloatingText: (function(number, number, number, string, string, number, string=): void|undefined),
 *   addNovaEffect: (function(number, number, number, number, number, string=): void|undefined),
 *   addChatMessage: (function(string, string): void|undefined),
 *   markMinimapDirty: (function(): void|undefined),
 *   onHostFloorChangeRequest: (function(!Player, string): void|undefined),
 *   onHostPlayerJoined: (function(!Player): void|undefined),
 *   onHostPlayerRemoved: (function(string): void|undefined),
 *   onVictory: (function(!Player): void|undefined),
 *   onVictoryResumed: (function(): void|undefined),
 *   onTownPortalOpened: (function(string): void|undefined),
 *   onDungeonReset: (function(): void|undefined)
 * }}
 */
export let MultiplayerSessionCallbacks;
