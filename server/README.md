# Games Web Server

Zero-dependency C++17 HTTP/1.1 + HTTPS (OpenSSL) static web server.

## Build & Test

```bash
make -C server
make -C server test
```

## Running

From the repository root:

```bash
./server/bin/webserver
```

By default, it reads `server/configuration/configuration.json` (creating a default one if missing and no CLI flags are passed) and serves `games/`.

## CLI Options

- `--host <ip>`: Bind address (default: `127.0.0.1`)
- `--http-port <port>` / `--port <port>`: HTTP port, `0` to disable (default: `8080`)
- `--https-port <port>`: HTTPS port, `0` to disable (default: `0`)
- `--root <dir>`: Document root directory (default: `games`)
- `--cert <file>`: TLS certificate file (PEM)
- `--key <file>`: TLS private key file (PEM)
- `--redirect-https`: Redirect HTTP requests to HTTPS (`301`)
- `--monitor`: Run in supervisor mode (restarts server process if it exits)
- `--verbose`: Log requests to stdout
