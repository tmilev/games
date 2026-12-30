import { SoundManager } from '../drpg/src/sound_manager.js';
import { DEFAULT_MUSIC_STEP_SEC, TOWN_SCORE, DUNGEON_SCORE } from '../drpg/src/data/music_scores.js';

const STORAGE_KEY = 'drpg_music_editor_autosave';
const MAX_HISTORY = 60;
const BAR_SIZE = 4;

/**
 * Chromatic note table from C6 down to E1 (Hz, A4 = 440 tuning).
 * `constName` matches `games/drpg/src/data/music_scores.js` where applicable.
 */
const NOTE_NAMES_DESC = ['B', 'Bb', 'A', 'G#', 'G', 'F#', 'F', 'E', 'Eb', 'D', 'C#', 'C'];
const NOTE_CONST_SUFFIX = ['B', 'BB', 'A', 'GS', 'G', 'FS', 'F', 'E', 'EB', 'D', 'CS', 'C'];
const BLACK_KEY_INDICES = new Set([1, 3, 5, 8, 10]); // Bb, G#, F#, Eb, C#

const SCALE_NOTE_SETS = {
  'all': null,
  'am': new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G']),
  'dm': new Set(['D', 'E', 'F', 'G', 'A', 'Bb', 'B', 'C', 'G#']),
  'em': new Set(['E', 'F#', 'G', 'A', 'B', 'C', 'D'])
};

/**
 * Builds the descending pitch table from C6 down to E1.
 * @return {!Array<{ name: string, pitchClass: string, constName: string, freq: number, isBlack: boolean }>}
 */
function buildPitchRows() {
  const rows = [];
  // Midi 84 (C6) down to Midi 28 (E1)
  for (let midi = 84; midi >= 28; midi--) {
    const octave = Math.floor(midi / 12) - 1;
    const semitoneFromC = midi % 12; // 0 = C .. 11 = B
    const descIdx = 11 - semitoneFromC;
    const pitchClass = NOTE_NAMES_DESC[descIdx];
    const constPrefix = NOTE_CONST_SUFFIX[descIdx];
    const freq = Math.round(440 * Math.pow(2, (midi - 69) / 12) * 100) / 100;
    rows.push({
      name: `${pitchClass}${octave}`,
      pitchClass,
      constName: `${constPrefix}${octave}`,
      freq,
      isBlack: BLACK_KEY_INDICES.has(semitoneFromC)
    });
  }
  return rows;
}

const PITCH_ROWS = buildPitchRows();

const INSTRUMENTS = [
  { key: 'pluck', label: 'Lute Pluck', color: '#f59e0b', kind: 'pitch' },
  { key: 'bellLong', label: 'Long Bell', color: '#38bdf8', kind: 'pitch' },
  { key: 'bell', label: 'Bell', color: '#60a5fa', kind: 'pitch' },
  { key: 'bellLow', label: 'Cathedral Bell', color: '#818cf8', kind: 'pitch' },
  { key: 'bellDistorted', label: 'Distorted Bell', color: '#f43f5e', kind: 'pitch' },
  { key: 'choir', label: 'Ghostly Choir', color: '#c084fc', kind: 'pitch' },
  { key: 'droneLong', label: 'Long Drone', color: '#10b981', kind: 'pitch' },
  { key: 'drone', label: 'Drone', color: '#34d399', kind: 'pitch' },
  { key: 'droneHeavy', label: 'Heavy Drone', color: '#059669', kind: 'pitch' },
  { key: 'chime', label: 'Crystal Chime', color: '#22d3ee', kind: 'pitch' },
  { key: 'drum', label: 'War Drum', color: '#fb923c', kind: 'fx', defaultVal: 55.00 },
  { key: 'hihat', label: 'Hi-Hat', color: '#fde047', kind: 'fx', defaultVal: 0.045 },
  { key: 'wind', label: 'Cavern Wind', color: '#94a3b8', kind: 'fx', defaultVal: true }
];

const INSTRUMENT_BY_KEY = new Map();
for (const inst of INSTRUMENTS) {
  INSTRUMENT_BY_KEY.set(inst.key, inst);
}

/**
 * Finds the closest pitch row to a given frequency in Hz.
 * @param {number} freq
 * @return {?{ name: string, pitchClass: string, constName: string, freq: number, isBlack: boolean }}
 */
function findClosestPitchRow(freq) {
  if (typeof freq !== 'number' || freq <= 0) {
    return null;
  }
  let best = null;
  let bestDiff = Infinity;
  for (let i = 0; i < PITCH_ROWS.length; i++) {
    const diff = Math.abs(PITCH_ROWS[i].freq - freq);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = PITCH_ROWS[i];
    }
  }
  return best;
}

/**
 * Formats a frequency as a named constant if close, else numeric Hz.
 * @param {number} freq
 * @return {string}
 */
