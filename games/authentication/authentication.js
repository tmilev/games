/**
 * Shared authentication data structures and API helpers (no UI).
 */

export class User {
  /**
   * @param {string|null=} email
   */
  constructor(email = null) {
    /** @type {string|null} */
    this.email = email;
    /** @type {boolean} */
    this.isAdmin = false;
    /** @type {boolean} */
    this.googleAuthEnabled = false;
    /** @type {boolean} */
    this.emailActivationEnabled = true;
  }

  /**
   * @return {boolean}
   */
  isSignedIn() {
    return Boolean(this.email);
  }

  /**
   * Fetches the current session from `/api/session`.
   * @return {Promise<string|null>}
   */
  async fetchSession() {
    if (typeof window !== 'undefined' && window.location && window.location.protocol !== 'https:') {
      this.email = null;
      this.isAdmin = false;
      return null;
    }
    try {
      const response = await fetch('/api/session');
      const data = await response.json();
      this.googleAuthEnabled = Boolean(data && data.googleAuthEnabled);
      this.emailActivationEnabled = !data || data.emailActivationEnabled !== false;
      if (!response.ok) {
        this.email = null;
        this.isAdmin = false;
        return null;
      }
      this.email = (data && data.email) ? data.email : null;
      this.isAdmin = Boolean(data && data.isAdmin);
      return this.email;
    } catch (e) {
      this.email = null;
      this.isAdmin = false;
      return null;
    }
  }

  /**
   * Sends a JSON POST request to an auth endpoint.
   * @param {string} url
   * @param {Object=} payload
   * @return {Promise<{ok: boolean, status: number, data: Object}>}
   */
  async postJson(url, payload = {}) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let data = {};
    try {
      data = await response.json();
    } catch (e) {
      data = {};
    }
    return { ok: response.ok, status: response.status, data };
  }
}

/**
 * Convenience helper to fetch the currently signed-in user's email.
 * @return {Promise<string|null>}
 */
export async function fetchAuthenticatedEmail() {
  const user = new User();
  return user.fetchSession();
}
