/**
 * DRPG — PlayerInput (abstract, browser-independent per-player input state)
 */
export class PlayerInput {
  /**
   * @param {{
   *   moveX: (number|undefined),
   *   moveY: (number|undefined),
   *   attackMelee: (boolean|undefined),
   *   castSpell: (boolean|undefined),
   *   moveTarget: (?{ x: number, y: number }|undefined),
   *   isPointerDown: (boolean|undefined),
   *   framesSinceMoveInput: (number|undefined)
   * }=} opts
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
