/**
 * DRPG — Message Log
 * Displays a scrollable circular-buffer log of gameplay events and hero quotes,
 * expiring oldest entries once total text exceeds 10 KB.
 */

export const MAX_LOG_BYTES = 10 * 1024;
const INITIAL_BUFFER_CAPACITY = 128;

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
    /** @type {!Array<?{ text: string, color: string, bytes: number }>} */
    this.buffer = new Array(INITIAL_BUFFER_CAPACITY).fill(null);
    /** @type {number} */
    this.head = 0;
    /** @type {number} */
    this.count = 0;
    /** @type {number} */
    this.totalBytes = 0;
  }

  initialize() {
    if (typeof document === 'undefined') {
      return;
    }
    this.panelEl = /** @type {?HTMLElement} */ (document.getElementById('messageLogPanel'));
    this.listEl = /** @type {?HTMLElement} */ (document.getElementById('messageLogList'));
    this.toggleBtn = /** @type {?HTMLButtonElement} */ (document.getElementById('messageLogToggleBtn'));
    if (this.toggleBtn && !this.toggleBtn.dataset['bound']) {
      this.toggleBtn.dataset['bound'] = '1';
      this.toggleBtn.addEventListener('click', () => this.toggleCollapsed());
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
    if (this.toggleBtn) {
      this.toggleBtn.textContent = this.collapsed ? '▴' : '▾';
    }
  }

  clear() {
    this.head = 0;
    this.count = 0;
    this.totalBytes = 0;
    this.buffer.fill(null);
    if (!this.listEl) {
      this.initialize();
    }
    if (this.listEl) {
      this.listEl.textContent = '';
    }
  }

  /**
   * Doubles circular buffer capacity when full while preserving chronological order.
   */
  growBuffer() {
    const nextCapacity = this.buffer.length * 2;
    const nextBuffer = new Array(nextCapacity).fill(null);
    for (let i = 0; i < this.count; i++) {
      nextBuffer[i] = this.buffer[(this.head + i) % this.buffer.length];
    }
    this.buffer = nextBuffer;
    this.head = 0;
  }

  /**
   * @return {!Array<{ text: string, color: string, bytes: number }>}
   */
  getEntries() {
    const result = [];
    for (let i = 0; i < this.count; i++) {
      const entry = this.buffer[(this.head + i) % this.buffer.length];
      if (entry) {
        result.push(entry);
      }
    }
    return result;
  }

  /**
   * Appends a non-numeric gameplay message or quote to the circular buffer.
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
    if (this.count === this.buffer.length) {
      this.growBuffer();
    }
    const entry = { text: trimmed, color: color || '#e2e8f0', bytes: trimmed.length };
    const tailIndex = (this.head + this.count) % this.buffer.length;
    this.buffer[tailIndex] = entry;
    this.count++;
    this.totalBytes += entry.bytes;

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
      }
    }

    while (this.totalBytes > MAX_LOG_BYTES && this.count > 1) {
      const oldest = this.buffer[this.head];
      if (oldest) {
        this.totalBytes -= oldest.bytes;
      }
      this.buffer[this.head] = null;
      this.head = (this.head + 1) % this.buffer.length;
      this.count--;
      if (this.listEl && this.listEl.firstElementChild) {
        this.listEl.removeChild(this.listEl.firstElementChild);
      }
    }

    if (this.listEl) {
      this.listEl.scrollTop = this.listEl.scrollHeight;
    }
  }
}

/** @const {!MessageLog} */
export const messageLog = new MessageLog();
