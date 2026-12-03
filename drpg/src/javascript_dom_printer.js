/**
 * DRPG — JavaScript DOM Printer
 * Converts JavaScript function objects into syntax-highlighted DOM elements.
 */

const TOKEN_REGEX = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b(?:function|const|let|var|return|if|else|for|while|true|false|null|undefined|new)\b|\b\d+(?:\.\d+)?\b)/g;

const KEYWORD_SET = new Set([
  'function', 'const', 'let', 'var', 'return', 'if', 'else',
  'for', 'while', 'true', 'false', 'null', 'undefined', 'new'
]);

/**
 * Returns a CSS color for a syntax token, or null for plain text.
 * @param {string} token
 * @returns {string | null}
 */
function getTokenColor(token) {
  if (token.startsWith('//') || token.startsWith('/*')) {
    return '#64748b';
  }
  if (token.startsWith("'") || token.startsWith('"') || token.startsWith('`')) {
    return '#fbbf24';
  }
  if (KEYWORD_SET.has(token)) {
    return '#60a5fa';
  }
  if (/^\d/.test(token)) {
    return '#4ade80';
  }
  return null;
}

/**
 * Converts a function object into a syntax-highlighted <pre> DOM element.
 * @param {Function} fn
 * @param {string} [className]
 * @returns {HTMLPreElement}
 */
export function functionToDomElement(fn, className = '') {
  const pre = document.createElement('pre');
  if (className) {
    pre.className = className;
  }
  const source = typeof fn === 'function' ? fn.toString() : String(fn);

  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;
  let match = TOKEN_REGEX.exec(source);
  while (match !== null) {
    if (match.index > lastIndex) {
      pre.appendChild(document.createTextNode(source.slice(lastIndex, match.index)));
    }
    const token = match[0];
    const color = getTokenColor(token);
    if (color) {
      const span = document.createElement('span');
      span.style.color = color;
      span.textContent = token;
      pre.appendChild(span);
    } else {
      pre.appendChild(document.createTextNode(token));
    }
    lastIndex = match.index + token.length;
    match = TOKEN_REGEX.exec(source);
  }
  if (lastIndex < source.length) {
    pre.appendChild(document.createTextNode(source.slice(lastIndex)));
  }
  return pre;
}
