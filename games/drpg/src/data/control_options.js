/**
 * DRPG — Control Options
 * Configurable keyboard and input behavior flags.
 */

export const CONTROL_OPTIONS = {
  npc_modal_close_shortcut: 'Tab'
};

/** @const {!Array<{ id: string, label: string, defaultCode: string }>} */
export const KEY_BINDING_DEFS = [
  { id: 'moveUp', label: 'Move Up', defaultCode: 'KeyW' },
  { id: 'moveDown', label: 'Move Down', defaultCode: 'KeyS' },
  { id: 'moveLeft', label: 'Move Left', defaultCode: 'KeyA' },
  { id: 'moveRight', label: 'Move Right', defaultCode: 'KeyD' },
  { id: 'attack', label: 'Attack / Stand & Slash', defaultCode: 'Space' },
  { id: 'drinkPotion', label: 'Drink Health Potion', defaultCode: 'KeyQ' },
  { id: 'drinkManaPotion', label: 'Drink Mana Potion', defaultCode: 'KeyR' },
  { id: 'cycleSpell', label: 'Switch Active Spell', defaultCode: 'Tab' },
  { id: 'castNova', label: 'Cast Frost Nova', defaultCode: 'Comma' },
  { id: 'castFireball', label: 'Cast Fireball', defaultCode: 'Period' },
  { id: 'interact', label: 'Talk / Read / Lever', defaultCode: 'KeyE' },
  { id: 'toggleDoor', label: 'Open / Close Doors', defaultCode: 'KeyC' },
  { id: 'toggleInventory', label: 'Toggle Inventory', defaultCode: 'KeyI' },
  { id: 'focusChat', label: 'Open Chat', defaultCode: 'Enter' }
];

/** @const {!Object<string, string>} */
export const DEFAULT_KEY_BINDINGS = (() => {
  const map = {};
  for (let i = 0; i < KEY_BINDING_DEFS.length; i++) {
    const def = KEY_BINDING_DEFS[i];
    map[def.id] = def.defaultCode;
  }
  return map;
})();

/**
 * Formats a KeyboardEvent `code` into a short readable label.
 * @param {string} code
 * @return {string}
 */
export function formatKeyCode(code) {
  if (!code) {
    return 'Unbound';
  }
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3);
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  const labels = {
    'Space': 'Space',
    'Tab': 'Tab',
    'Enter': 'Enter',
    'Comma': ',',
    'Period': '.',
    'Slash': '/',
    'Backslash': '\\',
    'Semicolon': ';',
    'Quote': "'",
    'BracketLeft': '[',
    'BracketRight': ']',
    'Minus': '-',
    'Equal': '=',
    'Backquote': '`',
    'ArrowUp': 'Up',
    'ArrowDown': 'Down',
    'ArrowLeft': 'Left',
    'ArrowRight': 'Right'
  };
  return labels[code] || code;
}
