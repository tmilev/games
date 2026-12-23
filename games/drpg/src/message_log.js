/**
 * DRPG — Message Log
 * Displays a scrollable 50-entry circular-buffer log of gameplay events and hero quotes.
 */

export const MAX_LOG_ENTRIES = 50;

export class MessageLog {
  constructor() {
    /** @type {?HTMLElement} */
    this.panelEl = null;
    /** @type {?HTMLElement} */
    this.listEl = null;
    /** @type {?HTMLButtonElement} */
    this.toggleBtn = null;
    /** @type {boolean} */
    this.collapsed = false;
    /** @type {!Array<?{ text: string, color: string }>} */
    this.buffer = new Array(MAX_LOG_ENTRIES).fill(null);
    /** @type {number} */
    this.head = 0;
    /** @type {number} */
    this.count = 0;
  }

  initialize() {
    if (typeof document === 'undefined') {
      return;
    }
    this.panelEl = /** @type {?HTMLElement} */ (document.getElementById('messageLogPanel'));
    this.listEl = /** @type {?HTMLElement} */ (document.getElementById('messageLogList'));
    this.toggleBtn = /** @type {?HTMLButtonElement} */ (document.getElementById('messageLogToggleBtn'));
    const headerEl = this.panelEl ? /** @type {?HTMLElement} */ (this.panelEl.querySelector('.message-log-header')) : null;
    const clickTarget = headerEl || this.toggleBtn;
    if (clickTarget && !clickTarget.dataset['bound']) {
      clickTarget.dataset['bound'] = '1';
      clickTarget.addEventListener('click', () => this.toggleCollapsed());
    }
  }

  toggleCollapsed() {
    if (!this.panelEl) {
      this.initialize();
    }
    this.collapsed = !this.collapsed;
    if (this.panelEl) {
      this.panelEl.classList.toggle('collapsed', this.collapsed);
    }
  }

  clear() {
    this.head = 0;
    this.count = 0;
    this.buffer.fill(null);
    if (!this.listEl) {
      this.initialize();
    }
    if (this.listEl) {
      this.listEl.textContent = '';
    }
  }

  /**
   * Flashes the message log panel (3s fade in, 3s fade out, twice).
   */
  flashTutorial() {
    if (!this.panelEl) {
      this.initialize();
    }
    if (!this.panelEl) {
      return;
    }
    this.panelEl.classList.remove('tutorial-flash');
    void this.panelEl.offsetWidth;
    this.panelEl.classList.add('tutorial-flash');
  }

  /**
   * @return {!Array<{ text: string, color: string }>}
   */
  getEntries() {
    const result = [];
    for (let i = 0; i < this.count; i++) {
      const entry = this.buffer[(this.head + i) % MAX_LOG_ENTRIES];
      if (entry) {
        result.push(entry);
      }
    }
    return result;
  }

  /**
   * Appends a non-numeric gameplay message or quote to the 50-entry circular buffer.
   * @param {string} text
   * @param {string=} color
   */
  add(text, color = '#e2e8f0') {
    if (!text) {
      return;
    }
    const trimmed = String(text).trim();
    if (!trimmed || /^[+-]?\d+$/.test(trimmed)) {
      return;
    }
    const entry = { text: trimmed, color: color || '#e2e8f0' };
    if (this.count === MAX_LOG_ENTRIES) {
      this.buffer[this.head] = entry;
      this.head = (this.head + 1) % MAX_LOG_ENTRIES;
      if (this.listEl && this.listEl.firstElementChild) {
        this.listEl.removeChild(this.listEl.firstElementChild);
      }
    } else {
      const tailIndex = (this.head + this.count) % MAX_LOG_ENTRIES;
      this.buffer[tailIndex] = entry;
      this.count++;
    }

    if (typeof document !== 'undefined') {
      if (!this.listEl) {
        this.initialize();
      }
      if (this.listEl) {
        const el = document.createElement('div');
        el.className = 'message-log-entry';
        el.textContent = entry.text;
        el.style.color = entry.color;
        this.listEl.appendChild(el);
        this.listEl.scrollTop = this.listEl.scrollHeight;
      }
    }
  }
}

/** @const {!MessageLog} */
export const messageLog = new MessageLog();
