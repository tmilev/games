/**
 * DRPG — PlayerAction (abstract, browser-independent single player action)
 */
export class PlayerAction {
  /**
   * @param {{
   *   type: string,
   *   timestamp: (number|undefined),
   *   locationX: (?number|undefined),
   *   locationY: (?number|undefined),
   *   facingAngle: (?number|undefined),
   *   moveX: (number|undefined),
   *   moveY: (number|undefined),
   *   moveTarget: (?{ x: number, y: number }|undefined),
   *   isMaintainingDesignatedMoveTarget: (boolean|undefined),
   *   framesSinceMoveInput: (number|undefined),
   *   targetX: (?number|undefined),
   *   targetY: (?number|undefined),
   *   index: (?number|undefined),
   *   slot: (?string|undefined),
   *   spell: (?string|undefined),
   *   metadata: (?Object|undefined)
   * }} opts
   */
  constructor({
    type,
    timestamp = 0,
    locationX = null,
    locationY = null,
    facingAngle = null,
    moveX = 0,
    moveY = 0,
    moveTarget = null,
    isMaintainingDesignatedMoveTarget = false,
    framesSinceMoveInput = 0,
    targetX = null,
    targetY = null,
    index = null,
    slot = null,
    spell = null,
    metadata = null
  }) {
    /** @type {string} */
    this.type = type;
    /** @type {number} */
    this.timestamp = timestamp;
    /** @type {?number} */
    this.locationX = locationX;
    /** @type {?number} */
    this.locationY = locationY;
    /** @type {?number} */
    this.facingAngle = facingAngle;
    /** @type {number} */
    this.moveX = moveX;
    /** @type {number} */
    this.moveY = moveY;
    /** @type {{ x: number, y: number } | null} */
    this.moveTarget = moveTarget;
    /** @type {boolean} */
    this.isMaintainingDesignatedMoveTarget = isMaintainingDesignatedMoveTarget;
    /** @type {number} */
    this.framesSinceMoveInput = framesSinceMoveInput;
    /** @type {?number} */
    this.targetX = targetX;
    /** @type {?number} */
    this.targetY = targetY;
    /** @type {?number} */
    this.index = index;
    /** @type {?string} */
    this.slot = slot;
    /** @type {?string} */
    this.spell = spell;
    /** @type {?Object} */
    this.metadata = metadata;
  }
}
