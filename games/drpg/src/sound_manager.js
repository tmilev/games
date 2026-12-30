/**
 * DRPG — SoundManager
 * Zero-dependency Web Audio API procedural sound effects manager.
 */
import { UrlUtilities } from './url_utilities.js';
import { gameStorage } from './local_storage.js';
import { SOUND_STORAGE_KEY, MUSIC_STORAGE_KEY, MASTER_MUTE_STORAGE_KEY, MUSIC_SCHEDULER_INTERVAL_MS, DEFAULT_MUSIC_STEP_SEC, TOWN_SCORE, DUNGEON_SCORE } from './data/music_scores.js';

export class SoundManager {
  constructor() {
    /** @type {?AudioContext} */
    this.context = null;
    /** @type {boolean} */
    this.enabled = this.loadBooleanSetting('sound', SOUND_STORAGE_KEY, false);
    /** @type {boolean} */
    this.musicEnabled = this.loadBooleanSetting('music', MUSIC_STORAGE_KEY, true);
    /** @type {boolean} */
    this.masterMuted = this.loadBooleanSetting('mute', MASTER_MUTE_STORAGE_KEY, true);
    /** @type {boolean} */
    this.mutedByExternalHost = false;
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
    /** @type {?Float32Array} */
    this.distortionCurve = null;
    /** @type {number} */
    this.musicTimerId = 0;
    /** @type {number} */
    this.nextNoteTime = 0;
    /** @type {number} */
    this.musicStep = 0;
    /** @type {!Object<string, number>} */
    this.musicSteps = { 'town': 0, 'dungeon': 0 };
    /** @type {boolean} */
    this.musicPaused = false;
    /** @type {!Array<{label: string, endTime: number, freq: number}>} */
    this.activeVoices = [];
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
      gameStorage.setItem(storageKey, 'false');
      return false;
    }
    if (urlValue === '1' || urlValue === 'true') {
      gameStorage.setItem(storageKey, 'true');
      return true;
    }
    const stored = gameStorage.getItem(storageKey);
    if (stored === 'false') {
      return false;
    }
    if (stored === 'true') {
      return true;
    }
    return defaultValue;
  }

  /**
   * Persists sound enabled state to `localStorage` and URL query parameter.
   * @param {boolean} isEnabled
   */
  setEnabled(isEnabled) {
    this.enabled = Boolean(isEnabled);
    gameStorage.setItem(SOUND_STORAGE_KEY, this.enabled ? 'true' : 'false');
    UrlUtilities.setQueryParameter('sound', this.enabled ? '1' : '0');
    if (this.enabled) {
      this.unlock();
    }
  }

  /**
   * Returns true if audio is muted by either the user toggle or an external host.
   * @return {boolean}
   */
  isMuted() {
    return this.masterMuted || this.mutedByExternalHost;
  }

  /**
   * Applies an external host mute override (e.g. an embedding iframe host),
   * taking priority over the in-game mute toggle without overwriting it.
   * @param {boolean} isMuted
   */
  setMutedByExternalHost(isMuted) {
    this.mutedByExternalHost = Boolean(isMuted);
    if (this.mutedByExternalHost) {
      this.stopMusic();
    } else if (!this.masterMuted && this.musicEnabled) {
      this.unlock();
    }
  }

  /**
   * Persists master mute state (silences both sound effects and music) to `localStorage` and URL.
   * @param {boolean} isMuted
   */
  setMasterMuted(isMuted) {
    this.masterMuted = Boolean(isMuted);
    gameStorage.setItem(MASTER_MUTE_STORAGE_KEY, this.masterMuted ? 'true' : 'false');
    UrlUtilities.setQueryParameter('mute', this.masterMuted ? '1' : '0');
    if (this.isMuted()) {
      this.stopMusic();
    } else if (this.musicEnabled) {
      this.unlock();
    }
  }

  /**
   * Persists music enabled state to `localStorage` and URL query parameter.
   * @param {boolean} isEnabled
   */
  setMusicEnabled(isEnabled) {
    this.musicEnabled = Boolean(isEnabled);
    gameStorage.setItem(MUSIC_STORAGE_KEY, this.musicEnabled ? 'true' : 'false');
    UrlUtilities.setQueryParameter('music', this.musicEnabled ? '1' : '0');
    if (this.musicEnabled && !this.isMuted()) {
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
    this.musicSteps[this.musicMode] = this.musicStep;
    this.musicMode = normalized;
    this.musicStep = this.musicSteps[normalized] || 0;
    if (this.context) {
      this.nextNoteTime = this.context.currentTime + 0.15;
    }
  }

  /**
   * Pauses or resumes the music sequencer without losing the current step.
   * @param {boolean} paused
   */
  setMusicPaused(paused) {
    this.musicPaused = Boolean(paused);
    if (this.musicPaused) {
      if (this.musicGain && this.context) {
        const now = this.context.currentTime;
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
        this.musicGain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
      }
      return;
    }
    if (this.context) {
      this.nextNoteTime = this.context.currentTime + 0.05;
    }
    this.unlock();
  }

  /**
   * Jumps the music sequencer to `stepIndex` immediately (used by the debug panel).
   * @param {number} stepIndex
   */
  seekMusicStep(stepIndex) {
    const target = Number.isFinite(stepIndex) ? Math.max(0, Math.floor(stepIndex)) : 0;
    this.musicStep = target;
    this.activeVoices = [];
    if (this.context) {
      this.nextNoteTime = this.context.currentTime + 0.05;
    }
    this.unlock();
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
    if (this.isMuted() || (!this.enabled && !this.musicEnabled) || typeof window === 'undefined') {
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
    if (ctx && !this.isMuted() && this.musicEnabled) {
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
    if (this.isMuted() || !this.enabled) {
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
    if (this.musicTimerId || this.isMuted() || !this.musicEnabled || typeof window === 'undefined') {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    const bus = this.ensureMusicBus(ctx);
    if (bus) {
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueAtTime(0.22, ctx.currentTime);
    }
    this.nextNoteTime = ctx.currentTime + 0.1;
    this.musicTimerId = window.setInterval(this.scheduleMusicAhead.bind(this), MUSIC_SCHEDULER_INTERVAL_MS);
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
    if (this.isMuted() || !this.musicEnabled) {
      this.stopMusic();
      return;
    }
    if (this.musicPaused) {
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
      this.nextNoteTime += this.scheduleCurrentMusicStep(ctx, this.nextNoteTime);
      this.musicStep++;
    }
  }

  /**
   * Selects the next step from `TOWN_SCORE` or `DUNGEON_SCORE`, schedules it
   * at `when` (an `AudioContext.currentTime` timestamp in seconds), and returns its duration.
   * @param {!AudioContext} ctx
   * @param {number} when Exact AudioContext clock time (seconds) to start the step.
   * @return {number} Step duration in seconds.
   */
  scheduleCurrentMusicStep(ctx, when) {
    const score = this.musicMode === 'town' ? TOWN_SCORE : DUNGEON_SCORE;
    const event = score[this.musicStep % score.length];
    return this.playEvent(ctx, event, when);
  }

  /**
   * Plays a single score-step event uniformly regardless of which theme produced it.
   * Supported keys: `stepSec` (step duration, default 0.38s), `pluck` (Hz), `pluckGain`,
   * `drone` (2.3s), `droneLong` (4.6s), `droneHeavy` (4.6s louder/warmer rumble),
   * `bell` (1.8s), `bellLong` (2.4s), `bellLow` (2.8s deep cathedral bell),
   * `bellDistorted` (2.8s gritty overdriven bell), `choir` (3.8s ghostly choir/strings),
   * `drum` (deep distant thud), `chime` (2.2s glassy shimmer), and `wind` (2.6s).
   * @param {!AudioContext} ctx
   * @param {!Object} event
   * @param {number} when Exact AudioContext clock time (seconds) to trigger Web Audio nodes.
   * @return {number} Step duration in seconds.
   */
  playEvent(ctx, event, when) {
    const durFor = (key, fallback) => (typeof event[key] === 'number' && event[key] > 0) ? event[key] : fallback;
    const volFor = (key) => (typeof event[key] === 'number' && event[key] >= 0) ? event[key] : 1.0;
    const freqsOf = (v) => Array.isArray(v) ? v : (v ? [v] : []);
    const pluckFreqs = freqsOf(event['pluck']);
    for (let i = 0; i < pluckFreqs.length; i++) {
      const f = pluckFreqs[i];
      const d = durFor('pluckDur', 1.5);
      this.playPluckedNote(ctx, f, d, (event['pluckGain'] || 0.11) * volFor('pluckVol'), when);
      this.trackActiveVoice('pluck', when + d, f);
    }
    const droneFreqs = freqsOf(event['drone']);
    for (let i = 0; i < droneFreqs.length; i++) {
      const f = droneFreqs[i];
      const d = durFor('droneDur', 2.3);
      this.playDronePad(ctx, f, d, 0.09 * volFor('droneVol'), when);
      this.trackActiveVoice('drone', when + d, f);
    }
    const droneLongFreqs = freqsOf(event['droneLong']);
    for (let i = 0; i < droneLongFreqs.length; i++) {
      const f = droneLongFreqs[i];
      const d = durFor('droneLongDur', 4.6);
      this.playDronePad(ctx, f, d, 0.14 * volFor('droneLongVol'), when);
      this.trackActiveVoice('droneLong', when + d, f);
    }
    const droneHeavyFreqs = freqsOf(event['droneHeavy']);
    for (let i = 0; i < droneHeavyFreqs.length; i++) {
      const f = droneHeavyFreqs[i];
      const d = durFor('droneHeavyDur', 4.6);
      this.playDronePad(ctx, f, d, 0.21 * volFor('droneHeavyVol'), when, 340);
      this.trackActiveVoice('droneHeavy', when + d, f);
    }
    const bellFreqs = freqsOf(event['bell']);
    for (let i = 0; i < bellFreqs.length; i++) {
      const f = bellFreqs[i];
      const d = durFor('bellDur', 1.8);
      this.playBellNote(ctx, f, d, 0.065 * volFor('bellVol'), when);
      this.trackActiveVoice('bell', when + d, f);
    }
    const bellLongFreqs = freqsOf(event['bellLong']);
    for (let i = 0; i < bellLongFreqs.length; i++) {
      const f = bellLongFreqs[i];
      const d = durFor('bellLongDur', 2.4);
      this.playBellNote(ctx, f, d, 0.08 * volFor('bellLongVol'), when);
      this.trackActiveVoice('bellLong', when + d, f);
    }
    const bellLowFreqs = freqsOf(event['bellLow']);
    for (let i = 0; i < bellLowFreqs.length; i++) {
      const f = bellLowFreqs[i];
      const d = durFor('bellLowDur', 2.8);
      this.playBellNote(ctx, f, d, 0.075 * volFor('bellLowVol'), when);
      this.trackActiveVoice('bellLow', when + d, f);
    }
    const bellDistFreqs = freqsOf(event['bellDistorted']);
    for (let i = 0; i < bellDistFreqs.length; i++) {
      const f = bellDistFreqs[i];
      const d = durFor('bellDistortedDur', 2.8);
      this.playDistortedBell(ctx, f, d, 0.07 * volFor('bellDistortedVol'), when);
      this.trackActiveVoice('bellDistorted', when + d, f);
    }
    const choirFreqs = freqsOf(event['choir']);
    for (let i = 0; i < choirFreqs.length; i++) {
      const f = choirFreqs[i];
      const d = durFor('choirDur', 5.6);
      this.playChoirPad(ctx, f, d, 0.095 * volFor('choirVol'), when);
      this.trackActiveVoice('choir', when + d, f);
    }
    if (event['drum']) {
      this.playWarDrum(ctx, event['drum'], 0.65 * volFor('drumVol'), when);
      this.trackActiveVoice('drum', when + 0.38, event['drum']);
    }
    if (event['hihat']) {
      const gain = typeof event['hihat'] === 'number' ? event['hihat'] : 0.045;
      this.playHiHat(ctx, 0.16, gain * 24.0 * volFor('hihatVol'), when);
      this.trackActiveVoice('hihat', when + 0.17, 0);
    }
    const chimeFreqs = freqsOf(event['chime']);
    for (let i = 0; i < chimeFreqs.length; i++) {
      const f = chimeFreqs[i];
      const d = durFor('chimeDur', 2.2);
      this.playCrystalChime(ctx, f, d, 0.22 * volFor('chimeVol'), when);
      this.trackActiveVoice('chime', when + d, f);
    }
    if (event['wind']) {
      const d = durFor('windDur', 2.6);
      this.playCavernWind(ctx, d, 0.035 * volFor('windVol'), when);
      this.trackActiveVoice('wind', when + d, 0);
    }
    return event['stepSec'] || DEFAULT_MUSIC_STEP_SEC;
  }

  /**
   * Records a scheduled voice's label, end time, and pitch (Hz) for the debug panel.
   * @param {string} label
   * @param {number} endTime
   * @param {number} freq
   */
  trackActiveVoice(label, endTime, freq) {
    this.activeVoices.push({ label, endTime, freq });
  }

  /**
   * Converts a frequency in Hz to a musical note name (e.g. `D4`, `Bb3`).
   * @param {number} freq
   * @return {string}
   */
  formatPitch(freq) {
    if (!freq || freq <= 0) {
      return '';
    }
    const noteNames = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
    const midi = Math.round(69 + 12 * Math.log2(freq / 440));
    const name = noteNames[((midi % 12) + 12) % 12];
    const octave = Math.floor(midi / 12) - 1;
    return `${name}${octave}`;
  }

  /**
   * Returns a human-readable summary of the music state and currently ringing instruments.
   * @return {string}
   */
  getMusicDebugStatus() {
    if (this.isMuted()) {
      return 'Music: muted';
    }
    if (!this.musicEnabled) {
      return 'Music: off';
    }
    if (!this.context || this.context.state === 'suspended') {
      return `Music [${this.musicMode}]: waiting for click`;
    }
    const total = this.musicMode === 'town' ? TOWN_SCORE.length : DUNGEON_SCORE.length;
    const stepIdx = total > 0 ? (this.musicStep % total) : 0;
    if (this.musicPaused) {
      return `Music [${this.musicMode} ${stepIdx}/${total}]: paused`;
    }
    const now = this.context.currentTime;
    const activeEntries = [];
    for (let i = this.activeVoices.length - 1; i >= 0; i--) {
      const voice = this.activeVoices[i];
      const remaining = voice.endTime - now;
      if (remaining <= 0) {
        this.activeVoices.splice(i, 1);
      } else {
        const pitch = this.formatPitch(voice.freq);
        const pitchPart = pitch ? ` ${pitch}` : '';
        activeEntries.push(`${voice.label}${pitchPart} (${remaining.toFixed(1)}s)`);
      }
    }
    activeEntries.reverse();
    const activeStr = activeEntries.length > 0 ? activeEntries.join(', ') : 'rest';
    return `Music [${this.musicMode} ${stepIdx}/${total}]: ${activeStr}`;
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
   * Returns a cached soft-clipping overdrive curve for `WaveShaperNode`.
   * @return {!Float32Array}
   */
  getDistortionCurve() {
    if (this.distortionCurve) {
      return this.distortionCurve;
    }
    const samples = 256;
    const curve = new Float32Array(samples);
    const k = 18;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    this.distortionCurve = curve;
    return curve;
  }

  /**
   * Synthesizes a gritty, overdriven dark bell for intensified sections.
   * @param {!AudioContext} ctx
   * @param {number} freq
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playDistortedBell(ctx, freq, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 0.501, when);

    shaper.curve = this.getDistortionCurve();
    shaper.oversample = '2x';

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    osc1.connect(shaper);
    osc2.connect(shaper);
    shaper.connect(filter);
    filter.connect(gain);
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
   * @param {number=} cutoffHz
   */
  playDronePad(ctx, freq, durationSec, peakGain, when, cutoffHz = 220) {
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
    filter.frequency.setValueAtTime(cutoffHz, when);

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

  /**
   * Synthesizes a haunting ghostly choir / bowed-string pad routed to the music bus.
   * @param {!AudioContext} ctx
   * @param {number} freq
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playChoirPad(ctx, freq, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1050, when);
    filter.Q.setValueAtTime(1.8, when);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + 1.1);
    gain.gain.setValueAtTime(peakGain, when + 2.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    filter.connect(gain);
    gain.connect(bus);
    if (this.musicEcho) {
      gain.connect(this.musicEcho);
    }

    const detunes = [0.995, 1.0, 1.005];
    for (let i = 0; i < detunes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * detunes[i], when);
      osc.connect(filter);
      osc.start(when);
      osc.stop(when + durationSec + 0.05);
    }
  }

  /**
   * Synthesizes a deep, distant catacomb drum thud routed to the music bus.
   * @param {!AudioContext} ctx
   * @param {number} startFreq
   * @param {number} peakGain
   * @param {number} when
   */
  playWarDrum(ctx, startFreq, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const osc = ctx.createOscillator();
    const punchOsc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(85, startFreq * 1.5), when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.26);
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(Math.max(160, startFreq * 3.0), when);
    punchOsc.frequency.exponentialRampToValueAtTime(65, when + 0.16);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.36);

    // Drumhead slap transient so it is audible on laptop speakers
    const slap = ctx.createBufferSource();
    slap.buffer = this.getNoiseBuffer(ctx);
    const slapFilter = ctx.createBiquadFilter();
    slapFilter.type = 'bandpass';
    slapFilter.frequency.setValueAtTime(220, when);
    slapFilter.Q.setValueAtTime(1.5, when);
    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(peakGain * 0.45, when);
    slapGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
    slap.connect(slapFilter);
    slapFilter.connect(slapGain);
    slapGain.connect(bus);
    slap.start(when);
    slap.stop(when + 0.06);

    osc.connect(gain);
    punchOsc.connect(gain);
    gain.connect(bus);
    osc.start(when);
    punchOsc.start(when);
    osc.stop(when + 0.38);
    punchOsc.stop(when + 0.38);
  }

  /**
   * Synthesizes a subtle closed hi-hat ("foot-pedal chick") routed to the music bus.
   * @param {!AudioContext} ctx
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playHiHat(ctx, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);
    source.loop = true;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(2800, when);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    source.connect(highpass);
    highpass.connect(gain);
    gain.connect(bus);
    source.start(when);
    source.stop(when + durationSec + 0.02);
  }

  /**
   * Synthesizes a delicate, glassy high harmonic shimmer routed to the music bus.
   * @param {!AudioContext} ctx
   * @param {number} freq
   * @param {number} durationSec
   * @param {number} peakGain
   * @param {number} when
   */
  playCrystalChime(ctx, freq, durationSec, peakGain, when) {
    const bus = this.ensureMusicBus(ctx);
    if (!bus) {
      return;
    }
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.756, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peakGain, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(peakGain * 0.25, when + Math.min(0.4, durationSec * 0.3));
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
}

export const soundManager = new SoundManager();
