/**
 * DRPG — Equipment Catalog Lookup by ID
 */

import { WEAPONS } from './weapons.js';
import { ARMOR } from './armor.js';
import { SHIELDS } from './shields.js';
import { HELMETS } from './helmets.js';
import { PANTS } from './pants.js';
import { AMULETS } from './amulets.js';

/** @const {!Object<string, !Object>} */
const EQUIPMENT_BY_ID = {};
const ALL_EQUIPMENT_LISTS = [WEAPONS, ARMOR, SHIELDS, HELMETS, PANTS, AMULETS];
for (let j = 0; j < ALL_EQUIPMENT_LISTS.length; j++) {
  const list = ALL_EQUIPMENT_LISTS[j];
  for (let i = 0; i < list.length; i++) {
    EQUIPMENT_BY_ID[list[i].id] = list[i];
  }
}

/**
 * Refreshes visual/static fields (icon, isLarge) on a deserialized equipment item from its catalog definition.
 * @param {?} item
 * @return {?}
 */
export function refreshEquipmentFromCatalog(item) {
  if (!item || typeof item !== 'object' || !item['id']) {
    return item;
  }
  const cfg = EQUIPMENT_BY_ID[item['id']];
  if (cfg) {
    item['icon'] = cfg['icon'];
    if (cfg['isLarge'] !== undefined) {
      item['isLarge'] = cfg['isLarge'];
    }
  }
  return item;
}

/**
 * Returns a shallow copy of an equipment item without `icon` when its `id` is in the catalog.
 * @param {?} item
 * @return {?}
 */
export function stripCatalogIconForSave(item) {
  if (!item || typeof item !== 'object') {
    return item;
  }
  if (item['id'] && EQUIPMENT_BY_ID[item['id']]) {
    const copy = Object.assign({}, item);
    delete copy['icon'];
    return copy;
  }
  return item;
}
