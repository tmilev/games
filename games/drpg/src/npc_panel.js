/**
 * DRPG — NPC Panel
 * Manages the Town NPC interaction overlay and buy/sell trade list.
 */

import { NPC_TYPES, SHOP_CATALOG, RESET_DUNGEON_COST_GOLD, INN_HEAL_COST_GOLD, getSellPrice, getUpgradeCost, getUndoUpgradeCost, formatItemStats } from './data/npcs.js';
import { ROOM_SPECS, hasArtifactInItems, hasAllArtifactsInItems, isFeatureUnlockedByQuest } from './data/room_specs.js';

/** @const {number} */
const BUY_MAX_GOLD_THRESHOLD = 300;

export class NpcPanel {
  constructor() {
    /** @type {?Object} */
    this.activeNpc = null;
    /** @type {string} */
    this.currentDialogueNodeId = 'root';
    /** @type {number} */
    this.playerMaxFloor = 0;
    /** @type {!Array<string>} */
    this.readDialogues = [];
    /** @type {!Array<string>} */
    this.unlockedQuests = [];
    /** @type {!Array<!Object>} */
    this.partyItems = [];
    /** @type {?string} */
    this.activeInlineResponseText = null;
    /** @type {?HTMLElement} */
    this.chillContainer = null;
    /** @type {?HTMLElement} */
    this.buyContainer = null;
    /** @type {?HTMLElement} */
    this.sellContainer = null;
    /** @type {?HTMLButtonElement} */
    this.healButton = null;
    /** @type {?HTMLElement} */
    this.leaveTownRow = null;
    /** @type {?HTMLButtonElement} */
    this.leaveTownButton = null;
    /** @type {?HTMLElement} */
    this.leaveTownDesc = null;
    /** @type {!Array<!HTMLButtonElement>} */
    this.buyButtons = [];
    /** @type {!Array<?HTMLButtonElement>} */
    this.buyMaxButtons = [];
    /** @type {string} */
    this.lastSellSignature = '';
    /** @type {?function(number): void} */
    this.onBuy = null;
    /** @type {?function(number): void} */
    this.onBuyMax = null;
    /** @type {?function(number): void} */
    this.onSell = null;
    /** @type {?function(): void} */
    this.onResetDungeon = null;
    /** @type {?function(): void} */
    this.onHeal = null;
    /** @type {?function(string): void} */
    this.onDialogueRead = null;
    /** @type {?function(string, !Array<string>=): void} */
    this.onQuestUnlock = null;
    /** @type {?function(?string, ?number): void} */
    this.onUpgradeItem = null;
    /** @type {?function(?string, ?number): void} */
    this.onUndoUpgradeItem = null;
    /** @type {boolean} */
    this.isUpgradeMode = false;
  }

  /**
   * @param {function(number): void} onBuy
   * @param {function(number): void} onSell
   * @param {function(): void} onResetDungeon
   * @param {function(): void} onHeal
   * @param {function(number): void} onBuyMax
   */
  initialize(onBuy, onSell, onResetDungeon, onHeal, onBuyMax) {
    if (!onBuy || !onSell || !onResetDungeon || !onHeal || !onBuyMax) {
      throw new Error('NpcPanel.initialize requires onBuy, onSell, onResetDungeon, onHeal, and onBuyMax');
    }
    this.onBuy = onBuy;
    this.onBuyMax = onBuyMax;
    this.onSell = onSell;
    this.onResetDungeon = onResetDungeon;
    this.onHeal = onHeal;
    const cancelLeaveBtn = document.getElementById('cancelLeaveTownBtn');
    const confirmLeaveBtn = document.getElementById('confirmLeaveTownBtn');
    if (cancelLeaveBtn) {
      cancelLeaveBtn.onclick = () => this.closeLeaveTownConfirm();
    }
    if (confirmLeaveBtn) {
      confirmLeaveBtn.onclick = () => {
        this.closeLeaveTownConfirm();
        if (this.onResetDungeon) {
          this.onResetDungeon();
        }
      };
    }
  }

