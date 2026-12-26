/**
 * DRPG — Pseudorandom Number Generator
 * Seedable Mulberry32 PRNG for deterministic or randomized gameplay rolls.
 */

export class PseudoRandomGenerator {
  /**
   * @param {?number} seed
   * @param {?number} increment
   */
  constructor(seed, increment) {
    if (seed === null || seed === undefined) {
      this.state = (Date.now() ^ (Math.random() * 0x100000000)) >>> 0;
    } else {
      this.state = seed >>> 0;
    }

    if (increment === null || increment === undefined) {
      this.increment = ((Date.now() ^ (Math.random() * 0x100000000)) | 1) >>> 0;
    } else {
      // Ensure odd increment to preserve full 2^32 period
      this.increment = (increment | 1) >>> 0;
    }
  }

  /**
   * Returns a float in [0, 1).
   * @returns {number}
   */
  next() {
    this.state = (this.state + this.increment) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Returns an integer in [min, max] inclusive.
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /**
   * Returns true with the given probability in [0, 1].
   * @param {number} probability
   * @returns {boolean}
   */
  chance(probability) {
    return this.next() < probability;
  }

  /**
   * Picks a random element from a non-empty array.
   * @template T
   * @param {!Array<T>} array
   * @return {T}
   */
  pick(array) {
    if (array.length === 0) {
      throw new Error('pick requires a non-empty array');
    }
    return array[Math.floor(this.next() * array.length)];
  }

  /**
   * Selects a random item from `[value, weight]` pairs proportional to their weights.
   * @template T
   * @param {!Array<!Array<T|number>>} pairs Non-empty array of pairs.
   * @return {T}
   */
  weightedPick(pairs) {
    let totalWeight = 0;
    for (const pair of pairs) {
      if (pair[1] < 0) {
        throw new Error(`weightedPick received negative weight: ${pair[1]}`);
      }
      totalWeight += pair[1];
    }
    if (totalWeight <= 0) {
      throw new Error('weightedPick requires positive total weight');
    }
    let roll = this.next() * totalWeight;
    for (const [value, weight] of pairs) {
      if (roll < weight) {
        return /** @type {T} */ (value);
      }
      roll -= weight;
    }
    return pairs[pairs.length - 1][0]; // Fallback in case of rounding errors
  }

  /**
   * Shuffles `array` in place using Fisher-Yates and returns it.
   * @template T
   * @param {!Array<T>} array
   * @return {!Array<T>}
   */
  shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = array[i];
      array[i] = array[j];
      array[j] = tmp;
    }
    return array;
  }

  /**
   * Serializes the generator state and increment for savegames.
   * @returns {{ state: number, increment: number }}
   */
  serialize() {
    return {
      state: this.state,
      increment: this.increment
    };
  }

  /**
   * Restores a PseudoRandomGenerator from serialized data.
   * @param {?{ state: (number|undefined), increment: (number|undefined) }=} data
   * @returns {!PseudoRandomGenerator}
   */
  static deserialize(data) {
    if (!data) {
      return new PseudoRandomGenerator(null, null);
    }
    return new PseudoRandomGenerator(data.state ?? null, data.increment ?? null);
  }
}
