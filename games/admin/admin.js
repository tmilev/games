class AdminPage {
  constructor() {
    /** @type {HTMLElement|null} */
    this.statusEl = null;
    /** @type {HTMLElement|null} */
    this.contentEl = null;
    /** @type {HTMLButtonElement|null} */
    this.backupBtn = null;
  }

  async initialize() {
    this.statusEl = document.getElementById('status');
    this.contentEl = document.getElementById('content');
    this.backupBtn = document.getElementById('backup-btn');

    if (window.location.protocol !== 'https:') {
      this.showError('Admin page requires HTTPS.');
      this.backupBtn.disabled = true;
      return;
    }

    this.backupBtn.addEventListener('click', () => {
      this.triggerBackup();
    });

    await this.loadUsers();
  }

  showError(message) {
    this.statusEl.className = 'status error';
    this.statusEl.textContent = message;
  }

  async loadUsers() {
    try {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      if (!res.ok || !data.ok) {
        this.showError(data.error || 'Access denied.');
        return;
      }
      this.statusEl.className = 'status';
      this.statusEl.textContent = `Loaded ${data.users.length} of ${data.totalCount} user(s).`;
      this.renderAuthToken(data.authToken || '');
      this.renderUsersTable(data.users);
    } catch (err) {
      this.showError('Failed to load users.');
    }
  }

  renderAuthToken(token) {
    const box = document.getElementById('token-box');
    const tokenEl = document.getElementById('auth-token');
    const copyBtn = document.getElementById('copy-token-btn');
    if (!box || !tokenEl || !copyBtn || !token) {
      return;
    }
    const masked = token.length > 8
      ? token.slice(0, 4) + '*'.repeat(token.length - 8) + token.slice(-4)
      : '*'.repeat(token.length);
    tokenEl.textContent = masked;
    box.style.display = 'flex';
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(token);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    };
  }

  formatBytes(bytes) {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  renderUsersTable(users) {
    this.contentEl.textContent = '';
    const table = document.createElement('table');
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const columns = ['Email', 'Data Used', 'Reset Attempts'];
    for (let i = 0; i < columns.length; ++i) {
      const th = document.createElement('th');
      th.textContent = columns[i];
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let i = 0; i < users.length; ++i) {
      const u = users[i];
      const tr = document.createElement('tr');

      const tdEmail = document.createElement('td');
      tdEmail.textContent = u.email || '';
      tr.appendChild(tdEmail);

      const tdBytes = document.createElement('td');
      tdBytes.textContent = this.formatBytes(u.bytesUsed || 0);
      tr.appendChild(tdBytes);

      const tdResetAttempts = document.createElement('td');
      tdResetAttempts.textContent = String(u.resetAttempts || 0);
      tr.appendChild(tdResetAttempts);

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    this.contentEl.appendChild(table);
  }

  async triggerBackup() {
    this.statusEl.className = 'status';
    this.statusEl.textContent = 'Running backup...';
    try {
      const res = await fetch('/api/admin/backup', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.ok) {
        this.statusEl.textContent = 'Backup completed.';
      } else {
        this.showError(data.error || 'Backup failed.');
      }
    } catch (err) {
      this.showError('Backup request failed.');
    }
  }
}

const adminPage = new AdminPage();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    adminPage.initialize();
  });
} else {
  adminPage.initialize();
}
