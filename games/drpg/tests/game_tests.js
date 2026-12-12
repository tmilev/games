/**
 * DRPG — Game Integration Tests
 */

import { game } from '../src/game.js';
import { assert } from './test_utilities.js';

function testStartingWithNoSpells() {
  game.initialize();
  game.startNewRun();
  const g = game;
  assert(g.player.knownSpells.length === 0, 'Expected 0 starting spells');
  assert(document.getElementById('spellBtn').classList.contains('hidden'), 'spellBtn should be hidden');
}

function testLearnAndDuplicateSpellbook() {
  game.initialize();
  game.startNewRun();
  const g = game;
  g.player.inventory.push({ kind: 'spellbook_fireball', spell: 'fireball', name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  assert(g.player.activeSpell === 'fireball', 'Expected fireball active');
  assert(!document.getElementById('spellBtn').classList.contains('hidden'), 'spellBtn should be visible');

  g.player.inventory.push({ kind: 'spellbook_fireball', spell: 'fireball', name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  assert(g.player.inventory.length === 1, 'Duplicate spellbook should stay in inventory');
}

function testCycleActiveSpell() {
  game.initialize();
  game.startNewRun();
  const g = game;
  g.player.inventory.push({ kind: 'spellbook_fireball', spell: 'fireball', name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  g.player.inventory.push({ kind: 'spellbook_frostnova', spell: 'frostnova', name: 'Tome of Frost Nova' });
  g.consumeInventoryItem(0);
  assert(!document.getElementById('cycleSpellBtn').classList.contains('hidden'), 'cycleSpellBtn should be visible');
  g.cycleActiveSpell();
  assert(g.player.activeSpell === 'frostnova', 'Expected frostnova after cycle');
}

function testDoorToggleAndLight() {
  game.initialize();
  game.startNewRun();
  const g = game;
  const door = g.map.objects.find((o) => o.kind === 'door');
  assert(door && !door.isOpen, 'Expected closed door in test dungeon');
  g.player.x = door.x - 48;
  g.player.y = door.y;
  g.closeNearbyDoors();
  assert(door.isOpen && !door.solid && !door.blocksLight, 'Expected door to open');
}

async function testWalkCharacter() {
  game.initialize();
  game.startNewRun();
  const g = game;
  const door = g.map.objects.find((o) => o.kind === 'door');
  assert(door && !door.isOpen, 'Expected closed door in test dungeon');
  const startX = g.player.x;
  g.keys['d'] = true;
  for (let frame = 0; frame < 180; frame += 1) {
    g.update(0.016);
    if (Math.hypot(door.x - g.player.x, door.y - g.player.y) < 56) {
      break;
    }
  }
  g.keys['d'] = false;
  assert(g.player.x > startX, `Expected player.x (${g.player.x}) to increase from ${startX}`);
  g.closeNearbyDoors();
  assert(door.isOpen && !door.solid && !door.blocksLight, 'Expected player to walk to door and open it');
}

function testMinimapInitialized() {
  game.initialize();
  game.startNewRun();
  game.minimapCanvas = null;
  game.renderMinimap();
  assert(game.minimapCanvas !== null, 'Expected renderMinimap() to initialize minimapCanvas');
}

async function runGameTests() {
  testStartingWithNoSpells();
  testLearnAndDuplicateSpellbook();
  testCycleActiveSpell();
  testDoorToggleAndLight();
  testMinimapInitialized();
  await testWalkCharacter();
}

export { runGameTests };
