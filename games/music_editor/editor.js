import { SoundManager } from '../drpg/src/sound_manager.js';
import { DEFAULT_MUSIC_STEP_SEC, TOWN_SCORE, DUNGEON_SCORE } from '../drpg/src/data/music_scores.js';

const STORAGE_KEY = 'drpg_music_editor_autosave';
const SETTINGS_STORAGE_KEY = 'drpg_music_editor_settings';
const DEFAULT_CELL_HEIGHT = 24;
const DEFAULT_CELL_WIDTH = 30;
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
  { key: 'pluck', label: 'Lute Pluck', color: '#f59e0b', kind: 'pitch', defaultDur: 1.5 },
  { key: 'bellLong', label: 'Long Bell', color: '#38bdf8', kind: 'pitch', defaultDur: 2.4 },
  { key: 'bell', label: 'Bell', color: '#60a5fa', kind: 'pitch', defaultDur: 1.8 },
  { key: 'bellLow', label: 'Cathedral Bell', color: '#818cf8', kind: 'pitch', defaultDur: 2.8 },
  { key: 'bellDistorted', label: 'Distorted Bell', color: '#f43f5e', kind: 'pitch', defaultDur: 2.8 },
  { key: 'choir', label: 'Ghostly Choir', color: '#c084fc', kind: 'pitch', defaultDur: 5.6 },
  { key: 'droneLong', label: 'Long Drone', color: '#10b981', kind: 'pitch', defaultDur: 4.6 },
  { key: 'drone', label: 'Drone', color: '#34d399', kind: 'pitch', defaultDur: 2.3 },
  { key: 'droneHeavy', label: 'Heavy Drone', color: '#059669', kind: 'pitch', defaultDur: 4.6 },
  { key: 'chime', label: 'Crystal Chime', color: '#22d3ee', kind: 'pitch', defaultDur: 2.2 },
  { key: 'drum', label: 'War Drum', color: '#fb923c', kind: 'fx', defaultVal: 55.00 },
  { key: 'hihat', label: 'Hi-Hat', color: '#fde047', kind: 'fx', defaultVal: 0.045 },
  { key: 'wind', label: 'Cavern Wind', color: '#94a3b8', kind: 'fx', defaultVal: true, defaultDur: 2.6 }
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
    /** @type {?number} */
    this.selectionStart = null;
    /** @type {?number} */
    this.selectionEnd = null;
    /** @type {!Array<!Object>} */
    this.copiedSteps = [];
    /** @type {!Object<string, number>} */
    this.instrumentVolumes = {};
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

    /** @type {!Map<string, !HTMLElement>} */
    this.pitchCellMap = new Map();
    /** @type {!Map<string, !HTMLElement>} */
    this.fxCellMap = new Map();
    /** @type {!Map<string, !Object>} */
    this.pitchRowByName = new Map();
    for (let i = 0; i < PITCH_ROWS.length; i++) {
      this.pitchRowByName.set(PITCH_ROWS[i].name, PITCH_ROWS[i]);
    }

    this.cacheDom();
    this.loadSettings();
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
    this.shiftLeftBtn = document.getElementById('shiftLeftBtn');
    this.shiftRightBtn = document.getElementById('shiftRightBtn');
    this.scaleFilterSelect = /** @type {!HTMLSelectElement} */ (document.getElementById('scaleFilterSelect'));
    this.stepInspectorEl = document.getElementById('stepInspector');
    this.sequencerGridEl = document.getElementById('sequencerGrid');
    this.gridScrollEl = document.getElementById('gridScroll');
    this.toastBannerEl = document.getElementById('toastBanner');
    this.importModalEl = document.getElementById('importModal');
    this.importTextareaEl = /** @type {!HTMLTextAreaElement} */ (document.getElementById('importTextarea'));
    this.importCancelBtn = document.getElementById('importCancelBtn');
    this.importConfirmBtn = document.getElementById('importConfirmBtn');
    this.settingsBtn = document.getElementById('settingsBtn');
    this.settingsModalEl = document.getElementById('settingsModal');
    this.cellHeightInput = /** @type {!HTMLInputElement} */ (document.getElementById('cellHeightInput'));
    this.cellHeightValueEl = document.getElementById('cellHeightValue');
    this.cellWidthInput = /** @type {!HTMLInputElement} */ (document.getElementById('cellWidthInput'));
    this.cellWidthValueEl = document.getElementById('cellWidthValue');
    this.settingsResetBtn = document.getElementById('settingsResetBtn');
    this.settingsCloseBtn = document.getElementById('settingsCloseBtn');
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
    this.sequencerGridEl.addEventListener('click', (e) => {
      this.handleGridClick(e);
    });
    this.stepSecInput.addEventListener('input', () => {
      const val = parseFloat(this.stepSecInput.value);
      if (Number.isFinite(val) && val >= 0.1 && val <= 2.0) {
        this.stepSec = Math.round(val * 100) / 100;
      }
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
    this.settingsBtn.addEventListener('click', () => {
      this.settingsModalEl.classList.remove('hidden');
    });
    this.settingsCloseBtn.addEventListener('click', () => {
      this.settingsModalEl.classList.add('hidden');
    });
    this.settingsModalEl.addEventListener('click', (e) => {
      if (e.target === this.settingsModalEl) {
        this.settingsModalEl.classList.add('hidden');
      }
    });
    this.cellHeightInput.addEventListener('input', () => {
      const val = parseInt(this.cellHeightInput.value, 10);
      if (Number.isFinite(val)) {
        this.applyCellSize(val, this.cellWidth);
        this.saveSettings();
      }
    });
    this.cellWidthInput.addEventListener('input', () => {
      const val = parseInt(this.cellWidthInput.value, 10);
      if (Number.isFinite(val)) {
        this.applyCellSize(this.cellHeight, val);
        this.saveSettings();
      }
    });
    this.settingsResetBtn.addEventListener('click', () => {
      this.applyCellSize(DEFAULT_CELL_HEIGHT, DEFAULT_CELL_WIDTH);
      this.saveSettings();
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
    if (this.shiftLeftBtn) {
      this.shiftLeftBtn.addEventListener('click', () => this.shiftSteps(-1));
    }
    if (this.shiftRightBtn) {
      this.shiftRightBtn.addEventListener('click', () => this.shiftSteps(1));
    }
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
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        this.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        this.copySelectedSteps();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        this.pasteSteps();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.shiftSteps(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.shiftSteps(1);
      }
    });
  }

  renderInstrumentList() {
    this.instrumentListEl.replaceChildren();
    for (let i = 0; i < INSTRUMENTS.length; i++) {
      const inst = INSTRUMENTS[i];
      const row = document.createElement('div');
      row.className = 'inst-row';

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

      btn.appendChild(left);
      btn.addEventListener('click', () => {
        this.activeInstrument = inst.key;
        this.renderInstrumentList();
      });

      const volSlider = /** @type {!HTMLInputElement} */ (document.createElement('input'));
      volSlider.type = 'range';
      volSlider.className = 'inst-vol-slider';
      volSlider.min = '0.1';
      volSlider.max = '2.0';
      volSlider.step = '0.1';
      const curVol = typeof this.instrumentVolumes[inst.key] === 'number' ? this.instrumentVolumes[inst.key] : 1.0;
      volSlider.value = String(curVol);
      volSlider.title = `${inst.label} volume: ${Math.round(curVol * 100)}%`;
      volSlider.addEventListener('input', () => {
        const v = parseFloat(volSlider.value);
        this.instrumentVolumes[inst.key] = v;
        volSlider.title = `${inst.label} volume: ${Math.round(v * 100)}%`;
      });

      row.appendChild(btn);
      row.appendChild(volSlider);
      this.instrumentListEl.appendChild(row);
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
    this.pitchCellMap.clear();
    this.fxCellMap.clear();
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
      if (this.isStepSelected(s)) {
        cell.classList.add('is-selected-step');
      }
      if (this.isPlaying && s === this.playStepIndex) {
        cell.classList.add('is-playhead');
      }
      cell.dataset.step = String(s);
      cell.dataset.header = '1';
      cell.textContent = String(s);
      cell.title = `Click to jump to step ${s} (Shift+Click to select range)`;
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
      labelEl.dataset.previewFreq = String(pitchRow.freq);
      rowEl.appendChild(labelEl);

      for (let s = 0; s < stepCount; s++) {
        const cell = document.createElement('div');
        cell.className = 'seq-cell';
        if (s % BAR_SIZE === 0) {
          cell.classList.add('bar-start');
        }
        if (this.isStepSelected(s)) {
          cell.classList.add('is-selected-step');
        }
        if (this.isPlaying && s === this.playStepIndex) {
          cell.classList.add('is-playhead');
        }
        cell.dataset.step = String(s);
        cell.dataset.pitch = pitchRow.name;
        this.pitchCellMap.set(`${s}:${pitchRow.name}`, cell);

        const activeInsts = stepPitchMaps[s].get(pitchRow.name);
        if (activeInsts && activeInsts.length > 0) {
          this.renderPitchCellContent(cell, s, pitchRow, activeInsts);
        }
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
      labelEl.dataset.previewFx = inst.key;
      rowEl.appendChild(labelEl);

      for (let s = 0; s < stepCount; s++) {
        const cell = document.createElement('div');
        cell.className = 'seq-cell';
        if (s % BAR_SIZE === 0) {
          cell.classList.add('bar-start');
        }
        if (this.isStepSelected(s)) {
          cell.classList.add('is-selected-step');
        }
        if (this.isPlaying && s === this.playStepIndex) {
          cell.classList.add('is-playhead');
        }
        cell.dataset.step = String(s);
        cell.dataset.fx = inst.key;
        this.fxCellMap.set(`${s}:${inst.key}`, cell);

        this.renderFxCellContent(cell, s, inst);
        rowEl.appendChild(cell);
      }

      this.sequencerGridEl.appendChild(rowEl);
    }
  }

  renderPitchCellContent(cell, stepIdx, pitchRow, activeInsts) {
    cell.replaceChildren();
    if (!activeInsts || activeInsts.length === 0) {
      return;
    }
    for (let k = 0; k < activeInsts.length; k++) {
      const inst = INSTRUMENT_BY_KEY.get(activeInsts[k]);
      if (inst) {
        const durKey = `${inst.key}Dur`;
        const stepObj = this.steps[stepIdx] || {};
        const dur = typeof stepObj[durKey] === 'number' ? stepObj[durKey] : (inst.defaultDur || this.stepSec);
        const spanSteps = Math.max(1, dur / Math.max(0.05, this.stepSec));
        if (spanSteps > 1.05) {
          const tail = document.createElement('span');
          tail.className = 'note-tail';
          tail.style.background = inst.color;
          tail.style.width = `calc(${Math.min(spanSteps, this.steps.length - stepIdx) * 100}% - 6px)`;
          cell.appendChild(tail);
        }
        const dot = document.createElement('span');
        dot.className = 'note-dot';
        dot.style.background = inst.color;
        dot.title = `${inst.label}: ${pitchRow.name} (${dur}s)`;
        cell.appendChild(dot);
      }
    }
  }

  renderFxCellContent(cell, stepIdx, inst) {
    cell.replaceChildren();
    if (this.steps[stepIdx] && this.steps[stepIdx][inst.key]) {
      const dot = document.createElement('span');
      dot.className = 'note-dot';
      dot.style.background = inst.color;
      dot.title = inst.label;
      cell.appendChild(dot);
    }
  }

  updatePitchCellDom(stepIdx, pitchRow) {
    const cell = this.pitchCellMap.get(`${stepIdx}:${pitchRow.name}`);
    if (!cell) {
      return;
    }
    const step = this.steps[stepIdx] || {};
    const activeInsts = [];
    for (let i = 0; i < INSTRUMENTS.length; i++) {
      const inst = INSTRUMENTS[i];
      if (inst.kind !== 'pitch') {
        continue;
      }
      const val = step[inst.key];
      const freqs = Array.isArray(val) ? val : (typeof val === 'number' && val > 0 ? [val] : []);
      for (let fIdx = 0; fIdx < freqs.length; fIdx++) {
        const row = findClosestPitchRow(freqs[fIdx]);
        if (row && row.name === pitchRow.name) {
          activeInsts.push(inst.key);
          break;
        }
      }
    }
    this.renderPitchCellContent(cell, stepIdx, pitchRow, activeInsts);
  }

  updateFxCellDom(stepIdx, inst) {
    const cell = this.fxCellMap.get(`${stepIdx}:${inst.key}`);
    if (!cell) {
      return;
    }
    this.renderFxCellContent(cell, stepIdx, inst);
  }

  handleGridClick(e) {
    const target = /** @type {?HTMLElement} */ (e.target);
    if (!target) {
      return;
    }
    const labelEl = /** @type {?HTMLElement} */ (target.closest('.row-label'));
    if (labelEl) {
      if (labelEl.dataset.previewFreq) {
        this.previewPitch(parseFloat(labelEl.dataset.previewFreq));
      } else if (labelEl.dataset.previewFx) {
        const inst = INSTRUMENT_BY_KEY.get(labelEl.dataset.previewFx);
        if (inst) {
          this.activeInstrument = inst.key;
          this.renderInstrumentList();
          const evt = {};
          evt[inst.key] = inst.defaultVal;
          this.previewEvent(evt);
        }
      }
      return;
    }
    const cell = /** @type {?HTMLElement} */ (target.closest('.seq-cell'));
    if (!cell || cell.dataset.step === undefined) {
      return;
    }
    const s = parseInt(cell.dataset.step, 10);
    if (cell.dataset.header === '1') {
      if (e.shiftKey) {
        const anchor = this.selectionStart !== null ? this.selectionStart : this.selectedStepIndex;
        this.selectionStart = Math.min(anchor, s);
        this.selectionEnd = Math.max(anchor, s);
        this.selectedStepIndex = s;
      } else {
        this.selectionStart = s;
        this.selectionEnd = s;
        this.selectedStepIndex = s;
        this.playStepIndex = s;
      }
      this.updatePlayheadUi();
      this.renderStepInspector();
      this.highlightActiveColumns();
      return;
    }
    if (cell.dataset.pitch) {
      const pitchRow = this.pitchRowByName.get(cell.dataset.pitch);
      if (pitchRow) {
        this.togglePitchCell(s, pitchRow);
      }
      return;
    }
    if (cell.dataset.fx) {
      const inst = INSTRUMENT_BY_KEY.get(cell.dataset.fx);
      if (inst) {
        this.toggleFxCell(s, inst);
      }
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
        const freqs = Array.isArray(val) ? val : (typeof val === 'number' && val > 0 ? [val] : []);
        for (let fIdx = 0; fIdx < freqs.length; fIdx++) {
          const row = findClosestPitchRow(freqs[fIdx]);
          if (row) {
            if (!map.has(row.name)) {
              map.set(row.name, []);
            }
            if (!map.get(row.name).includes(inst.key)) {
              map.get(row.name).push(inst.key);
            }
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
    const freqs = Array.isArray(existingVal)
      ? existingVal.slice()
      : (typeof existingVal === 'number' && existingVal > 0 ? [existingVal] : []);

    const matchIdx = freqs.findIndex((f) => {
      const r = findClosestPitchRow(f);
      return r && r.name === pitchRow.name;
    });

    if (matchIdx >= 0) {
      freqs.splice(matchIdx, 1);
      if (freqs.length === 0) {
        delete step[inst.key];
        delete step[`${inst.key}Dur`];
        delete step[`${inst.key}Vol`];
        if (inst.key === 'pluck') {
          delete step['pluckGain'];
        }
      } else {
        step[inst.key] = freqs.length === 1 ? freqs[0] : freqs;
      }
    } else {
      freqs.push(pitchRow.freq);
      step[inst.key] = freqs.length === 1 ? freqs[0] : freqs;
      if (inst.key === 'pluck' && !step['pluckGain']) {
        step['pluckGain'] = 0.12;
      }
      this.previewPitch(pitchRow.freq);
    }

    this.saveAutosave();
    this.updatePitchCellDom(stepIdx, pitchRow);
    this.highlightActiveColumns();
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
    this.updateFxCellDom(stepIdx, inst);
    this.highlightActiveColumns();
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

  async previewEvent(evt) {
    const ctx = this.soundManager.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      await ctx.resume();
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
      if (inst.kind === 'pitch') {
        const freqs = Array.isArray(val) ? val : (typeof val === 'number' ? [val] : []);
        const names = freqs.map((f) => {
          const pitch = findClosestPitchRow(f);
          return pitch ? pitch.name : `${f} Hz`;
        });
        text.textContent = `${inst.label}: ${names.join(', ')}`;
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
        delete step[`${inst.key}Dur`];
        delete step[`${inst.key}Vol`];
        if (inst.key === 'pluck') {
          delete step['pluckGain'];
        }
        this.saveAutosave();
        this.renderGrid();
        this.renderStepInspector();
      });

      row.appendChild(text);
      if (inst.defaultDur) {
        const durKey = `${inst.key}Dur`;
        const durInput = /** @type {!HTMLInputElement} */ (document.createElement('input'));
        durInput.type = 'number';
        durInput.className = 'inspector-dur-input';
        durInput.min = '0.1';
        durInput.max = '10.0';
        durInput.step = '0.1';
        durInput.title = 'Note length (seconds)';
        durInput.value = String(typeof step[durKey] === 'number' ? step[durKey] : inst.defaultDur);
        durInput.addEventListener('input', () => {
          const parsedDur = parseFloat(durInput.value);
          if (Number.isFinite(parsedDur) && parsedDur >= 0.1 && parsedDur <= 10.0) {
            step[durKey] = Math.round(parsedDur * 10) / 10;
            this.renderGrid();
          }
        });
        durInput.addEventListener('change', () => {
          const parsedDur = parseFloat(durInput.value);
          if (Number.isFinite(parsedDur) && parsedDur >= 0.1 && parsedDur <= 10.0) {
            this.pushHistory();
            step[durKey] = Math.round(parsedDur * 10) / 10;
            this.saveAutosave();
            this.renderGrid();
          } else {
            durInput.value = String(typeof step[durKey] === 'number' ? step[durKey] : inst.defaultDur);
          }
        });
        row.appendChild(durInput);
      }
      const volKey = `${inst.key}Vol`;
      const volInput = /** @type {!HTMLInputElement} */ (document.createElement('input'));
      volInput.type = 'number';
      volInput.className = 'inspector-vol-input';
      volInput.min = '0.1';
      volInput.max = '2.0';
      volInput.step = '0.1';
      volInput.title = 'Note volume multiplier (1.0 = normal)';
      volInput.value = String(typeof step[volKey] === 'number' ? step[volKey] : 1.0);
      volInput.addEventListener('input', () => {
        const parsedVol = parseFloat(volInput.value);
        if (Number.isFinite(parsedVol) && parsedVol >= 0.1 && parsedVol <= 2.0) {
          step[volKey] = Math.round(parsedVol * 10) / 10;
        }
      });
      volInput.addEventListener('change', () => {
        const parsedVol = parseFloat(volInput.value);
        if (Number.isFinite(parsedVol) && parsedVol >= 0.1 && parsedVol <= 2.0) {
          this.pushHistory();
          step[volKey] = Math.round(parsedVol * 10) / 10;
          this.saveAutosave();
        } else {
          volInput.value = String(typeof step[volKey] === 'number' ? step[volKey] : 1.0);
        }
      });
      row.appendChild(volInput);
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

  copySelectedSteps() {
    const selStart = this.selectionStart !== null ? this.selectionStart : this.selectedStepIndex;
    const selEnd = this.selectionEnd !== null ? this.selectionEnd : this.selectedStepIndex;
    this.copiedSteps = JSON.parse(JSON.stringify(this.steps.slice(selStart, selEnd + 1)));
    this.showToast(`Copied ${this.copiedSteps.length} step(s).`);
  }

  pasteSteps() {
    if (!this.copiedSteps || this.copiedSteps.length === 0) {
      return;
    }
    this.pushHistory();
    const start = Math.max(0, this.selectedStepIndex);
    while (this.steps.length < start + this.copiedSteps.length) {
      this.steps.push({});
    }
    for (let i = 0; i < this.copiedSteps.length; i++) {
      this.steps[start + i] = JSON.parse(JSON.stringify(this.copiedSteps[i]));
    }
    this.selectionStart = start;
    this.selectionEnd = start + this.copiedSteps.length - 1;
    this.saveAutosave();
    this.updatePlayheadUi();
    this.renderGrid();
    this.renderStepInspector();
    this.showToast(`Pasted ${this.copiedSteps.length} step(s).`);
  }

  isStepSelected(s) {
    if (this.selectionStart !== null && this.selectionEnd !== null) {
      return s >= this.selectionStart && s <= this.selectionEnd;
    }
    return s === this.selectedStepIndex;
  }

  shiftSteps(delta) {
    if (this.steps.length <= 1) {
      return;
    }
    const selStart = this.selectionStart !== null ? this.selectionStart : this.selectedStepIndex;
    const selEnd = this.selectionEnd !== null ? this.selectionEnd : this.selectedStepIndex;
    if (selStart + delta < 0 || selEnd + delta >= this.steps.length) {
      return;
    }
    this.pushHistory();
    const block = this.steps.slice(selStart, selEnd + 1);
    if (delta < 0) {
      const displaced = this.steps[selStart - 1];
      for (let i = 0; i < block.length; i++) {
        this.steps[selStart - 1 + i] = block[i];
      }
      this.steps[selEnd] = displaced;
    } else {
      const displaced = this.steps[selEnd + 1];
      for (let i = 0; i < block.length; i++) {
        this.steps[selStart + 1 + i] = block[i];
      }
      this.steps[selStart] = displaced;
    }
    this.selectionStart = selStart + delta;
    this.selectionEnd = selEnd + delta;
    this.selectedStepIndex = this.selectedStepIndex + delta;
    this.saveAutosave();
    this.renderGrid();
    this.renderStepInspector();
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
      const evt = Object.assign({}, step, { 'stepSec': this.stepSec });
      for (let k = 0; k < INSTRUMENTS.length; k++) {
        const key = INSTRUMENTS[k].key;
        const v = this.instrumentVolumes[key];
        if (typeof v === 'number' && v !== 1.0) {
          const noteVol = typeof evt[`${key}Vol`] === 'number' ? evt[`${key}Vol`] : 1.0;
          evt[`${key}Vol`] = Math.round(noteVol * v * 100) / 100;
        }
      }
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
    const selStart = this.selectionStart !== null ? this.selectionStart : this.selectedStepIndex;
    const selEnd = this.selectionEnd !== null ? this.selectionEnd : this.selectedStepIndex;
    for (let s = selStart; s <= selEnd; s++) {
      const selectedCells = this.sequencerGridEl.querySelectorAll(`[data-step="${s}"]`);
      for (let i = 0; i < selectedCells.length; i++) {
        selectedCells[i].classList.add('is-selected-step');
      }
    }
  }

  buildJsExportString() {
    const lines = ['export const CUSTOM_SCORE = ['];
    for (let i = 0; i < this.steps.length; i++) {
      const step = this.steps[i];
      const parts = [`'stepSec': ${this.stepSec}`];
      for (let k = 0; k < INSTRUMENTS.length; k++) {
        const inst = INSTRUMENTS[k];
        const val = step[inst.key];
        if (val === undefined || val === null) {
          continue;
        }
        if (inst.kind === 'pitch' && Array.isArray(val)) {
          parts.push(`'${inst.key}': [${val.map((f) => formatFreqForJs(f)).join(', ')}]`);
          if (inst.key === 'pluck' && typeof step['pluckGain'] === 'number') {
            parts.push(`'pluckGain': ${step['pluckGain']}`);
          }
        } else if (inst.kind === 'pitch' && typeof val === 'number') {
          parts.push(`'${inst.key}': ${formatFreqForJs(val)}`);
          if (inst.key === 'pluck' && typeof step['pluckGain'] === 'number') {
            parts.push(`'pluckGain': ${step['pluckGain']}`);
          }
        } else {
          parts.push(`'${inst.key}': ${val}`);
        }
        const durKey = `${inst.key}Dur`;
        if (typeof step[durKey] === 'number') {
          parts.push(`'${durKey}': ${step[durKey]}`);
        }
        const vol = typeof step[`${inst.key}Vol`] === 'number'
          ? step[`${inst.key}Vol`]
          : this.instrumentVolumes[inst.key];
        if (typeof vol === 'number' && vol !== 1.0) {
          parts.push(`'${inst.key}Vol': ${vol}`);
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

  loadSettings() {
    let height = DEFAULT_CELL_HEIGHT;
    let width = DEFAULT_CELL_WIDTH;
    try {
      const stored = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || '{}') || {};
      if (typeof stored.cellHeight === 'number') {
        height = stored.cellHeight;
      }
      if (typeof stored.cellWidth === 'number') {
        width = stored.cellWidth;
      }
    } catch (e) {
      // Ignore corrupt settings
    }
    const params = new URLSearchParams(window.location.search);
    const urlHeight = parseInt(params.get('cellHeight') || '', 10);
    if (Number.isFinite(urlHeight)) {
      height = urlHeight;
    }
    const urlWidth = parseInt(params.get('cellWidth') || '', 10);
    if (Number.isFinite(urlWidth)) {
      width = urlWidth;
    }
    this.applyCellSize(height, width);
    this.saveSettings();
  }

  applyCellSize(height, width) {
    this.cellHeight = Math.max(8, Math.min(44, Math.round(height)));
    this.cellWidth = Math.max(10, Math.min(48, Math.round(width)));
    this.sequencerGridEl.style.setProperty('--cell-height', `${this.cellHeight}px`);
    this.sequencerGridEl.style.setProperty('--cell-width', `${this.cellWidth}px`);
    this.cellHeightInput.value = String(this.cellHeight);
    this.cellHeightValueEl.textContent = `${this.cellHeight}px`;
    this.cellWidthInput.value = String(this.cellWidth);
    this.cellWidthValueEl.textContent = `${this.cellWidth}px`;
  }

  saveSettings() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
        cellHeight: this.cellHeight,
        cellWidth: this.cellWidth
      }));
      const url = new URL(window.location.href);
      url.searchParams.set('cellHeight', String(this.cellHeight));
      url.searchParams.set('cellWidth', String(this.cellWidth));
      window.history.replaceState({}, '', url.toString());
    } catch (e) {
      // Ignore storage errors
    }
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
