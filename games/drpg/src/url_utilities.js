/**
 * DRPG — UrlUtilities (safe URL query parameter helpers for browser and Worker contexts)
 */
export class UrlUtilities {
  /**
   * Returns the value of URL query parameter `name`, or `null` when unavailable.
   * @param {string} name
   * @return {?string}
   */
  static getQueryParameter(name) {
    const locationSearch = (typeof globalThis !== 'undefined' && globalThis.location) ? globalThis.location.search : '';
    return new URLSearchParams(locationSearch).get(name);
  }

  /**
   * Updates URL query parameter `name` to `value` in place without reloading.
   * @param {string} name
   * @param {string} value
   */
  static setQueryParameter(name, value) {
    if (typeof window !== 'undefined' && window.history && window.location) {
      const url = new URL(window.location.href);
      url.searchParams.set(name, value);
      window.history.replaceState({}, '', url.toString());
    }
  }
}
