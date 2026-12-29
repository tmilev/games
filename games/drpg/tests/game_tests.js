/**
 * DRPG — Game Integration Tests
 */

import { game } from '../src/game.js';
import { multiplayerClient } from '../src/multiplayer.js';
import { TILE_SIZE } from '../src/room.js';
import { SPELL_FIREBALL, SPELL_FROST_NOVA, MAX_SPELL_LEVEL } from '../src/data/spells.js';
import { HERO_QUOTES } from '../src/data/hero_quotes.js';
import { MessageLog, MAX_LOG_ENTRIES } from '../src/message_log.js';
import { inventory } from '../src/inventory.js';
import { npcPanel } from '../src/npc_panel.js';
import { CONTROL_OPTIONS } from '../src/data/control_options.js';
import { ScreenType, computeScreenType } from '../src/data/render_constants.js';
import { SoundManager } from '../src/sound_manager.js';
import { assert } from './test_utilities.js';

function testStartingWithNoSpells() {
  game.initialize();
  game.startNewRun(true);
  const g = game;
  assert(g.state.getPlayer().spells.knownSpells.length === 0, 'Expected 0 starting spells');
  assert(document.getElementById('spellBtn').classList.contains('hidden'), 'spellBtn should be hidden');
}

function testLearnAndDuplicateSpellbook() {
  game.initialize();
  game.startNewRun(true);
  const g = game;
  const player = g.state.getPlayer();
  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: SPELL_FIREBALL, name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  g.update(0.016);
  assert(g.getActiveSpell(player) === SPELL_FIREBALL, 'Expected fireball active');
  assert(!document.getElementById('spellBtn').classList.contains('hidden'), 'spellBtn should be visible');

  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: SPELL_FIREBALL, name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  g.update(0.016);
  assert(player.inventoryData.items.length === 0, 'Duplicate spellbook should be consumed to upgrade spell');
  assert(player.spells.getSpellLevel(SPELL_FIREBALL) === 2, 'Duplicate spellbook should upgrade fireball to Lv.2');

  player.spells.spellLevels[SPELL_FIREBALL] = MAX_SPELL_LEVEL;
  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: SPELL_FIREBALL, name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  g.update(0.016);
  assert(player.inventoryData.items.length === 1, 'Spellbook at MAX_SPELL_LEVEL should stay in inventory');
}

function testCycleActiveSpell() {
  game.initialize();
  game.startNewRun(true);
  const g = game;
  const player = g.state.getPlayer();
  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: SPELL_FIREBALL, name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  g.update(0.016);
  player.inventoryData.items.push({ kind: 'spellbook_frostnova', spell: SPELL_FROST_NOVA, name: 'Tome of Frost Nova' });
  g.consumeInventoryItem(0);
  g.update(0.016);
  assert(!document.getElementById('cycleSpellBtn').classList.contains('hidden'), 'cycleSpellBtn should be visible');
  g.cycleActiveSpell();
  g.update(0.016);
  assert(g.getActiveSpell(player) === SPELL_FROST_NOVA, 'Expected frostnova after cycle');
}

function testDoorToggleAndLight() {
  game.initialize();
  game.startNewRun(true);
  const g = game;
  const player = g.state.getPlayer();
  const map = g.state.getFloorState(player.floor).map;
  const door = map.objects.find((o) => o.kind === 'door');
  assert(door && !door.isOpen, 'Expected closed door in test dungeon');
  player.x = door.x - 48;
  player.y = door.y;
  g.closeNearbyDoors();
  g.update(0.016);
  assert(door.isOpen && !door.solid && !door.blocksLight, 'Expected door to open');
}

