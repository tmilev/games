/**
 * DRPG — PseudoRandomGenerator Unit Tests
 */

import { PseudoRandomGenerator } from '../src/pseudo_random_generator.js';
import { assert } from './test_utilities.js';

function testPseudoRandomGenerator() {
  const a = new PseudoRandomGenerator(42, 0x6D2B79F5);
  const b = new PseudoRandomGenerator(42, 0x6D2B79F5);
  for (let i = 0; i < 5; i++) {
    const va = a.next();
    const vb = b.next();
    assert(va === vb, 'Expected identical sequence for identical seed and increment');
    assert(va >= 0 && va < 1, 'Expected next() in [0, 1)');
  }

  for (let i = 0; i < 20; i++) {
    const n = a.int(5, 10);
    assert(n >= 5 && n <= 10 && Number.isInteger(n), 'Expected int(5, 10) in [5, 10]');
  }

  const saved = a.serialize();
  const restored = PseudoRandomGenerator.deserialize(saved);
  assert(a.next() === restored.next(), 'Expected deserialized PRNG to continue exact sequence');

  const s1 = new PseudoRandomGenerator(99, 0x6D2B79F5).shuffle(['a', 'b', 'c', 'd', 'e']);
  const s2 = new PseudoRandomGenerator(99, 0x6D2B79F5).shuffle(['a', 'b', 'c', 'd', 'e']);
  assert(s1.join(',') === s2.join(','), 'Expected deterministic shuffle for identical seed');
  assert(s1.slice().sort().join(',') === 'a,b,c,d,e', 'Expected shuffle to preserve all elements');
}

export function runPseudoRandomGeneratorTests() {
  testPseudoRandomGenerator();
}
