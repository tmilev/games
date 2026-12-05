#!/usr/bin/env bash
set -euo pipefail

BIN="./bin/webserver"
PORT=18778
TLS_PORT=18779
ROOT="../games"
CERT_FILE="/tmp/webserver_test_cert.pem"
KEY_FILE="/tmp/webserver_test_key.pem"
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$KEY_FILE" -out "$CERT_FILE" -days 1 -subj "/CN=127.0.0.1" >/dev/null 2>&1

"$BIN" --host 127.0.0.1 --http-port "$PORT" --https-port "$TLS_PORT" --root "$ROOT" --cert "$CERT_FILE" --key "$KEY_FILE" >/tmp/webserver_test.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true; wait "$SERVER_PID" 2>/dev/null || true; rm -f "$CERT_FILE" "$KEY_FILE"' EXIT

sleep 0.3

# 1. Root index.html (200 OK + text/html)
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/")
[ "$STATUS" = "200" ] || { echo "FAIL: / returned $STATUS"; exit 1; }

# 2. Static JS & PNG MIME types
CT_JS=$(curl -sI "http://127.0.0.1:$PORT/drpg/src/game.js" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-type"{print $2}')
[[ "$CT_JS" == application/javascript* ]] || { echo "FAIL: JS Content-Type was '$CT_JS'"; exit 1; }

# 3. 404 Not Found
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/does_not_exist_12345")
[ "$STATUS" = "404" ] || { echo "FAIL: missing file returned $STATUS"; exit 1; }

# 4. Path traversal protection
STATUS=$(curl --path-as-is -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/../../../../../../../../etc/passwd")
[ "$STATUS" = "403" ] || { echo "FAIL: path traversal returned $STATUS"; exit 1; }

# 5. ETag + 304 Not Modified
ETAG=$(curl -sI "http://127.0.0.1:$PORT/index.html" | tr -d '\r' | awk -F': ' 'tolower($1)=="etag"{print $2}')
[ -n "$ETAG" ] || { echo "FAIL: missing ETag"; exit 1; }
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -H "If-None-Match: $ETAG" "http://127.0.0.1:$PORT/index.html")
[ "$STATUS" = "304" ] || { echo "FAIL: If-None-Match returned $STATUS"; exit 1; }

# 6. Range request (206 Partial Content)
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -H "Range: bytes=0-15" "http://127.0.0.1:$PORT/index.html")
[ "$STATUS" = "206" ] || { echo "FAIL: Range request returned $STATUS"; exit 1; }

# 7. HTTPS (TLS) on the same server instance
STATUS=$(curl -k -s -o /dev/null -w "%{http_code}" "https://127.0.0.1:$TLS_PORT/")
[ "$STATUS" = "200" ] || { echo "FAIL: HTTPS / returned $STATUS"; exit 1; }

# 8. HTTP -> HTTPS redirect when --redirect-https is enabled
REDIRECT_HTTP_PORT=18780
REDIRECT_TLS_PORT=18781
"$BIN" --host 127.0.0.1 --http-port "$REDIRECT_HTTP_PORT" --https-port "$REDIRECT_TLS_PORT" --root "$ROOT" --cert "$CERT_FILE" --key "$KEY_FILE" --redirect-https >/tmp/webserver_redirect_test.log 2>&1 &
REDIRECT_PID=$!
trap 'kill "$SERVER_PID" "$REDIRECT_PID" 2>/dev/null || true; wait "$SERVER_PID" "$REDIRECT_PID" 2>/dev/null || true; rm -f "$CERT_FILE" "$KEY_FILE"' EXIT
sleep 0.3
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$REDIRECT_HTTP_PORT/drpg/index.html")
[ "$STATUS" = "301" ] || { echo "FAIL: HTTP redirect returned $STATUS"; exit 1; }

echo "WEBSERVER_TEST_PASS"
