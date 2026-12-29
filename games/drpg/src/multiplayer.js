
import { UrlUtilities } from './url_utilities.js';
import { formatMultiplayerHudLabel } from './data/render_constants.js';

/**
 * Manages the DRPG WebSocket multiplayer connection and modal UI.
 * Connects to `/ws/multiplayer?session=<code>&role=<host|guest>`.
 */
export class MultiplayerClient {
  /**
   * @param {{ onMessage: (function(!Object): void|undefined), onOpen: (function(string): void|undefined) }=} options Optional callbacks for game integration.
   */
  constructor(options = {}) {
    this.enteredThroughJoinLink = UrlUtilities.getQueryParameter('join') !== null;
    this.onMessage = options['onMessage'] || null;
    this.onOpen = options['onOpen'] || null;
    this.onTraffic = options['onTraffic'] || null;
    this.localPlayerId = '';
    this.joinRetryTimer = null;
    this.socket = null;
    /** @type {?string} 'host', 'guest', or null in single-player mode. */
    this.role = null;
    this.sessionCode = '';
    this.connectionId = null;
    this.connectedGuests = new Map();
    this.guestCount = 0;
    this.heartbeatTimer = null;
    /** @type {string} */
    this.pendingHostCode = '';
    /** @type {boolean} */
    this.showHostStats = false;
    /** @type {!Array<!Object>} */
    this.lastHostPlayers = [];
    /** @type {*} */
    this.elements = {};
    /** @type {?{ isEnabled: function(): boolean, connect: function(string, string): void, send: function(!Object): boolean, disconnect: function(): void }} */
    this.workerHostTransport = null;
    /** @type {boolean} */
    this.workerHostTransportActive = false;
  }

  /**
   * Registers an optional Worker transport so host WebSocket traffic runs off the rendering thread.
   * @param {?{ isEnabled: function(): boolean, connect: function(string, string): void, send: function(!Object): boolean, disconnect: function(): void }} transport
   */
  setWorkerHostTransport(transport) {
    this.workerHostTransport = transport;
  }

  clearStartingLinkState() {
    this.enteredThroughJoinLink = false;
  }

  /**
   * Registers lifecycle callbacks for the game engine.
   * @param {{ onOpen: (function(string): void|undefined), onMessage: (function(!Object): void|undefined), onTraffic: (function(string, number, !Object): void|undefined) }} handlers
   */
  setHandlers(handlers) {
    if (handlers.onOpen !== undefined) {
      this.onOpen = handlers.onOpen;
    }
    if (handlers.onMessage !== undefined) {
      this.onMessage = handlers.onMessage;
    }
    if (handlers.onTraffic !== undefined) {
      this.onTraffic = handlers.onTraffic;
    }
  }

  /**
   * Sets the local player ID used when rendering host player rows.
   * @param {string} playerId
   */
  setLocalPlayerId(playerId) {
    if (playerId) {
      this.localPlayerId = playerId;
    }
  }

  /**
   * Binds DOM elements and checks URL parameters for `?join=<code>`.
   */
  initialize() {
    this.cacheElements();
    if (!this.elements['overlay']) {
      return;
    }
    this.bindEvents();
    this.pendingHostCode = this.generateSessionCode();
    if (this.elements['hostCodeDisplay']) {
      this.elements['hostCodeDisplay'].textContent = this.pendingHostCode;
    }

    const params = new URLSearchParams(window.location.search);
    const joinCode = (params.get('join') || '').trim();
    if (joinCode) {
      this.openModal('join');
      this.elements['joinCodeInput'].value = joinCode;
      this.joinGame(joinCode);
    }
  }

  clearPlayerList() {
    const container = document.getElementById('mpPlayerListContainer');
    if (!container) {
      return;
    }
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
  }