async function testWalkCharacter() {
  game.initialize();
  game.startNewRun(true);
  const g = game;
  const player = g.state.getPlayer();
  const map = g.state.getFloorState(player.floor).map;
  const door = map.objects.find((o) => o.kind === 'door');
  assert(door && !door.isOpen, 'Expected closed door in test dungeon');
  const startX = player.x;
  g.keys['KeyD'] = true;
  for (let frame = 0; frame < 180; frame += 1) {
    g.update(0.016);
    if (Math.hypot(door.x - player.x, door.y - player.y) < 56) {
      break;
    }
  }
  g.keys['KeyD'] = false;
  assert(player.x > startX, `Expected player.x (${player.x}) to increase from ${startX}`);
  g.closeNearbyDoors();
  g.update(0.016);
  assert(door.isOpen && !door.solid && !door.blocksLight, 'Expected player to walk to door and open it');

  g.resizeTo(1200, 800);
  g.setCamera(player.x, player.y);
  g.lastTime = 0;
  g.renderer.showEnemyPaths = false;
  g.render();
  const actualDataUrl = g.renderer.canvas.toDataURL('image/png');
  let refUrl = null;
  try {
    refUrl = require('final_frame_test_walk_character.png').default;
  } catch (e) {
    refUrl = null;
  }
  if (!refUrl) {
    console.log('ACTUAL_PNG:tests/data/actual/final_frame_test_walk_character.png:' + actualDataUrl.slice('data:image/png;base64,'.length));
    assert(false, 'Missing reference PNG: tests/data/reference/final_frame_test_walk_character.png');
  }

  const refImg = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = refUrl;
  });
  const w = g.renderer.canvas.width;
  const h = g.renderer.canvas.height;
  const refCanvas = document.createElement('canvas');
  refCanvas.width = w;
  refCanvas.height = h;
  const refCtx = refCanvas.getContext('2d');
  refCtx.drawImage(refImg, 0, 0, w, h);
  const actualData = g.renderer.context.getImageData(0, 0, w, h).data;
  const refData = refCtx.getImageData(0, 0, w, h).data;
  const tolerance = 5;
  let diffPixels = 0;
  for (let i = 0; i < actualData.length; i += 4) {
    if (
      Math.abs(actualData[i] - refData[i]) > tolerance ||
      Math.abs(actualData[i + 1] - refData[i + 1]) > tolerance ||
      Math.abs(actualData[i + 2] - refData[i + 2]) > tolerance ||
      Math.abs(actualData[i + 3] - refData[i + 3]) > tolerance
    ) {
      diffPixels++;
    }
  }
  const maxDiffPixels = Math.floor(w * h * 0.01);
  if (diffPixels > maxDiffPixels) {
    console.log('ACTUAL_PNG:tests/data/actual/final_frame_test_walk_character.png:' + actualDataUrl.slice('data:image/png;base64,'.length));
  }
  assert(diffPixels <= maxDiffPixels, `Expected canvas to match reference PNG within 1% (${maxDiffPixels} pixels), but ${diffPixels} pixels differed`);
}

function testMinimapInitialized() {
  game.initialize();
  game.startNewRun(true);
  game.renderer.minimapCanvas = null;
  game.renderer.renderMinimap();
  assert(game.renderer.minimapCanvas !== null, 'Expected renderMinimap() to initialize minimapCanvas');
}

function testPlayerEffectsHud() {
  game.initialize();
  game.startNewRun(true);
  const player = game.state.getPlayer();
  player.effects = [];
  game.updateHeadsUpDisplay();

  const effectsEl = document.getElementById('playerEffects');
  const burningEl = document.getElementById('effectBurning');
  const poisonEl = document.getElementById('effectPoison');
  assert(effectsEl.style.display === 'none', 'Expected playerEffects to be hidden when no effects are active');

  player.applyEffect('burning', 3.0, 5);
  game.updateHeadsUpDisplay();
  assert(effectsEl.style.display === 'flex', 'Expected playerEffects to be visible when burning is active');
  assert(burningEl.style.display === 'inline', 'Expected effectBurning to be visible when burning is active');
  assert(burningEl.textContent === 'BURNING 3s', `Expected burning text "BURNING 3s", got "${burningEl.textContent}"`);
  assert(poisonEl.style.display === 'none', 'Expected effectPoison to remain hidden when only burning is active');

  player.effects = [];
  game.updateHeadsUpDisplay();
  assert(effectsEl.style.display === 'none', 'Expected playerEffects to hide again after effects clear');
}

function testStartNewRunStartsInTown() {
  game.initialize();
  game.startNewRun(false);
  const player = game.state.getPlayer();
  assert(player.floor === 0, `Expected starting floor 0 (Town), got ${player.floor}`);
  assert(game.state.getFloorState(0).map.isTown === true, 'Expected floor 0 map to have isTown === true');
  assert(document.getElementById('floorBadge').textContent === 'Town', 'Expected floorBadge to say "Town"');
}

