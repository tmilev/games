/**
 * DRPG — PlayerInput (abstract, browser-independent per-player input state)
 */
export class PlayerInput {
  /**
   * @param {!Object} [opts]
   * @param {number} [opts.moveX]
   * @param {number} [opts.moveY]
   * @param {boolean} [opts.attackMelee]
   * @param {boolean} [opts.castSpell]
   * @param {{ x: number, y: number } | null} [opts.moveTarget]
   * @param {boolean} [opts.isPointerDown]
   * @param {number} [opts.framesSinceMoveInput]
   */
  constructor({
    moveX = 0,
    moveY = 0,
    attackMelee = false,
    castSpell = false,
    moveTarget = null,
    isPointerDown = false,
    framesSinceMoveInput = 0
  } = {}) {
    /** @type {number} */
    this.moveX = moveX;
    /** @type {number} */
    this.moveY = moveY;
    /** @type {boolean} */
    this.attackMelee = attackMelee;
    /** @type {boolean} */
    this.castSpell = castSpell;
    /** @type {{ x: number, y: number } | null} */
    this.moveTarget = moveTarget;
    /** @type {boolean} */
    this.isPointerDown = isPointerDown;
    /** @type {number} */
    this.framesSinceMoveInput = framesSinceMoveInput;
  }
}
