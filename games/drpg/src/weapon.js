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
   *   iconFilter: (string|undefined),
   *   rarity: (string|undefined),
   *   grade: (string|undefined),
   *   floorRange: (!Array<?number>|undefined),
   *   cleaveTargets: (number|undefined),
   *   stats: ({ damageBonus: (number|undefined), damageBonusMin: (number|undefined), damageBonusMax: (number|undefined), defense: (number|undefined), maxHp: (number|undefined), maxMp: (number|undefined), critChance: (number|undefined), hpRegen: (number|undefined), mpRegen: (number|undefined) }|undefined)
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
    if (config.iconFilter) {
      /** @type {string|undefined} */
      this.iconFilter = config.iconFilter;
    }
    /** @type {string} */
    this.rarity = config.rarity || 'common';
    /** @type {string} */
    this.grade = config.grade || 'ordinary';
    /** @type {!Array<?number>} */
    this.floorRange = config.floorRange ? config.floorRange.slice() : [1, null];
    /** @type {number} */
    this.cleaveTargets = config.cleaveTargets || 1;
    const stats = /** @type {*} */ (config.stats || {});
    /** @type {{ damageBonus: number, damageBonusMin: (number|undefined), damageBonusMax: (number|undefined), defense: number, maxHp: number, maxMp: number, critChance: number, hpRegen: (number|undefined), mpRegen: (number|undefined) }} */
    this.stats = {
      damageBonus: stats['damageBonus'] || stats['attack'] || 0,
      damageBonusMin: stats['damageBonusMin'],
      damageBonusMax: stats['damageBonusMax'],
      defense: stats['defense'] || 0,
      maxHp: stats['maxHp'] || 0,
      maxMp: stats['maxMp'] || 0,
      critChance: stats['critChance'] || 0
    };
    if (stats['damageBonusMin'] === undefined) {
      delete this.stats.damageBonusMin;
    }
    if (stats['damageBonusMax'] === undefined) {
      delete this.stats.damageBonusMax;
    }
    if (stats['hpRegen']) {
      this.stats.hpRegen = stats['hpRegen'];
    }
    if (stats['mpRegen']) {
      this.stats.mpRegen = stats['mpRegen'];
    }
  }
}
