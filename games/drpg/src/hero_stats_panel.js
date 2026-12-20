/**
 * DRPG — Hero Stats Panel
 * Displays detailed hero stats alongside the inventory panel when open.
 */

import { getEffectiveStats, BASE_DAMAGE } from './combat.js';
import { Player } from './entities.js';

class HeroStatsPanel {
  constructor() {
    /** @type {!Element|null} */
    this.panel = null;
    /** @type {!Element|null} */
    this.levelValue = null;
    /** @type {!Element|null} */
    this.hpValue = null;
    /** @type {!Element|null} */
    this.mpValue = null;
    /** @type {!Element|null} */
    this.attackValue = null;
    /** @type {!Element|null} */
    this.damageValue = null;
    /** @type {!Element|null} */
    this.defenseValue = null;
    /** @type {!Element|null} */
    this.critValue = null;
    /** @type {!Element|null} */
    this.hpRegenValue = null;
    /** @type {!Element|null} */
    this.mpRegenValue = null;
  }

  /**
   * @param {!Element} container
   * @param {string} labelText
   * @returns {!Element}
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
    this.hpRegenValue = this.createRow(rows, 'HP Regen');
    this.mpRegenValue = this.createRow(rows, 'MP Regen');
    const divider = document.createElement('div');
    divider.className = 'hero-stats-divider';
    rows.appendChild(divider);
    this.damageValue = this.createRow(rows, 'Dmg vs 0 def');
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
    this.damageValue.textContent = `${BASE_DAMAGE.cleave + stats.attack}`;
    this.defenseValue.textContent = `${stats.defense}`;
    this.critValue.textContent = `${critPct}%`;
    this.hpRegenValue.textContent = `${stats.hpRegen || 0}/s`;
    this.mpRegenValue.textContent = `${stats.mpRegen || 0}/s`;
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
