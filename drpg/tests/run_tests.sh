#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DRPG_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
GAMES_DIR="$(cd "${DRPG_DIR}/.." && pwd)"
TEST_URL="https://localhost:8166/public_html/games/drpg/index.html?test=auto"

if ! curl -s http://127.0.0.1:9222/json/list >/dev/null 2>&1; then
  (cd "${GAMES_DIR}" && nohup ./.agents/scripts/launch_chrome.sh "${TEST_URL}" >/dev/null 2>&1 &)
  for _ in $(seq 1 20); do
    if curl -s http://127.0.0.1:9222/json/list >/dev/null 2>&1; then
      break
    fi
    sleep 0.5
  done
  sleep 2
fi

cd "${GAMES_DIR}/tools/screenshots"
../chromedriver/bin/chromedriver_cli --console --async --eval "window.runDRPGTests()"
