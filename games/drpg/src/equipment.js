/**
 * DRPG — Equipment Classes
 * Base EquipmentItem and Armor, Shield, Amulet, Helmet, Pants classes.
 */

export class EquipmentItem {
  /**
   * @param {string} slot
   * @param {{
   *   id: string,
   *   name: string,
   *   icon: string,
   *   iconFilter: (string|undefined),
   *   rarity: (string|undefined),
   *   grade: (string|undefined),
   *   floorRange: (!Array<?number>|undefined),
   *   stats: ({ damageBonus: (number|undefined), damageBonusMin: (number|undefined), damageBonusMax: (number|undefined), defense: (number|undefined), maxHp: (number|undefined), maxMp: (number|undefined), critChance: (number|undefined), hpRegen: (number|undefined), mpRegen: (number|undefined) }|undefined)
   * }} config
   */
  constructor(slot, config) {
    /** @type {string} */
    this.id = config.id;
    /** @type {string} */
    this.name = config.name;
    /** @type {string} */
    this.slot = slot;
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

export class Armor extends EquipmentItem {
  constructor(config) {
    super('armor', config);
  }
}

export class Shield extends EquipmentItem {
  /**
   * @param {{
   *   id: string,
   *   name: string,
   *   icon: string,
   *   iconFilter: (string|undefined),
   *   rarity: (string|undefined),
   *   grade: (string|undefined),
   *   floorRange: (!Array<?number>|undefined),
   *   isLarge: (boolean|undefined),
   *   stats: ({ damageBonus: (number|undefined), damageBonusMin: (number|undefined), damageBonusMax: (number|undefined), defense: (number|undefined), maxHp: (number|undefined), maxMp: (number|undefined), critChance: (number|undefined), hpRegen: (number|undefined), mpRegen: (number|undefined) }|undefined)
   * }} config
   */
  constructor(config) {
    super('shield', config);
    /** @type {boolean} */
    this.isLarge = Boolean(config['isLarge']);
  }
}

export class Amulet extends EquipmentItem {
  constructor(config) {
    super('amulet', config);
  }
}

export class Helmet extends EquipmentItem {
  constructor(config) {
    super('helmet', config);
  }
}

export class Pants extends EquipmentItem {
  constructor(config) {
    super('pants', config);
  }
}

/**
 * Returns true if `floor` falls within the inclusive `[min, max]` `floorRange` (`null` max = unbounded).
 * @param {?Array<?number>|undefined} floorRange
 * @param {number} floor
 * @return {boolean}
 */
export function isInFloorRange(floorRange, floor) {
  if (!floorRange || floorRange.length === 0) {
    return true;
  }
  const minFloor = floorRange[0] ?? 1;
  const maxFloor = floorRange[1] ?? null;
  return floor >= minFloor && (maxFloor === null || floor <= maxFloor);
}