function testInventoryUiBindingAndRender() {
  game.startNewRun(false);
  game.initializeRunUi();
  game.bindUI();

  const placeholder = /** @type {?HTMLElement} */ (document.querySelector('.equipment-placeholder'));
  assert(placeholder && placeholder.style.backgroundImage.length > 0, 'Expected equipment silhouette backgroundImage to be set');

  const inventoryBody = document.getElementById('inventoryBody');
  const inventoryBtn = document.getElementById('inventoryBtn');
  assert(inventoryBody && inventoryBtn, 'Expected inventoryBody and inventoryBtn elements');

  game.setInventoryOpen(false);
  assert(inventoryBody.classList.contains('hidden'), 'Expected inventoryBody to start hidden');

  const player = game.state.getPlayer();
  player.inventoryData.items.push({ id: 'test_potion', name: 'Test Tonic', kind: 'potion' });
  player.inventoryData.equipped['weapon'] = { name: 'Iron Blade', slot: 'weapon', stats: { damageBonus: 5 } };

  inventoryBtn.click();
  assert(!inventoryBody.classList.contains('hidden'), 'Expected clicking inventoryBtn to open inventoryBody');
  const weaponSlot = document.querySelector('.equipment-slot[data-slot="weapon"]');
  assert(weaponSlot && weaponSlot.textContent === 'Iron Blade', 'Expected weapon slot to display equipped weapon name');
  assert(document.getElementById('inventoryGrid').textContent.includes('Test Tonic'), 'Expected inventoryGrid to display player inventory item');

  inventoryBtn.click();
  assert(inventoryBody.classList.contains('hidden'), 'Expected clicking inventoryBtn again to close inventoryBody');
}

function testGuestUpdateRevealsMinimap() {
  game.initialize();
  game.startNewRun(true);
  const player = game.state.getPlayer();
  const floorState = game.state.getFloorState(player.floor);
  const map = floorState.map;
  for (let r = 0; r < map.tiles.length; r++) {
    for (let c = 0; c < map.tiles[r].length; c++) {
      map.tiles[r][c].explored = false;
    }
  }
  game.renderer.minimapDirty = false;

  const prevRole = multiplayerClient.role;
  const prevSend = multiplayerClient.send;
  multiplayerClient.role = 'guest';
  multiplayerClient.send = () => {};
  try {
    game.update(0.016);
  } finally {
    multiplayerClient.role = prevRole;
    multiplayerClient.send = prevSend;
  }

  const pc = Math.floor(player.x / TILE_SIZE);
  const pr = Math.floor(player.y / TILE_SIZE);
  assert(map.tiles[pr][pc].explored, 'Expected guest update to reveal minimap tile under player');
  assert(game.renderer.minimapDirty, 'Expected guest update to mark minimap dirty');
}

async function testResolveLocalPlayerIdentityWhenSignedIn() {
  game.state.clear();
  game.state.localPlayerId = 'player_temp';
  const prevFetchSession = game.user.fetchSession;
  game.user.fetchSession = async () => 'hero@gmail.com';
  try {
    await game.resolveLocalPlayerIdentity();
  } finally {
    game.user.fetchSession = prevFetchSession;
  }
  assert(game.state.localPlayerId === 'hero@gmail.com', 'Expected localPlayerId to update to signed-in email');
}

function testNewRunStartsMainLoopAndClosesMultiplayerModal() {
  game.initialize();
  game.isLoopRunning = false;
  multiplayerClient.openModal('join');
  const overlay = document.getElementById('multiplayerOverlay');
  assert(overlay && !overlay.classList.contains('hidden'), 'Expected multiplayerOverlay to be open');

  const newRunBtn = document.getElementById('newRunBtn');
  const newRunOverlay = document.getElementById('newRunOverlay');
  const confirmNewRunBtn = document.getElementById('confirmNewRunBtn');
  assert(newRunBtn && newRunOverlay && confirmNewRunBtn, 'Expected new run confirmation elements');
  newRunBtn.click();
  assert(!newRunOverlay.classList.contains('hidden'), 'Expected newRunOverlay to open on New click');
  assert(!game.isLoopRunning, 'Expected main loop not to start before confirming New Run');
  confirmNewRunBtn.click();
  assert(newRunOverlay.classList.contains('hidden'), 'Expected newRunOverlay to close after confirm');

  assert(game.isLoopRunning, 'Expected startNewRun to start main loop when not running');
  assert(overlay.classList.contains('hidden'), 'Expected startNewRun to close multiplayerOverlay');
}

