#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DRPG_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
GAMES_DIR="$(cd "${DRPG_DIR}/.." && pwd)"
REPO_DIR="$(cd "${GAMES_DIR}/.." && pwd)"
PORT=18779
TEST_URL="http://127.0.0.1:${PORT}/drpg/index.html?test=auto"

make -C "${REPO_DIR}/server" >/dev/null

"${REPO_DIR}/server/bin/webserver" --host 127.0.0.1 --port "${PORT}" --root "${GAMES_DIR}" >/tmp/drpg_webserver.log 2>&1 &
SERVER_PID=$!
trap 'kill "${SERVER_PID}" 2>/dev/null || true; wait "${SERVER_PID}" 2>/dev/null || true' EXIT

sleep 0.3

EXTRA_FLAGS=""
if [[ "${1:-}" == "--foreground" || "${FOREGROUND:-0}" == "1" ]]; then
  EXTRA_FLAGS="--foreground"
fi

cd "${REPO_DIR}/tools/screenshots"
OUTPUT=$(../chromedriver/bin/chromedriver_cli --new-tab "${TEST_URL}" --close-tab ${EXTRA_FLAGS} --console --async --eval "window.runDRPGTests()")
echo "${OUTPUT}"
echo "${OUTPUT}" | grep -q "DRPG_TEST_PASS"
