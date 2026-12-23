/**
 * DRPG — Automated Unit Test Runner (bundled into drpg_test.bundle.js)
 */

import { startGame } from '../src/game.js';
import { runGameTests } from './game_tests.js';
import { runGameStateTests } from './game_state_tests.js';
import { runEngineTests } from './engine_tests.js';
import { runGameEngineTests } from './game_engine_tests.js';
import { runGameBalanceTests } from './game_balance_tests.js';
import { runMultiplayerTests } from './multiplayer_tests.js';
import { runPseudoRandomGeneratorTests } from './pseudo_random_generator_tests.js';
import { runLootTests } from './loot_tests.js';
import { runAssetTests } from './asset_tests.js';

async function runDRPGTests() {
  runAssetTests();
  runPseudoRandomGeneratorTests();
  runLootTests();
  runGameStateTests();
  runEngineTests();
  runGameEngineTests();
  runGameBalanceTests();
  runMultiplayerTests();
  await runGameTests();
  return 'DRPG_TEST_PASS';
}

window.runDRPGTests = runDRPGTests;
startGame(false);

function installTestButton() {
  if (!location.search.includes('test=auto')) {
    return;
  }
  const btn = document.createElement('button');
  btn.id = 'runTestsBtn';
  btn.className = 'hud-btn';
  btn.textContent = 'Run Tests';
  btn.style.cssText = 'background:#b91c1c;border-color:#ef4444;color:#ffffff;';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Running Tests...';
    try {
      const result = await runDRPGTests();
      btn.textContent = result;
      btn.style.background = '#15803d';
      btn.style.borderColor = '#22c55e';
    } catch (err) {
      console.error(err);
      btn.textContent = 'DRPG_TEST_FAIL';
      btn.style.borderColor = '#ef4444';
    } finally {
      btn.disabled = false;
    }
  });
  const saveBtn = document.getElementById('saveBtn');
  if (saveBtn && saveBtn.parentNode) {
    saveBtn.parentNode.insertBefore(btn, saveBtn);
  } else {
    document.body.appendChild(btn);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', installTestButton);
} else {
  installTestButton();
}
