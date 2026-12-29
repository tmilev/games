/**
 * DRPG — SoundManager
 * Zero-dependency Web Audio API procedural sound effects manager.
 */
import { UrlUtilities } from './url_utilities.js';

const SOUND_STORAGE_KEY = 'drpg_sound_enabled';
const MUSIC_STORAGE_KEY = 'drpg_music_enabled';

// Original dark-fantasy Town theme ("Ashen Hearth"): 8-bar arpeggio in D Dorian / A minor.
const TOWN_CHORDS = [
  [146.83, 220.00, 261.63, 329.63, 349.23, 440.00], // Dm9
  [116.54, 174.61, 220.00, 293.66, 349.23, 440.00], // Bbmaj7
  [98.00, 146.83, 196.00, 233.08, 293.66, 349.23],  // Gm7
  [110.00, 164.81, 220.00, 293.66, 329.63, 415.30], // A7sus4 -> A
  [146.83, 220.00, 293.66, 349.23, 440.00, 523.25], // Dm7
  [164.81, 196.00, 261.63, 329.63, 392.00, 523.25], // C/E
  [87.31, 174.61, 220.00, 261.63, 329.63, 440.00],  // Fmaj7
  [110.00, 164.81, 207.65, 293.66, 329.63, 440.00]  // E/A turnaround
];
const TOWN_ARP_PATTERN = [0, 2, 3, 4, 3, 5];

// Original Dungeon theme ("Hollow Vaults"): sparse Phrygian/harmonic minor motifs over deep drones.
const DUNGEON_DRONES = [73.42, 77.78, 65.41, 55.00]; // D2, Eb2, C2, A1
const DUNGEON_BELLS = [
  293.66, 0, 349.23, 0, 311.13, 0, 0, 277.18,
  293.66, 0, 440.00, 0, 466.16, 0, 415.30, 0
];

export class SoundManager {
  constructor() {
    /** @type {?AudioContext} */
    this.context = null;
    /** @type {boolean} */
    this.enabled = this.loadBooleanSetting('sound', SOUND_STORAGE_KEY, true);
    /** @type {boolean} */
    this.musicEnabled = this.loadBooleanSetting('music', MUSIC_STORAGE_KEY, true);
    /** @type {!Object<string, number>} */
    this.lastPlayedMs = {};
    /** @type {?AudioBuffer} */
    this.noiseBuffer = null;
    /** @type {boolean} */
    this.gestureHookBound = false;
    /** @type {string} */
    this.musicMode = 'town';
    /** @type {?GainNode} */
    this.musicGain = null;
    /** @type {?DelayNode} */
    this.musicEcho = null;
    /** @type {number} */
    this.musicTimerId = 0;
    /** @type {number} */
    this.nextNoteTime = 0;
    /** @type {number} */
    this.musicStep = 0;
  }