function testSignedInLoadSaveMigratesAnonymousLocalPlayerIdToEmail() {
  game.initialize();
  game.startNewRun(false);
  const saved = game.state.serializeSaveStateLocally(false);
  saved['localPlayerId'] = 'player_anon123';
  saved['players'][0]['id'] = 'player_anon123';
  saved['players'][0]['gold'] = 77;
  saved['disconnectedPlayers'] = [Object.assign({}, saved['players'][0], { id: 'hero@gmail.com', gold: 5 })];

  const prevEmail = game.user.email;
  game.user.email = 'hero@gmail.com';
  game.state.localPlayerId = 'hero@gmail.com';
  try {
    game.applyLoadedState(saved);
    assert(game.state.localPlayerId === 'hero@gmail.com', 'Expected localPlayerId to stay signed-in email');
    assert(game.state.getPlayer().id === 'hero@gmail.com', 'Expected migrated player id to match signed-in email');
    assert(game.state.getPlayer().gold === 77, 'Expected migrated player to keep saved gold');
    assert(!game.state.players.has('player_anon123'), 'Expected old anonymous player id to be removed');
    assert(!game.state.disconnectedPlayers.has('hero@gmail.com'), 'Expected duplicate disconnected email entry to be removed');
    assert(multiplayerClient.localPlayerId === 'hero@gmail.com', 'Expected multiplayerClient.localPlayerId to sync');
    assert(typeof multiplayerClient.onOpen === 'function', 'Expected multiplayerClient.onOpen to be preserved');
    assert(typeof multiplayerClient.onMessage === 'function', 'Expected multiplayerClient.onMessage to be preserved');
    assert(typeof multiplayerClient.onTraffic === 'function', 'Expected multiplayerClient.onTraffic to be preserved');
  } finally {
    game.user.email = prevEmail;
  }
}

