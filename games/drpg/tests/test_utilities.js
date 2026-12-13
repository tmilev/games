/**
 * DRPG — Shared Test Utilities
 */

export function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function assertJsonEquals(actual, expected, label, path = '') {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr === expectedStr) {
    return;
  }
  if (actual && expected && typeof actual === 'object' && typeof expected === 'object' && !Array.isArray(actual) && !Array.isArray(expected)) {
    const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
    for (const k of keys) {
      if (JSON.stringify(actual[k]) !== JSON.stringify(expected[k])) {
        assertJsonEquals(actual[k], expected[k], label, path ? `${path}.${k}` : k);
        return;
      }
    }
  }
  console.error(`${label} diff at "${path || '<root>'}":\n  actual:   ${String(actualStr).slice(0, 200)}\n  expected: ${String(expectedStr).slice(0, 200)}`);
  assert(false, label);
}
