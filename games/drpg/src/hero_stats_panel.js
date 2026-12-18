/**
 * DRPG — Hero Stats Panel
 * Displays detailed hero stats alongside the inventory panel when open.
 */

import { getEffectiveStats } from './combat.js';
import { Player } from './entities.js';

class HeroStatsPanel {
  constructor() {
    /** @type {!HTMLElement|null} */
    this.panel = null;
    /** @type {!HTMLElement|null} */
    this.levelValue = null;
    /** @type {!HTMLElement|null} */
    this.hpValue = null;
    /** @type {!HTMLElement|null} */
    this.mpValue = null;
    /** @type {!HTMLElement|null} */
    this.attackValue = null;
    /** @type {!HTMLElement|null} */
    this.defenseValue = null;
    /** @type {!HTMLElement|null} */
    this.critValue = null;
  }

  /**
   * @param {!HTMLElement} container
   * @param {string} labelText
   * @returns {!HTMLElement}
   */
  createRow(container, labelText) {
    const row = document.createElement('div');
    row.className = 'hero-stats-row';

    const label = document.createElement('span');
    label.className = 'hero-stats-label';
    label.textContent = labelText;

    const value = document.createElement('span');
    value.className = 'hero-stats-value';

    row.appendChild(label);
    row.appendChild(value);
    container.appendChild(row);
    return value;
  }

  ensurePanel() {
    if (this.panel) {
      return;
    }
    const root = document.getElementById('gameRoot') || document.body;
    const panel = document.createElement('div');
    panel.id = 'heroStatsPanel';
    panel.className = 'hero-stats-panel';
    panel.style.display = 'none';

    const title = document.createElement('div');
    title.className = 'hero-stats-title';
    title.textContent = 'Hero Stats';
    panel.appendChild(title);

    const rows = document.createElement('div');
    rows.className = 'hero-stats-rows';
    this.levelValue = this.createRow(rows, 'Level');
    this.hpValue = this.createRow(rows, 'HP');
    this.mpValue = this.createRow(rows, 'MP');
    this.attackValue = this.createRow(rows, 'Attack');
    this.defenseValue = this.createRow(rows, 'Defense');
    this.critValue = this.createRow(rows, 'Crit');
    panel.appendChild(rows);

    root.appendChild(panel);
    this.panel = panel;
  }

  /**
   * @param {?Player} player
   */
  update(player) {
    if (!player) {
      return;
    }
    this.ensurePanel();
    const stats = getEffectiveStats(player);
    const critPct = Math.round((stats.critChance || 0) * 100);

    this.levelValue.textContent = `${player.level}`;
    this.hpValue.textContent = `${Math.ceil(player.hp)} / ${stats.maxHp}`;
    this.mpValue.textContent = `${Math.floor(player.mp)} / ${stats.maxMp}`;
    this.attackValue.textContent = `${stats.attack}`;
    this.defenseValue.textContent = `${stats.defense}`;
    this.critValue.textContent = `${critPct}%`;
  }

  /**
   * @param {?Player} player
   */
  syncWithInventory(player) {
    this.ensurePanel();
    const body = document.getElementById('inventoryBody');
    const isOpen = body && !body.classList.contains('hidden');
    if (isOpen) {
      this.update(player);
      this.panel.style.display = 'block';
    } else {
      this.panel.style.display = 'none';
    }
  }
}

export const heroStatsPanel = new HeroStatsPanel();
