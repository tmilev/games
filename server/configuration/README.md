# Server Configuration

This directory is the default location for `configuration.json` (and related server configuration files).

- A sample configuration is provided in `configuration_sample.json`.
- This `configuration/` directory is outside the web root (`games/`) and is **not served** over HTTP/HTTPS, so private keys (e.g., `key.pem`) and secrets can safely be placed here.
