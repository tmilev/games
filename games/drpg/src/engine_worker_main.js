/**
 * DRPG — Web Worker Entry Point
 */
import { EngineWorkerHost } from './engine_worker_host.js';

const host = new EngineWorkerHost((msg) => self.postMessage(msg));

self.addEventListener('message', /** @param {!Event} event */ (event) => {
  const messageEvent = /** @type {!MessageEvent} */ (event);
  host.handleMessage(/** @type {!Object} */ (messageEvent.data));
});