function testTownNpcsAndTrading() {
  game.initialize();
  game.startNewRun(false);
  const player = game.state.getPlayer();
  const townFloor = game.state.getFloorState(0);
  assert(townFloor && townFloor.map && townFloor.map.npcs.length === 4, 'Expected 4 NPCs in Town');

  const buyNpc = townFloor.map.npcs.find((n) => n.role === 'buy');
  const sellNpc = townFloor.map.npcs.find((n) => n.role === 'sell');
  const chillNpc = townFloor.map.npcs.find((n) => n.role === 'chill');
  const storyNpc = townFloor.map.npcs.find((n) => n.role === 'story');
  assert(buyNpc && sellNpc && chillNpc && storyNpc, 'Expected buy, sell, chill, and story NPCs in Town');

  player.maxFloorReached = 0;
  game.openNpcDialog(storyNpc);
  const floor0Buttons = document.getElementById('npcChatChoices').querySelectorAll('button');
  assert(floor0Buttons.length === 4, `Expected 4 unlocked story choices at floor 0, got ${floor0Buttons.length}`);
  assert(floor0Buttons[1].classList.contains('unread'), 'Expected unread story choice to have unread class');
  floor0Buttons[1].click();
  document.getElementById('npcChatChoices').querySelector('button').click();
  const afterReadButtons = document.getElementById('npcChatChoices').querySelectorAll('button');
  assert(!afterReadButtons[1].classList.contains('unread'), 'Expected clicked story choice to no longer have unread class');
  assert(player.readDialogues.includes('storyteller:about_pip'), 'Expected clicked story choice to be recorded in player.readDialogues');
  const savedPlayer = player.serialize();
  assert(Array.isArray(savedPlayer['readDialogues']) && savedPlayer['readDialogues'].includes('storyteller:about_pip'), 'Expected readDialogues to serialize');

  player.maxFloorReached = 7;
  game.openNpcDialog(storyNpc);
  const floor7Choices = document.getElementById('npcChatChoices').querySelectorAll('button').length;
  assert(floor7Choices === 7, `Expected 7 unlocked story choices at floor 7, got ${floor7Choices}`);
  player.maxFloorReached = 12;
  game.openNpcDialog(storyNpc);
  const floor12Choices = document.getElementById('npcChatChoices').querySelectorAll('button').length;
  assert(floor12Choices === 10, `Expected 10 unlocked story choices at floor 12, got ${floor12Choices}`);
  game.closeNpcDialog();

  const found = game.findNpcNear(buyNpc.x, buyNpc.y, 80);
  assert(found && found.kind === buyNpc.kind, 'Expected findNpcNear to locate nearby NPC');

  player.gold = 100;
  const startPotions = player.potions;
  const startManaPotions = player.manaPotions;
  game.openNpcDialog(buyNpc);
  const overlay = document.getElementById('npcOverlay');
  assert(overlay && !overlay.classList.contains('hidden'), 'Expected npcOverlay to open');
  const descs = overlay.querySelectorAll('.npc-trade-desc');
  assert(descs.length > 0, 'Expected shop items to render descriptions');
  for (let i = 0; i < descs.length; i++) {
    assert(!descs[i].textContent.includes('undefined'), 'Expected shop item description not to contain undefined');
  }
  const firstBuyButton = overlay.querySelector('#npcTradeList button');
  game.renderNpcTradeList();
  assert(firstBuyButton && firstBuyButton === overlay.querySelector('#npcTradeList button'), 'Expected re-rendering trade list not to recreate Buy buttons');

  game.buyShopItem({ id: 'potion', name: 'Health Potion', slot: 'potion', price: 15 });
  game.update(0.016);
  assert(player.gold === 85, 'Expected buying potion to deduct 15 gold');
  assert(player.potions === startPotions + 1, 'Expected buying potion to increment potion count');

  game.buyShopItem({ id: 'mana_potion', name: 'Mana Potion', slot: 'mana_potion', price: 15 });
  game.update(0.016);
  assert(player.gold === 70, 'Expected buying mana potion to deduct 15 gold');
  assert(player.manaPotions === startManaPotions + 1, 'Expected buying mana potion to increment mana potion count');

  player.inventoryData.add({ id: 'rusty_dagger', name: 'Rusty Dagger', slot: 'weapon', rarity: 'common', stats: { damageBonus: 2 } });
  game.openNpcDialog(sellNpc);
  game.sellInventoryItem(0);
  game.update(0.016);
  assert(player.inventoryData.items.length === 0, 'Expected selling item to remove it from inventory');
  assert(player.gold > 70, 'Expected selling item to award gold');

  const formattedBuy = HERO_QUOTES['SHOP_BUY'].format({ item: 'Iron Sword', price: 45 });
  assert(formattedBuy.includes('Iron Sword') && formattedBuy.includes('45g'), 'Expected SHOP_BUY quote to substitute item and price');

  game.closeNpcDialog();
  assert(overlay.classList.contains('hidden'), 'Expected closeNpcDialog to hide npcOverlay');
}

function testMessageLogCircularBufferMax50Entries() {
  const log = new MessageLog();
  log.add('-25', '#ef4444');
  assert(log.getEntries().length === 0, 'Expected numeric damage text to be skipped');

  for (let i = 0; i < 60; i++) {
    log.add(`Message ${i}`, '#e2e8f0');
  }
  const entries = log.getEntries();
  assert(entries.length === MAX_LOG_ENTRIES && entries.length === 50, `Expected 50 entries, got ${entries.length}`);
  assert(entries[0].text === 'Message 10', 'Expected oldest 10 entries to be overwritten');
  assert(entries[entries.length - 1].text === 'Message 59', 'Expected newest entry to be Message 59');
}

