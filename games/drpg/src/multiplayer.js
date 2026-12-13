'use strict';

/**
 * Manages the DRPG WebSocket multiplayer connection and modal UI.
 * Connects to `/ws/multiplayer?session=<code>&role=<host|guest>`.
 */
export class MultiplayerClient {
  /**
   * @param {Object=} options Optional callbacks for game integration.
   * @param {function(Object): void=} options.onMessage Called on parsed JSON messages.
   */
  constructor(options = {}) {
    this.isJoiningOnline = new URLSearchParams(window.location.search).has('join');
    this.onMessage = options.onMessage || null;
    this.onOpen = options.onOpen || null;
    this.localPlayerId = '';
    this.joinRetryTimer = null;
    this.socket = null;
    this.role = null;
    this.sessionCode = '';
    this.guestCount = 0;
    this.heartbeatTimer = null;
    this.els = {};
  }

  /**
   * Registers lifecycle callbacks for the game engine.
   * @param {{ onOpen?: function(string): void, onMessage?: function(Object): void }} handlers
   */
  setHandlers(handlers) {
    this.onOpen = handlers.onOpen || null;
    this.onMessage = handlers.onMessage || null;
    if (handlers.playerId) {
      this.localPlayerId = handlers.playerId;
    }
  }

  /**
   * Binds DOM elements and checks URL parameters for `?join=<code>`.
   */
  initialize() {
    this.cacheElements();
    if (!this.els.overlay) {
      return;
    }
    this.bindEvents();
    this.els.hostCodeInput.value = this.generateSessionCode();

    const params = new URLSearchParams(window.location.search);
    const joinCode = (params.get('join') || '').trim();
    if (joinCode) {
      this.openModal('join');
      this.els.joinCodeInput.value = joinCode;
      this.joinGame(joinCode);
    }
  }

  /**
   * Caches modal and HUD DOM elements.
   */
  cacheElements() {
    this.els = {
      hostBtn: document.getElementById('hostBtn'),
      joinBtn: document.getElementById('joinBtn'),
      overlay: document.getElementById('multiplayerOverlay'),
      closeBtn: document.getElementById('closeMultiplayerBtn'),
      modalTitle: document.getElementById('mpModalTitle'),
      tabOpen: document.getElementById('mpTabOpen'),
      tabJoin: document.getElementById('mpTabJoin'),
      hostSetupPanel: document.getElementById('mpHostSetupPanel'),
      hostActivePanel: document.getElementById('mpHostActivePanel'),
      hostCodeInput: document.getElementById('mpHostCodeInput'),
      hostCodeDisplay: document.getElementById('mpHostCodeDisplay'),
      startHostBtn: document.getElementById('mpStartHostBtn'),
      copyLinkBtn: document.getElementById('mpCopyLinkBtn'),
      guestCount: document.getElementById('mpGuestCount'),
      pingLatency: document.getElementById('mpPingLatency'),
      joinSetupPanel: document.getElementById('mpJoinSetupPanel'),
      joinActivePanel: document.getElementById('mpGuestActivePanel'),
      joinCodeInput: document.getElementById('mpJoinCodeInput'),
      joinCodeDisplay: document.getElementById('mpGuestCodeDisplay'),
      joinBtn: document.getElementById('mpJoinBtn'),
      leaveBtn: document.getElementById('mpLeaveBtn'),
      statusText: document.getElementById('mpStatusText')
    };
  }

  /**
   * Attaches UI event listeners.
   */
  bindEvents() {
    if (this.els.hostBtn) {
      this.els.hostBtn.addEventListener('click', () => {
        this.openModal('open');
      });
    }
    if (this.els.joinBtn) {
      this.els.joinBtn.addEventListener('click', () => {
        this.openModal('join');
      });
    }
    this.els.closeBtn.addEventListener('click', () => {
      this.closeModal();
    });
    this.els.overlay.addEventListener('click', (e) => {
      if (e.target === this.els.overlay) {
        this.closeModal();
      }
    });
    this.els.startHostBtn.addEventListener('click', () => {
      if (this.role === 'host') {
        this.disconnect();
      } else {
        this.openGame(this.els.hostCodeInput.value);
      }
    });
    this.els.joinBtn.addEventListener('click', () => {
      this.joinGame(this.els.joinCodeInput.value);
    });
    this.els.copyLinkBtn.addEventListener('click', () => {
      this.copyInviteLink();
    });
    this.els.leaveBtn.addEventListener('click', () => {
      this.disconnect();
    });
  }