  /**
   * Renders the player selection list in the Join tab.
   * @param {!Array<{ id: string, floor: number, level: number, hp: number, maxHp: number, isHost: (boolean|undefined) }>} players
   * @param {string} currentId
   * @param {function(string): void} onSelectPlayer
   * @param {(function(): void|null)=} onRandomizeId
   */
  renderPlayerList(players, currentId, onSelectPlayer, onRandomizeId = null) {
    const parent = this.elements['joinActivePanel'] || this.elements['tabJoin'];
    if (!parent) {
      return;
    }
    let container = document.getElementById('mpPlayerListContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'mpPlayerListContainer';
      container.style.marginTop = '12px';
      container.style.display = 'flex';
      container.style.flexDirection = 'column';
      container.style.gap = '6px';
      parent.appendChild(container);
    }
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    const headingRow = document.createElement('div');
    headingRow.style.display = 'flex';
    headingRow.style.alignItems = 'center';
    headingRow.style.justifyContent = 'space-between';
    headingRow.style.gap = '6px';

    const heading = document.createElement('div');
    heading.textContent = `Current ID: ${currentId}`;
    heading.style.fontSize = '12px';
    heading.style.color = '#94a3b8';
    headingRow.appendChild(heading);

    if (onRandomizeId) {
      const randomBtn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
      randomBtn.id = 'mpRandomPlayerIdBtn';
      randomBtn.type = 'button';
      randomBtn.className = 'hud-btn';
      randomBtn.style.whiteSpace = 'nowrap';
      randomBtn.textContent = '🎲 New ID';
      randomBtn.title = 'Select a new random player ID';
      randomBtn.onclick = () => onRandomizeId();
      headingRow.appendChild(randomBtn);
    }
    container.appendChild(headingRow);

    const hasCurrentPlayer = players.some((p) => !p['isHost'] && p['id'] === currentId);
    if (!hasCurrentPlayer) {
      const newBtn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
      newBtn.id = 'mpJoinAsCurrentBtn';
      newBtn.type = 'button';
      newBtn.className = 'hud-btn primary';
      newBtn.textContent = `Join as ${currentId}`;
      newBtn.onclick = () => onSelectPlayer(currentId);
      container.appendChild(newBtn);
      requestAnimationFrame(() => {
        newBtn.classList.add('mp-flash-highlight');
      });
    }

    for (const p of players) {
      if (p['isHost']) {
        continue;
      }
      const isDefaultChoice = p['id'] === currentId && !p['connected'];
      const btn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
      btn.type = 'button';
      btn.className = isDefaultChoice ? 'hud-btn primary' : 'hud-btn';
      const label = `${p['id']} — Floor ${p['floor']}, Lv ${p['level']} (${Math.round(p['hp'])}/${p['maxHp']} HP)`;
      if (p['connected']) {
        btn.disabled = true;
        btn.textContent = `${label} (connected)`;
      } else {
        btn.textContent = label;
        btn.onclick = () => onSelectPlayer(p['id']);
      }
      container.appendChild(btn);
      if (isDefaultChoice) {
        requestAnimationFrame(() => {
          btn.classList.add('mp-flash-highlight');
        });
      }
    }
  }

  /**
   * Renders the host's players table in the Host Active panel.
   * @param {!Array<{ id: string, floor: number, msgs: number, bytes: number, msgsPerSec: number, kbPerSec: number, connected: boolean }>} players
   */
  renderHostPlayersTable(players) {
    this.lastHostPlayers = players;
    const parent = this.elements['hostActivePanel'];
    if (!parent) {
      return;
    }
    let wrap = document.getElementById('mpHostPlayersTableWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'mpHostPlayersTableWrap';
      wrap.className = 'mp-table-wrap';
      wrap.style.marginTop = '6px';
      parent.appendChild(wrap);
    }
    let table = document.getElementById('mpHostPlayersTable');
    if (!table) {
      table = document.createElement('table');
      table.id = 'mpHostPlayersTable';
      table.style.width = '100%';
      table.style.borderCollapse = 'collapse';
      table.style.fontSize = '12px';
      wrap.appendChild(table);
    }
    while (table.firstChild) {
      table.removeChild(table.firstChild);
    }

    const headers = this.showHostStats
      ? ['Player', 'Conn', 'Floor', 'Msgs', 'KB', 'Msgs/s', 'KB/s', 'Status']
      : ['Player', 'Floor', 'Status'];
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    for (const label of headers) {
      const th = document.createElement('th');
      th.textContent = label;
      th.style.textAlign = 'left';
      th.style.padding = '4px';
      th.style.borderBottom = '1px solid #334155';
      th.style.color = '#94a3b8';
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const p of players) {
      tbody.appendChild(this.makePlayerRow(p));
    }
    table.appendChild(tbody);
  }

