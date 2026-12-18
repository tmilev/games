# devserver

Universal C++17 developer CLI for building, testing, serving, deploying, and managing artwork assets.

## Build

```bash
make -C tools/devserver
```

Outputs `tools/devserver/bin/devserver`.

## Commands

```bash
./tools/devserver/bin/devserver <command>
```

- **`serve`** *(default)*: Starts `./server/bin/webserver` locally with automatic rebuild monitoring.
- **`build`**: Runs `make all`.
- **`test`**: Runs `make test`.
- **`compile`**: Runs Closure Compiler (`--checks_only`) on `games/drpg/src/*.js`.
- **`deploy`**: Deploys to the remote server.
- **`restart`**: Restarts the remote service.
- **`push-artworks local|remote <auth_token>`**: Scans `games/` recursively for `.png` files, base64-encodes each as `data:image/png;base64,...`, and POSTs them to `/api/artworks` on `local` (`https://127.0.0.1:8443`) or `remote` (`https://<host>:8778` from `.agents/rules/personal/production_server.json`) using `Cookie: session=<auth_token>` copied from `/admin/index.html`.
- **`pull-artworks local|remote <auth_token>`**: Fetches `/api/artworks` from `local` or `remote` using `Cookie: session=<auth_token>` and writes each artwork back to `games/<name>`. The target account email is taken to be the first admin email in `server/configuration/configuration.json` (and must be the same email for the local and remote servers).

> [!NOTE]
> If something goes wrong, read the `devserver` source code in `tools/devserver/main.cpp`.
