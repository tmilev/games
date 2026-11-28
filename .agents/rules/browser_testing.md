# Browser Testing & Automation Guide

This repository contains its own zero-dependency C++ ChromeDriver client (`tools/chromedriver/`) and browser launcher (`.agents/scripts/launch_chrome.sh`) for live browser inspection, visual regression checks, and UI testing.

Whenever the user asks you to inspect a page, verify visual styling, test game interactions, or take a screenshot, use these native project tools.

## 1. Starting the Test Browser

Chrome is launched in an isolated profile (`.agents/chrome_profile/`) with remote debugging enabled on port `9222`:

```bash
# Start Chrome pointing to the Games portal (port 9222):
./.agents/scripts/launch_chrome.sh

# Or start pointing directly to a specific game URL:
./.agents/scripts/launch_chrome.sh "https://localhost:8166/public_html/games/spider/index.html"
```

> [!NOTE]
> Make sure the local web server hosting the files is running before navigating.

## 2. Using the C++ ChromeDriver CLI

The C++ driver binary is built with `make -C tools/chromedriver` and outputs to `tools/chromedriver/bin/chromedriver_cli`. It communicates directly with Chrome via the Chrome DevTools Protocol (CDP) over WebSocket (RFC 6455) without any external dependencies.

> [!TIP]
> For the complete reference of all supported flags and command options, run `tools/chromedriver/bin/chromedriver_cli --help` or refer directly to the manual in [tools/chromedriver/README.md](../../tools/chromedriver/README.md).

### Common Commands:

> [!NOTE]
> We assume that our games folder is deployed at `https://localhost:8166/public_html/games/`.

- **Capture a screenshot and DOM snapshot**:
  ```bash
  # Shorthand by filename (automatically saves into tools/screenshots/):
  tools/chromedriver/bin/chromedriver_cli --filename screenshot.png

  # Or explicit destination path:
  tools/chromedriver/bin/chromedriver_cli --screenshot tools/screenshots/screenshot.png
  ```
  Whenever a screenshot is captured, the CLI automatically:
  1. Saves the primary screenshot (`tools/screenshots/<stem>.png`).
  2. Saves an archived, timestamped copy in `tools/screenshots/timestamped/<stem>-<YYYYMMDD-HHMMSS>.png`.
  3. Snapshots the live DOM HTML alongside both files (`<stem>.html` and `timestamped/<stem>-<timestamp>.html`).
- **Evaluate JavaScript / inspect DOM state**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --eval "document.title"
  tools/chromedriver/bin/chromedriver_cli --eval "window.spiderGame ? window.spiderGame.moves : 'not loaded'"
  ```
- **Navigate the active tab**:
  ```bash
  tools/chromedriver/bin/chromedriver_cli --navigate "https://localhost:8166/public_html/games/spider/index.html"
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

> [!IMPORTANT]
> **Screenshot Cleanup Policy**: Do not delete or clean up files inside `tools/screenshots/` or `tools/screenshots/timestamped/`. The user is expected to do the screenshot cleanup themselves; keeping the timestamped history is intentional to maintain visual records of test runs.