function testNpcModalCloseShortcutAndEscapeLeavesInventoryOpen() {
  game.initialize();
  game.startNewRun(true);
  const player = game.state.getPlayer();
  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: SPELL_FIREBALL, name: 'Tome of Fireball' });
  game.consumeInventoryItem(0);
  game.update(0.016);
  player.inventoryData.items.push({ kind: 'spellbook_frostnova', spell: SPELL_FROST_NOVA, name: 'Tome of Frost Nova' });
  game.consumeInventoryItem(0);
  game.update(0.016);
  const initialSpell = game.getActiveSpell(player);

  // Escape should not close inventory.
  game.setInventoryOpen(true);
  assert(inventory.isOpen(), 'Expected inventory to be open');
  game.handleKeyDown(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
  assert(inventory.isOpen(), 'Expected Escape not to close inventory');

  // Opening NPC modal and pressing npc_modal_close_shortcut (Tab) closes modal without cycling spell.
  const npc = { kind: 'shopkeeper_buy', name: 'Garrick', title: 'Armorer', greeting: 'Hi', availableViews: ['trade', 'chat'] };
  game.openNpcDialog(npc);
  assert(npcPanel.isOpen(), 'Expected NPC modal to be open');
  const shortcutCode = CONTROL_OPTIONS.npc_modal_close_shortcut;
  game.handleKeyDown(new KeyboardEvent('keydown', { key: shortcutCode, code: shortcutCode }));
  assert(!npcPanel.isOpen(), 'Expected npc_modal_close_shortcut to close NPC modal');
  assert(game.getActiveSpell(player) === initialSpell, 'Expected Tab not to cycle spell while closing NPC modal');

  // Pressing Tab with NPC modal closed should cycle spell as normal.
  game.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab' }));
  game.update(0.016);
  assert(game.getActiveSpell(player) !== initialSpell, 'Expected Tab to cycle spell when NPC modal is closed');
}

function testCommaAndPeriodCastNovaAndFireball() {
  game.initialize();
  game.startNewRun(true);
  const player = game.state.getPlayer();
  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: SPELL_FIREBALL, name: 'Tome of Fireball' });
  game.consumeInventoryItem(0);
  game.update(0.016);
  player.inventoryData.items.push({ kind: 'spellbook_frostnova', spell: SPELL_FROST_NOVA, name: 'Tome of Frost Nova' });
  game.consumeInventoryItem(0);
  game.update(0.016);

  player.mp = player.maxMp;
  player.moveAngle = Math.PI / 2;
  game.mouse.hasPosition = false;
  game.pendingActions = [];

  game.handleKeyDown(new KeyboardEvent('keydown', { key: ',', code: 'Comma' }));
  assert(game.pendingActions.length === 1 && game.pendingActions[0].type === 'castSpell' && game.pendingActions[0].spell === SPELL_FROST_NOVA,
    'Expected Comma to queue Frost Nova cast');

  player.spellCooldowns[SPELL_FROST_NOVA] = 0;
  game.pendingActions = [];
  game.handleKeyDown(new KeyboardEvent('keydown', { key: '<', code: 'Comma', shiftKey: true }));
  assert(game.pendingActions.length === 1 && game.pendingActions[0].type === 'castSpell' && game.pendingActions[0].spell === SPELL_FROST_NOVA,
    'Expected Shift+Comma (<) to queue Frost Nova cast');

  player.mp = player.maxMp;
  game.pendingActions = [];
  game.handleKeyDown(new KeyboardEvent('keydown', { key: '.', code: 'Period' }));
  assert(game.pendingActions.length === 1 && game.pendingActions[0].type === 'castSpell' && game.pendingActions[0].spell === SPELL_FIREBALL,
    'Expected Period to queue Fireball cast');
  assert(game.pendingActions[0].targetX === null && game.pendingActions[0].targetY === null && Math.abs(game.pendingActions[0].facingAngle - Math.PI / 2) < 1e-6,
    'Expected Fireball without mouse direction to use hero facing angle');

  const floorState = game.state.getFloorState(player.floor);
  floorState.projectiles = [];
  game.update(0.016);
  const facingFireball = floorState.projectiles.find((proj) => proj.projectileType === SPELL_FIREBALL);
  assert(facingFireball && facingFireball.vy > 0 && Math.abs(facingFireball.vx) < 1e-3,
    'Expected Fireball projectile to travel in hero facing direction when no mouse direction is available');

  player.spellCooldowns[SPELL_FIREBALL] = 0;
  player.mp = player.maxMp;
  game.mouse.hasPosition = true;
  game.mouse.x = 400;
  game.mouse.y = 300;
  game.pendingActions = [];
  game.handleKeyDown(new KeyboardEvent('keydown', { key: '>', code: 'Period', shiftKey: true }));
  assert(game.pendingActions.length === 1 && game.pendingActions[0].type === 'castSpell' && game.pendingActions[0].spell === SPELL_FIREBALL,
    'Expected Shift+Period (>) to queue Fireball cast');
  assert(game.pendingActions[0].targetX === 400 + game.renderer.camera.x && game.pendingActions[0].targetY === 300 + game.renderer.camera.y,
    'Expected Fireball with mouse direction to target mouse cursor world coordinates');
}

