/**
 * DRPG — Inventory
 * Manages the player's collected items (spellbooks, etc.) and inventory UI panel.
 */

import { MAX_INVENTORY_SIZE, InventoryData } from './inventory_data.js';
export { MAX_INVENTORY_SIZE };

const silhouetteSource = require('character_silhouette.png').default;

class Inventory {

  constructor() {
    /** @type {!InventoryData} */
    this.data = new InventoryData();
    /** @type {?function(number): void} */
    this.onConsume = null;
    /** @type {?function(number): void} */
    this.onDrop = null;
    /** @type {?function(number): void} */
    this.onDestroy = null;
    /** @type {?function(boolean): void} */
    this.onToggle = null;
    /** @type {boolean} */
    this.isBound = false;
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
      this.isBound = true;
    }
  }

  initialize(items = [], knownSpells = [], onConsume = null, onDrop = null, onDestroy = null) {
    this.configure(items, knownSpells, onConsume, onDrop, onDestroy);
    this.bindUI();
    this.setOpen(false);
  }

  configure(items, knownSpells = [], onConsume = null, onDrop = null, onDestroy = null) {
    this.setContents(items, knownSpells);
    this.onConsume = onConsume;
    this.onDrop = onDrop;
    this.onDestroy = onDestroy;
  }

  add(item) {
    this.data.add(item);
  }

  removeAt(index) {
    return this.data.removeAt(index);
  }

  setOpen(isOpen) {
    const body = document.getElementById('inventoryBody');
    if (isOpen) {
      this.render();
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
   * @param {?Array<!Object>=} items
   * @param {?Array<string>=} knownSpells
   */
  setContents(items = null, knownSpells = null) {
    if (items !== null) {
      this.data.items = items;
    }
    if (knownSpells !== null) {
      this.data.knownSpells = knownSpells;
    }
  }

  /**
   * @param {?Object=} equipped
   */
  renderEquippedSlots(equipped = null) {
    const labels = { weapon: 'Weapon', armor: 'Armor', ring: 'Ring', amulet: 'Amulet' };
    const slots = document.querySelectorAll('.equipment-slot[data-slot]');
    for (let i = 0; i < slots.length; i++) {
      const el = /** @type {!HTMLElement} */ (slots[i]);
      const slot = el.dataset['slot'];
      const item = equipped ? equipped[slot] : null;
      el.textContent = item ? item.name : labels[slot];
    }
  }

  render() {
    const grid = document.getElementById('inventoryGrid');
    grid.textContent = '';
    if (this.data.items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inventory-hint';
      empty.textContent = 'Your bag is empty.';
      grid.appendChild(empty);
      return;
    }
    for (let i = 0; i < this.data.items.length; i++) {
      const item = this.data.items[i];
      grid.appendChild(this.createItemCard(item, i, this.data.knownSpells, this.onConsume, this.onDrop, this.onDestroy));
    }
  }

  createItemCard(item, index, knownSpells, onConsume, onDrop, onDestroy) {
    const card = /** @type {!HTMLElement} */ (document.createElement('div'));
    card.className = 'inventory-item';
    const info = document.createElement('div');
    info.className = 'inventory-item-info';
    info.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const title = document.createElement('div');
    title.className = 'inventory-item-name';
    title.textContent = item.name;
    if (item.icon) {
      const iconImg = /** @type {!HTMLImageElement} */ (document.createElement('img'));
      iconImg.className = 'inventory-item-icon';
      iconImg.alt = item.name;
      try {
        iconImg.src = require(item.icon).default;
      } catch (e) {
        iconImg.src = `assets/items/${item.icon}`;
      }
      iconImg.style.cssText = 'width:24px;height:24px;image-rendering:pixelated;flex-shrink:0;';
      info.appendChild(iconImg);
      card.title = 'Left-click to equip';
    } else {
      const badge = document.createElement('span');
      badge.className = 'inventory-item-sub';
      if (item.slot) {
        badge.textContent = '🛡️';
        card.title = 'Left-click to equip';
      } else if (knownSpells.includes(item.spell)) {
        badge.textContent = '✅';
        card.title = 'Already known';
      } else {
        badge.textContent = '📖';
        card.title = 'Left-click to learn spell';
      }
      info.appendChild(badge);
    }
    info.appendChild(title);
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
      if (onDestroy) {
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