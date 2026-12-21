/**
 * DRPG — NPC Panel
 * Manages the Town NPC interaction overlay and buy/sell trade list.
 */

import { SHOP_CATALOG, RESET_DUNGEON_COST_GOLD, INN_HEAL_COST_GOLD, getSellPrice, formatItemStats } from './data/npcs.js';

export class NpcPanel {
  constructor() {
    /** @type {?Object} */
    this.activeNpc = null;
    /** @type {boolean} */
    this.buyListInitialized = false;
    /** @type {?function(number): void} */
    this.onBuy = null;
    /** @type {?function(number): void} */
    this.onSell = null;
    /** @type {?function(): void} */
    this.onResetDungeon = null;
    /** @type {?function(): void} */
    this.onHeal = null;
  }

  /**
   * @param {function(number): void} onBuy
   * @param {function(number): void} onSell
   * @param {function(): void} onResetDungeon
   * @param {function(): void} onHeal
   */
  initialize(onBuy, onSell, onResetDungeon, onHeal) {
    if (!onBuy || !onSell || !onResetDungeon || !onHeal) {
      throw new Error('NpcPanel.initialize requires onBuy, onSell, onResetDungeon, and onHeal');
    }
    this.onBuy = onBuy;
    this.onSell = onSell;
    this.onResetDungeon = onResetDungeon;
    this.onHeal = onHeal;
  }

  /** @return {boolean} */
  isOpen() {
    return Boolean(this.activeNpc);
  }

  /** @param {!Object} npc */
  open(npc) {
    this.activeNpc = npc;
    const overlay = document.getElementById('npcOverlay');
    if (!overlay) {
      return;
    }
    const nameElement = document.getElementById('npcDialogName');
    const titleElement = document.getElementById('npcDialogTitle');
    const greetingElement = document.getElementById('npcGreeting');
    if (nameElement) {
      nameElement.textContent = npc['name'] || 'Townsperson';
    }
    if (titleElement) {
      titleElement.textContent = npc['title'] ? `— ${npc['title']}` : '';
    }
    if (greetingElement) {
      greetingElement.textContent = npc['greeting'] || '';
    }
    overlay.classList.remove('hidden');
  }

  close() {
    this.activeNpc = null;
    const overlay = document.getElementById('npcOverlay');
    if (overlay) {
      overlay.classList.add('hidden');
    }
  }

  /**
   * Builds the shop buy-list DOM once; calling a second time does nothing.
   */
  initializeBuyList() {
    if (this.buyListInitialized) {
      return;
    }
    const listElement = /** @type {?HTMLElement} */ (document.getElementById('npcTradeList'));
    if (!listElement) {
      return;
    }
    this.buyListInitialized = true;
    listElement.textContent = '';
    listElement.dataset['sellSignature'] = '';
    for (let i = 0; i < SHOP_CATALOG.length; i++) {
      const entry = SHOP_CATALOG[i];
      const row = document.createElement('div');
      row.className = 'npc-trade-row';

      const info = document.createElement('div');
      info.className = 'npc-trade-info';
      const nameElement = document.createElement('span');
      nameElement.className = 'npc-trade-name';
      nameElement.textContent = entry.name;
      const descriptionElement = document.createElement('span');
      descriptionElement.className = 'npc-trade-desc';
      descriptionElement.textContent = entry.description;
      info.appendChild(nameElement);
      info.appendChild(descriptionElement);

      const buyButton = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
      buyButton.type = 'button';
      buyButton.className = 'hud-btn primary';
      buyButton.textContent = `Buy (${entry.price}g)`;
      buyButton.addEventListener('click', () => {
        if (this.onBuy) {
          this.onBuy(i);
        }
      });

      row.appendChild(info);
      row.appendChild(buyButton);
      listElement.appendChild(row);
    }
  }

