# Developer Tools & Utilities

This directory contains standalone developer utilities, test harnesses, and support tools for the repository.

## Purpose

- **Non-Game Utilities**: This folder is dedicated strictly to developer tooling (such as browser automation clients, test runners, build helpers, and diagnostics).
- **Separation from Games**: Playable games live in their own dedicated root directories (e.g., `spider/`, `reversiemily/`). Code inside `tools/` is not served as a playable game.

## Subdirectories

- **`chromedriver/`**: A lightweight, zero-dependency C++ client for the Chrome DevTools Protocol (CDP). It enables automated screenshot capture, DOM inspection, and browser evaluation over WebSocket (RFC 6455).
- **`devserver/`**: Universal C++17 dev CLI (`make -C tools/devserver` -> `tools/devserver/bin/devserver`). See [devserver/README.md](devserver/README.md) for full details and operational constraints.