  /**
   * Opens the Leave Town confirmation overlay, falling back to immediate reset if unavailable.
   */
  openLeaveTownConfirm() {
    const overlay = document.getElementById('leaveTownOverlay');
    if (!overlay) {
      if (this.onResetDungeon) {
        this.onResetDungeon();
      }
      return;
    }
    const textEl = document.getElementById('leaveTownConfirmText');
    if (textEl) {
      textEl.textContent = `Reset all dungeon floors for ${RESET_DUNGEON_COST_GOLD}g?`;
    }
    overlay.classList.remove('hidden');
  }

  /**
   * Hides the Leave Town confirmation overlay.
   */
  closeLeaveTownConfirm() {
    const overlay = document.getElementById('leaveTownOverlay');
    if (overlay) {
      overlay.classList.add('hidden');
    }
  }

  /** @return {boolean} */
  isOpen() {
    return Boolean(this.activeNpc);
  }

  /**
   * Resolves dialogue tree data from the NPC instance or its kind definition.
   * @param {!Object} npc
   * @return {?Object}
   */
  getNpcDialogue(npc) {
    if (npc['dialogue']) {
      return npc['dialogue'];
    }
    const kind = npc['kind'];
    if (kind && NPC_TYPES[kind] && NPC_TYPES[kind]['dialogue']) {
      return NPC_TYPES[kind]['dialogue'];
    }
    return null;
  }

  /**
   * @param {?Object} npc
   * @param {string} view
   * @return {boolean}
   */
  hasView(npc, view) {
    const kind = npc && npc['kind'];
    const rawViews = (npc && Array.isArray(npc['availableViews']))
      ? npc['availableViews']
      : (kind && NPC_TYPES[kind] && Array.isArray(NPC_TYPES[kind]['availableViews']) ? NPC_TYPES[kind]['availableViews'] : null);
    const views = rawViews || ['trade', 'chat'];
    return views.includes(view);
  }

  /**
   * @param {!Object} npc
   * @param {number=} maxFloorReached
   * @param {!Array<string>=} readDialogues
   * @param {!Array<string>=} unlockedQuests
   * @param {!Array<!Object>=} partyItems
   */
  open(npc, maxFloorReached = 0, readDialogues = [], unlockedQuests = [], partyItems = []) {
    this.activeNpc = npc;
    this.playerMaxFloor = maxFloorReached;
    this.readDialogues = Array.isArray(readDialogues) ? readDialogues : [];
    this.unlockedQuests = Array.isArray(unlockedQuests) ? unlockedQuests.slice() : [];
    this.partyItems = Array.isArray(partyItems) ? partyItems : [];
    this.activeInlineResponseText = null;
    this.isUpgradeMode = false;
    const dialogue = this.getNpcDialogue(npc);
    this.currentDialogueNodeId = (dialogue && dialogue['start']) ? dialogue['start'] : 'root';
    const pendingQuest = this.findPendingRoomSpecQuestChoice(npc['kind'] || '');
    if (pendingQuest && dialogue) {
      this.activateInlineQuestChoice(npc['kind'] || '', pendingQuest);
      this.openChat();
      return;
    }
    if (!this.hasView(npc, 'trade') && this.hasView(npc, 'chat') && dialogue) {
      this.openChat();
      return;
    }
    const overlay = document.getElementById('npcOverlay');
    const chatOverlay = document.getElementById('npcChatOverlay');
    if (chatOverlay) {
      chatOverlay.classList.add('hidden');
    }
    if (!overlay) {
      return;
    }
    const nameElement = document.getElementById('npcDialogName');
    const titleElement = document.getElementById('npcDialogTitle');
    const greetingElement = document.getElementById('npcGreeting');
    const chatButton = document.getElementById('npcChatBtn');
    if (nameElement) {
      nameElement.textContent = npc['name'] || 'Townsperson';
    }
    if (titleElement) {
      titleElement.textContent = npc['title'] ? `— ${npc['title']}` : '';
    }
    if (greetingElement) {
      greetingElement.textContent = npc['greeting'] || '';
    }
    if (chatButton) {
      chatButton.classList.toggle('hidden', !dialogue || !this.hasView(npc, 'chat'));
    }
    overlay.classList.remove('hidden');
  }

