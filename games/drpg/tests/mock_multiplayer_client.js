/**
 * DRPG — MockMultiplayerClient (for unit tests only, no WebSocket/DOM)
 */
export class MockMultiplayerClient {
  /**
   * @param {string} [role='host']
   * @param {string} [localPlayerId='host']
   */
  constructor(role = 'host', localPlayerId = role) {
    this.role = role;
    this.localPlayerId = localPlayerId;
    this.enteredThroughJoinLink = false;
    this.sessionCode = 'TEST';
    this.guestCount = role === 'host' ? 1 : 0;
    this.onOpen = null;
    this.onMessage = null;
    /** @type {Array<Object>} */
    this.sentMessages = [];
    /** @type {MockMultiplayerClient|null} */
    this.peer = null;
  }

  /**
   * @param {{ onOpen?: function(string): void, onMessage?: function(Object): void, playerId?: string }} handlers
   */
  setHandlers(handlers) {
    this.onOpen = handlers.onOpen || null;
    this.onMessage = handlers.onMessage || null;
    if (handlers.playerId) {
      this.localPlayerId = handlers.playerId;
    }
  }

  /**
   * @param {string} playerId
   */
  setLocalPlayerId(playerId) {
    if (playerId) {
      this.localPlayerId = playerId;
    }
  }

  initialize() { }

  /**
   * @param {Object} message
   */
  send(message) {
    this.sentMessages.push(message);
    if (this.peer && this.peer.onMessage) {
      this.peer.onMessage(JSON.parse(JSON.stringify(message)));
    }
  }

  /**
   * @returns {boolean}
   */
  isConnected() {
    return true;
  }
}

/**
 * Creates a linked { host, guest } pair of MockMultiplayerClient instances.
 * @returns {{ host: MockMultiplayerClient, guest: MockMultiplayerClient }}
 */
export function createMockMultiplayerPair() {
  const host = new MockMultiplayerClient('host', 'host');
  const guest = new MockMultiplayerClient('guest', 'guest');
  host.peer = guest;
  guest.peer = host;
  return { host, guest };
}
