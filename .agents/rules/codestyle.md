# Code Style Rules

This document establishes the official code style conventions for the repository across all languages and modules.

---

## 1. General Code Style

### Braces & Control Flow (All Languages: JS, C++, Bash)
- **Always** use explicit curly braces `{ ... }` for all control flow blocks (`if`, `else`, `for`, `while`, `do-while`, `switch` cases), even for single-line statements or early returns.
- **Never** write brace-less single-line statements (`if (condition) return;` or `if (condition) doSomething();`).

```cpp
// Good
if (x > 0) {
  return true;
}

// Discouraged
if (x > 0) return true;
```

### Naming Conventions
- Avoid cryptic or single-word abbreviations (e.g., prefer `current` and `end` over `cur` or `objIt`; prefer `arrayIndex` over `idx`). When in doubt, don't abbreviate.
- Use clear, self-documenting variable and function names.
- **Explicit `this->` for C++ class members**: Always prefix member variable accesses and member method calls with `this->` (e.g., `this->clientFd_`, `this->sendSimpleResponse(...)`) so class members stand out clearly from locals and global functions in editors.
- **Unit test file naming (`*_test.cpp`)**: Name C++ unit test files `<module>_test.cpp` (e.g., `auth_test.cpp`, `database_test.cpp`, `json_test.cpp`) rather than `test_<module>.cpp`, so each test file sorts right next to its implementation file in `ls` and file explorers.

### Formatting
- 2-space indentation across all files.
- Semicolons are required where applicable (C++, JavaScript).
- Files must end with a trailing newline.

---

## 2. Games Code Style (Web Platform & Architecture)

### Zero External Dependencies
- **Strictly zero external dependencies**:
  - No remote scripts (`<script src="https://...">`).
  - No remote stylesheets or web fonts (Google Fonts, FontAwesome, Bootstrap, Tailwind, etc.).
  - No npm packages or runtime build tooling unless explicitly requested.
- Use only native browser APIs (Vanilla JavaScript, DOM, HTML5 Canvas, drag-and-drop, `localStorage`, `history.replaceState`).
- Use Unicode characters or inline SVG for game symbols and icons (`♠`, `♥`, `♣`, `♦`, `+`, `−`, etc.).

### Portability & Isolation
- Each game or module should remain self-contained, portable, and runnable via a static local web server without external network access.

### No JavaScript Getters (`get`)
- **Never** use JavaScript `get` (or `set`) property accessors on classes or objects. Use explicit methods (e.g., `getPlayer()`) or direct field access (e.g., `this.state.players`) so data ownership and computation are obvious.

---

## 3. JavaScript Code Style

### DOM Manipulation & Safety (No `.innerHTML`)
- **NEVER use `.innerHTML`**. It is banned by strict compiler checks, security policies (XSS prevention), and linters (Trusted Types, Closure Compiler).
- **ALWAYS** construct elements explicitly using:
  - `document.createElement(...)`
  - `document.createTextNode(...)`
  - `element.textContent = ...`
  - `element.appendChild(...)`
  - Dedicated DOM helper routines.
- To clear an element's children, use `element.textContent = ''` or loop with `element.removeChild(...)` rather than `element.innerHTML = ''`.

```javascript
// Good:
const card = document.createElement('div');
card.className = 'card';
const suit = document.createElement('span');
suit.textContent = '♠';
card.appendChild(suit);

// Clearing container:
container.textContent = '';

// Forbidden:
card.innerHTML = `<span class="suit">♠</span>`;
container.innerHTML = '';
```

---

## 4. C++ Code Style

### Explicit `this->` Pointers
- **ALWAYS use explicit `this->`** when accessing member variables or member functions within class methods (e.g., `this->data_`, `this->isArray()`, `this->clear()`).
- This makes member variable access immediately visible at call sites and maintains consistency across the author's C++ codebases.

### Avoid Anonymous Code Blocks
- **Avoid bare `{ ... }` blocks** used only to limit variable scope or lifetimes. That is a sign the code needs more encapsulation—extract a helper function or class instead.

### Avoid Double `for` Loops
- **Avoid nested `for` loops** (`for (...) { for (...) { ... } }`); refactor the inner loop into a well-named helper function instead.
- **Exception**: A double `for` loop is acceptable only when the inner loop body is a 1–2 liner and the outer `for` loop does nothing but hold the inner `for` loop.

### Avoid C++ Lambdas
- **Avoid C++ lambdas** (`[&](...) { ... }`), especially for capturing local state as an ad-hoc function.
- Prefer explicit member functions on classes/structs or static helper functions in anonymous namespaces. Encapsulate state inside dedicated objects rather than capturing variables in nested lambdas.

### Avoid Excessive Use of `auto`
- Do not use `auto` when the concrete type conveys critical semantic meaning to the reader.
  - Discouraged: `auto& arr = elem.asArray();` (the reader cannot tell what container type `arr` is or what methods it supports).
  - Good: `JsonArray& arr = elem.asArray();` or `JsonObject& obj = elem.asObject();`.
- Reserve `auto` primarily for verbose iterator types (`for (JsonObject::const_iterator it = ...)` -> `for (auto it = ...)`) or when the type is already explicitly written on the right-hand side of the initialization (e.g., `auto parser = std::make_unique<Parser>(...);`).

### Call-Stack Safety & Non-Recursive Architecture
- Any parser, serializer, or AST destructor that processes nested structures must avoid recursion that could blow the thread call stack on deeply nested inputs.
- Use explicit heap-allocated stacks (`std::vector`) or iterative worklists to handle arbitrary depth safely in $O(1)$ stack space.

## JavaScript Singletons & Static Objects

- **When a Global/Single Instance Is Required:** Use a module-level singleton instance (e.g., `class Inventory { ... } export const inventory = new Inventory();`) rather than `static` class fields/methods.
- **Idempotent Initialization & Listener Safety (pairs with Singleton Objects):** Every singleton object should provide an `initialize(...)` method that reconfigures state and guards DOM event binding (e.g., `if (this.isBound) { return; }`) so re-initializing (such as across unit tests or new runs) never leaks duplicate event listeners.
- **Declare & Annotate Members in `constructor()`:** Declare and JSDoc-annotate (`/** @type {...} */`) all class member fields in `constructor()` so VS Code autocomplete works reliably for human edits and compilers/type-checkers can infer member shapes.