  /**
   * Switches from the trade dialog to the dedicated NPC chat dialog.
   */
  openChat() {
    const npc = this.activeNpc;
    const chatOverlay = document.getElementById('npcChatOverlay');
    if (!npc || !chatOverlay) {
      return;
    }
    const overlay = document.getElementById('npcOverlay');
    if (overlay) {
      overlay.classList.add('hidden');
    }
    const dialogue = this.getNpcDialogue(npc);
    this.currentDialogueNodeId = (dialogue && dialogue['start']) ? dialogue['start'] : 'root';
    const nameElement = document.getElementById('npcChatName');
    const titleElement = document.getElementById('npcChatTitle');
    if (nameElement) {
      nameElement.textContent = npc['name'] || 'Townsperson';
    }
    if (titleElement) {
      titleElement.textContent = npc['title'] ? `— ${npc['title']}` : '';
    }
    const backBtn = document.getElementById('npcChatBackBtn');
    if (backBtn) {
      backBtn.classList.toggle('hidden', !this.hasView(npc, 'trade'));
    }
    this.renderDialogueNode();
    chatOverlay.classList.remove('hidden');
  }

  /**
   * Returns from the dedicated NPC chat dialog back to the trade dialog.
   */
  backToShop() {
    if (!this.activeNpc || !this.hasView(this.activeNpc, 'trade')) {
      return;
    }
    const chatOverlay = document.getElementById('npcChatOverlay');
    if (chatOverlay) {
      chatOverlay.classList.add('hidden');
    }
    const overlay = document.getElementById('npcOverlay');
    if (overlay && this.activeNpc) {
      overlay.classList.remove('hidden');
    }
  }

  /**
   * Returns the first active RoomSpec `'npc_dialogue'` quest choice ready for `npcKind`, or null.
   * @param {string} npcKind
   * @return {?Object}
   */
  findPendingRoomSpecQuestChoice(npcKind) {
    const choices = this.getRoomSpecDialogueChoices(npcKind);
    for (let i = 0; i < choices.length; i++) {
      const choice = choices[i];
      const reqOk = !choice['requiresQuest'] || this.unlockedQuests.includes(choice['requiresQuest']);
      const artifactOk = !choice['requiredArtifact'] || hasArtifactInItems(this.partyItems, choice['requiredArtifact']);
      const artifactsOk = !choice['requiredArtifacts'] || hasAllArtifactsInItems(this.partyItems, choice['requiredArtifacts']);
      const notDone = !choice['unlockQuest'] || !this.unlockedQuests.includes(choice['unlockQuest']);
      if (reqOk && artifactOk && artifactsOk && notDone) {
        return choice;
      }
    }
    return null;
  }

  /**
   * Marks an inline quest choice as read, unlocks its quest ID, and sets `activeInlineResponseText`.
   * @param {string} npcKind
   * @param {!Object} choice
   */
  activateInlineQuestChoice(npcKind, choice) {
    const questId = choice['unlockQuest'];
    if (typeof questId === 'string') {
      const dialogKey = `${npcKind}:quest:${questId}`;
      if (!this.readDialogues.includes(dialogKey)) {
        this.readDialogues.push(dialogKey);
      }
      if (this.onDialogueRead) {
        this.onDialogueRead(dialogKey);
      }
      if (!this.unlockedQuests.includes(questId)) {
        this.unlockedQuests.push(questId);
      }
      if (this.onQuestUnlock) {
        const artifacts = [];
        if (!choice['keepArtifacts']) {
          if (typeof choice['requiredArtifact'] === 'string') {
            artifacts.push(choice['requiredArtifact']);
          }
          if (Array.isArray(choice['requiredArtifacts'])) {
            artifacts.push(...choice['requiredArtifacts']);
          }
        }
        this.onQuestUnlock(questId, artifacts);
      }
    }
    this.activeInlineResponseText = choice['responseText'] || '';
  }

