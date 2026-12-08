class AuthUI {
  constructor() {
    /** @type {boolean} */
    this.isBound = false;
    /** @type {boolean} */
    this.isRegisterMode = false;
    this.isForgotMode = false;
    this.resetToken = new URLSearchParams(window.location.search).get('resetToken') || '';
    /** @type {boolean} */
    this.emailActivationEnabled = true;
    /** @type {boolean} */
    this.isAdmin = false;
    /** @type {string|null} */
    this.email = null;
    /** @type {HTMLElement|null} */
    this.barElement = null;
    /** @type {HTMLElement|null} */
    this.backdropElement = null;
    /** @type {HTMLElement|null} */
    this.titleElement = null;
    /** @type {HTMLInputElement|null} */
    this.usernameInput = null;
    /** @type {HTMLInputElement|null} */
    this.passwordInput = null;
    /** @type {HTMLElement|null} */
    this.errorElement = null;
    /** @type {HTMLButtonElement|null} */
    this.submitButton = null;
    /** @type {HTMLElement|null} */
    this.switchPrompt = null;
    /** @type {HTMLButtonElement|null} */
    this.switchButton = null;
    /** @type {HTMLButtonElement|null} */
    this.googleButton = null;
  }

  initialize() {
    if (this.isBound) {
      return;
    }
    this.isBound = true;
    this.buildDom();
    this.refreshSession();
    if (this.resetToken) {
      this.openModal(false);
    }
  }

  buildDom() {
    this.barElement = document.createElement('div');
    this.barElement.className = 'auth-bar';
    document.body.appendChild(this.barElement);

    this.backdropElement = document.createElement('div');
    this.backdropElement.className = 'auth-modal-backdrop hidden';

    const modal = document.createElement('div');
    modal.className = 'auth-modal';

    this.titleElement = document.createElement('h2');
    this.titleElement.className = 'auth-modal-title';
    modal.appendChild(this.titleElement);

    const form = document.createElement('form');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.handleSubmit();
    });

    const userField = document.createElement('div');
    userField.className = 'auth-field';
    const userLabel = document.createElement('label');
    userLabel.className = 'auth-label';
    userLabel.textContent = 'Email';
    this.usernameInput = document.createElement('input');
    this.usernameInput.className = 'auth-input';
    this.usernameInput.type = 'email';
    this.usernameInput.name = 'email';
    this.usernameInput.autocomplete = 'email';
    this.usernameInput.required = true;
    userField.appendChild(userLabel);
    userField.appendChild(this.usernameInput);
    form.appendChild(userField);

    const passField = document.createElement('div');
    passField.className = 'auth-field';
    const passLabel = document.createElement('label');
    passLabel.className = 'auth-label';
    passLabel.textContent = 'Password';
    this.passwordInput = document.createElement('input');
    this.passwordInput.className = 'auth-input';
    this.passwordInput.type = 'password';
    this.passwordInput.name = 'password';
    this.passwordInput.autocomplete = 'current-password';
    this.passwordInput.required = true;
    passField.appendChild(passLabel);
    passField.appendChild(this.passwordInput);
    form.appendChild(passField);

    this.errorElement = document.createElement('div');
    this.errorElement.className = 'auth-error';
    form.appendChild(this.errorElement);

    const actions = document.createElement('div');
    actions.className = 'auth-actions';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'auth-btn';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
      this.closeModal();
    });

    this.submitButton = document.createElement('button');
    this.submitButton.type = 'submit';
    this.submitButton.className = 'auth-btn auth-btn-primary';
    actions.appendChild(cancelBtn);
    actions.appendChild(this.submitButton);
    form.appendChild(actions);

    modal.appendChild(form);

    this.googleDivider = document.createElement('hr');
    this.googleDivider.style.border = 'none';
    this.googleDivider.style.borderTop = '1px solid rgba(255, 255, 255, 0.15)';
    this.googleDivider.style.margin = '12px 0';
    modal.appendChild(this.googleDivider);

    this.googleButton = document.createElement('button');
    this.googleButton.type = 'button';
    this.googleButton.className = 'auth-btn auth-btn-google';
    this.googleButton.appendChild(this.createGoogleLogoSvg());
    const googleLabel = document.createElement('span');
    googleLabel.textContent = 'Sign in with Google';
    this.googleButton.appendChild(googleLabel);
    this.googleButton.addEventListener('click', () => {
      window.location.href = '/api/auth/google';
    });
    modal.appendChild(this.googleButton);

    const switchRow = document.createElement('div');
    switchRow.className = 'auth-switch';
    switchRow.style.display = 'flex';
    switchRow.style.justifyContent = 'space-between';
    switchRow.style.alignItems = 'center';
    switchRow.style.width = '100%';
    this.switchPrompt = document.createElement('span');
    this.switchButton = document.createElement('button');
    this.switchButton.type = 'button';
    this.switchButton.className = 'auth-switch-link';
    this.switchButton.addEventListener('click', () => {
      this.isForgotMode = false;
      this.isRegisterMode = !this.isRegisterMode;
      this.updateModalMode();
    });
    switchRow.appendChild(this.switchPrompt);
    switchRow.appendChild(this.switchButton);
    modal.appendChild(switchRow);

    this.forgotRow = document.createElement('div');
    this.forgotRow.className = 'auth-switch';
    this.forgotRow.style.display = 'flex';
    this.forgotRow.style.justifyContent = 'space-between';
    this.forgotRow.style.alignItems = 'center';
    this.forgotRow.style.width = '100%';
    this.forgotRow.style.marginTop = '8px';

    const forgotPrompt = document.createElement('span');
    forgotPrompt.textContent = 'Forgot login?';
    forgotPrompt.style.fontSize = '11px';

    this.forgotButton = document.createElement('button');
    this.forgotButton.type = 'button';
    this.forgotButton.className = 'auth-switch-link';
    this.forgotButton.textContent = 'recover';
    this.forgotButton.style.background = 'transparent';
    this.forgotButton.style.border = '1px solid rgba(255, 255, 255, 0.25)';
    this.forgotButton.style.borderRadius = '6px';
    this.forgotButton.style.padding = '3px 8px';
    this.forgotButton.style.color = '#ffffff';
    this.forgotButton.style.fontSize = '10px';
    this.forgotButton.addEventListener('click', () => {
      this.isForgotMode = true;
      this.isRegisterMode = false;
      this.updateModalMode();
    });
    this.forgotRow.appendChild(forgotPrompt);
    this.forgotRow.appendChild(this.forgotButton);
    modal.appendChild(this.forgotRow);

    this.backdropElement.appendChild(modal);
    this.backdropElement.addEventListener('click', (event) => {
      if (event.target === this.backdropElement) {
        this.closeModal();
      }
    });
    document.body.appendChild(this.backdropElement);

    this.updateModalMode();
    this.renderBar();
  }

  createGoogleLogoSvg() {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('viewBox', '0 0 48 48');
    svg.setAttribute('aria-hidden', 'true');

    const paths = [
      { fill: '#EA4335', d: 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z' },
      { fill: '#4285F4', d: 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z' },
      { fill: '#FBBC05', d: 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z' },
      { fill: '#34A853', d: 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z' },
    ];
    for (let i = 0; i < paths.length; ++i) {
      const path = document.createElementNS(svgNs, 'path');
      path.setAttribute('fill', paths[i].fill);
      path.setAttribute('d', paths[i].d);
      svg.appendChild(path);
    }
    return svg;
  }

  updateModalMode() {
    this.usernameInput.parentElement.style.display = '';
    this.passwordInput.parentElement.style.display = '';
    this.usernameInput.required = true;
    this.passwordInput.required = true;
    this.forgotRow.style.display = 'none';
    this.switchButton.style.display = '';
    this.googleDivider.style.display = '';
    this.googleButton.style.display = '';

    if (this.resetToken) {
      this.titleElement.textContent = 'Reset Password';
      this.submitButton.textContent = 'Update Password';
      this.submitButton.className = 'auth-btn auth-btn-primary';
      this.usernameInput.parentElement.style.display = 'none';
      this.usernameInput.required = false;
      this.passwordInput.autocomplete = 'new-password';
      this.switchPrompt.textContent = '';
      this.switchButton.style.display = 'none';
      this.googleDivider.style.display = 'none';
      this.googleButton.style.display = 'none';
    } else if (this.isForgotMode) {
      this.titleElement.textContent = 'Forgot My Login';
      this.submitButton.textContent = 'Send Reset Link';
      this.submitButton.className = 'auth-btn auth-btn-primary';
      this.passwordInput.parentElement.style.display = 'none';
      this.passwordInput.required = false;
      this.switchPrompt.textContent = 'Remembered it? ';
      this.switchButton.textContent = 'Sign In';
    } else if (this.isRegisterMode) {
      this.titleElement.textContent = 'Sign Up';
      this.submitButton.textContent = 'Create Account';
      this.submitButton.className = 'auth-btn auth-btn-success';
      this.switchPrompt.textContent = 'Already have an account? ';
      this.switchButton.textContent = 'Sign In';
      this.passwordInput.autocomplete = 'new-password';
    } else {
      this.titleElement.textContent = 'Sign In';
      this.submitButton.textContent = 'Sign In';
      this.submitButton.className = 'auth-btn auth-btn-primary';
      this.switchPrompt.textContent = 'Need an account? ';
      this.switchButton.textContent = 'Sign Up';
      this.passwordInput.autocomplete = 'current-password';
      this.forgotRow.style.display = 'flex';
    }
    if (this.isRegisterMode && !this.emailActivationEnabled) {
      this.errorElement.textContent = 'Email activation will be skipped.';
    } else {
      this.errorElement.textContent = '';
    }
    if (window.location.protocol !== 'https:') {
      this.usernameInput.disabled = true;
      this.passwordInput.disabled = true;
      this.submitButton.disabled = true;
      this.switchButton.disabled = true;
      this.googleButton.disabled = true;
      this.errorElement.textContent =
        'Account login is not supported over HTTP. Please use HTTPS (look for the security icon next to the web address [🔒 or similar]).';
      return;
    }
    this.flashInputs();
    this.usernameInput.focus();
  }

  flashInputs() {
    this.usernameInput.classList.remove('auth-input-flash');
    this.passwordInput.classList.remove('auth-input-flash');
    void this.usernameInput.offsetWidth;
    this.usernameInput.classList.add('auth-input-flash');
    this.passwordInput.classList.add('auth-input-flash');
  }

  openModal(registerMode) {
    this.isRegisterMode = registerMode;
    this.updateModalMode();
    this.usernameInput.value = '';
    this.passwordInput.value = '';
    this.backdropElement.classList.remove('hidden');
    this.usernameInput.focus();
  }

  closeModal() {
    this.backdropElement.classList.add('hidden');
    this.errorElement.textContent = '';
  }

  renderBar() {
    this.barElement.textContent = '';
    if (this.email !== null) {
      const userLabel = document.createElement('span');
      userLabel.className = 'auth-user';
      userLabel.textContent = this.email;
      this.barElement.appendChild(userLabel);

      if (this.isAdmin) {
        const adminLink = document.createElement('a');
        adminLink.href = '/admin/';
        adminLink.className = 'auth-btn';
        adminLink.textContent = 'Admin';
        adminLink.style.textDecoration = 'none';
        this.barElement.appendChild(adminLink);
      }

      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'auth-btn';
      logoutBtn.textContent = 'Log Out';
      logoutBtn.addEventListener('click', () => {
        this.handleLogout();
      });

      this.barElement.appendChild(logoutBtn);
      return;
    }

    const signInBtn = document.createElement('button');
    signInBtn.type = 'button';
    signInBtn.className = 'auth-btn';
    signInBtn.textContent = 'Sign In / Sign Up';
    signInBtn.addEventListener('click', () => {
      this.openModal(false);
    });
    this.barElement.appendChild(signInBtn);
  }

  async refreshSession() {
    if (window.location.protocol !== 'https:') {
      this.email = null;
      this.renderBar();
      return;
    }
    try {
      const res = await fetch('/api/session');
      const data = await res.json();
      if (this.googleButton) {
        const showGoogle = (data.googleAuthEnabled && !this.resetToken && !this.isForgotMode) ? '' : 'none';
        this.googleButton.style.display = showGoogle;
        if (this.googleDivider) {
          this.googleDivider.style.display = showGoogle;
        }
      }
      this.emailActivationEnabled = data.emailActivationEnabled !== false;
      if (res.ok) {
        this.email = data.email || null;
        this.isAdmin = Boolean(data.isAdmin);
      } else {
        this.email = null;
        this.isAdmin = false;
      }
    } catch (err) {
      this.email = null;
    }
    this.renderBar();
  }

  async handleSubmit() {
    const email = this.usernameInput.value.trim();
    const password = this.passwordInput.value;
    this.errorElement.textContent = '';

    if (this.resetToken) {
      const resetRes = await this.postJson('/api/reset-password', {
        token: this.resetToken,
        password
      });
      if (!resetRes.ok) {
        this.errorElement.textContent = resetRes.error || 'Password reset failed.';
        return;
      }
      this.resetToken = '';
      window.history.replaceState({}, '', window.location.pathname);
      this.updateModalMode();
      this.errorElement.textContent = 'Password updated! You can now sign in.';
      return;
    }

    if (this.isForgotMode) {
      const forgotRes = await this.postJson('/api/forgot-password', { email });
      if (!forgotRes.ok) {
        this.errorElement.textContent = forgotRes.error || 'Request failed.';
        return;
      }
      this.errorElement.textContent = forgotRes.message || 'Check your email for a reset link.';
      return;
    }

    if (this.isRegisterMode) {
      const regRes = await this.postJson('/api/register', { email, password });
      if (!regRes.ok) {
        this.errorElement.textContent = regRes.error || 'Registration failed.';
        return;
      }
      if (regRes.activationRequired) {
        this.errorElement.textContent = 'Check your email to activate your account.';
        return;
      }
    }

    const loginRes = await this.postJson('/api/login', { email, password });
    if (!loginRes.ok) {
      this.errorElement.textContent = loginRes.error || 'Login failed.';
      return;
    }

    this.email = loginRes.email;
    this.closeModal();
    await this.refreshSession();
  }

  async handleLogout() {
    await this.postJson('/api/logout', {});
    this.email = null;
    this.renderBar();
  }

  async postJson(url, payload) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (err) {
      return { ok: false, error: 'Network error.' };
    }
  }
}

const authUI = new AuthUI();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    authUI.initialize();
  });
} else {
  authUI.initialize();
}
