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
  initialize(callbacks = {}) {
    this.onSave = callbacks['onSave'] || null;
    this.onNewRun = callbacks['onNewRun'] || null;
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
    const newRunOverlay = document.getElementById('newRunOverlay');
    const confirmNewRunBtn = /** @type {?HTMLElement} */ (document.getElementById('confirmNewRunBtn'));
    const cancelNewRunBtn = document.getElementById('cancelNewRunBtn');
    if (newRunBtn) {
      newRunBtn.onclick = () => {
        if (newRunOverlay) {
          newRunOverlay.classList.remove('hidden');
          if (confirmNewRunBtn) {
            confirmNewRunBtn.classList.remove('danger-flash');
            void confirmNewRunBtn.offsetWidth;
            confirmNewRunBtn.classList.add('danger-flash');
          }
        } else if (this.onNewRun) {
          this.onNewRun();
        }
        newRunBtn.blur();
      };
    }
    if (cancelNewRunBtn && newRunOverlay) {
      cancelNewRunBtn.onclick = () => {
        newRunOverlay.classList.add('hidden');
      };
    }
    if (confirmNewRunBtn && newRunOverlay) {
      confirmNewRunBtn.onclick = () => {
        newRunOverlay.classList.add('hidden');
        if (this.onNewRun) {
          this.onNewRun();
        }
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

    const settingsBtn = document.getElementById('settingsBtn');
    const settingsOverlay = document.getElementById('settingsOverlay');
    if (settingsBtn && settingsOverlay) {
      settingsBtn.onclick = () => {
        settingsOverlay.classList.toggle('hidden');
        settingsBtn.blur();
      };
    }

    const closeSettingsBtn = document.getElementById('closeSettingsBtn');
    if (closeSettingsBtn && settingsOverlay) {
      closeSettingsBtn.onclick = () => {
        settingsOverlay.classList.add('hidden');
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
