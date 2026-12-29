/**
 * DRPG — GameStorage
 * Safe wrapper around `window.localStorage` with `try/catch` protection and an
 * in-memory fallback for restricted iframe contexts (e.g. third-party iframes / Safari).
 */

export class GameStorage {
  constructor() {
    /** @type {!Object<string, string>} */
    this.memoryFallback = {};
  }

  /**
   * Reads a string value from `localStorage`, falling back to in-memory storage.
   * @param {string} key
   * @return {?string}
   */
  getItem(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const value = window.localStorage.getItem(key);
        if (value !== null) {
          return value;
        }
      }
    } catch (e) { }
    return Object.prototype.hasOwnProperty.call(this.memoryFallback, key)
      ? this.memoryFallback[key]
      : null;
  }

  /**
   * Writes a string value to `localStorage` and mirrors it in memory.
   * @param {string} key
   * @param {string} value
   */
  setItem(key, value) {
    const str = String(value);
    this.memoryFallback[key] = str;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, str);
      }
    } catch (e) { }
  }

  /**
   * Removes a key from `localStorage` and the in-memory fallback.
   * @param {string} key
   */
  removeItem(key) {
    delete this.memoryFallback[key];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (e) { }
  }
}

/** @const {!GameStorage} */
export const gameStorage = new GameStorage();
