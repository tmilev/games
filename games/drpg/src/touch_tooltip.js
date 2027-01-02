/**
 * Long-press touch tooltip popover for elements with a `title` attribute.
 */

const LONG_PRESS_DELAY_MS = 380;
const MOVE_CANCEL_THRESHOLD_PX = 10;
const POPOVER_MARGIN_PX = 8;
const POPOVER_OFFSET_PX = 18;

/**
 * Walks up from `target` to find the nearest element with a non-empty `title`.
 * @param {?EventTarget} target
 * @return {?HTMLElement}
 */
function findTitleElement(target) {
  let node = target instanceof Element ? target : null;
  while (node) {
    if (node instanceof HTMLElement) {
      const title = node.getAttribute('title');
      if (title && title.trim().length > 0) {
        return node;
      }
    }
    node = node.parentElement;
  }
  return null;
}

class TouchTooltipManager {
  constructor() {
    /** @type {?HTMLElement} */
    this.popoverElement = null;
    /** @type {?number} */
    this.pressTimer = null;
    /** @type {?HTMLElement} */
    this.activeTarget = null;
    /** @type {number} */
    this.startX = 0;
    /** @type {number} */
    this.startY = 0;
    /** @type {boolean} */
    this.shownDuringTouch = false;
    /** @type {boolean} */
    this.isBound = false;
  }

  /**
   * Attaches global touch listeners to show a tooltip popover on long-press.
   */
  initialize() {
    if (this.isBound || typeof document === 'undefined') {
      return;
    }
    this.isBound = true;
    const element = /** @type {!HTMLElement} */ (document.createElement('div'));
    element.id = 'touchTooltipPopover';
    element.className = 'touch-tooltip-popover hidden';
    element.setAttribute('role', 'tooltip');
    document.body.appendChild(element);
    this.popoverElement = element;

    document.addEventListener('touchstart', this.onTouchStart.bind(this), { capture: true, passive: false });
    document.addEventListener('touchmove', this.onTouchMove.bind(this), { capture: true, passive: true });
    document.addEventListener('touchend', this.onTouchEnd.bind(this), { capture: true, passive: false });
    document.addEventListener('touchcancel', this.onTouchEnd.bind(this), { capture: true, passive: false });
    document.addEventListener('contextmenu', this.onContextMenu.bind(this), { capture: true });
  }

  /** @param {!Event} event */
  onTouchStart(event) {
    const touchEvent = /** @type {!TouchEvent} */ (event);
    this.clearTimer();
    this.shownDuringTouch = false;
    if (this.isPopoverVisible()) {
      this.hidePopover();
      touchEvent.preventDefault();
      touchEvent.stopPropagation();
      return;
    }
    if (!touchEvent.touches || touchEvent.touches.length !== 1) {
      return;
    }
    const target = findTitleElement(touchEvent.target);
    if (!target) {
      return;
    }
    const touch = touchEvent.touches[0];
    this.activeTarget = target;
    this.startX = touch.clientX;
    this.startY = touch.clientY;
    this.pressTimer = setTimeout(this.onLongPressTriggered.bind(this), LONG_PRESS_DELAY_MS);
  }

  /** @param {!Event} event */
  onTouchMove(event) {
    if (this.pressTimer === null) {
      return;
    }
    const touchEvent = /** @type {!TouchEvent} */ (event);
    if (!touchEvent.touches || touchEvent.touches.length !== 1) {
      this.clearTimer();
      return;
    }
    const touch = touchEvent.touches[0];
    const distance = Math.hypot(touch.clientX - this.startX, touch.clientY - this.startY);
    if (distance > MOVE_CANCEL_THRESHOLD_PX) {
      this.clearTimer();
    }
  }

  /** @param {!Event} event */
  onTouchEnd(event) {
    this.clearTimer();
    if (this.shownDuringTouch) {
      event.preventDefault();
      this.shownDuringTouch = false;
    }
    this.activeTarget = null;
  }

  /** @param {!Event} event */
  onContextMenu(event) {
    if (this.shownDuringTouch || this.isPopoverVisible()) {
      event.preventDefault();
    }
  }

  onLongPressTriggered() {
    this.pressTimer = null;
    if (!this.activeTarget) {
      return;
    }
    const text = this.activeTarget.getAttribute('title');
    if (!text) {
      return;
    }
    this.shownDuringTouch = true;
    this.showPopover(text, this.startX, this.startY);
  }

  /**
   * @param {string} text
   * @param {number} x
   * @param {number} y
   */
  showPopover(text, x, y) {
    if (!this.popoverElement) {
      return;
    }
    this.popoverElement.textContent = text;
    this.popoverElement.classList.remove('hidden');

    const rect = this.popoverElement.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let left = x - rect.width / 2;
    if (left < POPOVER_MARGIN_PX) {
      left = POPOVER_MARGIN_PX;
    } else if (left + rect.width > viewportWidth - POPOVER_MARGIN_PX) {
      left = Math.max(POPOVER_MARGIN_PX, viewportWidth - rect.width - POPOVER_MARGIN_PX);
    }

    let top = y - rect.height - POPOVER_OFFSET_PX;
    if (top < POPOVER_MARGIN_PX) {
      top = y + POPOVER_OFFSET_PX;
    }
    if (top + rect.height > viewportHeight - POPOVER_MARGIN_PX) {
      top = Math.max(POPOVER_MARGIN_PX, viewportHeight - rect.height - POPOVER_MARGIN_PX);
    }

    this.popoverElement.style.left = `${Math.round(left)}px`;
    this.popoverElement.style.top = `${Math.round(top)}px`;
  }

  hidePopover() {
    if (this.popoverElement) {
      this.popoverElement.classList.add('hidden');
    }
  }

  /** @return {boolean} */
  isPopoverVisible() {
    return Boolean(this.popoverElement && !this.popoverElement.classList.contains('hidden'));
  }

  clearTimer() {
    if (this.pressTimer !== null) {
      clearTimeout(this.pressTimer);
      this.pressTimer = null;
    }
  }
}

export const touchTooltip = new TouchTooltipManager();
