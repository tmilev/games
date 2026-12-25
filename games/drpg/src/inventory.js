/**
 * DRPG — Inventory
 * Manages the player's collected items (spellbooks, etc.) and inventory UI panel.
 */

import { MAX_INVENTORY_SIZE } from './inventory_data.js';
import { formatItemStats } from './data/npcs.js';
import { getBundledImageSrc } from './sprites.js';
import { MAX_SPELL_LEVEL } from './data/spells.js';
export { MAX_INVENTORY_SIZE };

/**
 * @param {string} icon
 * @param {string} alt
 * @param {number} sizePx
 * @param {string=} iconFilter
 * @return {!HTMLImageElement}
 */
function createItemIconImg(icon, alt, sizePx, iconFilter) {
  const iconImg = /** @type {!HTMLImageElement} */ (document.createElement('img'));
  iconImg.className = 'inventory-item-icon';
  iconImg.alt = alt || '';
  iconImg.src = getBundledImageSrc(icon);
  iconImg.style.cssText = `width:${sizePx}px;height:${sizePx}px;image-rendering:pixelated;flex-shrink:0;`;
  if (iconFilter) {
    iconImg.style.filter = iconFilter;
  }
  return iconImg;
}

/**
 * @param {string} word
 * @return {string}
 */
function capitalizeWord(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * @param {{name: (string|undefined), stats: (?Object|undefined)}} item
 * @param {string=} actionHint
 * @return {string}
 */
function formatItemTooltip(item, actionHint) {
  const parts = [item.name || 'Item'];
  const grade = item['grade'] || 'ordinary';
  const rarity = item['rarity'] || 'common';
  const tierLabel = grade === 'ordinary'
    ? capitalizeWord(rarity)
    : `${capitalizeWord(grade)} ${capitalizeWord(rarity)}`;
  parts.push(tierLabel);
  const statsText = item.stats ? formatItemStats(item.stats, item) : '';
  if (statsText) {
    parts.push(statsText);
  }
  if (actionHint) {
    parts.push(actionHint);
  }
  return parts.join('\n');
}

const silhouetteSource = getBundledImageSrc('character_silhouette.png');

class Inventory {

  constructor() {
    /** @type {?function(number): void} */
    this.onConsume = null;
    /** @type {?function(number): void} */
    this.onDrop = null;
    /** @type {?function(number): void} */
    this.onDestroy = null;
    /** @type {?function(number): void} */
    this.onDropGold = null;
    /** @type {?function(boolean): void} */
    this.onToggle = null;
    /** @type {boolean} */
    this.isBound = false;
    /** @type {string} */
    this.lastRenderedJson = '';
  }

  bindUI() {
    if (this.isBound) {
      return;
    }
    const equipmentPlaceholder = document.querySelector('.equipment-placeholder');
    if (equipmentPlaceholder) {
      equipmentPlaceholder.style.backgroundImage = `url("${silhouetteSource}")`;
    }
    const button = document.getElementById('inventoryBtn');
    if (button) {
      button.onclick = () => {
        this.toggle();
        button.blur();
      };
    }
    const dropGoldBtn = document.getElementById('dropGoldBtn');
    const dropGoldInput = /** @type {?HTMLInputElement} */ (document.getElementById('dropGoldAmount'));
    const submitDropGold = () => {
      if (!dropGoldInput || !this.onDropGold) {
        return;
      }
      const amount = parseInt(dropGoldInput.value, 10);
      if (Number.isFinite(amount) && amount > 0) {
        this.onDropGold(amount);
      }
    };
    if (dropGoldBtn) {
      dropGoldBtn.onclick = () => {
        submitDropGold();
        dropGoldBtn.blur();
      };
    }
    if (dropGoldInput) {
      dropGoldInput.addEventListener('keydown', (e) => {
        const ke = /** @type {!KeyboardEvent} */ (e);
        ke.stopPropagation();
        if (ke.key === 'Enter') {
          ke.preventDefault();
          submitDropGold();
          dropGoldInput.blur();
        }
      });
    }
    if (button) {
      this.isBound = true;
    }
  }

  initialize(onConsume = null, onDrop = null, onDestroy = null, onDropGold = null) {
    this.onConsume = onConsume;
    this.onDrop = onDrop;
    this.onDestroy = onDestroy;
    this.onDropGold = onDropGold;
    this.bindUI();
    this.setOpen(false);
  }

  setOpen(isOpen) {
    const body = document.getElementById('inventoryBody');
    if (isOpen) {
      body.classList.remove('hidden');
    } else {
      body.classList.add('hidden');
    }
    if (this.onToggle) {
      this.onToggle(isOpen);
    }
  }

  toggle() {
    const body = document.getElementById('inventoryBody');
    this.setOpen(body.classList.contains('hidden'));
  }

  /**
   * @param {?Object=} equipped
   */
  renderEquippedSlots(equipped = null) {
    const labels = { weapon: 'Weapon', armor: 'Armor', helmet: 'Helmet', pants: 'Pants', shield: 'Shield', amulet: 'Amulet' };
    const slots = document.querySelectorAll('.equipment-slot[data-slot]');
    for (let i = 0; i < slots.length; i++) {
      const el = /** @type {!HTMLElement} */ (slots[i]);
      const slot = el.dataset['slot'];
      const item = equipped ? equipped[slot] : null;
      el.textContent = '';
      el.classList.toggle('equipped', Boolean(item));
      if (item) {
        if (item.icon) {
          el.appendChild(createItemIconImg(item.icon, item.name, 52, item.iconFilter));
        } else {
          el.textContent = item.name;
        }
        el.title = formatItemTooltip(item, 'Click to unequip');
      } else {
        el.textContent = labels[slot];
        el.title = '';
      }
    }
  }

  /**
   * @return {boolean}
   */
  isOpen() {
    const body = document.getElementById('inventoryBody');
    return Boolean(body && !body.classList.contains('hidden'));
  }

  /**
   * @param {!Array} items
   * @param {!Array<string>} knownSpells
   * @param {?Object=} equipped
   * @param {?Object<string, number>=} spellLevels
   * @param {number=} gold
   * @return {boolean} Whether the inventory UI was re-rendered.
   */
  renderIfChanged(items, knownSpells, equipped = null, spellLevels = null, gold = 0) {
    const snapshot = JSON.stringify({ items, knownSpells, equipped, spellLevels, gold });
    if (snapshot === this.lastRenderedJson) {
      return false;
    }
    this.render(items, knownSpells, equipped, spellLevels, gold);
    return true;
  }

  /**
   * @param {!Array=} items
   * @param {!Array<string>=} knownSpells
   * @param {?Object=} equipped
   * @param {?Object<string, number>=} spellLevels
   * @param {number=} gold
   */
  render(items = [], knownSpells = [], equipped = null, spellLevels = null, gold = 0) {
    this.lastRenderedJson = JSON.stringify({ items, knownSpells, equipped, spellLevels, gold });
    const dropGoldRow = /** @type {?HTMLElement} */ (document.querySelector('.drop-gold-row'));
    if (dropGoldRow) {
      dropGoldRow.style.display = gold > 0 ? '' : 'none';
    }
    const grid = document.getElementById('inventoryGrid');
    grid.textContent = '';
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inventory-hint';
      empty.textContent = 'Your bag is empty.';
      grid.appendChild(empty);
    } else {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        grid.appendChild(this.createItemCard(item, i, knownSpells, this.onConsume, this.onDrop, this.onDestroy, spellLevels));
      }
    }
    this.renderEquippedSlots(equipped);
  }

  createItemCard(item, index, knownSpells, onConsume, onDrop, onDestroy, spellLevels = null) {
    const card = /** @type {!HTMLElement} */ (document.createElement('div'));
    card.className = 'inventory-item';
    const info = document.createElement('div');
    info.className = 'inventory-item-info';
    info.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const title = document.createElement('div');
    title.className = 'inventory-item-name';
    title.textContent = item.name;
    if (item.icon) {
      info.appendChild(createItemIconImg(item.icon, item.name, 32, item.iconFilter));
      const textWrap = document.createElement('div');
      textWrap.style.cssText = 'display:flex;flex-direction:column;min-width:0;';
      textWrap.appendChild(title);
      const statsText = item.stats ? formatItemStats(item.stats, item) : '';
      const subText = statsText || (item.indestructible && !item.slot ? 'Indestructible quest relic' : '');
      if (subText) {
        const desc = document.createElement('div');
        desc.className = 'inventory-item-sub';
        desc.textContent = subText;
        textWrap.appendChild(desc);
      }
      info.appendChild(textWrap);
      card.title = (item.indestructible && !item.slot)
        ? `${item.name}\n${item.description || 'Indestructible quest relic — cannot be equipped.'}`
        : formatItemTooltip(item, 'Left-click to equip');
    } else {
      const badge = document.createElement('span');
      badge.className = 'inventory-item-sub';
      if (item.slot) {
        badge.textContent = '🛡️';
        card.title = formatItemTooltip(item, 'Left-click to equip');
      } else if (!item.spell) {
        badge.textContent = '💎';
        card.title = `${item.name}\n${item.description || 'Indestructible quest relic — cannot be equipped.'}`;
      } else if (knownSpells.includes(item.spell)) {
        const lvl = (spellLevels && spellLevels[item.spell]) || 1;
        if (lvl >= MAX_SPELL_LEVEL) {
          badge.textContent = '✅';
          card.title = `${item.name}\nMax level (${MAX_SPELL_LEVEL})`;
        } else {
          badge.textContent = '⬆️';
          card.title = `${item.name}\nLeft-click to upgrade to Lv.${lvl + 1}`;
        }
      } else {
        badge.textContent = '📖';
        card.title = `${item.name}\nLeft-click to learn spell`;
      }
      info.appendChild(badge);
      info.appendChild(title);
    }
    card.appendChild(info);
    if (onConsume) {
      card.addEventListener('click', (e) => {
        e.preventDefault();
        onConsume(index);
      });
    }
    if (onDrop || onDestroy) {
      const actions = document.createElement('div');
      actions.className = 'inventory-item-actions';
      if (onDrop) {
        const dropBtn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
        dropBtn.type = 'button';
        dropBtn.className = 'inventory-action-btn';
        dropBtn.textContent = '⤵️';
        dropBtn.title = 'Drop';
        dropBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          onDrop(index);
        });
        actions.appendChild(dropBtn);
      }
      if (onDestroy && !item.indestructible) {
        const destroyBtn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
        destroyBtn.type = 'button';
        destroyBtn.className = 'inventory-action-btn inventory-action-destroy';
        destroyBtn.textContent = '🗑️';
        destroyBtn.title = 'Destroy';
        destroyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          onDestroy(index);
        });
        actions.appendChild(destroyBtn);
      }
      card.appendChild(actions);
    }
    return card;
  }
}

export const inventory = new Inventory();