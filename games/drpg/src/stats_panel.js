/**
 * DRPG — Stats Panel
 * Manages the top-left gameplay progress indicators (Floor, Level, Gold, Kills).
 */

class StatsPanel {
  constructor() {
    /** @type {!HTMLElement|null} */
    this.floorBadge = null;
    /** @type {!HTMLElement|null} */
    this.levelBadge = null;
    /** @type {!HTMLElement|null} */
    this.goldBadge = null;
    /** @type {!HTMLElement|null} */
    this.killsBadge = null;
  }

  initialize() {
    this.floorBadge = document.getElementById('floorBadge');
    this.levelBadge = document.getElementById('levelBadge');
    this.goldBadge = document.getElementById('goldBadge');
    this.killsBadge = document.getElementById('killsBadge');
  }

  /**
   * @param {{ floor: number, level: number, gold: number, kills: number }} stats
   */
  update(stats) {
    if (!this.floorBadge) {
      this.initialize();
    }
    if (this.floorBadge) {
      this.floorBadge.textContent = stats.floor === 0 ? 'Town' : `Floor ${stats.floor}`;
    }
    if (this.levelBadge) {
      this.levelBadge.textContent = `Lv ${stats.level}`;
    }
    if (this.goldBadge) {
      this.goldBadge.textContent = `Gold: ${stats.gold}`;
    }
    if (this.killsBadge) {
      this.killsBadge.textContent = `Kills: ${stats.kills}`;
    }
  }
}

export const statsPanel = new StatsPanel();