function formatFreqForJs(freq) {
  const row = findClosestPitchRow(freq);
  if (row && Math.abs(row.freq - freq) <= Math.max(0.6, freq * 0.015)) {
    return row.constName;
  }
  return String(freq);
}

class MusicScoreEditor {
  constructor() {
    this.soundManager = new SoundManager();
    this.soundManager.masterMuted = false;
    this.soundManager.musicEnabled = true;
    this.soundManager.enabled = true;

    /** @type {!Array<!Object>} */
    this.steps = [];
    /** @type {number} */
    this.stepSec = 0.45;
    /** @type {string} */
    this.activeInstrument = 'pluck';
    /** @type {number} */
    this.selectedStepIndex = 0;
    /** @type {string} */
    this.scaleFilter = 'all';

    /** @type {!Array<string>} */
    this.undoStack = [];
    /** @type {!Array<string>} */
    this.redoStack = [];

    /** @type {boolean} */
    this.isPlaying = false;
    /** @type {number} */
    this.playStepIndex = 0;
    /** @type {number} */
    this.nextNoteTime = 0;
    /** @type {number} */
    this.schedulerTimerId = 0;
    /** @type {number} */
    this.toastTimerId = 0;

    this.cacheDom();
    this.bindEvents();
    this.renderInstrumentList();
    this.loadInitialScore();
    this.loadCloudScores();
  }

  cacheDom() {
    this.playBtn = document.getElementById('playBtn');
    this.stopBtn = document.getElementById('stopBtn');
    this.loopCheckbox = /** @type {!HTMLInputElement} */ (document.getElementById('loopCheckbox'));
    this.stepSecInput = /** @type {!HTMLInputElement} */ (document.getElementById('stepSecInput'));
    this.playheadStatus = document.getElementById('playheadStatus');
    this.presetSelect = /** @type {!HTMLSelectElement} */ (document.getElementById('presetSelect'));
    this.copyJsBtn = document.getElementById('copyJsBtn');
    this.downloadJsBtn = document.getElementById('downloadJsBtn');
    this.importBtn = document.getElementById('importBtn');
    this.instrumentListEl = document.getElementById('instrumentList');
    this.addStepsBtn = document.getElementById('addStepsBtn');
    this.trimStepsBtn = document.getElementById('trimStepsBtn');
    this.undoBtn = document.getElementById('undoBtn');
    this.redoBtn = document.getElementById('redoBtn');
    this.duplicateBarBtn = document.getElementById('duplicateBarBtn');
    this.clearAllBtn = document.getElementById('clearAllBtn');
    this.scaleFilterSelect = /** @type {!HTMLSelectElement} */ (document.getElementById('scaleFilterSelect'));
    this.stepInspectorEl = document.getElementById('stepInspector');
    this.sequencerGridEl = document.getElementById('sequencerGrid');
    this.gridScrollEl = document.getElementById('gridScroll');
    this.toastBannerEl = document.getElementById('toastBanner');
    this.importModalEl = document.getElementById('importModal');
    this.importTextareaEl = /** @type {!HTMLTextAreaElement} */ (document.getElementById('importTextarea'));
    this.importCancelBtn = document.getElementById('importCancelBtn');
    this.importConfirmBtn = document.getElementById('importConfirmBtn');
    this.scoreNameInput = /** @type {!HTMLInputElement} */ (document.getElementById('scoreNameInput'));
    this.saveCloudBtn = document.getElementById('saveCloudBtn');
    this.cloudScoresListEl = document.getElementById('cloudScoresList');
  }