  /**
   * @param {number} playerGold
   * @param {!Array<!Object>} inventoryItems
   * @param {boolean=} allPlayersInTown
   */
  renderTradeList(playerGold, inventoryItems, allPlayersInTown = true) {
    const listElement = /** @type {?HTMLElement} */ (document.getElementById('npcTradeList'));
    const goldElement = document.getElementById('npcPlayerGold');
    if (!listElement || !this.activeNpc) {
      return;
    }
    if (goldElement) {
      goldElement.textContent = `Gold: ${playerGold}`;
    }

    const role = this.activeNpc['role'];
    if (role === 'chill') {
      this.buyListInitialized = false;
      listElement.textContent = '';
      listElement.dataset['sellSignature'] = '';

      const services = [
        {
          name: 'Rest & Heal',
          desc: 'Restores full HP and MP.',
          buttonText: `Heal (${INN_HEAL_COST_GOLD}g)`,
          buttonClass: 'hud-btn success',
          disabled: playerGold < INN_HEAL_COST_GOLD,
          onClick: () => {
            this.onHeal();
          }
        },
        {
          name: 'Leave town',
          desc: allPlayersInTown
            ? 'Resets all dungeon floors so you can clear them again.'
            : 'All players must be in town to reset the dungeon.',
          buttonText: `Leave town (${RESET_DUNGEON_COST_GOLD}g)`,
          buttonClass: 'hud-btn primary',
          disabled: playerGold < RESET_DUNGEON_COST_GOLD || !allPlayersInTown,
          onClick: () => {
            this.onResetDungeon();
          }
        }
      ];

      for (let i = 0; i < services.length; i++) {
        const service = services[i];
        const row = document.createElement('div');
        row.className = 'npc-trade-row';

        const info = document.createElement('div');
        info.className = 'npc-trade-info';
        const nameElement = document.createElement('span');
        nameElement.className = 'npc-trade-name';
        nameElement.textContent = service.name;
        const descriptionElement = document.createElement('span');
        descriptionElement.className = 'npc-trade-desc';
        descriptionElement.textContent = service.desc;
        info.appendChild(nameElement);
        info.appendChild(descriptionElement);

        const actionButton = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
        actionButton.type = 'button';
        actionButton.className = service.buttonClass;
        actionButton.textContent = service.buttonText;
        actionButton.disabled = service.disabled;
        actionButton.addEventListener('click', service.onClick);

        row.appendChild(info);
        row.appendChild(actionButton);
        listElement.appendChild(row);
      }
      return;
    }

    if (role === 'buy') {
      this.initializeBuyList();
      const buttons = listElement.querySelectorAll('button');
      for (let i = 0; i < SHOP_CATALOG.length && i < buttons.length; i++) {
        const buyButton = /** @type {!HTMLButtonElement} */ (buttons[i]);
        buyButton.disabled = playerGold < SHOP_CATALOG[i].price;
      }
      return;
    }

    if (role === 'sell') {
      const sellSignature = inventoryItems
        .map((item) => `${item['id'] || item['name'] || 'item'}:${getSellPrice(item)}`)
        .join('|');
      if (!this.buyListInitialized && listElement.dataset['sellSignature'] === sellSignature && listElement.children.length > 0) {
        return;
      }
      this.buyListInitialized = false;
      listElement.textContent = '';
      listElement.dataset['sellSignature'] = sellSignature;
      if (inventoryItems.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'npc-empty';
        empty.textContent = 'Your inventory is empty.';
        listElement.appendChild(empty);
        return;
      }
      for (let i = 0; i < inventoryItems.length; i++) {
        const item = inventoryItems[i];
        const value = getSellPrice(item);
        const row = document.createElement('div');
        row.className = 'npc-trade-row';

        const info = document.createElement('div');
        info.className = 'npc-trade-info';
        const nameElement = document.createElement('span');
        nameElement.className = 'npc-trade-name';
        nameElement.textContent = item['name'] || 'Item';
        const descriptionElement = document.createElement('span');
        descriptionElement.className = 'npc-trade-desc';
        const statText = formatItemStats(item['stats']);
        descriptionElement.textContent = statText
          ? `${item['slot'] || 'gear'} · ${statText}`
          : (item['slot'] || 'gear');
        info.appendChild(nameElement);
        info.appendChild(descriptionElement);

        const sellButton = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
        sellButton.type = 'button';
        sellButton.className = 'hud-btn success';
        sellButton.textContent = `Sell (+${value}g)`;
        sellButton.addEventListener('click', () => {
          if (this.onSell) {
            this.onSell(i);
          }
        });

        row.appendChild(info);
        row.appendChild(sellButton);
        listElement.appendChild(row);
      }
    }
  }
}

/** @const {!NpcPanel} */
export const npcPanel = new NpcPanel();