  /**
   * @param {!Object} p
   * @return {!Element}
   */
  makePlayerRow(p) {
    const row = document.createElement('tr');
    const isLocal = p['isLocal'] !== undefined
      ? Boolean(p['isLocal'])
      : p['id'] === this.localPlayerId;
    let connectionStatus = "";
    let connectionColor = '#4ade80';
    if (isLocal) {
      row.style.background = 'rgba(56, 189, 248, 0.12)';
      connectionStatus = '(You)';
    } else if (p['connected']) {
      connectionStatus = 'Connected';
    } else {
      connectionStatus = '(Offline)';
      connectionColor = '#94a3b8';
    }
    const connText = (p['connectionId'] !== null && p['connectionId'] !== undefined)
      ? String(p['connectionId'])
      : '-';
    const msgsText = String(p['msgs'] ?? 0);
    const kbText = ((p['bytes'] ?? 0) / 1024).toFixed(1);
    const msgsPerSecText = (p['msgsPerSec'] ?? 0).toFixed(1);
    const kbPerSecText = (p['kbPerSec'] ?? 0).toFixed(1);
    const playerLabel = isLocal ? `${p['id']} [You]` : p['id'];
    const cells = this.showHostStats
      ? [playerLabel, connText, String(p['floor']), msgsText, kbText, msgsPerSecText, kbPerSecText, connectionStatus]
      : [playerLabel, String(p['floor']), connectionStatus];
    const statusIndex = cells.length - 1;
    for (let i = 0; i < cells.length; i++) {
      const cell = document.createElement('td');
      cell.textContent = cells[i];
      cell.style.padding = '4px';
      cell.style.borderBottom = '1px solid #1e293b';
      if (i === statusIndex) {
        cell.style.color = connectionColor;
      }
      if (i === 0) {
        cell.classList.add('mp-player-cell');
        cell.setAttribute('title', playerLabel);
        cell.style.fontWeight = 'bold';
        if (isLocal) {
          cell.style.color = '#38bdf8';
        }
      }
      row.appendChild(cell);
    }
    return row;
  }

  hideModal() {
    if (this.elements['overlay']) {
      this.elements['overlay'].classList.add('hidden');
    }
  }

  cacheElements() {
    this.elements = {
      hostBtn: document.getElementById('hostBtn'),
      hudJoinBtn: document.getElementById('joinBtn'),
      overlay: document.getElementById('multiplayerOverlay'),
      closeBtn: document.getElementById('closeMultiplayerBtn'),
      modalTitle: document.getElementById('mpModalTitle'),
      tabOpen: document.getElementById('mpTabOpen'),
      tabJoin: document.getElementById('mpTabJoin'),
      hostActivePanel: document.getElementById('mpHostActivePanel'),
      hostCodeDisplay: document.getElementById('mpHostCodeDisplay'),
      startHostBtn: document.getElementById('mpStartHostBtn'),
      copyLinkBtn: document.getElementById('mpCopyLinkBtn'),
      copyCheckmark: document.getElementById('mpCopyCheckmark'),
      toggleStatsBtn: document.getElementById('mpToggleStatsBtn'),
      guestCount: document.getElementById('mpGuestCount'),
      pingLatency: document.getElementById('mpPingLatency'),
      joinSetupPanel: document.getElementById('mpJoinSetupPanel'),
      joinActivePanel: document.getElementById('mpGuestActivePanel'),
      joinCodeInput: document.getElementById('mpJoinCodeInput'),
      joinCodeDisplay: document.getElementById('mpGuestCodeDisplay'),
      joinBtn: document.getElementById('mpJoinBtn'),
      leaveBtn: document.getElementById('mpLeaveBtn'),
      guestTraffic: document.getElementById('mpGuestTraffic'),
      statusText: document.getElementById('mpStatusText')
    };
  }