function testKeyRebindingInSettings() {
  localStorage.removeItem('drpg_key_bindings');
  game.initialize();
  game.startNewRun(true);
  const player = game.state.getPlayer();
  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: 'fireball', name: 'Tome of Fireball' });
  game.consumeInventoryItem(0);
  game.update(0.016);
  player.mp = player.maxMp;

  const listEl = document.getElementById('settingsKeyBindingsList');
  assert(listEl && listEl.children.length > 0, 'Expected settingsKeyBindingsList to render keybinding rows');

  // Rebind castFireball from Period to KeyF via UI button + keydown.
  const fireballRow = Array.from(listEl.children).find((row) => row.textContent.includes('Cast Fireball'));
  assert(fireballRow, 'Expected Cast Fireball row in settingsKeyBindingsList');
  const bindBtn = /** @type {!HTMLButtonElement} */ (fireballRow.querySelector('button'));
  bindBtn.click();
  assert(game.listeningKeyBindActionId === 'castFireball', 'Expected clicking bind button to listen for castFireball');

  game.handleKeyDown(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF' }));
  assert(game.listeningKeyBindActionId === null, 'Expected key press to finish listening');
  assert(game.keyBindings['castFireball'] === 'KeyF', 'Expected castFireball to be rebound to KeyF');

  game.pendingActions = [];
  game.handleKeyDown(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF' }));
  assert(game.pendingActions.length === 1 && game.pendingActions[0].type === 'castSpell' && game.pendingActions[0].spell === 'fireball',
    'Expected rebound key KeyF to cast Fireball');

  const resetBtn = document.getElementById('resetKeyBindingsBtn');
  assert(resetBtn, 'Expected resetKeyBindingsBtn');
  resetBtn.click();
  assert(game.keyBindings['castFireball'] === 'Period', 'Expected Reset Defaults to restore Period for castFireball');
  localStorage.removeItem('drpg_key_bindings');
}

function testComputeScreenType() {
  assert(computeScreenType(390, 844) === ScreenType.STANDING_PHONE, 'Expected portrait phone to be STANDING_PHONE');
  assert(computeScreenType(535, 612) === ScreenType.STANDING_PHONE, 'Expected narrow portrait window to be STANDING_PHONE');
  assert(computeScreenType(844, 390) === ScreenType.LANDSCAPE_PHONE, 'Expected landscape phone to be LANDSCAPE_PHONE');
  assert(computeScreenType(1024, 768) === ScreenType.SMALL_WINDOW, 'Expected 1024x768 to be SMALL_WINDOW');
  assert(computeScreenType(768, 1024) === ScreenType.SMALL_WINDOW_PORTRAIT, 'Expected 768x1024 to be SMALL_WINDOW_PORTRAIT');
  assert(computeScreenType(1440, 900) === ScreenType.WIDE_SCREEN, 'Expected 1440x900 to be WIDE_SCREEN');
}

function testSoundManagerSettingsAndSafeNoOp() {
  const prevUrl = window.location.href;
  const sm = new SoundManager();
  const prevEnabled = sm.enabled;
  const prevMusicEnabled = sm.musicEnabled;
  sm.setEnabled(false);
  assert(sm.enabled === false, 'Expected SoundManager.setEnabled(false) to disable sound');
  assert(localStorage.getItem('drpg_sound_enabled') === 'false', 'Expected localStorage to record disabled sound');
  assert(new URLSearchParams(window.location.search).get('sound') === '0', 'Expected URL param sound=0');
  sm.playSwordSwing();
  sm.playFireball();
  sm.playTownPortal();
  sm.playLearnSpell();
  sm.playLevelUp();

  sm.setMusicEnabled(false);
  assert(sm.musicEnabled === false, 'Expected SoundManager.setMusicEnabled(false) to disable music');
  assert(localStorage.getItem('drpg_music_enabled') === 'false', 'Expected localStorage to record disabled music');
  assert(new URLSearchParams(window.location.search).get('music') === '0', 'Expected URL param music=0');
  sm.setMusicMode('dungeon');
  sm.setMusicMode('town');

  sm.setEnabled(true);
  sm.setMusicEnabled(true);
  assert(sm.enabled === true, 'Expected SoundManager.setEnabled(true) to enable sound');
  assert(sm.musicEnabled === true, 'Expected SoundManager.setMusicEnabled(true) to enable music');
  assert(localStorage.getItem('drpg_sound_enabled') === 'true', 'Expected localStorage to record enabled sound');
  assert(localStorage.getItem('drpg_music_enabled') === 'true', 'Expected localStorage to record enabled music');
  assert(new URLSearchParams(window.location.search).get('sound') === '1', 'Expected URL param sound=1');
  assert(new URLSearchParams(window.location.search).get('music') === '1', 'Expected URL param music=1');
  sm.setMusicEnabled(prevMusicEnabled);
  sm.setEnabled(prevEnabled);
  sm.stopMusic();
  window.history.replaceState({}, '', prevUrl);
}

function testActiveSpellPersistsAcrossReload() {
  const prevSaved = localStorage.getItem('drpg_active_spell');
  game.initialize();
  game.startNewRun(true);
  const player = game.state.getPlayer();
  player.spells.knownSpells = [SPELL_FIREBALL, 'frostnova'];
  game.setActiveSpell(SPELL_FIREBALL);
  game.cycleActiveSpell();
  assert(game.activeSpell === 'frostnova', 'Expected cycleActiveSpell to select frostnova');
  assert(localStorage.getItem('drpg_active_spell') === 'frostnova', 'Expected activeSpell to be saved to localStorage');

  game.activeSpell = game.loadActiveSpell();
  assert(game.getActiveSpell(player) === 'frostnova', 'Expected frostnova to be restored after reload');

  if (prevSaved !== null) {
    localStorage.setItem('drpg_active_spell', prevSaved);
  } else {
    localStorage.removeItem('drpg_active_spell');
  }
}

function testDoubleTapCastsActiveSpell() {
  game.initialize();
  game.startNewRun(true);
  const player = game.state.getPlayer();
  player.inventoryData.items.push({ kind: 'spellbook_fireball', spell: SPELL_FIREBALL, name: 'Tome of Fireball' });
  game.consumeInventoryItem(0);
  game.update(0.016);
  player.mp = player.maxMp;

  const rect = game.renderer.canvas.getBoundingClientRect();
  const clientX = rect.left + 200;
  const clientY = rect.top + 150;
  const makeTouchEvent = () => /** @type {!TouchEvent} */ (/** @type {*} */ ({
    touches: [{ clientX, clientY }],
    preventDefault: () => {}
  }));

  game.pendingActions = [];
  game.handleTouchStart(makeTouchEvent());
  game.handleTouchEnd(/** @type {!TouchEvent} */ (/** @type {*} */ ({ touches: [] })));
  assert(!game.pendingActions.some((a) => a.type === 'castSpell'), 'First tap must not cast spell');

  game.pendingActions = [];
  game.handleTouchStart(makeTouchEvent());
  const castAction = game.pendingActions.find((a) => a.type === 'castSpell');
  assert(
    castAction && castAction.spell === SPELL_FIREBALL &&
      castAction.targetX === 200 + game.renderer.camera.x &&
      castAction.targetY === 150 + game.renderer.camera.y,
    'Double-tap should cast active spell at tapped world coordinates'
  );
}

async function runGameTests() {
  testStartNewRunStartsInTown();
  testStartingWithNoSpells();
  testLearnAndDuplicateSpellbook();
  testCycleActiveSpell();
  testDoorToggleAndLight();
  testMinimapInitialized();
  testPlayerEffectsHud();
  testInventoryUiBindingAndRender();
  testGuestUpdateRevealsMinimap();
  testNewRunStartsMainLoopAndClosesMultiplayerModal();
  testSignedInLoadSaveMigratesAnonymousLocalPlayerIdToEmail();
  testTownNpcsAndTrading();
  testMessageLogCircularBufferMax50Entries();
  testNpcModalCloseShortcutAndEscapeLeavesInventoryOpen();
  testCommaAndPeriodCastNovaAndFireball();
  testKeyRebindingInSettings();
  testComputeScreenType();
  testSoundManagerSettingsAndSafeNoOp();
  testActiveSpellPersistsAcrossReload();
  testDoubleTapCastsActiveSpell();
  await testResolveLocalPlayerIdentityWhenSignedIn();
  await testWalkCharacter();
}

export { runGameTests };
