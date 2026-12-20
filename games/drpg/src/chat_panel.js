/**
 * DRPG — Chat Panel
 * Collapsible multiplayer/local chat widget positioned above the message log.
 */

export const MAX_CHAT_ENTRIES = 50;
const MAX_CHAT_LENGTH = 200;

export class ChatPanel {
  constructor() {
    /** @type {?HTMLElement} */
    this.panelElement = null;
    /** @type {?HTMLElement} */
    this.listElement = null;
    /** @type {?HTMLInputElement} */
    this.inputElement = null;
    /** @type {?HTMLButtonElement} */
    this.sendButton = null;
    /** @type {?function(string): void} */
    this.onSend = null;
    /** @type {boolean} */
    this.collapsed = false;
    /** @type {!Array<?{ senderId: string, text: string }>} */
    this.buffer = new Array(MAX_CHAT_ENTRIES).fill(null);
    /** @type {number} */
    this.head = 0;
    /** @type {number} */
    this.count = 0;
  }

  /**
   * @param {function(string): void} onSend
   */
  initialize(onSend) {
    this.onSend = onSend;
    if (typeof document === 'undefined') {
      return;
    }
    this.panelElement = /** @type {?HTMLElement} */ (document.getElementById('chatPanel'));
    this.listElement = /** @type {?HTMLElement} */ (document.getElementById('chatMessages'));
    this.inputElement = /** @type {?HTMLInputElement} */ (document.getElementById('chatInput'));
    this.sendButton = /** @type {?HTMLButtonElement} */ (document.getElementById('chatSendButton'));

    const headerElement = this.panelElement
      ? /** @type {?HTMLElement} */ (this.panelElement.querySelector('.chat-header'))
      : null;
    if (headerElement && !headerElement.dataset['bound']) {
      headerElement.dataset['bound'] = '1';
      headerElement.addEventListener('click', () => this.toggleCollapsed());
    }
    if (this.sendButton && !this.sendButton.dataset['bound']) {
      this.sendButton.dataset['bound'] = '1';
      this.sendButton.addEventListener('click', () => this.submitInput());
    }
    if (this.inputElement && !this.inputElement.dataset['bound']) {
      this.inputElement.dataset['bound'] = '1';
      this.inputElement.addEventListener('keydown', (event) => {
        event.stopPropagation();
        const keyboardEvent = /** @type {!KeyboardEvent} */ (event);
        if (keyboardEvent.key === 'Enter') {
          keyboardEvent.preventDefault();
          this.submitInput();
        } else if (keyboardEvent.key === 'Escape' && this.inputElement) {
          this.inputElement.blur();
        }
      });
      this.inputElement.addEventListener('keyup', (event) => event.stopPropagation());
      this.inputElement.addEventListener('keypress', (event) => event.stopPropagation());
    }
  }

  /**
   * @param {boolean} visible
   */
  setVisible(visible) {
    if (this.panelElement) {
      this.panelElement.classList.toggle('hidden', !visible);
    }
  }

  toggleCollapsed() {
    if (!this.panelElement) {
      return;
    }
    this.collapsed = !this.collapsed;
    this.panelElement.classList.toggle('collapsed', this.collapsed);
  }

  focusInput() {
    if (this.panelElement && this.panelElement.classList.contains('hidden')) {
      return;
    }
    if (this.collapsed && this.panelElement) {
      this.collapsed = false;
      this.panelElement.classList.remove('collapsed');
    }
    if (this.inputElement) {
      this.inputElement.focus();
    }
  }

  submitInput() {
    if (!this.inputElement) {
      return;
    }
    const text = this.inputElement.value.trim().slice(0, MAX_CHAT_LENGTH);
    this.inputElement.value = '';
    if (!text) {
      return;
    }
    if (this.onSend) {
      this.onSend(text);
    }
  }

  clear() {
    this.head = 0;
    this.count = 0;
    this.buffer.fill(null);
    if (this.listElement) {
      this.listElement.textContent = '';
    }
  }

  /**
   * @return {!Array<{ senderId: string, text: string }>}
   */
  getEntries() {
    const result = [];
    for (let i = 0; i < this.count; i++) {
      const entry = this.buffer[(this.head + i) % MAX_CHAT_ENTRIES];
      if (entry) {
        result.push(entry);
      }
    }
    return result;
  }

  /**
   * @param {string} senderId
   * @param {string} text
   * @param {boolean=} isSelf
   */
  addMessage(senderId, text, isSelf = false) {
    const trimmed = String(text || '').trim().slice(0, MAX_CHAT_LENGTH);
    if (!trimmed) {
      return;
    }
    const entry = { senderId: String(senderId || 'Player'), text: trimmed };
    if (this.count === MAX_CHAT_ENTRIES) {
      this.buffer[this.head] = entry;
      this.head = (this.head + 1) % MAX_CHAT_ENTRIES;
      if (this.listElement && this.listElement.firstElementChild) {
        this.listElement.removeChild(this.listElement.firstElementChild);
      }
    } else {
      const tailIndex = (this.head + this.count) % MAX_CHAT_ENTRIES;
      this.buffer[tailIndex] = entry;
      this.count++;
    }

    if (this.listElement && typeof document !== 'undefined') {
      const row = document.createElement('div');
      row.className = 'chat-entry';
      const senderSpan = document.createElement('span');
      senderSpan.className = isSelf ? 'chat-sender self' : 'chat-sender';
      senderSpan.textContent = `${entry.senderId}: `;
      const textSpan = document.createElement('span');
      textSpan.className = 'chat-text';
      textSpan.textContent = entry.text;
      row.appendChild(senderSpan);
      row.appendChild(textSpan);
      this.listElement.appendChild(row);
      this.listElement.scrollTop = this.listElement.scrollHeight;
    }
  }
}

/** @const {!ChatPanel} */
export const chatPanel = new ChatPanel();
