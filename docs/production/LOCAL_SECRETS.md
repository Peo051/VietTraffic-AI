# Local configuration and secrets

The current local runtime does not require external credentials. The checked-in `.env.example` contains only a loopback host port and a path for private runtime artifacts; it contains no passwords, tokens, or API keys.

From the workspace root, create local configuration and the private artifact directory:

```powershell
Copy-Item .env.example .env
New-Item -ItemType Directory -Force local-private-artifacts
docker compose up --build
```

Keep `.env` and `local-private-artifacts/` on the local machine. Both are excluded from Git and the Docker build context. The Compose service mounts the artifact directory read-only at `/models`; it never copies artifacts into the image. The SQLite database persists separately in the `neurolex-data` Docker volume.

The application rejects a non-loopback bind unless `NEUROLEX_LOOPBACK_PUBLISHED=1` is set explicitly. Compose sets that marker alongside a host port mapped to `127.0.0.1`. Because this local endpoint uses plain HTTP, Compose keeps `NEUROLEX_COOKIE_SECURE=0`; use HTTPS before enabling Secure cookies. Keep these settings together: do not expose the container port directly, change the host mapping to `0.0.0.0`, or reuse the marker for an external HTTP deployment. An external deployment needs a separately reviewed TLS termination and cookie configuration.

Do not put future credentials in `.env.example`, Docker build arguments, image files, or logs. If a later runtime feature needs credentials, use the host's secret manager or a protected local secret file mounted read-only, and add only the required integration after the runtime defines its contract.


## EXEC-002 runtime boundary

The HTTP smoke confirmed session cookies work with the local loopback Compose URL when `NEUROLEX_COOKIE_SECURE=0`. Enable Secure cookies only when HTTPS is actually used. Keep the Compose host mapping on `127.0.0.1`; its explicit `NEUROLEX_LOOPBACK_PUBLISHED=1` marker permits the container's internal `0.0.0.0` bind.
