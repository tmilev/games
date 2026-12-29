/**
 * DRPG — SoundManager
 * Zero-dependency Web Audio API procedural sound effects manager.
 */
import { UrlUtilities } from './url_utilities.js';

const SOUND_STORAGE_KEY = 'drpg_sound_enabled';

export class SoundManager {
  constructor() {
    /** @type {?AudioContext} */
    this.context = null;
    /** @type {boolean} */
    this.enabled = this.loadSoundSetting();
    /** @type {!Object<string, number>} */
    this.lastPlayedMs = {};
    /** @type {?AudioBuffer} */
    this.noiseBuffer = null;
    /** @type {boolean} */
    this.gestureHookBound = false;
  }

  /**
   * Loads sound enabled state (URL param `?sound=0|1` overrides `localStorage`).
   * @return {boolean}
   */
  loadSoundSetting() {
    const urlValue = UrlUtilities.getQueryParameter('sound');
    if (urlValue === '0' || urlValue === 'false') {
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, 'false');
      } catch (e) { }
      return false;
    }
    if (urlValue === '1' || urlValue === 'true') {
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, 'true');
      } catch (e) { }
      return true;
    }
    try {
      const stored = localStorage.getItem(SOUND_STORAGE_KEY);
      if (stored === 'false') {
        return false;
      }
      if (stored === 'true') {
        return true;
      }
    } catch (e) { }
    return true;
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
}

export const soundManager = new SoundManager();
