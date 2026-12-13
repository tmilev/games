# Agent Guidelines & Repository Architecture

Welcome to the **Games Portal** repository. This document and the rules in [`.agents/rules/`](.agents/rules/) guide AI assistants and developers contributing to this codebase.

## Repository Overview

This repository hosts lightweight, zero-dependency browser games served by a custom C++ web server (and available live at [milevi.org](https://milevi.org:8778/games/index.html)).

## Directory Structure

- `index.html`: Main game portal hub linking to all playable games.
- `reversiemily/`: Emily's Reversi (a two-player / vs computer Reversi game).
  - `emily.html`: Canvas game board and scoring UI.
  - `reversiemily.js`: Game logic and AI moves.
- `spider/`: Self-contained Spider Solitaire game.
  - `index.html`: Game UI and controls.
  - `style.css`: Styling, card visuals, 4-corner symbols, and animations.
  - `spider.js`: Game engine (drag-and-drop, validation, undo/redo, auto-save).
- `games/asset_editor/`: Zero-dependency in-browser pixel-art PNG editor for game sprites.
  - `index.html`: Editor UI (open/drop PNG, new canvas, tools, 1:1 preview, download PNG).
  - `style.css`: Dark-themed layout and pixelated canvas styling.
  - `editor.js`: Canvas drawing engine (pencil, eraser, flood fill, eyedropper, undo/redo, flip, grid).
- `.agents/`:
  - `rules/codestyle.md`: Syntax rules (mandatory curly braces `{ ... }`, zero external dependencies).
  - `rules/architecture.md`: State rules (URL params + `localStorage` dual-sync, subfolder layout).
  - `rules/browser_testing.md`: Browser automation, visual inspection, and C++ ChromeDriver usage.
  - `rules/git.md`: Agent commit message formatting conventions.
  - `rules/personal/`: Local, gitignored developer notes and preferences.
  - `scripts/launch_chrome.sh`: Browser launcher with isolated profile and remote debugging.
- `tools/devserver/`:
  - Universal C++17 dev CLI (`make -C tools/devserver` -> `tools/devserver/bin/devserver [serve|build|test|deploy|seed-artworks <email>|export-artworks <email>]`).
- `cpp/database/`:
  - Zero-dependency C++17 JSON document/collection store (`database/production` default, `database/test` for tests) with `<collection>.json` indexes, `std::shared_mutex` read/write locking, atomic writes, and 48h background backups.
- `tools/chromedriver/`:
  - Zero-dependency C++ Chrome DevTools Protocol (CDP) client.
  - Build with `make -C tools/chromedriver` -> outputs `tools/chromedriver/bin/chromedriver_cli`.

## Core Rules Summary

1. **[Code Style](.agents/rules/codestyle.md)**:
   - **Always** use explicit curly braces `{ ... }` on all `if`, `else`, `for`, and `while` statements.
   - **Zero external dependencies**: No CDNs, no external scripts or remote fonts. Pure native web technologies (HTML, CSS, Vanilla JS) only.
   - **Strictly no `innerHTML`**: Build DOM structures explicitly with `document.createElement(...)`, `textContent`, and `appendChild(...)` (Closure Compiler / Trusted Types compliance).
2. **[Architecture & State](.agents/rules/architecture.md)**:
   - Each game lives in its own dedicated subfolder with cleanly separated files.
   - Synchronize game settings to both `localStorage` and URL parameters (URL parameter takes precedence; fallback to `localStorage` and sync to URL).
3. **[Git & Commits](.agents/rules/git.md)**:
   - Unless explicitly requested otherwise, commits made by the AI agent should start with the sparkles emoji, the full model name, and the effort level from its system prompt, as in: `✨<Full Model Name>, effort <Effort Level>: ` (for example `✨Gemini 4 Hydrogen, effort 0.10: ...`).
4. **[Personal Rules](.agents/rules/personal/)**:
   - Personal rules should always be loaded (if available) at the start of a conversation.
5. **[Browser Testing](.agents/rules/browser_testing.md)**:
   - Read `.agents/rules/browser_testing.md` for live browser inspection and automation.
   - A full command description of the `chromedriver_cli` commands can be found in [tools/chromedriver/README.md](tools/chromedriver/README.md).
   - A dev loop known to work well: don't run unit tests all the time—instead, load the game with `test=` or `test=manual`, inspect for `console.log` errors, and let the player test.
   - You are allowed and expected to freely navigate the shared browser and interrupt the developer's manual testing by reloading the shared page (unless instructed otherwise by the developer).
6. **[Web Server](.agents/rules/server.md)**:
   - Read `.agents/rules/server.md` for building and running the local HTTP/HTTPS web server (`./server/bin/webserver`).
7. **Dev CLI (`tools/devserver/bin/devserver`)**:
   - Single universal CLI: `tools/devserver/bin/devserver <command>`
     - `serve`: Start the local web server with rebuild monitoring.
     - `build`: Build all targets (`make all`).
     - `test`: Run all test suites (`make test`).
     - `deploy`: Deploy to the remote server.
     - `seed-artworks <email>`: Seed all `.png` assets under `games/` into a user's `"artworks"` collection (storing relative paths under `games/`).
     - `export-artworks <email>`: Export a user's `"artworks"` back to `games/<name>`.
   - **Important:** Before executing `devserver` commands, read [tools/devserver/README.md](tools/devserver/README.md) for the full details and operational constraints.