  /**
   * Generates a short uppercase session code.
   * @return {string}
   */
  generateSessionCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Opens the multiplayer modal on the given tab.
   * @param {'open'|'join'} tab
   */
  openModal(tab) {
    this.switchTab(tab);
    this.els.overlay.classList.remove('hidden');
  }

  /**
   * Closes the multiplayer modal.
   */
  closeModal() {
    this.els.overlay.classList.add('hidden');
  }

  /**
   * Switches between Open Game and Join Game tabs.
   * @param {'open'|'join'} tab
   */
  switchTab(tab) {
    const isOpen = tab === 'open';
    if (this.els.modalTitle) {
      this.els.modalTitle.textContent = isOpen ? 'Game Host' : 'Join Online Game';
    }
    this.els.tabOpen.classList.toggle('hidden', !isOpen);
    this.els.tabJoin.classList.toggle('hidden', isOpen);
  }

  /**
   * Opens a multiplayer session as host.
   * @param {string} rawCode
   */
  openGame(rawCode) {
    const code = this.sanitizeCode(rawCode);
    if (!code) {
      this.setStatus('Please enter a valid session code.', true);
      return;
    }
    this.connect(code, 'host');
  }

  /**
   * Joins an existing multiplayer session as guest.
   * @param {string} rawCode
   */
  joinGame(rawCode) {
    const code = this.sanitizeCode(rawCode);
    if (!code) {
      this.setStatus('Please enter a session code to join.', true);
      return;
    }
    this.connect(code, 'guest');
  }

