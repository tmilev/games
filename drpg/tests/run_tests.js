/**
 * DRPG — Automated Unit Test Suite (bundled into drpg_test.bundle.js)
 */

import { DRPGGame } from '../src/game.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function testStartingWithNoSpells() {
  const g = new DRPGGame();
  g.startNewRun();
  assert(g.player.knownSpells.length === 0, 'Expected 0 starting spells');
  assert(document.getElementById('spellBtn').classList.contains('hidden'), 'spellBtn should be hidden');
}

function testLearnAndDuplicateSpellbook() {
  const g = new DRPGGame();
  g.startNewRun();
  g.player.inventory.push({ kind: 'spellbook_fireball', spell: 'fireball', name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  assert(g.player.activeSpell === 'fireball', 'Expected fireball active');
  assert(!document.getElementById('spellBtn').classList.contains('hidden'), 'spellBtn should be visible');

  g.player.inventory.push({ kind: 'spellbook_fireball', spell: 'fireball', name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  assert(g.player.inventory.length === 1, 'Duplicate spellbook should stay in inventory');
}

function testCycleActiveSpell() {
  const g = new DRPGGame();
  g.startNewRun();
  g.player.inventory.push({ kind: 'spellbook_fireball', spell: 'fireball', name: 'Tome of Fireball' });
  g.consumeInventoryItem(0);
  g.player.inventory.push({ kind: 'spellbook_frostnova', spell: 'frostnova', name: 'Tome of Frost Nova' });
  g.consumeInventoryItem(0);
  assert(!document.getElementById('cycleSpellBtn').classList.contains('hidden'), 'cycleSpellBtn should be visible');
  g.cycleActiveSpell();
  assert(g.player.activeSpell === 'frostnova', 'Expected frostnova after cycle');
}

function testDoorToggleAndLight() {
  const g = new DRPGGame();
  g.startNewRun();
  const door = g.map.objects.find((o) => o.kind === 'door');
  assert(door && !door.isOpen, 'Expected closed door in test dungeon');
  g.player.x = door.x - 48;
  g.player.y = door.y;
  g.closeNearbyDoors();
  assert(door.isOpen && !door.solid && !door.blocksLight, 'Expected door to open');
}

function waitFrames(count) {
  return new Promise((resolve) => {
    let remaining = count;
    function tick() {
      remaining -= 1;
      if (remaining <= 0) {
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  });
}

async function testWalkCharacter() {
  const g = new DRPGGame();
  g.startNewRun();
  const door = g.map.objects.find((o) => o.kind === 'door');
  assert(door && !door.isOpen, 'Expected closed door in test dungeon');
  const startX = g.player.x;
  g.keys['d'] = true;
  for (let frame = 0; frame < 180; frame += 1) {
    await waitFrames(1);
    if (Math.hypot(door.x - g.player.x, door.y - g.player.y) < 56) {
      break;
    }
  }
  g.keys['d'] = false;
  assert(g.player.x > startX, `Expected player.x (${g.player.x}) to increase from ${startX}`);
  g.closeNearbyDoors();
  assert(door.isOpen && !door.solid && !door.blocksLight, 'Expected player to walk to door and open it');
}

async function runDRPGTests() {
  testStartingWithNoSpells();
  testLearnAndDuplicateSpellbook();
  testCycleActiveSpell();
  testDoorToggleAndLight();
  await testWalkCharacter();
  return 'DRPG_TEST_PASS';
}

window.runDRPGTests = runDRPGTests;

function installTestButton() {
  if (document.getElementById('drpgRunTestsBtn')) {
    return;
  }
  const btn = document.createElement('button');
  btn.id = 'drpgRunTestsBtn';
  btn.textContent = 'Run DRPG Tests';
  btn.style.position = 'fixed';
  btn.style.top = '12px';
  btn.style.right = '12px';
  btn.style.zIndex = '9999';
  btn.style.padding = '8px 14px';
  btn.style.background = '#1e293b';
  btn.style.color = '#f8fafc';
  btn.style.border = '1px solid #475569';
  btn.style.borderRadius = '6px';
  btn.style.fontFamily = 'monospace';
  btn.style.fontSize = '13px';
  btn.style.cursor = 'pointer';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Running Tests...';
    try {
      const result = await runDRPGTests();
      btn.textContent = result;
      btn.style.borderColor = '#22c55e';
    } catch (err) {
      console.error(err);
      btn.textContent = 'DRPG_TEST_FAIL';
      btn.style.borderColor = '#ef4444';
    } finally {
      btn.disabled = false;
    }
  });
  document.body.appendChild(btn);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', installTestButton);
} else {
  installTestButton();
}
