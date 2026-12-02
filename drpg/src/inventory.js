/**
 * DRPG — Inventory
 * Manages the player's collected items (spellbooks, etc.) and inventory UI panel.
 */

export class Inventory {
  constructor(items = []) {
    this.items = items;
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

  toggle(forceState = null, knownSpells = [], onConsume = null) {
    const overlay = document.getElementById('inventoryOverlay');
    const shouldOpen = forceState !== null ? forceState : overlay.classList.contains('hidden');
    if (shouldOpen) {
      this.render(knownSpells, onConsume);
      overlay.classList.remove('hidden');
    } else {
      overlay.classList.add('hidden');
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
      const card = document.createElement('div');
      card.className = 'inventory-item';
      const title = document.createElement('div');
      title.className = 'inventory-item-name';
      title.textContent = item.name;
      const sub = document.createElement('div');
      sub.className = 'inventory-item-sub';
      const known = knownSpells.includes(item.spell);
      sub.textContent = known ? 'Already known' : 'Right-click to learn';
      card.appendChild(title);
      card.appendChild(sub);
      if (onConsume) {
        card.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          onConsume(i);
        });
      }
      grid.appendChild(card);
    }
  }
}
