/**
 * DRPG — Control Panel
 * Manages the top-right system buttons (Save, New Dungeon, Help) and Help overlay.
 */

class ControlPanel {
  constructor() {
    /** @type {?function(): void} */
    this.onSave = null;
    /** @type {?function(): void} */
    this.onNewRun = null;
    /** @type {boolean} */
    this.isBound = false;
  }

  /**
   * @param {{ onSave: (function(): void|undefined), onNewRun: (function(): void|undefined) }=} callbacks
   */
  initialize(callbacks = /** @type {*} */ ({})) {
    this.onSave = callbacks.onSave || null;
    this.onNewRun = callbacks.onNewRun || null;
    if (this.isBound) {
      return;
    }
    this.isBound = true;

    const saveBtn = document.getElementById('saveBtn');
    if (saveBtn) {
      saveBtn.onclick = () => {
        if (this.onSave) {
          this.onSave();
        }
        saveBtn.blur();
      };
    }

    const newRunBtn = document.getElementById('newRunBtn');
    if (newRunBtn) {
      newRunBtn.onclick = () => {
        if (this.onNewRun) {
          this.onNewRun();
        }
        newRunBtn.blur();
      };
    }

    const helpBtn = document.getElementById('helpBtn');
    const helpOverlay = document.getElementById('helpOverlay');
    if (helpBtn && helpOverlay) {
      helpBtn.onclick = () => {
        helpOverlay.classList.toggle('hidden');
        helpBtn.blur();
      };
    }

    const closeHelpBtn = document.getElementById('closeHelpBtn');
    if (closeHelpBtn && helpOverlay) {
      closeHelpBtn.onclick = () => {
        helpOverlay.classList.add('hidden');
      };
    }

    const backHomeLink = document.getElementById('backHomeLink');
    if (backHomeLink) {
      backHomeLink.onclick = () => {
        if (this.onSave) {
          this.onSave();
        }
      };
    }
  }
}

export const controlPanel = new ControlPanel();
