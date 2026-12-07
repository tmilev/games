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
- **`deploy`**: Deploys to the remote server.
- **`restart`**: Restarts the remote service.
- **`seed-artworks <email>`**: Scans `games/` recursively for `.png` files, base64-encodes each as `data:image/png;base64,...`, and inserts them into `<email>`'s `"artworks"` collection (storing relative paths under `games/` as `name`).
- **`export-artworks <email>`**: Exports all `"artworks"` belonging to `<email>` back to `games/<name>`.

> [!IMPORTANT]
> Run `seed-artworks` and `export-artworks` **only when `webserver` is shut down**, because the running server keeps its own in-memory database index.
