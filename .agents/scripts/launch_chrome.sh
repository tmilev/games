#!/usr/bin/env bash
# Launch Chrome / Chromium with an isolated profile in .agents/chrome_profile
# and enable remote debugging on port 9222 for DevTools and agent automation.
#
# Usage:
#   ./.agents/scripts/launch_chrome.sh [--background|-b] [URL] [PORT]
# Examples:
#   ./.agents/scripts/launch_chrome.sh
#   ./.agents/scripts/launch_chrome.sh "https://localhost:8166/public_html/games/drpg/index.html"
#   ./.agents/scripts/launch_chrome.sh --background "https://localhost:8166/public_html/games/spider/index.html"
#   ./.agents/scripts/launch_chrome.sh "https://localhost:8166/public_html/games/index.html" 9222

set -euo pipefail

BACKGROUND=0
if [ "${1:-}" = "--background" ] || [ "${1:-}" = "-b" ]; then
  BACKGROUND=1
  shift
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

TARGET_URL="${1:-https://localhost:8166/public_html/games/index.html}"
DEBUG_PORT="${2:-9222}"

# Isolated Chrome profile directory inside .agents (gitignored)
PROFILE_DIR="${REPO_ROOT}/.agents/chrome_profile"
mkdir -p "${PROFILE_DIR}"

# Candidate locations for Chrome/Chromium binary on Ubuntu Linux
CANDIDATES=(
  "/opt/google/chrome/google-chrome"
  "/opt/google/chrome/chrome"
  "/usr/bin/google-chrome-stable"
  "/usr/bin/google-chrome"
  "/usr/bin/chromium"
  "/usr/bin/chromium-browser"
  "/snap/bin/chromium"
  "google-chrome-stable"
  "google-chrome"
  "chromium"
)

CHROME_BIN=""
for candidate in "${CANDIDATES[@]}"; do
  if [ -x "${candidate}" ]; then
    CHROME_BIN="${candidate}"
    break
  elif command -v "${candidate}" >/dev/null 2>&1; then
    CHROME_BIN="$(command -v "${candidate}")"
    break
  fi
done

if [ -z "${CHROME_BIN}" ]; then
  echo "❌ Error: Google Chrome / Chromium executable was not found." >&2
  echo "Checked candidates:" >&2
  for candidate in "${CANDIDATES[@]}"; do
    echo "  - ${candidate}" >&2
  done
  exit 1
fi

echo "🚀 Starting Chrome with isolated profile..."
echo "  Binary:       ${CHROME_BIN}"
echo "  Profile:      ${PROFILE_DIR}"
echo "  Debug Port:   ${DEBUG_PORT}"
echo "  URL:          ${TARGET_URL}"
echo ""

if [ "${BACKGROUND}" -eq 1 ]; then
  # Launch Chrome in background with remote debugging
  "${CHROME_BIN}" \
    --remote-debugging-port="${DEBUG_PORT}" \
    --user-data-dir="${PROFILE_DIR}" \
    --no-first-run \
    --no-default-browser-check \
    "${TARGET_URL}" >/dev/null 2>&1 &

  echo "✅ Chrome launched in background (PID: $!)."
  echo "  DevTools debugging interface available at: http://localhost:${DEBUG_PORT}"
else
  echo "✅ Launching Chrome in foreground..."
  echo "  DevTools debugging interface available at: http://localhost:${DEBUG_PORT}"
  exec "${CHROME_BIN}" \
    --remote-debugging-port="${DEBUG_PORT}" \
    --user-data-dir="${PROFILE_DIR}" \
    --no-first-run \
    --no-default-browser-check \
    "${TARGET_URL}"
fi