  /**
   * Loads a boolean audio setting (URL query param overrides `localStorage`).
   * @param {string} urlParam
   * @param {string} storageKey
   * @param {boolean} defaultValue
   * @return {boolean}
   */
  loadBooleanSetting(urlParam, storageKey, defaultValue) {
    const urlValue = UrlUtilities.getQueryParameter(urlParam);
    if (urlValue === '0' || urlValue === 'false') {
      try {
        localStorage.setItem(storageKey, 'false');
      } catch (e) { }
      return false;
    }
    if (urlValue === '1' || urlValue === 'true') {
      try {
        localStorage.setItem(storageKey, 'true');
      } catch (e) { }
      return true;
    }
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored === 'false') {
        return false;
      }
      if (stored === 'true') {
        return true;
      }
    } catch (e) { }
    return defaultValue;
  }

  /**
   * Persists sound enabled state to `localStorage` and URL query parameter.
   * @param {boolean} isEnabled
   */
  setEnabled(isEnabled) {
    this.enabled = Boolean(isEnabled);
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, this.enabled ? 'true' : 'false');
    } catch (e) { }
    UrlUtilities.setQueryParameter('sound', this.enabled ? '1' : '0');
    if (this.enabled) {
      this.unlock();
    } else {
      this.stopMusic();
    }
  }

  /**
   * Persists music enabled state to `localStorage` and URL query parameter.
   * @param {boolean} isEnabled
   */
  setMusicEnabled(isEnabled) {
    this.musicEnabled = Boolean(isEnabled);
    try {
      localStorage.setItem(MUSIC_STORAGE_KEY, this.musicEnabled ? 'true' : 'false');
    } catch (e) { }
    UrlUtilities.setQueryParameter('music', this.musicEnabled ? '1' : '0');
    if (this.musicEnabled && this.enabled) {
      this.unlock();
    } else {
      this.stopMusic();
    }
  }

  /**
   * Switches the active soundtrack theme (`'town'` or `'dungeon'`).
   * @param {string} mode
   */
  setMusicMode(mode) {
    const normalized = mode === 'dungeon' ? 'dungeon' : 'town';
    if (this.musicMode === normalized) {
      return;
    }
    this.musicMode = normalized;
    this.musicStep = 0;
    if (this.context) {
      this.nextNoteTime = this.context.currentTime + 0.15;
    }
  }

  /**
   * Binds one-time user gesture listeners to resume the Web Audio context.
   */
  bindUnlockOnUserGesture() {
    if (this.gestureHookBound || typeof window === 'undefined') {
      return;
    }
    this.gestureHookBound = true;
    const manager = this;
    function onFirstGesture() {
      manager.unlock();
    }
    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { once: true, passive: true });
  }

  /**
   * Lazily creates and resumes the `AudioContext`.
   * @return {?AudioContext}
   */
  ensureContext() {
    if (!this.enabled || typeof window === 'undefined') {
      return null;
    }
    if (!this.context) {
      const AudioCtx = window.AudioContext || window['webkitAudioContext'];
      if (!AudioCtx) {
        return null;
      }
      try {
        this.context = new AudioCtx();
      } catch (e) {
        return null;
      }
    }
    return this.context;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        ctx.resume();
      } catch (e) { }
    }
    if (ctx && this.enabled && this.musicEnabled) {
      this.startMusicLoop();
    }
  }

  /**
   * Enforces a per-sound cooldown in milliseconds to avoid audio spam.
   * @param {string} key
   * @param {number} cooldownMs
   * @return {boolean}
   */
  canPlay(key, cooldownMs) {
    if (!this.enabled) {
      return false;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastPlayedMs[key] || 0;
    if (now - prev < cooldownMs) {
      return false;
    }
    this.lastPlayedMs[key] = now;
    return true;
  }

  /**
   * Plays a frequency-swept oscillator tone.
   * @param {string} type
   * @param {number} startFreq
   * @param {number} endFreq
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number=} startDelaySec
   */
  playTone(type, startFreq, endFreq, durationSec, peakGain, startDelaySec = 0) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') {
      return;
    }
    const t0 = ctx.currentTime + startDelaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + durationSec);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.015, durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.02);
  }

  /**
   * Returns a cached 1-second white-noise buffer for the active AudioContext.
   * @param {!AudioContext} ctx
   * @return {!AudioBuffer}
   */
  getNoiseBuffer(ctx) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Plays a filtered white-noise burst (useful for whooshes and explosions).
   * @param {number} durationSec
   * @param {number} filterFreq
   * @param {number} peakGain
   * @param {string=} filterType
   */
  playNoise(durationSec, filterFreq, peakGain, filterType = 'lowpass') {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') {
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime, 0, durationSec);
  }

  playSwordSwing() {
    if (!this.canPlay('swing', 160)) {
      return;
    }
    this.playNoise(0.09, 1400, 0.09, 'bandpass');
    this.playTone('triangle', 320, 120, 0.08, 0.06);
  }

  playHit() {
    if (!this.canPlay('hit', 75)) {
      return;
    }
    this.playTone('triangle', 170, 55, 0.09, 0.14);
    this.playNoise(0.05, 900, 0.08, 'lowpass');
  }

  playPlayerHurt() {
    if (!this.canPlay('hurt', 140)) {
      return;
    }
    this.playTone('sawtooth', 140, 65, 0.14, 0.11);
  }

  playFireball() {
    if (!this.canPlay('fireball', 120)) {
      return;
    }
    this.playNoise(0.24, 650, 0.16, 'lowpass');
    this.playTone('sawtooth', 240, 55, 0.22, 0.1);
  }

  playFrostNova() {
    if (!this.canPlay('frostnova', 150)) {
      return;
    }
    this.playTone('sine', 780, 1240, 0.14, 0.08, 0);
    this.playTone('triangle', 1120, 520, 0.2, 0.07, 0.04);
    this.playNoise(0.16, 2600, 0.06, 'highpass');
  }

  playTownPortal() {
    if (!this.canPlay('townportal', 250)) {
      return;
    }
    this.playNoise(0.32, 950, 0.08, 'bandpass');
    this.playTone('sine', 330, 660, 0.28, 0.08, 0);
    this.playTone('triangle', 495, 990, 0.26, 0.06, 0.06);
    this.playTone('sine', 660, 1320, 0.24, 0.05, 0.12);
  }

  playLearnSpell() {
    if (!this.canPlay('learnspell', 200)) {
      return;
    }
    this.playNoise(0.14, 1800, 0.05, 'bandpass');
    this.playTone('sine', 440, 660, 0.14, 0.07, 0);
    this.playTone('triangle', 660, 880, 0.16, 0.07, 0.06);
    this.playTone('sine', 880, 1320, 0.22, 0.08, 0.12);
  }

  playPotion() {
    if (!this.canPlay('potion', 150)) {
      return;
    }
    this.playTone('sine', 420, 660, 0.1, 0.09, 0);
    this.playTone('sine', 560, 880, 0.12, 0.09, 0.06);
  }

  playGoldPickup() {
    if (!this.canPlay('gold', 70)) {
      return;
    }
    this.playTone('sine', 988, 1318, 0.08, 0.08, 0);
    this.playTone('sine', 1318, 1760, 0.1, 0.07, 0.05);
  }

  playLootPickup() {
    if (!this.canPlay('loot', 90)) {
      return;
    }
    this.playTone('triangle', 523, 784, 0.09, 0.09, 0);
    this.playTone('triangle', 784, 1046, 0.12, 0.08, 0.06);
  }

  playDoor() {
    if (!this.canPlay('door', 150)) {
      return;
    }
    this.playTone('triangle', 180, 110, 0.12, 0.09);
  }

  playLevelUp() {
    if (!this.canPlay('levelup', 300)) {
      return;
    }
    this.playTone('triangle', 523.25, 523.25, 0.12, 0.1, 0);
    this.playTone('triangle', 659.25, 659.25, 0.12, 0.1, 0.09);
    this.playTone('triangle', 783.99, 783.99, 0.12, 0.1, 0.18);
    this.playTone('triangle', 1046.5, 1046.5, 0.28, 0.12, 0.27);
  }

  playDeath() {
    if (!this.canPlay('death', 500)) {
      return;
    }
    this.playTone('sawtooth', 260, 70, 0.45, 0.12);
  }

  playVictory() {
    if (!this.canPlay('victory', 500)) {
      return;
    }
    this.playTone('triangle', 523.25, 523.25, 0.14, 0.11, 0);
    this.playTone('triangle', 659.25, 659.25, 0.14, 0.11, 0.11);
    this.playTone('triangle', 783.99, 783.99, 0.14, 0.11, 0.22);
    this.playTone('triangle', 1046.5, 1046.5, 0.4, 0.13, 0.34);
  }

  /**
   * Lazily builds the master music gain bus and subtle atmospheric echo loop.
   * @param {!AudioContext} ctx
   * @return {?GainNode}
   */
  ensureMusicBus(ctx) {
    if (this.musicGain) {
      return this.musicGain;
    }
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.22, ctx.currentTime);
    master.connect(ctx.destination);

    const delay = ctx.createDelay(1.0);
    delay.delayTime.setValueAtTime(0.36, ctx.currentTime);
    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.28, ctx.currentTime);
    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.setValueAtTime(1400, ctx.currentTime);

    delay.connect(wetFilter);
    wetFilter.connect(feedback);
    feedback.connect(delay);
    wetFilter.connect(master);

    this.musicGain = master;
    this.musicEcho = delay;
    return master;
  }

  /**
   * Starts the procedural background music lookahead scheduler.
   */
  startMusicLoop() {
    if (this.musicTimerId || !this.enabled || !this.musicEnabled || typeof window === 'undefined') {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    this.ensureMusicBus(ctx);
    this.nextNoteTime = ctx.currentTime + 0.1;
    const manager = this;
    function tickMusic() {
      manager.scheduleMusicAhead();
    }
    this.musicTimerId = window.setInterval(tickMusic, 150);
  }

  /**
   * Stops the background music scheduler and fades out active music bus gain.
   */
  stopMusic() {
    if (this.musicTimerId && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = 0;
    }
    if (this.musicGain && this.context) {
      const now = this.context.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
    }
  }

  /**
   * Schedules upcoming music notes ahead of `ctx.currentTime` for jitter-free playback.
   */
  scheduleMusicAhead() {
    if (!this.enabled || !this.musicEnabled) {
      this.stopMusic();
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') {
      return;
    }
    const bus = this.ensureMusicBus(ctx);
    if (bus && bus.gain.value < 0.2) {
      bus.gain.setTargetAtTime(0.22, ctx.currentTime, 0.2);
    }
    if (this.nextNoteTime < ctx.currentTime) {
      this.nextNoteTime = ctx.currentTime + 0.05;
    }
    const lookahead = ctx.currentTime + 0.35;
    while (this.nextNoteTime < lookahead) {
      this.scheduleCurrentMusicStep(ctx, this.nextNoteTime);
      const stepSec = this.musicMode === 'town' ? 0.38 : 0.58;
      this.nextNoteTime += stepSec;
      this.musicStep++;
    }
  }

  /**
   * Schedules one step of either the Town or Dungeon composition at `when`.
   * @param {!AudioContext} ctx
   * @param {number} when
   */
  scheduleCurrentMusicStep(ctx, when) {
    if (this.musicMode === 'town') {
      const bar = Math.floor(this.musicStep / 6) % TOWN_CHORDS.length;
      const beat = this.musicStep % 6;
      const chord = TOWN_CHORDS[bar];
      const noteIdx = TOWN_ARP_PATTERN[beat];
      const freq = chord[noteIdx];
      this.playPluckedNote(ctx, freq, 1.5, beat === 0 ? 0.16 : 0.11, when);
      if (beat === 0) {
        this.playDronePad(ctx, chord[0] / 2, 2.3, 0.09, when);
      }
      if (beat === 3 && (bar % 2 === 1)) {
        this.playBellNote(ctx, chord[5] * 2, 1.8, 0.045, when);
      }
      return;
    }

    const step = this.musicStep % 32;
    if (step % 8 === 0) {
      const droneIdx = Math.floor(step / 8) % DUNGEON_DRONES.length;
      this.playDronePad(ctx, DUNGEON_DRONES[droneIdx], 4.6, 0.14, when);
    }
    const bellFreq = DUNGEON_BELLS[step % DUNGEON_BELLS.length];
    if (bellFreq > 0) {
      this.playBellNote(ctx, bellFreq, 2.4, 0.06, when);
    }
    if (step === 12 || step === 28) {
      this.playCavernWind(ctx, 2.6, 0.035, when);
    }
  }

  /**
   * Synthesizes a warm plucked acoustic-style string note routed to the music bus.
   * @param {!AudioContext} ctx
   * @param {number} freq
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playPluckedNote(ctx, freq, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const bodyOsc = ctx.createOscillator();
    const stringOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(freq, when);
    stringOsc.type = 'sawtooth';
    stringOsc.frequency.setValueAtTime(freq * 1.002, when);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3200, freq * 5), when);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.5), when + durationSec);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    bodyOsc.connect(filter);
    stringOsc.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    if (this.musicEcho) {
      gain.connect(this.musicEcho);
    }

    bodyOsc.start(when);
    stringOsc.start(when);
    bodyOsc.stop(when + durationSec + 0.05);
    stringOsc.stop(when + durationSec + 0.05);
  }

  /**
   * Synthesizes a haunting hollow bell/chime overtone routed to the music bus.
   * @param {!AudioContext} ctx
   * @param {number} freq
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playBellNote(ctx, freq, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.005, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(bus);
    if (this.musicEcho) {
      gain.connect(this.musicEcho);
    }
    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + durationSec + 0.05);
    osc2.stop(when + durationSec + 0.05);
  }

  /**
   * Synthesizes a slow-breathing dark drone pad routed to the music bus.
   * @param {!AudioContext} ctx
   * @param {number} freq
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playDronePad(ctx, freq, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, when);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + durationSec * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    osc.start(when);
    osc.stop(when + durationSec + 0.05);
  }

  /**
   * Synthesizes a distant cavern wind swell using the cached white-noise buffer.
   * @param {!AudioContext} ctx
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playCavernWind(ctx, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, when);
    filter.Q.setValueAtTime(2.5, when);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + durationSec * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    source.start(when, 0, durationSec);
  }
}

export const soundManager = new SoundManager();