  /**
   * Sanitizes a user-entered session code.
   * @param {string} rawCode
   * @return {string}
   */
  sanitizeCode(rawCode) {
    return String(rawCode || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  }

  /**
   * Connects to the server WebSocket endpoint.
   * @param {string} code
   * @param {'host'|'guest'} role
   */
  connect(code, role) {
    this.disconnect(true);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/multiplayer?session=${encodeURIComponent(code)}&role=${role}`;

    this.role = role;
    this.sessionCode = code;
    this.guestCount = 0;
    this.setStatus(role === 'host' ? 'Opening multiplayer session...' : 'Joining online game...', false);

    const socket = new WebSocket(wsUrl);
    this.socket = socket;

    socket.addEventListener('open', () => {
      if (this.socket !== socket) {
        return;
      }
      this.startHeartbeat();
      this.setStatus(
        role === 'host' ? `Session "${code}" is open.` : `Connected to session "${code}".`,
        false
      );
      this.updateUiState();
      if (role === 'guest') {
        this.startJoinRetry();
      }
      if (this.onOpen) {
        this.onOpen(role);
      }
    });

    socket.addEventListener('message', (event) => {
      if (this.socket !== socket) {
        return;
      }
      this.handleIncomingMessage(event.data);
    });

    socket.addEventListener('close', (event) => {
      if (this.socket !== socket) {
        return;
      }
      const reason = event.reason ? ` (${event.reason})` : '';
      this.resetConnectionState();
      this.setStatus(`Disconnected${reason}.`, Boolean(event.reason));
    });

    socket.addEventListener('error', () => {
      if (this.socket !== socket) {
        return;
      }
      this.setStatus('WebSocket connection error.', true);
    });
  }

  /**
   * Handles incoming WebSocket text frames.
   * @param {string} rawData
   */
  handleIncomingMessage(rawData) {
    let msg = null;
    try {
      msg = JSON.parse(rawData);
    } catch (e) {
      return;
    }
    if (!msg || typeof msg !== 'object') {
      return;
    }
    if (msg.type === 'pong' && typeof msg.ts === 'number') {
      const rttMs = Math.max(0, Math.round(performance.now() - msg.ts));
      if (this.els.pingLatency) {
        this.els.pingLatency.textContent = `Ping: ${rttMs} ms`;
      }
      return;
    }
    if (msg.type === 'error' && msg.message) {
      this.setStatus(msg.message, true);
      return;
    }
    if (msg.type === 'world_snapshot') {
      this.stopJoinRetry();
    }
    if (this.onMessage) {
      this.onMessage(msg);
    }
  }

  /**
   * Sends a JSON-serializable payload over the active WebSocket.
   * @param {Object} payload
   * @return {boolean}
   */
  send(payload) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.socket.send(JSON.stringify(payload));
    return true;
  }

  /**
   * Disconnects from the current multiplayer session.
   * @param {boolean=} silent If true, skips updating status text.
   */
  disconnect(silent = false) {
    if (this.socket) {
      const oldSocket = this.socket;
      this.socket = null;
      oldSocket.close(1000, 'Client disconnected');
    }
    this.resetConnectionState();
    if (!silent) {
      this.setStatus('Multiplayer closed.', false);
    }
  }

  /**
   * Resets internal state and updates UI to disconnected.
   */
  resetConnectionState() {
    this.stopHeartbeat();
    this.stopJoinRetry();
    this.socket = null;
    this.role = null;
    this.sessionCode = '';
    this.guestCount = 0;
    this.updateUiState();
  }

  startJoinRetry() {
    this.stopJoinRetry();
    const maxJoinRetries = 15;
    let attempts = 0;
    const sendJoin = () => {
      if (attempts >= maxJoinRetries) {
        this.stopJoinRetry();
        this.setStatus('Timed out waiting for host.', true);
        return;
      }
      attempts += 1;
      this.send({ type: 'join_request', playerId: this.localPlayerId });
    };
    sendJoin();
    this.joinRetryTimer = window.setInterval(sendJoin, 1000);
  }

  stopJoinRetry() {
    if (this.joinRetryTimer !== null) {
      window.clearInterval(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      this.send({ type: 'ping', ts: performance.now() });
    }, 3000);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  /**
   * Copies a shareable guest invite link to the clipboard.
   */
  copyInviteLink() {
    if (!this.sessionCode) {
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('join', this.sessionCode);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url.toString()).then(() => {
        this.setStatus('Invite link copied to clipboard.', false);
      }).catch(() => {
        this.setStatus('Could not copy link automatically.', true);
      });
    } else {
      this.setStatus(`Share code: ${this.sessionCode}`, false);
    }
  }

  /**
   * Updates modal panels and HUD button text.
   */
  updateUiState() {
    const isHost = this.role === 'host';
    const isGuest = this.role === 'guest';

    this.els.hostCodeInput.disabled = isHost;
    this.els.startHostBtn.textContent = isHost ? 'Close Game' : 'Open Game';
    this.els.startHostBtn.classList.toggle('primary', !isHost);
    this.els.hostActivePanel.classList.toggle('hidden', !isHost);
    this.els.joinSetupPanel.classList.toggle('hidden', isGuest);
    this.els.joinActivePanel.classList.toggle('hidden', !isGuest);

    if (isHost) {
      this.els.hostCodeDisplay.textContent = this.sessionCode;
      this.els.guestCount.textContent = `Guests connected: ${this.guestCount}`;
    }
    if (isGuest) {
      this.els.joinCodeDisplay.textContent = this.sessionCode;
    }
    if (this.els.hostBtn) {
      this.els.hostBtn.textContent = isHost ? `🌐 Host (${this.sessionCode})` : '🌐 Host';
    }
    if (this.els.pingLatency && !isHost) {
      this.els.pingLatency.textContent = 'Ping: --';
    }
    if (this.els.joinBtn) {
      this.els.joinBtn.textContent = isGuest ? `🔗 Joined (${this.sessionCode})` : '🔗 Join';
    }
  }

  /**
   * Updates the modal status message.
   * @param {string} text
   * @param {boolean} isError
   */
  setStatus(text, isError) {
    if (!this.els.statusText) {
      return;
    }
    this.els.statusText.textContent = text;
    this.els.statusText.classList.toggle('error', Boolean(isError));
  }
}


export const multiplayer = new MultiplayerClient();