  bindEvents() {
    this.playBtn.addEventListener('click', () => {
      if (this.isPlaying) {
        this.pausePlayback();
      } else {
        this.startPlayback();
      }
    });
    this.stopBtn.addEventListener('click', () => {
      this.stopPlayback();
    });
    this.stepSecInput.addEventListener('change', () => {
      const val = parseFloat(this.stepSecInput.value);
      if (Number.isFinite(val) && val >= 0.1 && val <= 2.0) {
        this.pushHistory();
        this.stepSec = Math.round(val * 100) / 100;
        this.saveAutosave();
      } else {
        this.stepSecInput.value = String(this.stepSec);
      }
    });
    this.presetSelect.addEventListener('change', () => {
      const preset = this.presetSelect.value;
      if (!preset) {
        return;
      }
      this.applyPreset(preset);
      this.presetSelect.value = '';
    });
    this.copyJsBtn.addEventListener('click', () => {
      this.copyScoreJs();
    });
    this.downloadJsBtn.addEventListener('click', () => {
      this.downloadScoreJs();
    });
    this.importBtn.addEventListener('click', () => {
      this.importTextareaEl.value = '';
      this.importModalEl.classList.remove('hidden');
      this.importTextareaEl.focus();
    });
    this.importCancelBtn.addEventListener('click', () => {
      this.importModalEl.classList.add('hidden');
    });
    this.importConfirmBtn.addEventListener('click', () => {
      this.handleImportConfirm();
    });
    this.addStepsBtn.addEventListener('click', () => {
      this.pushHistory();
      for (let i = 0; i < 8; i++) {
        this.steps.push({});
      }
      this.saveAutosave();
      this.renderGrid();
      this.updatePlayheadUi();
    });
    this.trimStepsBtn.addEventListener('click', () => {
      if (this.steps.length <= 8) {
        this.showToast('Minimum 8 steps.');
        return;
      }
      this.pushHistory();
      this.steps.splice(this.steps.length - 8, 8);
      if (this.selectedStepIndex >= this.steps.length) {
        this.selectedStepIndex = this.steps.length - 1;
      }
      if (this.playStepIndex >= this.steps.length) {
        this.playStepIndex = 0;
      }
      this.saveAutosave();
      this.renderGrid();
      this.renderStepInspector();
      this.updatePlayheadUi();
    });
    this.undoBtn.addEventListener('click', () => {
      this.undo();
    });
    this.redoBtn.addEventListener('click', () => {
      this.redo();
    });
    this.duplicateBarBtn.addEventListener('click', () => {
      this.duplicatePreviousBar();
    });
    this.clearAllBtn.addEventListener('click', () => {
      this.pushHistory();
      this.steps = this.steps.map(() => ({}));
      this.saveAutosave();
      this.renderGrid();
      this.renderStepInspector();
      this.showToast('Cleared all notes.');
    });
    this.scaleFilterSelect.addEventListener('change', () => {
      this.scaleFilter = this.scaleFilterSelect.value;
      this.renderGrid();
    });
    this.saveCloudBtn.addEventListener('click', () => {
      this.saveScoreToCloud();
    });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.isPlaying) {
          this.pausePlayback();
        } else {
          this.startPlayback();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        this.redo();
      }
    });
  }

  renderInstrumentList() {
    this.instrumentListEl.replaceChildren();
    for (let i = 0; i < INSTRUMENTS.length; i++) {
      const inst = INSTRUMENTS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inst-btn';
      if (inst.key === this.activeInstrument) {
        btn.classList.add('active');
      }

      const left = document.createElement('span');
      left.className = 'inst-label-wrap';

      const swatch = document.createElement('span');
      swatch.className = 'inst-swatch';
      swatch.style.background = inst.color;
      left.appendChild(swatch);

      const label = document.createElement('span');
      label.textContent = inst.label;
      left.appendChild(label);

      const tag = document.createElement('span');
      tag.className = 'inst-tag mono';
      tag.textContent = inst.kind === 'fx' ? 'FX' : inst.key;

      btn.appendChild(left);
      btn.appendChild(tag);
      btn.addEventListener('click', () => {
        this.activeInstrument = inst.key;
        this.renderInstrumentList();
      });
      this.instrumentListEl.appendChild(btn);
    }
  }

  loadInitialScore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.steps) && parsed.steps.length > 0) {
          this.steps = parsed.steps.map((s) => this.cloneStep(s));
          this.stepSec = typeof parsed.stepSec === 'number' ? parsed.stepSec : 0.45;
          this.stepSecInput.value = String(this.stepSec);
          this.renderGrid();
          this.renderStepInspector();
          this.updatePlayheadUi();
          return;
        }
      }
    } catch (e) {
      // Ignore corrupt autosave
    }
    this.loadPresetData(this.createStarterMelody(), 0.45);
  }

  /**
   * Creates a friendly 16-step starter melody for first-time visitors.
   * @return {!Array<!Object>}
   */
  createStarterMelody() {
    const empty = [];
    for (let i = 0; i < 16; i++) {
      empty.push({});
    }
    empty[0] = { 'droneLong': 110.00, 'pluck': 220.00, 'pluckGain': 0.14 };
    empty[2] = { 'pluck': 329.63, 'bellLong': 440.00 };
    empty[4] = { 'pluck': 261.63 };
    empty[6] = { 'pluck': 329.63, 'hihat': 0.045 };
    empty[8] = { 'droneLong': 98.00, 'pluck': 196.00, 'pluckGain': 0.14, 'drum': 55.00 };
    empty[10] = { 'pluck': 293.66, 'bellLong': 392.00 };
    empty[12] = { 'pluck': 246.94 };
    empty[14] = { 'pluck': 293.66, 'hihat': 0.045 };
    return empty;
  }

  applyPreset(preset) {
    this.stopPlayback();
    this.pushHistory();
    if (preset === 'empty16') {
      const steps = [];
      for (let i = 0; i < 16; i++) {
        steps.push({});
      }
      this.loadPresetData(steps, 0.45);
      this.showToast('Loaded empty 16-step score.');
    } else if (preset === 'empty32') {
      const steps = [];
      for (let i = 0; i < 32; i++) {
        steps.push({});
      }
      this.loadPresetData(steps, 0.45);
      this.showToast('Loaded empty 32-step score.');
    } else if (preset === 'town') {
      this.loadPresetData(TOWN_SCORE, DEFAULT_MUSIC_STEP_SEC);
      this.showToast('Loaded Town Theme (48 steps).');
    } else if (preset === 'dungeon') {
      this.loadPresetData(DUNGEON_SCORE, 0.58);
      this.showToast('Loaded Dungeon Theme (768 steps).');
    }
  }

  loadPresetData(sourceSteps, defaultStepSec) {
    this.steps = sourceSteps.map((s) => this.cloneStep(s));
    const firstWithStepSec = this.steps.find((s) => typeof s['stepSec'] === 'number');
    this.stepSec = firstWithStepSec ? firstWithStepSec['stepSec'] : defaultStepSec;
    this.stepSecInput.value = String(this.stepSec);
    this.selectedStepIndex = 0;
    this.playStepIndex = 0;
    this.saveAutosave();
    this.renderGrid();
    this.renderStepInspector();
    this.updatePlayheadUi();
  }

  cloneStep(step) {
    if (!step || typeof step !== 'object') {
      return {};
    }
    return Object.assign({}, step);
  }

  pushHistory() {
    const snap = JSON.stringify({ stepSec: this.stepSec, steps: this.steps });
    if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === snap) {
      return;
    }
    this.undoStack.push(snap);
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length === 0) {
      return;
    }
    const currentSnap = JSON.stringify({ stepSec: this.stepSec, steps: this.steps });
    this.redoStack.push(currentSnap);
    const prev = JSON.parse(this.undoStack.pop());
    this.steps = prev.steps;
    this.stepSec = prev.stepSec;
    this.stepSecInput.value = String(this.stepSec);
    this.saveAutosave();
    this.renderGrid();
    this.renderStepInspector();
    this.updatePlayheadUi();
  }

  redo() {
    if (this.redoStack.length === 0) {
      return;
    }
    const currentSnap = JSON.stringify({ stepSec: this.stepSec, steps: this.steps });
    this.undoStack.push(currentSnap);
    const next = JSON.parse(this.redoStack.pop());
    this.steps = next.steps;
    this.stepSec = next.stepSec;
    this.stepSecInput.value = String(this.stepSec);
    this.saveAutosave();
    this.renderGrid();
    this.renderStepInspector();
    this.updatePlayheadUi();
  }

  saveAutosave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        stepSec: this.stepSec,
        steps: this.steps
      }));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  getVisiblePitchRows() {
    const allowedSet = SCALE_NOTE_SETS[this.scaleFilter] || null;
    if (!allowedSet) {
      return PITCH_ROWS;
    }
    const filtered = [];
    for (let i = 0; i < PITCH_ROWS.length; i++) {
      if (allowedSet.has(PITCH_ROWS[i].pitchClass)) {
        filtered.push(PITCH_ROWS[i]);
      }
    }
    return filtered;
  }

  renderGrid() {
    this.sequencerGridEl.replaceChildren();
    const stepCount = this.steps.length;

    // Header row
    const headerRow = document.createElement('div');
    headerRow.className = 'seq-row header-row';

    const corner = document.createElement('div');
    corner.className = 'row-label';
    corner.textContent = 'Note / Step';
    headerRow.appendChild(corner);

    for (let s = 0; s < stepCount; s++) {
      const cell = document.createElement('div');
      cell.className = 'seq-cell step-header';
      if (s % BAR_SIZE === 0) {
        cell.classList.add('bar-start');
      }
      if (s === this.selectedStepIndex) {
        cell.classList.add('is-selected-step');
      }
      if (this.isPlaying && s === this.playStepIndex) {
        cell.classList.add('is-playhead');
      }
      cell.dataset.step = String(s);
      cell.textContent = String(s);
      cell.title = `Jump to step ${s}`;
      cell.addEventListener('click', () => {
        this.selectedStepIndex = s;
        this.playStepIndex = s;
        this.updatePlayheadUi();
        this.renderStepInspector();
        this.highlightActiveColumns();
      });
      headerRow.appendChild(cell);
    }
    this.sequencerGridEl.appendChild(headerRow);

    // Precompute snapped pitch rows for each step
    const stepPitchMaps = this.buildStepPitchMaps();

    // Pitch rows
    const visibleRows = this.getVisiblePitchRows();
    for (let r = 0; r < visibleRows.length; r++) {
      const pitchRow = visibleRows[r];
      const rowEl = document.createElement('div');
      rowEl.className = 'seq-row';
      if (pitchRow.isBlack) {
        rowEl.classList.add('is-black-key');
      }
      if (pitchRow.pitchClass === 'C') {
        rowEl.classList.add('is-c-note');
      }

      const labelEl = document.createElement('div');
      labelEl.className = 'row-label';
      if (pitchRow.isBlack) {
        labelEl.classList.add('is-black');
      }
      const nameSpan = document.createElement('span');
      nameSpan.textContent = pitchRow.name;
      const hzSpan = document.createElement('span');
      hzSpan.className = 'muted mono';
      hzSpan.textContent = `${Math.round(pitchRow.freq)}`;
      labelEl.appendChild(nameSpan);
      labelEl.appendChild(hzSpan);
      labelEl.title = `Preview ${pitchRow.name} (${pitchRow.freq} Hz)`;
      labelEl.addEventListener('click', () => {
        this.previewPitch(pitchRow.freq);
      });
      rowEl.appendChild(labelEl);

      for (let s = 0; s < stepCount; s++) {
        const cell = document.createElement('div');
        cell.className = 'seq-cell';
        if (s % BAR_SIZE === 0) {
          cell.classList.add('bar-start');
        }
        if (s === this.selectedStepIndex) {
          cell.classList.add('is-selected-step');
        }
        if (this.isPlaying && s === this.playStepIndex) {
          cell.classList.add('is-playhead');
        }
        cell.dataset.step = String(s);

        const activeInsts = stepPitchMaps[s].get(pitchRow.name);
        if (activeInsts && activeInsts.length > 0) {
          for (let k = 0; k < activeInsts.length; k++) {
            const inst = INSTRUMENT_BY_KEY.get(activeInsts[k]);
            if (inst) {
              const dot = document.createElement('span');
              dot.className = 'note-dot';
              dot.style.background = inst.color;
              dot.title = `${inst.label}: ${pitchRow.name}`;
              cell.appendChild(dot);
            }
          }
        }

        cell.addEventListener('click', () => {
          this.togglePitchCell(s, pitchRow);
        });
        rowEl.appendChild(cell);
      }

      this.sequencerGridEl.appendChild(rowEl);
    }

    // Percussion / FX rows
    let firstFx = true;
    for (let i = 0; i < INSTRUMENTS.length; i++) {
      const inst = INSTRUMENTS[i];
      if (inst.kind !== 'fx') {
        continue;
      }
      const rowEl = document.createElement('div');
      rowEl.className = 'seq-row';
      if (firstFx) {
        rowEl.classList.add('fx-divider');
        firstFx = false;
      }

      const labelEl = document.createElement('div');
      labelEl.className = 'row-label';
      labelEl.textContent = inst.label;
      labelEl.style.color = inst.color;
      labelEl.addEventListener('click', () => {
        this.activeInstrument = inst.key;
        this.renderInstrumentList();
        const evt = {};
        evt[inst.key] = inst.defaultVal;
        this.previewEvent(evt);
      });
      rowEl.appendChild(labelEl);

      for (let s = 0; s < stepCount; s++) {
        const cell = document.createElement('div');
        cell.className = 'seq-cell';
        if (s % BAR_SIZE === 0) {
          cell.classList.add('bar-start');
        }
        if (s === this.selectedStepIndex) {
          cell.classList.add('is-selected-step');
        }
        if (this.isPlaying && s === this.playStepIndex) {
          cell.classList.add('is-playhead');
        }
        cell.dataset.step = String(s);

        if (this.steps[s][inst.key]) {
          const dot = document.createElement('span');
          dot.className = 'note-dot';
          dot.style.background = inst.color;
          dot.title = inst.label;
          cell.appendChild(dot);
        }

        cell.addEventListener('click', () => {
          this.toggleFxCell(s, inst);
        });
        rowEl.appendChild(cell);
      }

      this.sequencerGridEl.appendChild(rowEl);
    }
  }

  /**
   * Maps each step index to `Map<pitchName, Array<instrumentKey>>`.
   * @return {!Array<!Map<string, !Array<string>>>}
   */
  buildStepPitchMaps() {
    const result = [];
    for (let s = 0; s < this.steps.length; s++) {
      const step = this.steps[s];
      const map = new Map();
      for (let i = 0; i < INSTRUMENTS.length; i++) {
        const inst = INSTRUMENTS[i];
        if (inst.kind !== 'pitch') {
          continue;
        }
        const val = step[inst.key];
        if (typeof val === 'number' && val > 0) {
          const row = findClosestPitchRow(val);
          if (row) {
            if (!map.has(row.name)) {
              map.set(row.name, []);
            }
            map.get(row.name).push(inst.key);
          }
        }
      }
      result.push(map);
    }
    return result;
  }

  togglePitchCell(stepIdx, pitchRow) {
    const inst = INSTRUMENT_BY_KEY.get(this.activeInstrument);
    if (!inst) {
      return;
    }
    if (inst.kind === 'fx') {
      this.toggleFxCell(stepIdx, inst);
      return;
    }

    this.pushHistory();
    this.selectedStepIndex = stepIdx;
    const step = this.steps[stepIdx];
    const existingVal = step[inst.key];
    const existingRow = typeof existingVal === 'number' ? findClosestPitchRow(existingVal) : null;

    if (existingRow && existingRow.name === pitchRow.name) {
      delete step[inst.key];
      if (inst.key === 'pluck') {
        delete step['pluckGain'];
      }
    } else {
      step[inst.key] = pitchRow.freq;
      if (inst.key === 'pluck' && !step['pluckGain']) {
        step['pluckGain'] = 0.12;
      }
      this.previewPitch(pitchRow.freq);
    }

    this.saveAutosave();
    this.renderGrid();
    this.renderStepInspector();
  }

  toggleFxCell(stepIdx, inst) {
    this.pushHistory();
    this.selectedStepIndex = stepIdx;
    const step = this.steps[stepIdx];
    if (step[inst.key]) {
      delete step[inst.key];
    } else {
      step[inst.key] = inst.defaultVal;
      const evt = {};
      evt[inst.key] = inst.defaultVal;
      this.previewEvent(evt);
    }
    this.saveAutosave();
    this.renderGrid();
    this.renderStepInspector();
  }

  previewPitch(freq) {
    const inst = INSTRUMENT_BY_KEY.get(this.activeInstrument);
    const key = inst && inst.kind === 'pitch' ? inst.key : 'pluck';
    const evt = {};
    evt[key] = freq;
    if (key === 'pluck') {
      evt['pluckGain'] = 0.14;
    }
    this.previewEvent(evt);
  }

  previewEvent(evt) {
    const ctx = this.soundManager.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    this.soundManager.ensureMusicBus(ctx);
    this.soundManager.playEvent(ctx, evt, ctx.currentTime + 0.01);
  }

  renderStepInspector() {
    this.stepInspectorEl.replaceChildren();
    const step = this.steps[this.selectedStepIndex] || {};

    const title = document.createElement('div');
    title.className = 'mono';
    title.style.fontWeight = '700';
    title.textContent = `Step ${this.selectedStepIndex}`;
    this.stepInspectorEl.appendChild(title);

    let count = 0;
    for (let i = 0; i < INSTRUMENTS.length; i++) {
      const inst = INSTRUMENTS[i];
      const val = step[inst.key];
      if (!val) {
        continue;
      }
      count++;
      const row = document.createElement('div');
      row.className = 'inspector-item';

      const text = document.createElement('span');
      if (inst.kind === 'pitch' && typeof val === 'number') {
        const pitch = findClosestPitchRow(val);
        text.textContent = `${inst.label}: ${pitch ? pitch.name : `${val} Hz`}`;
      } else {
        text.textContent = inst.label;
      }
      text.style.color = inst.color;

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'inspector-remove';
      rmBtn.textContent = 'x';
      rmBtn.title = `Remove ${inst.label}`;
      rmBtn.addEventListener('click', () => {
        this.pushHistory();
        delete step[inst.key];
        if (inst.key === 'pluck') {
          delete step['pluckGain'];
        }
        this.saveAutosave();
        this.renderGrid();
        this.renderStepInspector();
      });

      row.appendChild(text);
      row.appendChild(rmBtn);
      this.stepInspectorEl.appendChild(row);
    }

    if (count === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'muted';
      emptyMsg.textContent = 'Rest (no instruments on this step).';
      this.stepInspectorEl.appendChild(emptyMsg);
    }
  }

  duplicatePreviousBar() {
    const targetStart = Math.floor(this.selectedStepIndex / 8) * 8;
    const sourceStart = targetStart >= 8 ? targetStart - 8 : 0;
    const copyLen = Math.min(8, this.steps.length - targetStart);
    if (sourceStart === targetStart) {
      // Duplicate bar 0..7 into new 8 steps at end
      this.pushHistory();
      for (let i = 0; i < Math.min(8, this.steps.length); i++) {
        this.steps.push(this.cloneStep(this.steps[i]));
      }
      this.saveAutosave();
      this.renderGrid();
      this.updatePlayheadUi();
      this.showToast('Duplicated first 8 steps to end.');
      return;
    }
    this.pushHistory();
    for (let i = 0; i < copyLen; i++) {
      this.steps[targetStart + i] = this.cloneStep(this.steps[sourceStart + i]);
    }
    this.saveAutosave();
    this.renderGrid();
    this.renderStepInspector();
    this.showToast(`Copied steps ${sourceStart}-${sourceStart + 7} to ${targetStart}-${targetStart + copyLen - 1}.`);
  }

  startPlayback() {
    const ctx = this.soundManager.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    this.soundManager.ensureMusicBus(ctx);
    this.isPlaying = true;
    this.playBtn.textContent = 'Pause';
    this.nextNoteTime = ctx.currentTime + 0.04;
    if (this.schedulerTimerId) {
      window.clearInterval(this.schedulerTimerId);
    }
    this.schedulerTimerId = window.setInterval(() => {
      this.scheduleAhead();
    }, 80);
    this.scheduleAhead();
  }

  pausePlayback() {
    this.isPlaying = false;
    this.playBtn.textContent = 'Play';
    if (this.schedulerTimerId) {
      window.clearInterval(this.schedulerTimerId);
      this.schedulerTimerId = 0;
    }
    this.highlightActiveColumns();
  }

  stopPlayback() {
    this.pausePlayback();
    this.playStepIndex = 0;
    this.updatePlayheadUi();
    this.highlightActiveColumns();
  }

  scheduleAhead() {
    if (!this.isPlaying) {
      return;
    }
    const ctx = this.soundManager.ensureContext();
    if (!ctx || ctx.state === 'suspended') {
      return;
    }
    const lookahead = ctx.currentTime + 0.25;
    while (this.nextNoteTime < lookahead) {
      if (this.playStepIndex >= this.steps.length) {
        if (this.loopCheckbox.checked) {
          this.playStepIndex = 0;
        } else {
          this.stopPlayback();
          return;
        }
      }
      const step = this.steps[this.playStepIndex];
      const evt = Object.assign({ 'stepSec': this.stepSec }, step);
      const dur = this.soundManager.playEvent(ctx, evt, this.nextNoteTime);
      this.nextNoteTime += dur;
      this.updatePlayheadUi();
      this.highlightActiveColumns();
      this.playStepIndex++;
    }
  }

  updatePlayheadUi() {
    const shown = Math.min(this.playStepIndex, Math.max(0, this.steps.length - 1));
    this.playheadStatus.textContent = `Step ${shown} / ${this.steps.length}`;
  }

  highlightActiveColumns() {
    const prevPlayhead = this.sequencerGridEl.querySelectorAll('.is-playhead');
    for (let i = 0; i < prevPlayhead.length; i++) {
      prevPlayhead[i].classList.remove('is-playhead');
    }
    if (this.isPlaying) {
      const cells = this.sequencerGridEl.querySelectorAll(`[data-step="${this.playStepIndex}"]`);
      for (let i = 0; i < cells.length; i++) {
        cells[i].classList.add('is-playhead');
      }
    }
    const prevSelected = this.sequencerGridEl.querySelectorAll('.is-selected-step');
    for (let i = 0; i < prevSelected.length; i++) {
      prevSelected[i].classList.remove('is-selected-step');
    }
    const selectedCells = this.sequencerGridEl.querySelectorAll(`[data-step="${this.selectedStepIndex}"]`);
    for (let i = 0; i < selectedCells.length; i++) {
      selectedCells[i].classList.add('is-selected-step');
    }
  }

  buildJsExportString() {
    const lines = ['export const CUSTOM_SCORE = ['];
    for (let i = 0; i < this.steps.length; i++) {
      const step = this.steps[i];
      const parts = [`'stepSec': ${step['stepSec'] || this.stepSec}`];
      for (let k = 0; k < INSTRUMENTS.length; k++) {
        const inst = INSTRUMENTS[k];
        const val = step[inst.key];
        if (val === undefined || val === null) {
          continue;
        }
        if (inst.kind === 'pitch' && typeof val === 'number') {
          parts.push(`'${inst.key}': ${formatFreqForJs(val)}`);
          if (inst.key === 'pluck' && typeof step['pluckGain'] === 'number') {
            parts.push(`'pluckGain': ${step['pluckGain']}`);
          }
        } else {
          parts.push(`'${inst.key}': ${val}`);
        }
      }
      const comma = i < this.steps.length - 1 ? ',' : '';
      lines.push(`  { ${parts.join(', ')} }${comma}`);
    }
    lines.push('];');
    return lines.join('\n');
  }

  copyScoreJs() {
    const text = this.buildJsExportString();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        this.showToast('Copied JS score to clipboard!');
      }).catch(() => {
        this.showToast('Clipboard blocked — use Download JS.');
      });
    } else {
      this.showToast('Clipboard unavailable — use Download JS.');
    }
  }

  downloadScoreJs() {
    const text = this.buildJsExportString();
    const blob = new Blob([text], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'custom_score.js';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.showToast('Downloaded custom_score.js');
  }

  handleImportConfirm() {
    const raw = this.importTextareaEl.value.trim();
    if (!raw) {
      return;
    }
    try {
      const parsed = this.parseScoreInput(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        this.showToast('Score must be a non-empty array.');
        return;
      }
      this.stopPlayback();
      this.pushHistory();
      this.loadPresetData(parsed, this.stepSec);
      this.importModalEl.classList.add('hidden');
      this.showToast(`Imported ${parsed.length} steps.`);
    } catch (e) {
      this.showToast('Could not parse score. Paste a JSON array of steps.');
    }
  }

  /**
   * Parses a JSON array or a JS array using named note constants (without `eval`).
   * @param {string} raw
   * @return {!Array<!Object>}
   */
  parseScoreInput(raw) {
    let text = raw.replace(/\/\/.*$/gm, '').trim();
    const eqIdx = text.indexOf('=');
    if (eqIdx !== -1 && text.indexOf('[') > eqIdx) {
      text = text.slice(eqIdx + 1).trim();
    }
    if (text.endsWith(';')) {
      text = text.slice(0, -1).trim();
    }
    // Replace named note constants (e.g., A4, BB3, FS4) with numeric frequencies
    const constToFreq = new Map();
    for (let i = 0; i < PITCH_ROWS.length; i++) {
      constToFreq.set(PITCH_ROWS[i].constName, PITCH_ROWS[i].freq);
    }
    text = text.replace(/'([^']+)'/g, '"$1"');
    text = text.replace(/\b([A-G](?:B|S)?[1-6])\b/g, (match) => {
      return constToFreq.has(match) ? String(constToFreq.get(match)) : match;
    });
    text = text.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(text);
  }

  showToast(message) {
    this.toastBannerEl.textContent = message;
    this.toastBannerEl.classList.remove('hidden');
    if (this.toastTimerId) {
      window.clearTimeout(this.toastTimerId);
    }
    this.toastTimerId = window.setTimeout(() => {
      this.toastBannerEl.classList.add('hidden');
    }, 2600);
  }

  async loadCloudScores() {
    this.cloudScoresListEl.replaceChildren();
    try {
      const res = await fetch('/api/music_scores');
      if (res.status === 401) {
        const msg = document.createElement('div');
        msg.className = 'muted';
        msg.textContent = 'Sign in from the Portal to save scores to the database.';
        this.cloudScoresListEl.appendChild(msg);
        return;
      }
      if (!res.ok) {
        const msg = document.createElement('div');
        msg.className = 'muted';
        msg.textContent = 'Could not load saved scores.';
        this.cloudScoresListEl.appendChild(msg);
        return;
      }
      const data = await res.json();
      const scores = Array.isArray(data.scores) ? data.scores : [];
      scores.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      if (scores.length === 0) {
        const msg = document.createElement('div');
        msg.className = 'muted';
        msg.textContent = 'No saved scores yet.';
        this.cloudScoresListEl.appendChild(msg);
        return;
      }
      for (let i = 0; i < scores.length; i++) {
        const entry = scores[i];
        const row = document.createElement('div');
        row.className = 'cloud-score-item';

        const nameBtn = document.createElement('span');
        nameBtn.className = 'cloud-score-name';
        nameBtn.textContent = `${entry.name} (${Array.isArray(entry.steps) ? entry.steps.length : 0})`;
        nameBtn.title = `Load "${entry.name}"`;
        nameBtn.addEventListener('click', () => {
          if (Array.isArray(entry.steps) && entry.steps.length > 0) {
            this.stopPlayback();
            this.pushHistory();
            this.scoreNameInput.value = entry.name || 'my_dungeon_theme';
            this.loadPresetData(entry.steps, typeof entry.stepSec === 'number' ? entry.stepSec : 0.45);
            this.showToast(`Loaded "${entry.name}".`);
          }
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'inspector-remove';
        delBtn.textContent = 'x';
        delBtn.title = `Delete "${entry.name}"`;
        delBtn.addEventListener('click', () => {
          this.deleteScoreFromCloud(entry.id, entry.name);
        });

        row.appendChild(nameBtn);
        row.appendChild(delBtn);
        this.cloudScoresListEl.appendChild(row);
      }
    } catch (e) {
      const msg = document.createElement('div');
      msg.className = 'muted';
      msg.textContent = 'Offline or server unavailable.';
      this.cloudScoresListEl.appendChild(msg);
    }
  }

  async saveScoreToCloud() {
    const name = this.scoreNameInput.value.trim();
    if (!name) {
      this.showToast('Please enter a score name.');
      return;
    }
    try {
      const res = await fetch('/api/music_scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          stepSec: this.stepSec,
          steps: this.steps
        })
      });
      if (res.status === 401) {
        this.showToast('Please sign in via Portal first.');
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.ok) {
        this.showToast(data.error || 'Failed to save score.');
        return;
      }
      this.showToast(`Saved "${name}" to database!`);
      await this.loadCloudScores();
    } catch (e) {
      this.showToast('Failed to reach server.');
    }
  }

  async deleteScoreFromCloud(id, name) {
    if (!id) {
      return;
    }
    try {
      const res = await fetch('/api/music_scores', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        this.showToast(`Deleted "${name}".`);
        await this.loadCloudScores();
      }
    } catch (e) {
      this.showToast('Failed to delete score.');
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new MusicScoreEditor();
});
