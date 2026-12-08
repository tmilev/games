/**
 * DRPG — Shared Test Utilities
 */

export function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

const originalRequestAnimationFrame = window.requestAnimationFrame.bind(window);
let simulatedTimestamp = performance.now();
window.requestAnimationFrame = (callback) => {
  if (document.hidden) {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      simulatedTimestamp += 16;
      callback(simulatedTimestamp);
    };
    channel.port2.postMessage(null);
    return 0;
  }
  return originalRequestAnimationFrame(callback);
};

export function waitFrames(count) {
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
