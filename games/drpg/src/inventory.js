/**
 * DRPG — Inventory
 * Manages the player's collected items (spellbooks, etc.) and inventory UI panel.
 */

const silhouetteSrc = require('character_silhouette.png').default;

export const MAX_INVENTORY_SIZE = 12;

class Inventory {

  constructor() {
    /** @type {Array<Object>} */
    this.items = [];
    /** @type {Array<string>} */
    this.knownSpells = [];
    /** @type {((index: number) => void) | null} */
    this.onConsume = null;
    /** @type {boolean} */
    this.isBound = false;
  }

  bindUI() {
    if (this.isBound) {
      return;
    }
    const equipPlaceholder = document.querySelector('.equipment-placeholder');
    if (equipPlaceholder) {
      equipPlaceholder.style.backgroundImage = `url("${silhouetteSrc}")`;
    }
    const btn = document.getElementById('inventoryBtn');
    if (btn) {
      btn.onclick = () => {
        this.toggle();
        btn.blur();
      };
      this.isBound = true;
    }
  }

  initialize(items = [], knownSpells = [], onConsume = null, onDrop = null, onDestroy = null) {
    this.configure(items, knownSpells, onConsume, onDrop, onDestroy);
    this.bindUI();
    this.toggle(false);
  }

  configure(items, knownSpells = [], onConsume = null, onDrop = null, onDestroy = null) {
    this.items = items;
    this.knownSpells = knownSpells;
    this.onConsume = onConsume;
    this.onDrop = onDrop;
    this.onDestroy = onDestroy;
  }

  add(item) {
    this.items.push(item);
  }

  removeAt(index) {
    if (index < 0 || index >= this.items.length) {
      return null;
    }
    return this.items.splice(index, 1)[0];
  }

  toggle(forceState = null, knownSpells = this.knownSpells, onConsume = this.onConsume) {
    this.knownSpells = knownSpells;
    this.onConsume = onConsume;
    const body = document.getElementById('inventoryBody');
    const shouldOpen = forceState !== null ? forceState : body.classList.contains('hidden');
    if (shouldOpen) {
      this.render(this.knownSpells, this.onConsume);
      body.classList.remove('hidden');
    } else {
      body.classList.add('hidden');
    }
    if (this.onToggle) {
      this.onToggle(shouldOpen);
    }
  }

  render(knownSpells = [], onConsume = null) {
    const grid = document.getElementById('inventoryGrid');
    grid.textContent = '';
    if (this.items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inventory-hint';
      empty.textContent = 'Your bag is empty.';
      grid.appendChild(empty);
      return;
    }
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      grid.appendChild(this.createItemCard(item, i, knownSpells, onConsume, this.onDrop, this.onDestroy));
    }
  }

  createItemCard(item, index, knownSpells, onConsume, onDrop, onDestroy) {
    const card = document.createElement('div');
    card.className = 'inventory-item';
    const info = document.createElement('div');
    info.className = 'inventory-item-info';
    info.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const title = document.createElement('div');
    title.className = 'inventory-item-name';
    title.textContent = item.name;
    if (item.icon) {
      const iconImg = document.createElement('img');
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
        const dropBtn = document.createElement('button');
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
        const destroyBtn = document.createElement('button');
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