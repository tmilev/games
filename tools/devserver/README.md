# DevServer (`./dev.sh`)

Universal C++17 CLI tool (`tools/devserver/bin/devserver`) for local development, testing, and production deployment.

## Build

```bash
make -C tools/devserver
```

## Commands

Commands can be chained sequentially (defaults to `serve` if omitted):

- `./dev.sh` or `./dev.sh serve`:
  1. Checks/creates `.agents/rules/personal/local_server.json` (with `null` placeholders for secrets) and copies it to `server/configuration/configuration.json` if missing.
  2. Generates self-signed TLS certificates (`cert.pem`, `key.pem`) if missing.
  3. Builds `server` and `tools`, starts `./server/bin/webserver`, and auto-restarts it whenever `./server/bin/webserver` is rebuilt.
- `./dev.sh build`: runs `make all`.
- `./dev.sh test`: runs `make test`.
- `./dev.sh deploy`:
  1. Reads `host`, `remoteDir`, and `service` from `.agents/rules/personal/production_server.json`.
  2. Reads the remote `<remoteDir>/server/configuration/configuration.json` into memory via `ssh cat` (no local copy).
  3. Merges non-null keys from `production_server.json` into the remote config (`null` keys leave the existing remote values untouched), verifies `mailgunApiKey`, `googleClientId`, and `googleClientSecret` are set, and writes back over SSH only if changed.
  4. Verifies the local git working tree is clean, pushes `main` and `deployed-YYYY-MM-DD`, and pulls + rebuilds `server` on the remote host.
- `./dev.sh restart`: restarts `games-webserver.service` on the remote host via `ssh -t`.
- `./dev.sh deploy restart`: deploys and then restarts the remote service.