  /**
   * Returns synthetic dialogue choices injected from RoomSpec `'npc_dialogue'` unlock steps.
   * @param {string} npcKind
   * @return {!Array<!Object>}
   */
  getRoomSpecDialogueChoices(npcKind) {
    const result = [];
    for (const spec of Object.values(ROOM_SPECS)) {
      const steps = spec.unlockSteps;
      if (!steps) {
        continue;
      }
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        if (step.type !== 'npc_dialogue' || step.npcKind !== npcKind || !step.questId) {
          continue;
        }
        result.push({
          'label': step.choiceLabel || '...',
          'requiresQuest': step.requiresQuest,
          'requiredArtifact': step.requiredArtifact,
          'requiredArtifacts': step.requiredArtifacts,
          'keepArtifacts': Boolean(step.keepArtifacts),
          'unlockQuest': step.questId,
          'responseText': step.responseText || ''
        });
      }
    }
    return result;
  }

  /**
   * Renders an inline quest response message with a Back button returning to the NPC's root node.
   * @param {?Element} textElement
   * @param {!Element} choicesElement
   */
  renderInlineResponse(textElement, choicesElement) {
    if (textElement) {
      textElement.textContent = this.activeInlineResponseText || '';
    }
    const backBtn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
    backBtn.type = 'button';
    backBtn.className = 'npc-choice-btn';
    backBtn.textContent = 'Back';
    backBtn.addEventListener('click', () => {
      this.activeInlineResponseText = null;
      this.renderDialogueNode();
    });
    choicesElement.appendChild(backBtn);
  }

  /**
   * Renders the active NPC's current dialogue node text and choice buttons in `#npcChatOverlay`.
   */
  renderDialogueNode() {
    const npc = this.activeNpc;
    if (!npc) {
      return;
    }
    const textElement = document.getElementById('npcChatText');
    const choicesElement = document.getElementById('npcChatChoices');
    if (!choicesElement) {
      return;
    }
    choicesElement.textContent = '';
    if (this.activeInlineResponseText !== null) {
      this.renderInlineResponse(textElement, choicesElement);
      return;
    }
    const dialogue = this.getNpcDialogue(npc);
    const nodes = dialogue && dialogue['nodes'] ? dialogue['nodes'] : null;
    const node = nodes ? nodes[this.currentDialogueNodeId] : null;
    if (textElement) {
      textElement.textContent = (node && node['text']) ? node['text'] : (npc['greeting'] || '');
    }
    const baseChoices = (node && Array.isArray(node['choices'])) ? node['choices'] : [];
    const startNodeId = (dialogue && dialogue['start']) ? dialogue['start'] : 'root';
    const npcKind = npc['kind'] || '';
    const choices = this.currentDialogueNodeId === startNodeId
      ? [...this.getRoomSpecDialogueChoices(npcKind), ...baseChoices]
      : baseChoices;
    const visibleChoices = choices.filter((choice) => {
      if (choice['divider']) {
        return true;
      }
      const nextNode = (choice['next'] && nodes && nodes[choice['next']]) ? nodes[choice['next']] : null;
      const minFloor = typeof choice['minFloor'] === 'number'
        ? choice['minFloor']
        : (nextNode && typeof nextNode['minFloor'] === 'number' ? nextNode['minFloor'] : 0);
      if (this.playerMaxFloor < minFloor) {
        return false;
      }
      const requiresQuest = choice['requiresQuest'] || (nextNode && nextNode['requiresQuest']) || '';
      if (requiresQuest && !this.unlockedQuests.includes(requiresQuest)) {
        return false;
      }
      const alreadyUnlocked = Boolean(choice['unlockQuest'] && this.unlockedQuests.includes(choice['unlockQuest']));
      if (!alreadyUnlocked && choice['requiredArtifact'] && !hasArtifactInItems(this.partyItems, choice['requiredArtifact'])) {
        return false;
      }
      if (!alreadyUnlocked && choice['requiredArtifacts'] && !hasAllArtifactsInItems(this.partyItems, choice['requiredArtifacts'])) {
        return false;
      }
      if (choice['hidesAfterQuest'] && this.unlockedQuests.includes(choice['hidesAfterQuest'])) {
        return false;
      }
      return true;
    });
    let hasButtonBefore = false;
    for (let i = 0; i < visibleChoices.length; i++) {
      const choice = visibleChoices[i];
      if (choice['divider']) {
        const hasButtonAfter = visibleChoices.slice(i + 1).some((nextChoice) => !nextChoice['divider']);
        if (hasButtonBefore && hasButtonAfter) {
          const divider = document.createElement('div');
          divider.className = 'npc-choice-divider';
          choicesElement.appendChild(divider);
        }
        continue;
      }
      hasButtonBefore = true;
      const isInlineQuest = Boolean(choice['responseText'] && choice['unlockQuest']);
      const nextNodeId = choice['next'] || startNodeId;
      const dialogKey = isInlineQuest
        ? `${npcKind}:quest:${choice['unlockQuest']}`
        : `${npcKind}:${nextNodeId}`;
      const isUnreadTarget = isInlineQuest || nextNodeId !== startNodeId;
      const btn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
      btn.type = 'button';
      btn.className = 'npc-choice-btn';
      if (isUnreadTarget && !this.readDialogues.includes(dialogKey)) {
        btn.classList.add('unread');
      }
      btn.textContent = choice['label'] || '...';
      btn.addEventListener('click', () => {
        if (isInlineQuest) {
          this.activateInlineQuestChoice(npcKind, choice);
          this.renderDialogueNode();
          return;
        }
        if (isUnreadTarget) {
          if (!this.readDialogues.includes(dialogKey)) {
            this.readDialogues.push(dialogKey);
          }
          if (this.onDialogueRead) {
            this.onDialogueRead(dialogKey);
          }
        }
        const questId = choice['unlockQuest'] || (nodes[nextNodeId] && nodes[nextNodeId]['unlockQuest']);
        if (typeof questId === 'string') {
          if (!this.unlockedQuests.includes(questId)) {
            this.unlockedQuests.push(questId);
          }
          if (this.onQuestUnlock) {
            this.onQuestUnlock(questId);
          }
        }
        this.currentDialogueNodeId = nextNodeId;
        this.renderDialogueNode();
      });
      choicesElement.appendChild(btn);
    }
  }

  close() {
    this.activeNpc = null;
    const overlay = document.getElementById('npcOverlay');
    if (overlay) {
      overlay.classList.add('hidden');
    }
    const chatOverlay = document.getElementById('npcChatOverlay');
    if (chatOverlay) {
      chatOverlay.classList.add('hidden');
    }
    this.closeLeaveTownConfirm();
    this.isUpgradeMode = false;
  }

  /**
   * @param {string} name
   * @param {string} description
   * @param {string} buttonText
   * @param {string} buttonClass
   * @param {function(): void} onClick
   * @return {{ row: !HTMLElement, descriptionElement: !HTMLElement, button: !HTMLButtonElement, actionsContainer: !HTMLElement }}
   */
  createTradeRow(name, description, buttonText, buttonClass, onClick) {
    const row = /** @type {!HTMLElement} */ (document.createElement('div'));
    row.className = 'npc-trade-row';

    const info = document.createElement('div');
    info.className = 'npc-trade-info';
    const nameElement = document.createElement('span');
    nameElement.className = 'npc-trade-name';
    nameElement.textContent = name;
    const descriptionElement = /** @type {!HTMLElement} */ (document.createElement('span'));
    descriptionElement.className = 'npc-trade-desc';
    descriptionElement.textContent = description;
    info.appendChild(nameElement);
    info.appendChild(descriptionElement);

    const actionsContainer = /** @type {!HTMLElement} */ (document.createElement('div'));
    actionsContainer.className = 'npc-trade-actions';

    const button = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
    button.type = 'button';
    button.className = buttonClass;
    button.textContent = buttonText;
    button.addEventListener('click', onClick);
    actionsContainer.appendChild(button);

    row.appendChild(info);
    row.appendChild(actionsContainer);
    return { row, descriptionElement, button, actionsContainer };
  }

  /**
   * Builds the persistent chill, buy, and sell containers once inside `listElement`.
   * @param {!HTMLElement} listElement
   */
  ensureContainers(listElement) {
    if (this.chillContainer && this.buyContainer && this.sellContainer) {
      return;
    }
    listElement.textContent = '';

    this.chillContainer = /** @type {!HTMLElement} */ (document.createElement('div'));
    this.chillContainer.style.display = 'none';
    const healRow = this.createTradeRow(
      'Rest & Heal',
      'Restores full HP.',
      `Heal (${INN_HEAL_COST_GOLD}g)`,
      'hud-btn success',
      () => this.onHeal()
    );
    this.healButton = healRow.button;
    const leaveRow = this.createTradeRow(
      'Leave town',
      'Resets all dungeon floors so you can clear them again.',
      `Leave town (${RESET_DUNGEON_COST_GOLD}g)`,
      'hud-btn primary',
      () => this.openLeaveTownConfirm()
    );
    this.leaveTownRow = leaveRow.row;
    this.leaveTownButton = leaveRow.button;
    this.leaveTownDesc = leaveRow.descriptionElement;
    this.chillContainer.appendChild(healRow.row);
    this.chillContainer.appendChild(leaveRow.row);

    this.buyContainer = /** @type {!HTMLElement} */ (document.createElement('div'));
    this.buyContainer.style.display = 'none';
    this.buyButtons = [];
    this.buyMaxButtons = [];
    for (let i = 0; i < SHOP_CATALOG.length; i++) {
      const entry = SHOP_CATALOG[i];
      const buyRow = this.createTradeRow(
        entry.name,
        entry.description,
        `Buy (${entry.price}g)`,
        'hud-btn primary',
        () => {
          if (this.onBuy) {
            this.onBuy(i);
          }
        }
      );
      this.buyButtons.push(buyRow.button);
      if (entry.slot === 'potion' || entry.slot === 'mana_potion') {
        const buyMaxButton = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
        buyMaxButton.type = 'button';
        buyMaxButton.className = 'hud-btn primary hidden';
        buyMaxButton.textContent = 'Buy Max';
        buyMaxButton.addEventListener('click', () => {
          if (this.onBuyMax) {
            this.onBuyMax(i);
          }
        });
        buyRow.actionsContainer.appendChild(buyMaxButton);
        this.buyMaxButtons.push(buyMaxButton);
      } else {
        this.buyMaxButtons.push(null);
      }
      this.buyContainer.appendChild(buyRow.row);
    }

    this.sellContainer = /** @type {!HTMLElement} */ (document.createElement('div'));
    this.sellContainer.style.display = 'none';

    listElement.appendChild(this.chillContainer);
    listElement.appendChild(this.buyContainer);
    listElement.appendChild(this.sellContainer);
  }

  /**
   * @param {number} playerGold
   * @param {!Array<!Object>} inventoryItems
   * @param {boolean=} allPlayersInTown
   * @param {!Object=} equipped
   */
  renderTradeList(playerGold, inventoryItems, allPlayersInTown = true, equipped = {}) {
    const listElement = /** @type {?HTMLElement} */ (document.getElementById('npcTradeList'));
    const goldElement = document.getElementById('npcPlayerGold');
    if (!listElement || !this.activeNpc) {
      return;
    }
    if (goldElement) {
      goldElement.textContent = `Gold: ${playerGold}`;
    }

    this.ensureContainers(listElement);
    const role = this.activeNpc['role'];
    this.chillContainer.style.display = role === 'chill' ? '' : 'none';
    this.buyContainer.style.display = role === 'buy' ? '' : 'none';
    this.sellContainer.style.display = role === 'sell' ? '' : 'none';

    if (role === 'chill') {
      if (this.healButton) {
        this.healButton.disabled = playerGold < INN_HEAL_COST_GOLD;
      }
      const leaveTownUnlocked = isFeatureUnlockedByQuest('leave_town', this.unlockedQuests);
      const floor6QuestStarted = leaveTownUnlocked ||
        this.unlockedQuests.includes('floor_6_warden_killed') ||
        this.unlockedQuests.includes('bram_vault_floor_6') ||
        this.unlockedQuests.includes('grand_kiln_warden_killed');
      if (this.leaveTownRow) {
        this.leaveTownRow.style.display = floor6QuestStarted ? '' : 'none';
      }
      if (this.leaveTownButton) {
        this.leaveTownButton.disabled = !leaveTownUnlocked || playerGold < RESET_DUNGEON_COST_GOLD || !allPlayersInTown;
      }
      if (this.leaveTownDesc) {
        if (!leaveTownUnlocked) {
          this.leaveTownDesc.textContent = 'Unlocks after completing the Floor 6 quest with Chronicler Bram.';
        } else {
          this.leaveTownDesc.textContent = allPlayersInTown
            ? 'Resets all dungeon floors so you can clear them again.'
            : 'All players must be in town to reset the dungeon.';
        }
      }
      return;
    }

    if (role === 'buy') {
      const showBuyMax = playerGold >= BUY_MAX_GOLD_THRESHOLD;
      for (let i = 0; i < SHOP_CATALOG.length && i < this.buyButtons.length; i++) {
        this.buyButtons[i].disabled = playerGold < SHOP_CATALOG[i].price;
        const buyMaxButton = this.buyMaxButtons[i];
        if (buyMaxButton) {
          buyMaxButton.classList.toggle('hidden', !showBuyMax);
        }
      }
      return;
    }

    if (role === 'sell') {
      const upgradeUnlocked = isFeatureUnlockedByQuest('upgrade_items', this.unlockedQuests);
      const floor9QuestStarted = upgradeUnlocked ||
        this.unlockedQuests.includes('floor_9_burning_clue') ||
        this.unlockedQuests.includes('floor_9_poisonous_clue');
      if (!upgradeUnlocked) {
        this.isUpgradeMode = false;
      }
      const equippedSig = Object.keys(equipped).map((slot) => {
        const eq = equipped[slot];
        const histLen = eq && Array.isArray(eq['upgradeHistory']) ? eq['upgradeHistory'].length : 0;
        return eq ? `${slot}:${eq['name']}:${eq['rarity']}:${histLen}` : `${slot}:none`;
      }).join(',');
      const sellSignature = `${this.isUpgradeMode}:${upgradeUnlocked}:${floor9QuestStarted}:${playerGold}:${equippedSig}|` + inventoryItems
        .map((item) => {
          const histLen = Array.isArray(item['upgradeHistory']) ? item['upgradeHistory'].length : 0;
          return `${item['id'] || item['name'] || 'item'}:${item['rarity'] || ''}:${histLen}:${getSellPrice(item)}`;
        })
        .join('|');
      if (this.lastSellSignature === sellSignature && this.sellContainer.children.length > 0) {
        return;
      }
      this.sellContainer.textContent = '';
      this.lastSellSignature = sellSignature;
      if (this.isUpgradeMode && upgradeUnlocked) {
        this.renderUpgradeList(playerGold, inventoryItems, equipped, allPlayersInTown);
        return;
      }
      if (floor9QuestStarted) {
        const upgradeDesc = upgradeUnlocked
          ? 'Increase equipment rarity by 1 tier and roll an extra affix.'
          : 'Unlocks after bringing the two Floor 9 daughter relics to Garrick.';
        const upgradeRow = this.createTradeRow(
          'Upgrade items',
          upgradeDesc,
          'Upgrade',
          'hud-btn primary',
          () => {
            if (upgradeUnlocked) {
              this.isUpgradeMode = true;
              this.lastSellSignature = '';
              this.renderTradeList(playerGold, inventoryItems, allPlayersInTown, equipped);
            }
          }
        );
        upgradeRow.button.disabled = !upgradeUnlocked;
        this.sellContainer.appendChild(upgradeRow.row);
      }
      if (inventoryItems.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'npc-empty';
        empty.textContent = 'Your inventory is empty.';
        this.sellContainer.appendChild(empty);
        return;
      }
      for (let i = 0; i < inventoryItems.length; i++) {
        const item = inventoryItems[i];
        if (item['indestructible']) {
          continue;
        }
        const value = getSellPrice(item);
        const statText = item['stats'] ? formatItemStats(item['stats'], item) : '';
        const desc = statText ? `${item['slot'] || 'gear'} · ${statText}` : (item['slot'] || 'gear');
        const sellRow = this.createTradeRow(
          item['name'] || 'Item',
          desc,
          `Sell (+${value}g)`,
          'hud-btn success',
          () => {
            if (this.onSell) {
              this.onSell(i);
            }
          }
        );
        this.sellContainer.appendChild(sellRow.row);
      }
    }
  }

  /**
   * Renders Garrick's Upgrade view for equipped gear and bag equipment.
   * @param {number} playerGold
   * @param {!Array<!Object>} inventoryItems
   * @param {!Object} equipped
   * @param {boolean} allPlayersInTown
   */
  renderUpgradeList(playerGold, inventoryItems, equipped, allPlayersInTown) {
    const backRow = this.createTradeRow(
      'Upgrade Equipment',
      'Boosts rarity by 1 tier (up to legendary) and rolls 1 extra affix.',
      'Back to Sell',
      'hud-btn',
      () => {
        this.isUpgradeMode = false;
        this.lastSellSignature = '';
        this.renderTradeList(playerGold, inventoryItems, allPlayersInTown, equipped);
      }
    );
    this.sellContainer.appendChild(backRow.row);

    const targets = [];
    const equipSlots = ['weapon', 'shield', 'armor', 'helmet', 'pants', 'amulet'];
    for (let s = 0; s < equipSlots.length; s++) {
      const slot = equipSlots[s];
      const eq = equipped[slot];
      if (eq && eq['slot']) {
        targets.push({ item: eq, slot, index: null, tag: 'Equipped' });
      }
    }
    for (let i = 0; i < inventoryItems.length; i++) {
      const item = inventoryItems[i];
      if (item && item['slot']) {
        targets.push({ item, slot: null, index: i, tag: 'Bag' });
      }
    }
    if (targets.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'npc-empty';
      empty.textContent = 'You have no equipment to upgrade.';
      this.sellContainer.appendChild(empty);
      return;
    }
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const item = target.item;
      const rarity = item['rarity'] || 'common';
      const cost = getUpgradeCost(item);
      const statText = item['stats'] ? formatItemStats(item['stats'], item) : '';
      const desc = statText ? `${target.tag} · ${rarity} · ${statText}` : `${target.tag} · ${rarity}`;
      const btnText = cost > 0 ? `Upgrade (${cost}g)` : 'Max (Legendary)';
      const row = this.createTradeRow(
        item['name'] || 'Item',
        desc,
        btnText,
        'hud-btn primary',
        () => {
          if (this.onUpgradeItem) {
            this.onUpgradeItem(target.slot, target.index);
          }
        }
      );
      row.button.disabled = cost === 0 || playerGold < cost;
      const undoCost = getUndoUpgradeCost(item);
      if (undoCost > 0) {
        const history = item['upgradeHistory'];
        const lastUpgrade = history[history.length - 1];
        const affixStats = lastUpgrade['deltas'] ? formatItemStats(lastUpgrade['deltas']) : '';
        const affixPrefix = lastUpgrade['prefix'] || '';
        const disenchantBtn = /** @type {!HTMLButtonElement} */ (document.createElement('button'));
        disenchantBtn.type = 'button';
        disenchantBtn.className = 'hud-btn';
        disenchantBtn.textContent = `Disenchant (${undoCost}g)`;
        if (affixPrefix || affixStats) {
          disenchantBtn.title = affixPrefix && affixStats
            ? `Removes ${affixPrefix} (${affixStats})`
            : `Removes ${affixPrefix || affixStats}`;
        }
        disenchantBtn.disabled = playerGold < undoCost;
        disenchantBtn.addEventListener('click', () => {
          if (this.onUndoUpgradeItem) {
            this.onUndoUpgradeItem(target.slot, target.index);
          }
        });
        row.actionsContainer.style.flexDirection = 'column';
        row.actionsContainer.style.alignItems = 'stretch';
        row.actionsContainer.appendChild(disenchantBtn);
      }
      this.sellContainer.appendChild(row.row);
    }
  }
}

/** @const {!NpcPanel} */
export const npcPanel = new NpcPanel();
