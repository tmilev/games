# Server Configuration

This directory is the default location for `configuration.json` (and related server configuration files).

- A default `configuration.json` (with `null` placeholders for secrets) and self-signed TLS certificates (`cert.pem`, `key.pem`) are generated automatically on startup by `./dev.sh`.
- This `configuration/` directory is outside the web root (`games/`) and is **not served** over HTTP/HTTPS, so private keys (e.g., `key.pem`) and secrets can safely be placed here.
