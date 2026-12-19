# ChromeDriver CLI Reference & Commands Manual

A zero-dependency C++ CLI driver for Chrome browser automation and testing via Chrome DevTools Protocol (CDP).

---

## 1. Syntax

```bash
chromedriver_cli [OPTIONS]
```

---

## 2. Options

| Option | Shorthand | Argument | Description | Default |
| :--- | :--- | :--- | :--- | :--- |
| `--help` | `-h` | None | Print this documentation manual | N/A |
| `--help` | `-h` | None | Print usage help and exit | N/A |
| `--list` | | None | List all open browser targets/tabs and exit | N/A |
| `--port` | | `<port>` | DevTools remote debugging port | `9222` |
| `--host` | | `<host>` | DevTools remote debugging host address | `127.0.0.1` |
| `--navigate` | `--url` | `<url>` | Navigate the active tab to the specified URL | N/A |
| `--new-tab` | | `[url]` | Open a new tab (optional URL) | `about:blank` |
| `--close-tab` | | `<id>` | Close the tab with the given target ID | N/A |
| `--close-created-tab` | | None | Close the tab created by `--new-tab` when done | `false` |
| `--foreground` | | None | Open `--new-tab` in the foreground instead of background | `false` |
| `--tab` | | `<index>` | Target tab by 0-based index | `0` |
| `--tab-id` | | `<id>` | Target tab by its CDP target ID | N/A |
| `--tab-url` | | `<url>` | Target open tab with exact URL `<url>` | N/A |
| `--tab-url-contains` | | `<substring>` | Target open tab whose URL contains `<substring>` (shortest match if multiple) | N/A |
| `--click` | | `<selector>` | Click element matching CSS selector (with pointer/mouse event cascade) | N/A |
| `--dblclick` | | `<selector>` | Double-click element matching CSS selector (with 2x event cascade & dblclick) | N/A |
| `--drag` | | `<source> <target>` | Drag `<source>` element onto `<target>` element (4.0s visual trail) | N/A |
| `--eval` | | `<js>` | Evaluate a JavaScript expression on the active page and print result | N/A |
| `--await` | `--await-promise` | None | Await promise result in `--eval` | `false` |
| `--filename` | `-f`, `--file` | `<name>` | Capture screenshot into the given filename (do not provide folder). Output is written in `tools/screenshots/`. | N/A |
| `--screenshot` | | `<path>` | Capture screenshot to an explicit file path (prefer `--filename`) | N/A |
| `--console` | `--logs`, `--console-logs` | None | Collect and print console logs and exceptions from the active tab | N/A |

---

## 3. Screenshot & Snapshot Behavior

When taking a screenshot via `--filename`:
1. **Pass only the filename + extension** (e.g., `spider_start.png`) — do not include directory paths.
2. **The output directory is fixed** to `tools/screenshots/` (and created automatically if it does not exist).
3. The primary image is written as `tools/screenshots/<name>.png`.
4. An archived copy is saved into `tools/screenshots/timestamped/<stem>-<YYYYMMDD-HHMMSS>.png`.
5. A full DOM snapshot is dumped alongside each screenshot: `<stem>.html` and `timestamped/<stem>-<timestamp>.html`.

---

## 4. Examples

```bash
# Display help and command manual
chromedriver_cli --help

# List all open tabs
chromedriver_cli --list

# Navigate to Spider Solitaire
chromedriver_cli --navigate "https://localhost:8166/public_html/games/spider/index.html"

# Click an element (triggers expanding azure blue ripple animation)
chromedriver_cli --click "#newGameBtn"

# Double-click an element (triggers expanding emerald green ripple animation)
chromedriver_cli --double-click ".column[data-col='6'] .card.face-up:last-child"

# Drag an element to another element or column (with 4-second visual trail animation)
chromedriver_cli --drag ".column[data-col='0'] .card.face-up:last-child" ".column[data-col='5']"

# Evaluate JavaScript expressions on the page
chromedriver_cli --eval "document.title"
chromedriver_cli --eval "window.spiderGame ? window.spiderGame.moves : 'no game'"

# Capture screenshot with automatic timestamping and DOM snapshot
chromedriver_cli --filename spider_start.png

# Capture screenshot to explicit path
chromedriver_cli --screenshot tools/screenshots/custom_view.png
```
