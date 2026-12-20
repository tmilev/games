/**
 * DRPG — Weapon
 * Represents an equippable weapon item.
 */

export class Weapon {
  /**
   * @param {{
   *   id: string,
   *   name: string,
   *   icon: string,
   *   rarity: (string|undefined),
   *   minFloor: (number|undefined),
   *   stats: ({ attack: (number|undefined), defense: (number|undefined), maxHp: (number|undefined), maxMp: (number|undefined), critChance: (number|undefined), hpRegen: (number|undefined), mpRegen: (number|undefined) }|undefined)
   * }} config
   */
  constructor(config) {
    /** @type {string} */
    this.id = config.id;
    /** @type {string} */
    this.name = config.name;
    /** @type {string} */
    this.slot = 'weapon';
    /** @type {string} */
    this.icon = config.icon;
    /** @type {string} */
    this.rarity = config.rarity || 'common';
    /** @type {number} */
    this.minFloor = config.minFloor || 1;
    const stats = /** @type {*} */ (config.stats || {});
    /** @type {{ attack: number, defense: number, maxHp: number, maxMp: number, critChance: number, hpRegen: (number|undefined), mpRegen: (number|undefined) }} */
    this.stats = {
      attack: stats['attack'] || 0,
      defense: stats['defense'] || 0,
      maxHp: stats['maxHp'] || 0,
      maxMp: stats['maxMp'] || 0,
      critChance: stats['critChance'] || 0
    };
    if (stats['hpRegen']) {
      this.stats.hpRegen = stats['hpRegen'];
    }
    if (stats['mpRegen']) {
      this.stats.mpRegen = stats['mpRegen'];
    }
  }
}
