/**
 * DRPG — MusicDebugPanel
 * Dedicated fixed-size music telemetry & transport panel shown in `test=manual` mode.
 */
import { soundManager } from './sound_manager.js';

export class MusicDebugPanel {
  constructor() {
    /** @type {?Element} */
    this.panelEl = null;
    /** @type {?Element} */
    this.musicDebugLabel = null;
    /** @type {?HTMLInputElement} */
    this.seekInput = null;
    /** @type {?HTMLButtonElement} */
    this.playPauseBtn = null;
  }

  /**
   * Builds and attaches the dedicated music panel above the FPS debug panel.
   */
  initialize() {
    if (this.panelEl) {
      return;
    }
    const panel = document.createElement('div');
    panel.style.position = 'fixed';
    panel.style.right = '16px';
    panel.style.bottom = '96px';
    panel.style.zIndex = '50';
    panel.style.background = 'rgba(15, 23, 42, 0.9)';
    panel.style.border = '1px solid #334155';
    panel.style.borderRadius = '8px';
    panel.style.padding = '8px 12px';
    panel.style.width = '340px';
    panel.style.height = '112px';
    panel.style.boxSizing = 'border-box';
    panel.style.overflow = 'hidden';
    panel.style.color = '#e2e8f0';
    panel.style.font = '12px system-ui, sans-serif';

    this.musicDebugLabel = document.createElement('div');
    this.musicDebugLabel.textContent = 'Music: --';
    this.musicDebugLabel.style.marginBottom = '6px';
    this.musicDebugLabel.style.height = '54px';
    this.musicDebugLabel.style.overflow = 'hidden';
    this.musicDebugLabel.style.lineHeight = '1.35';
    this.musicDebugLabel.style.color = '#a7f3d0';
    this.musicDebugLabel.style.fontFamily = 'monospace';
    panel.appendChild(this.musicDebugLabel);

    panel.appendChild(this.buildControlsRow());
    document.body.appendChild(panel);
    this.panelEl = panel;
  }

  /**
   * Builds the `Music step: [input] [Go] [Pause/Play]` control row.
   * @return {!Element}
   */
  buildControlsRow() {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '6px';

    const label = document.createElement('span');
    label.textContent = 'Music step:';
    row.appendChild(label);

    const input = /** @type {!HTMLInputElement} */ (document.createElement('input'));
    input.type = 'number';
    input.min = '0';
    input.placeholder = '0';
    input.style.width = '64px';
    input.style.background = '#1e293b';
    input.style.color = '#e2e8f0';
    input.style.border = '1px solid #475569';
    input.style.borderRadius = '4px';
    input.style.padding = '2px 4px';
    input.style.font = '12px monospace';
    input.addEventListener('keydown', this.handleSeekKeyDown.bind(this));
    this.seekInput = input;
    row.appendChild(input);

    const goBtn = this.createCompactButton('Go');
    goBtn.addEventListener('click', this.handleSeekClick.bind(this));
    row.appendChild(goBtn);

    const playPauseBtn = this.createCompactButton(soundManager.musicPaused ? 'Play' : 'Pause');
    playPauseBtn.addEventListener('click', this.handlePlayPauseClick.bind(this));
    this.playPauseBtn = playPauseBtn;
    row.appendChild(playPauseBtn);

    return row;
  }

  /**
   * Creates a compact styled button for music controls.
   * @param {string} labelText
   * @return {!HTMLButtonElement}
   */
  createCompactButton(labelText) {
    const btn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
    btn.type = 'button';
    btn.textContent = labelText;
    btn.style.background = '#334155';
    btn.style.color = '#e2e8f0';
    btn.style.border = '1px solid #475569';
    btn.style.borderRadius = '4px';
    btn.style.padding = '2px 8px';
    btn.style.cursor = 'pointer';
    return btn;
  }

  /**
   * Prevents game hotkeys while typing in the seek input and seeks on Enter.
   * @param {!Event} e
   */
  handleSeekKeyDown(e) {
    e.stopPropagation();
    const keyEvent = /** @type {!KeyboardEvent} */ (e);
    if (keyEvent.key === 'Enter') {
      this.handleSeekClick();
    }
  }

  /**
   * Seeks the music sequencer to the step typed in `seekInput`.
   */
  handleSeekClick() {
    if (!this.seekInput) {
      return;
    }
    soundManager.seekMusicStep(parseInt(this.seekInput.value, 10) || 0);
  }

  /**
   * Toggles music pause/play state and updates the button label.
   */
  handlePlayPauseClick() {
    soundManager.setMusicPaused(!soundManager.musicPaused);
    this.update();
  }

  /**
   * Refreshes the live music telemetry row and Pause/Play button label.
   */
  update() {
    if (this.musicDebugLabel) {
      const musicText = soundManager.getMusicDebugStatus();
      if (this.musicDebugLabel.textContent !== musicText) {
        this.musicDebugLabel.textContent = musicText;
      }
    }
    if (this.playPauseBtn) {
      const btnText = soundManager.musicPaused ? 'Play' : 'Pause';
      if (this.playPauseBtn.textContent !== btnText) {
        this.playPauseBtn.textContent = btnText;
      }
    }
  }
}
