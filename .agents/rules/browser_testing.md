# Browser Testing & Automation

To start the local web server: `./server/bin/webserver` (see [server/README.md](../../server/README.md) for full options and configuration). Guide

This repository contains its own zero-dependency C++ ChromeDriver client (`tools/chromedriver/`) and browser launcher (`.agents/scripts/launch_chrome.sh`) for live browser inspection, visual regression checks, and UI testing.

Whenever the user asks you to inspect a page, verify visual styling, test game interactions, or take a screenshot, use these native project tools.

## 1. Starting the Test Browser

Chrome is launched in an isolated profile (`.agents/chrome_profile/`) with remote debugging enabled on port `9222`:

```bash
# Start Chrome pointing to the Games portal (port 9222):
./.agents/scripts/launch_chrome.sh

# Or start pointing directly to a specific game URL:
./.agents/scripts/launch_chrome.sh "http://localhost:8080/spider/index.html"
```

> [!NOTE]
> Make sure the local web server hosting the files is running before navigating.

## 2. Using the C++ ChromeDriver CLI

The C++ driver binary is built with `make -C tools/chromedriver` and outputs to `tools/chromedriver/bin/chromedriver_cli`. It communicates directly with Chrome via the Chrome DevTools Protocol (CDP) over WebSocket (RFC 6455) without any external dependencies.

> [!TIP]
> For the complete reference of all supported flags and command options, run `tools/chromedriver/bin/chromedriver_cli --help` or refer directly to the manual in [tools/chromedriver/README.md](../../tools/chromedriver/README.md).

### Common Commands:

> [!NOTE]
> We assume that our games folder is deployed at `http://localhost:8080/`.

- **Capture a screenshot and DOM snapshot**:
  ```bash
  # By filename only (no folder; automatically saves into tools/screenshots/):
  tools/chromedriver/bin/chromedriver_cli --filename screenshot.png
  ```
  Whenever a screenshot is captured, the CLI automatically:
  1. Saves the primary screenshot (`tools/screenshots/<stem>.png`).
  2. Saves an archived, timestamped copy in `tools/screenshots/timestamped/<stem>-<YYYYMMDD-HHMMSS>.png`.
  3. Snapshots the live DOM HTML alongside both files (`<stem>.html` and `timestamped/<stem>-<timestamp>.html`).
- **Click an element (with radial visual ripple animation)**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --click "#newGameBtn"
  ```
- **Double-click an element (e.g. to auto-move a card in Solitaire)**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --double-click ".column[data-col='6'] .card.face-up:last-child"
  ```
- **Drag an element to a target element or column (with 4-second visual trail animation)**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --drag ".column[data-col='0'] .card.face-up:last-child" ".column[data-col='5']"
  ```
- **Evaluate JavaScript / inspect DOM state**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --eval "document.title"
  tools/chromedriver/bin/chromedriver_cli --eval "window.spiderGame ? window.spiderGame.moves : 'not loaded'"
  ```
- **Navigate the active tab**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --navigate "http://localhost:8080/spider/index.html"
  ```
- **List open tabs and WebSocket URLs**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --list
  ```

## 3. Presenting Visual Evidence to the User

When capturing screenshots for the user:
1. Save the image to `tools/screenshots/<name>.png`.
2. Inspect the screenshot with `read_file` to verify the visuals.
3. Present the image to the user with a direct markdown link: `![Description](file:///absolute/path/to/image.png)`.

> [!NOTE]
> Screenshot cleanup is handled by the user. Avoid deleting screenshots; the timestamped copies keep a visual history across runs.

## Post-Build Reload & Console Check

A workflow known to work well in practice is: after each build, immediately reload the active browser tab (even while the user is interacting with it) and check console output via `chromedriver_cli --console` (e.g. `location.reload(); new Promise(r => setTimeout(r, 1000))` with `--async`) so load-time exceptions are caught right away.

- **DRPG Unit Tests (`make -C games/drpg test`):** DRPG-specific unit tests (`games/drpg/tests/run_tests.js`) do not need to be run in the standard dev loop; run them only when requested or before commits.

## 4. Automated Browser Tests & Golden Screenshots

`tools/test_runner/bin/test_runner` runs automated browser test suites (such as `make -C games/drpg test`) against a temporary `webserver` instance and `chromedriver_cli`. If Chrome is already running with remote debugging on port `9222` (via `./.agents/scripts/launch_chrome.sh`), `test_runner` connects to it and launches and cleans up its own test tab; otherwise, it automatically launches headless Chrome (`--headless=new --window-size=1224,968`) and shuts it down when finished.

- **Golden references:** Stored in `tests/data/reference/<name>.png` (bundled only in `drpg_test.bundle.js`).
- **Actual output on failure:** Written to `tests/data/actual/<name>.png` (gitignored) whenever `ACTUAL_PNG:<path>:<base64>` is logged, along with `tests/data/actual/diff.html` showing side-by-side actual vs. reference images (unless `--auto-update-goldens` is passed).
- **Auto-updating goldens:** Pass `--auto-update-goldens` to `test_runner` to automatically copy `tests/data/actual/<name>.png` over `tests/data/reference/<name>.png`.