  /**
   * Attaches UI event listeners.
   */
  bindEvents() {
    if (this.elements['hostBtn']) {
      this.elements['hostBtn'].addEventListener('click', () => {
        this.openModal('open');
      });
    }
    if (this.elements['hudJoinBtn']) {
      this.elements['hudJoinBtn'].addEventListener('click', () => {
        this.openModal('join');
      });
    }
    this.elements['closeBtn'].addEventListener('click', () => {
      this.closeModal();
    });
    this.elements['overlay'].addEventListener('click', (e) => {
      if (e.target === this.elements['overlay']) {
        this.closeModal();
      }
    });
    this.elements['startHostBtn'].addEventListener('click', () => {
      if (this.role === 'host') {
        this.disconnect();
      } else {
        this.openGame(this.pendingHostCode);
      }
    });
    this.elements['joinBtn'].addEventListener('click', () => {
      if (this.role === 'guest') {
        this.disconnect();
      } else {
        this.joinGame(this.elements['joinCodeInput'].value);
      }
    });
    this.elements['joinCodeInput'].addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && this.role !== 'guest') {
        this.joinGame(this.elements['joinCodeInput'].value);
      }
    });
    this.elements['joinCodeInput'].addEventListener('keyup', (e) => {
      e.stopPropagation();
    });
    this.elements['copyLinkBtn'].addEventListener('click', () => {
      this.copyInviteLink();
    });
    if (this.elements['stopHostBtn']) {
      this.elements['stopHostBtn'].addEventListener('click', () => {
        this.disconnect();
      });
    }
    if (this.elements['toggleStatsBtn']) {
      this.elements['toggleStatsBtn'].addEventListener('click', () => {
        this.showHostStats = !this.showHostStats;
        this.elements['toggleStatsBtn'].textContent = this.showHostStats ? 'Hide Stats' : 'Stats';
        this.renderHostPlayersTable(this.lastHostPlayers);
      });
    }
    if (this.elements['leaveBtn']) {
      this.elements['leaveBtn'].addEventListener('click', () => {
        this.disconnect();
      });
    }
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
   * @param {string} tab
   */
  openModal(tab) {
    this.switchTab(tab);
    this.elements['overlay'].classList.remove('hidden');
  }

  /**
   * Closes the multiplayer modal.
   */
  closeModal() {
    this.elements['overlay'].classList.add('hidden');
  }

  /**
   * Switches between Open Game and Join Game tabs.
   * @param {string} tab
   */
  switchTab(tab) {
    const isOpen = tab === 'open';
    if (this.elements['modalTitle']) {
      if (isOpen) {
        this.elements['modalTitle'].textContent = 'Open your current game for other players to join.';
        this.elements['modalTitle'].classList.toggle('mp-invisible', this.role === 'host');
      } else {
        this.elements['modalTitle'].textContent = 'Enter a session code to join an online game.';
        this.elements['modalTitle'].classList.toggle('mp-invisible', this.role === 'guest');
      }
    }
    this.elements['tabOpen'].classList.toggle('hidden', !isOpen);
    this.elements['tabJoin'].classList.toggle('hidden', isOpen);
    const flashBtn = isOpen
      ? (this.role !== 'host' ? this.elements['startHostBtn'] : null)
      : (this.role !== 'guest' ? this.elements['joinBtn'] : null);
    if (flashBtn) {
      flashBtn.classList.remove('mp-flash-highlight');
      requestAnimationFrame(() => {
        flashBtn.classList.add('mp-flash-highlight');
      });
    }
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
   * @param {string} role
   */
  connect(code, role) {
    this.disconnect(true);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/multiplayer?session=${encodeURIComponent(code)}&role=${role}`;

    this.role = role;
    this.sessionCode = code;
    this.guestCount = 0;
    this.setStatus(role === 'host' ? 'Opening multiplayer session...' : 'Joining online game...', false);

    if (role === 'host' && this.workerHostTransport && this.workerHostTransport.isEnabled()) {
      this.workerHostTransportActive = true;
      this.updateUiState();
      this.workerHostTransport.connect(wsUrl, code);
      return;
    }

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
      this.handleIncomingMessage(/** @type {!MessageEvent} */(event).data);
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
   * Updates the ping latency indicator text.
   * @param {number} rttMs
   */
  setPingLatency(rttMs) {
    if (this.elements['pingLatency']) {
      this.elements['pingLatency'].textContent = `Ping: ${rttMs} ms`;
    }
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
    if (this.onTraffic) {
      this.onTraffic('recv', rawData.length, msg);
    }
    if (msg['type'] === 'pong' && typeof msg['ts'] === 'number') {
      const rttMs = Math.max(0, Math.round(performance.now() - msg['ts']));
      this.setPingLatency(rttMs);
      return;
    }
    if (msg['type'] === 'error' && msg['message']) {
      this.setStatus(msg['message'], true);
      return;
    }
    if (msg['type'] === 'welcome' && typeof msg['connectionId'] === 'number') {
      this.connectionId = msg['connectionId'];
    }
    if (msg['type'] === 'guest_connected' && typeof msg['connectionId'] === 'number') {
      this.connectedGuests.set(msg['connectionId'], {
        connectionId: msg['connectionId'],
        email: msg['email'] || ''
      });
    }
    if (msg['type'] === 'guest_disconnected') {
      if (typeof msg['connectionId'] === 'number') {
        this.connectedGuests.delete(msg['connectionId']);
      }
      this.guestCount = Math.max(0, this.guestCount - 1);
      this.updateUiState();
    }
    if (msg['type'] === 'host_left') {
      this.disconnect(true);
      this.setStatus('Host ended the session.', true);
      if (this.onMessage) {
        this.onMessage(msg);
      }
      return;
    }
    if (msg['type'] === 'world_snapshot' || msg['type'] === 'player_list') {
      this.stopJoinRetry();
    }
    if (this.onMessage) {
      this.onMessage(msg);
    }
  }

  /**
   * Sends a JSON-serializable payload over the active WebSocket.
   * @param {!Object} payload
   * @return {boolean}
   */
  send(payload) {
    if (this.workerHostTransportActive && this.workerHostTransport) {
      return this.workerHostTransport.send(payload);
    }
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    const encoded = JSON.stringify(payload);
    this.socket.send(encoded);
    if (this.onTraffic) {
      this.onTraffic('sent', encoded.length, payload);
    }
    return true;
  }

  /**
   * Disconnects from the current multiplayer session.
   * @param {boolean=} silent If true, skips updating status text.
   */
  disconnect(silent = false) {
    if (this.workerHostTransportActive && this.workerHostTransport) {
      this.workerHostTransportActive = false;
      this.workerHostTransport.disconnect();
    }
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
    this.workerHostTransportActive = false;
    this.socket = null;
    /** @type {?string} 'host', 'guest', or null in single-player mode. */
    this.role = null;
    this.sessionCode = '';
    this.connectionId = null;
    this.connectedGuests.clear();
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
      this.send({ type: 'list_players' });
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
        if (this.elements['copyCheckmark']) {
          this.elements['copyCheckmark'].classList.remove('mp-invisible');
        }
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

    if (this.elements['modalTitle']) {
      const onOpenTab = this.elements['tabOpen'] && !this.elements['tabOpen'].classList.contains('hidden');
      if (onOpenTab) {
        this.elements['modalTitle'].textContent = 'Open your current game for other players to join.';
        this.elements['modalTitle'].classList.toggle('mp-invisible', isHost);
      } else if (this.elements['tabJoin'] && !this.elements['tabJoin'].classList.contains('hidden')) {
        this.elements['modalTitle'].textContent = 'Enter a session code to join an online game.';
        this.elements['modalTitle'].classList.toggle('mp-invisible', isGuest);
      }
    }
    this.elements['startHostBtn'].textContent = isHost ? 'Close Game' : 'Open Game';
    this.elements['startHostBtn'].classList.toggle('primary', !isHost);
    this.elements['startHostBtn'].classList.toggle('danger', isHost);
    const copyBtn = this.elements['copyLinkBtn'];
    const copyWasHidden = copyBtn.classList.contains('mp-invisible');
    copyBtn.classList.toggle('mp-invisible', !isHost);
    copyBtn.disabled = !isHost;
    if (isHost && copyWasHidden) {
      copyBtn.classList.remove('mp-copy-flash');
      requestAnimationFrame(() => {
        copyBtn.classList.add('mp-copy-flash');
      });
    } else if (!isHost) {
      copyBtn.classList.remove('mp-copy-flash');
      if (this.elements['copyCheckmark']) {
        this.elements['copyCheckmark'].classList.add('mp-invisible');
      }
    }
    this.elements['hostActivePanel'].classList.toggle('hidden', !isHost);
    if (this.elements['toggleStatsBtn']) {
      this.elements['toggleStatsBtn'].textContent = this.showHostStats ? 'Hide Stats' : 'Stats';
    }
    this.elements['joinCodeInput'].readOnly = isGuest;
    if (isGuest && this.sessionCode) {
      this.elements['joinCodeInput'].value = this.sessionCode;
    }
    this.elements['joinBtn'].textContent = isGuest ? 'Leave Game' : 'Join Game';
    this.elements['joinBtn'].classList.toggle('primary', !isGuest);
    this.elements['joinBtn'].classList.toggle('danger', isGuest);
    this.elements['joinActivePanel'].classList.toggle('hidden', !isGuest);

    if (this.elements['hostCodeDisplay']) {
      this.elements['hostCodeDisplay'].textContent = isHost ? this.sessionCode : this.pendingHostCode;
    }
    if (isHost) {
      this.elements['guestCount'].textContent = `Guests connected: ${this.guestCount}`;
    }
    if (isGuest && this.elements['joinCodeDisplay']) {
      this.elements['joinCodeDisplay'].textContent = this.sessionCode;
    }
    this.updateHudButtonLabel(
      this.elements['hostBtn'],
      '🌐',
      formatMultiplayerHudLabel(isHost, 'Host', 'Host', this.sessionCode)
    );
    if (this.elements['pingLatency'] && !isHost) {
      this.elements['pingLatency'].textContent = 'Ping: --';
    }
    if (this.elements['guestTraffic'] && !isGuest) {
      this.renderGuestTraffic({
        sentMessages: 0,
        sentBytes: 0,
        sentMsgsPerSec: 0,
        sentKbPerSec: 0,
        receivedMessages: 0,
        receivedBytes: 0,
        receivedMsgsPerSec: 0,
        receivedKbPerSec: 0
      });
    }
    this.updateHudButtonLabel(
      this.elements['hudJoinBtn'],
      '🔗',
      formatMultiplayerHudLabel(isGuest, 'Joined', 'Join', this.sessionCode)
    );
  }

  /**
   * Updates a top-bar button's `.btn-label` span when present so icon-only mobile mode stays intact.
   * @param {?Element} button
   * @param {string} icon
   * @param {string} labelText
   */
  updateHudButtonLabel(button, icon, labelText) {
    if (!button) {
      return;
    }
    const labelEl = button.querySelector('.btn-label');
    if (labelEl) {
      labelEl.textContent = labelText;
    } else {
      button.textContent = `${icon}${labelText}`;
    }
  }

  /**
   * Updates the guest traffic two-row table with sent and received message, KB, and rate counters.
   * @param {{ sentMessages: number, sentBytes: number, sentMsgsPerSec: number, sentKbPerSec: number, receivedMessages: number, receivedBytes: number, receivedMsgsPerSec: number, receivedKbPerSec: number }} stats
   */
  renderGuestTraffic(stats) {
    const parent = this.elements['guestTraffic'];
    if (!parent) {
      return;
    }
    let table = document.getElementById('mpGuestTrafficTable');
    if (!table) {
      table = document.createElement('table');
      table.id = 'mpGuestTrafficTable';
      table.style.width = '100%';
      table.style.marginTop = '10px';
      table.style.borderCollapse = 'collapse';
      table.style.fontSize = '12px';
      parent.appendChild(table);
    }
    while (table.firstChild) {
      table.removeChild(table.firstChild);
    }

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    for (const label of ['Dir', 'Msgs', 'KB', 'Msgs/s', 'KB/s']) {
      const th = document.createElement('th');
      th.textContent = label;
      th.style.textAlign = 'left';
      th.style.padding = '4px';
      th.style.borderBottom = '1px solid #334155';
      th.style.color = '#94a3b8';
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const rows = [
      [
        '↑ Sent',
        String(stats.sentMessages),
        (stats.sentBytes / 1024).toFixed(1),
        stats.sentMsgsPerSec.toFixed(1),
        stats.sentKbPerSec.toFixed(1)
      ],
      [
        '↓ Recv',
        String(stats.receivedMessages),
        (stats.receivedBytes / 1024).toFixed(1),
        stats.receivedMsgsPerSec.toFixed(1),
        stats.receivedKbPerSec.toFixed(1)
      ]
    ];
    const tbody = document.createElement('tbody');
    for (const cells of rows) {
      const tr = document.createElement('tr');
      for (let i = 0; i < cells.length; i++) {
        const td = document.createElement('td');
        td.textContent = cells[i];
        td.style.padding = '4px';
        td.style.borderBottom = '1px solid #1e293b';
        if (i === 0) {
          td.style.fontWeight = 'bold';
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
  }

  /**
   * Updates the modal status message.
   * @param {string} text
   * @param {boolean} isError
   */
  setStatus(text, isError) {
    if (!this.elements['statusText']) {
      return;
    }
    this.elements['statusText'].textContent = text;
    this.elements['statusText'].classList.toggle('error', Boolean(isError));
  }
}


export const multiplayerClient = new MultiplayerClient();
