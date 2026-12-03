/**
 * DRPG — Automated Unit Test Runner (bundled into drpg_test.bundle.js)
 */

import { runGameTests } from './game_tests.js';
import { runPseudoRandomGeneratorTests } from './pseudo_random_generator_tests.js';
import { runLootTests } from './loot_tests.js';
import { runAssetTests } from './asset_tests.js';

async function runDRPGTests() {
  runAssetTests();
  runPseudoRandomGeneratorTests();
  runLootTests();
  await runGameTests();
  return 'DRPG_TEST_PASS';
}

window.runDRPGTests = runDRPGTests;

function installTestButton() {
  if (!location.search.includes('test=auto')) {
    return;
  }
  const btn = document.createElement('button');
  btn.id = 'runTestsBtn';
  btn.textContent = 'Run Tests';
  btn.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:9999;padding:8px 14px;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:6px;cursor:pointer;font:600 12px/1 system-ui,sans-serif;';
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
