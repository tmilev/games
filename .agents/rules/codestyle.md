# Code Style Rules

## 1. Braces & Control Flow (All Languages: JS, C++, etc.)
- Use explicit curly braces `{ ... }` for all control flow blocks (`if`, `else`, `for`, `while`, `do-while`, `switch` cases), even for single-line statements or early returns.
- Avoid brace-less `if (condition) return;` or `if (condition) doSomething();` across any file in this repository (JavaScript, C++, Bash, etc.).

### Good (JavaScript):
```javascript
if (x > 0) {
  return true;
}

if (!element) {
  doCleanup();
}
```

### Good (C++):
```cpp
if (x > 0) {
  return true;
}

if (str.empty()) {
  return "";
}

for (int i = 0; i < count; ++i) {
  process(i);
}
```

### Discouraged:
```cpp
if (x > 0) return true;

if (!element)
  doCleanup();
```

## 2. Dependencies & External Scripts
- **Strictly zero external dependencies**:
  - No remote scripts (`<script src="https://...">`).
  - No remote stylesheets or web fonts (Google Fonts, FontAwesome, Bootstrap, Tailwind, etc.).
  - No npm modules or build tools unless explicitly requested by the user.
- Use only native browser APIs (Vanilla JavaScript, DOM, HTML5 drag-and-drop, Canvas, `localStorage`, `history.replaceState`).
- Use Unicode characters or SVG for symbols (`♠`, `♥`, `♣`, `♦`, `+`, `−`, etc.).

## 3. DOM Manipulation & Safety (No innerHTML)
- **NEVER use `.innerHTML`**. It is banned by strict compiler, security (XSS prevention), and linter rules (e.g., Closure Compiler, Trusted Types).
- **ALWAYS** construct elements explicitly using `document.createElement(...)`, `document.createTextNode(...)`, `element.textContent`, `element.appendChild(...)`, or dedicated DOM helper functions.
- To clear an element's children, use `element.textContent = ''` or a loop with `element.removeChild(...)` rather than `element.innerHTML = ''`.

### Good:
```javascript
const card = document.createElement('div');
card.className = 'card';
const span = document.createElement('span');
span.textContent = '♠';
card.appendChild(span);

// Clearing container:
container.textContent = '';
```

### Forbidden:
```javascript
card.innerHTML = `<span class="suit">♠</span>`;
container.innerHTML = '';
```

## 4. C++ Conventions: Avoid Lambdas
- **Avoid C++ lambdas** (`[&](...) { ... }`), especially for capturing local state as an ad-hoc function.
- Prefer explicit member functions on classes/structs or static helper functions in anonymous namespaces. Encapsulate state inside dedicated objects rather than capturing variables in nested lambdas.

## 5. C++ Conventions: Avoid Excessive Use of `auto`
- **Avoid excessive or opaque use of `auto`**:
  - Do not use `auto` when the concrete type conveys critical semantic meaning to the reader. For example:
    - `auto& arr = elem.asArray();` is discouraged because readers cannot tell at a glance what container type `arr` is or what methods it supports (`clear()`, `push_back()`, etc.).
    - Prefer explicit types: `JsonArray& arr = elem.asArray();` or `JsonObject& obj = elem.asObject();`.
  - Reserve `auto` primarily for verbose iterator types (`for (JsonObject::const_iterator it = ...)` -> `for (auto it = ...)`) or when the type is already explicitly written on the right-hand side of the initialization (e.g., `auto parser = std::make_unique<Parser>(...);`).

## 6. C++ Conventions: Explicit `this->` Pointers
- **ALWAYS use explicit `this->`** when accessing member variables or member functions within class methods (e.g. `this->data_`, `this->isArray()`, `this->clear()`).
- This makes member access immediately obvious at call sites and maintains consistency across the author's C++ codebases.

## 7. Formatting
- 2-space indentation.
- Semicolons are required.
- Clear, readable variable and function names.
