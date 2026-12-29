/**
 * DRPG — Music Scores & Audio Constants (pure data)
 *
 * Original procedural Web Audio compositions for Town and Dungeon themes,
 * along with audio storage keys and scheduler timing constants.
 */

/** @const {string} */
export const SOUND_STORAGE_KEY = 'drpg_sound_enabled';

/** @const {string} */
export const MUSIC_STORAGE_KEY = 'drpg_music_enabled';

/** @const {number} */
export const MUSIC_SCHEDULER_INTERVAL_MS = 150;

/** @const {number} */
export const DEFAULT_MUSIC_STEP_SEC = 0.38;

/**
 * Original dark-fantasy Town theme ("Ashen Hearth"): 48 hard-coded steps (8 bars x 6 beats, 0.38s/step).
 * Generated from D Dorian / A minor progression:
 *   TOWN_CHORDS = [Dm9, Bbmaj7, Gm7, A7sus4->A, Dm7, C/E, Fmaj7, E/A]
 *   TOWN_ARP_PATTERN = [0, 2, 3, 4, 3, 5]
 *   beat 0: drone = chord[0] / 2, pluckGain = 0.16 (else 0.11)
 *   beat 3 on odd bars (1, 3, 5, 7): bell = chord[5] * 2
 *
 * Supported event keys: `stepSec` (default 0.38s), `pluck` (Hz), `pluckGain`,
 * `drone` (2.3s), `droneLong` (4.6s), `bell` (1.8s), `bellLong` (2.4s), `wind` (2.6s).
 * @const {!Array<!Object>}
 */
export const TOWN_SCORE = [
  // Bar 1: Dm9
  { 'pluck': 146.83, 'pluckGain': 0.16, 'drone': 73.42 },
  { 'pluck': 261.63, 'pluckGain': 0.11 },
  { 'pluck': 329.63, 'pluckGain': 0.11 },
  { 'pluck': 349.23, 'pluckGain': 0.11 },
  { 'pluck': 329.63, 'pluckGain': 0.11 },
  { 'pluck': 440.00, 'pluckGain': 0.11 },
  // Bar 2: Bbmaj7
  { 'pluck': 116.54, 'pluckGain': 0.16, 'drone': 58.27 },
  { 'pluck': 220.00, 'pluckGain': 0.11 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 349.23, 'pluckGain': 0.11, 'bell': 880.00 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 440.00, 'pluckGain': 0.11 },
  // Bar 3: Gm7
  { 'pluck': 98.00, 'pluckGain': 0.16, 'drone': 49.00 },
  { 'pluck': 196.00, 'pluckGain': 0.11 },
  { 'pluck': 233.08, 'pluckGain': 0.11 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 233.08, 'pluckGain': 0.11 },
  { 'pluck': 349.23, 'pluckGain': 0.11 },
  // Bar 4: A7sus4 -> A
  { 'pluck': 110.00, 'pluckGain': 0.16, 'drone': 55.00 },
  { 'pluck': 220.00, 'pluckGain': 0.11 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 329.63, 'pluckGain': 0.11, 'bell': 830.60 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 415.30, 'pluckGain': 0.11 },
  // Bar 5: Dm7
  { 'pluck': 146.83, 'pluckGain': 0.16, 'drone': 73.42 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 349.23, 'pluckGain': 0.11 },
  { 'pluck': 440.00, 'pluckGain': 0.11 },
  { 'pluck': 349.23, 'pluckGain': 0.11 },
  { 'pluck': 523.25, 'pluckGain': 0.11 },
  // Bar 6: C/E
  { 'pluck': 164.81, 'pluckGain': 0.16, 'drone': 82.41 },
  { 'pluck': 261.63, 'pluckGain': 0.11 },
  { 'pluck': 329.63, 'pluckGain': 0.11 },
  { 'pluck': 392.00, 'pluckGain': 0.11, 'bell': 1046.50 },
  { 'pluck': 329.63, 'pluckGain': 0.11 },
  { 'pluck': 523.25, 'pluckGain': 0.11 },
  // Bar 7: Fmaj7
  { 'pluck': 87.31, 'pluckGain': 0.16, 'drone': 43.66 },
  { 'pluck': 220.00, 'pluckGain': 0.11 },
  { 'pluck': 261.63, 'pluckGain': 0.11 },
  { 'pluck': 329.63, 'pluckGain': 0.11 },
  { 'pluck': 261.63, 'pluckGain': 0.11 },
  { 'pluck': 440.00, 'pluckGain': 0.11 },
  // Bar 8: E/A turnaround
  { 'pluck': 110.00, 'pluckGain': 0.16, 'drone': 55.00 },
  { 'pluck': 207.65, 'pluckGain': 0.11 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 329.63, 'pluckGain': 0.11, 'bell': 880.00 },
  { 'pluck': 293.66, 'pluckGain': 0.11 },
  { 'pluck': 440.00, 'pluckGain': 0.11 }
];

/**
 * Original Dungeon theme ("Hollow Vaults"): 32 hard-coded steps (0.58s/step).
 * Generated from:
 *   DUNGEON_DRONES = [73.42 (D2), 77.78 (Eb2), 65.41 (C2), 55.00 (A1)] every 8 steps
 *   DUNGEON_BELLS = [293.66, 0, 349.23, 0, 311.13, 0, 0, 277.18, 293.66, 0, 440.00, 0, 466.16, 0, 415.30, 0]
 *   cavern wind swells at steps 12 and 28
 * @const {!Array<!Object>}
 */
export const DUNGEON_SCORE = [
  { 'stepSec': 0.58, 'droneLong': 73.42, 'bellLong': 293.66 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 349.23 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 311.13 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 277.18 },
  { 'stepSec': 0.58, 'droneLong': 77.78, 'bellLong': 293.66 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 440.00 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 466.16, 'wind': true },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 415.30 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'droneLong': 65.41, 'bellLong': 293.66 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 349.23 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 311.13 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 277.18 },
  { 'stepSec': 0.58, 'droneLong': 55.00, 'bellLong': 293.66 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 440.00 },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 466.16, 'wind': true },
  { 'stepSec': 0.58 },
  { 'stepSec': 0.58, 'bellLong': 415.30 },
  { 'stepSec': 0.58 }
];
