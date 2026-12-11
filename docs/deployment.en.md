# Docker Deployment & Maintenance

**English** · [简体中文](deployment.md)

Deploy the full DingCard application (browser editor + Fastify API + SQLite + headless Chromium rendering) as a single Docker Compose service (`app`). One container serves the frontend, `/api`, and `/uploads`, persists data in named volumes (`db`, `uploads`), and requires no separate Nginx container or host browser.

Prebuilt multi-architecture images (`linux/amd64`, `linux/arm64`) are published to GHCR at `ghcr.io/lottshin/dingcard`.

---

## First Deployment

Prerequisites on a Linux host: Git, Docker Engine, Docker Compose v2, and OpenSSL.

```bash
git clone https://github.com/lottshin/DingCard.git
cd DingCard

cp .env.example .env
JWT_SECRET="$(openssl rand -hex 32)"
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=${JWT_SECRET}/" .env
unset JWT_SECRET
chmod 600 .env
```

`.env.example` pins a published release (`DINGCARD_VERSION=0.64.0`; avoid `latest` in production). Validate the config, pull the image, and start `app`:

```bash
docker compose config --quiet
docker compose pull
docker compose up -d --no-build
docker compose ps app
curl -f http://127.0.0.1:8080/api/health
```

Expected health response:

```json
{"ok":true}
```

Open `http://<server-ip>:8080` to verify the app loads. Do not register production accounts over plain HTTP — put HTTPS in front first.

If startup fails, inspect container logs:

```bash
docker compose logs --tail=100 app
```

---

## Domain & HTTPS

Terminate TLS on the host with Caddy, Nginx, or a cloud load balancer, and bind Docker to loopback only. Set in `.env`:

```dotenv
WEB_PORT=127.0.0.1:8080
```

Verify Compose binds only to `127.0.0.1:8080` before recreating:

```bash
docker compose config | grep -F 'host_ip: 127.0.0.1'
docker compose config | grep -F 'published: "8080"'
```

Once both checks match, recreate `app`:

```bash
docker compose up -d --force-recreate app
```

### With Caddy

Add to `/etc/caddy/Caddyfile`:

```caddyfile
dingcard.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

### With Host Nginx

Inside your TLS `server` block:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Reload Nginx and verify over HTTPS:

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -f https://dingcard.example.com/api/health
```

---

## Key Environment Variables

See [`.env.example`](../.env.example) for the complete annotated list.

| Variable | Purpose |
| --- | --- |
| `DINGCARD_VERSION` | Pinned GHCR image tag (currently `0.64.0`). Do not default to `latest`. |
| `JWT_SECRET` | Random secret signing auth tokens. Required; never commit `.env`. |
| `WEB_PORT` | Host port binding. Use `127.0.0.1:8080` behind a host reverse proxy. |
| `JWT_EXPIRY` | Session token lifetime (default `7d`). |
| `USER_QUOTA_BYTES` | Per-user image storage quota. |
| `MAX_UPLOAD_BYTES` | Per-image upload limit enforced by Fastify (recreate `app` after changing). |
| `DINGCARD_ADMIN_TOKEN` | Optional admin dashboard token. When set, `/admin` shows instance totals (users, drafts, uploads, shares, API tokens); when unset, `/admin` is not registered. |
| `PIXABAY_KEY` / `UNSPLASH_KEY` / `PEXELS_KEY` | Optional stock-photo search keys (proxied server-side, never baked into the frontend). When all three are empty, stock search falls back to keyless CC0 Openverse. |

The container bundles headless Chromium and CJK fonts so `POST /api/decks` can render and share freeform documents directly on the server. Renders run sequentially in a single queue; keep at least 1 GB of free RAM available.

Apply `.env` changes with:

```bash
docker compose config --quiet
docker compose up -d --force-recreate app
```

---

## Backup & Restore

SQLite runs in WAL mode — stop `app` briefly so `db` and `uploads` snapshots stay consistent.

### Backup

```bash
APP_ID="$(docker compose ps --all -q app)"
test -n "$APP_ID"
DB_VOLUME="$(docker inspect "$APP_ID" --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}')"
UPLOADS_VOLUME="$(docker inspect "$APP_ID" --format '{{range .Mounts}}{{if eq .Destination "/data/uploads"}}{{.Name}}{{end}}{{end}}')"
test -n "$DB_VOLUME" && test -n "$UPLOADS_VOLUME"

BACKUP_DIR="$(pwd)/backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

docker compose stop app
docker run --rm -v "$DB_VOLUME:/source:ro" alpine:3.22 tar -czf - -C /source . > "$BACKUP_DIR/db.tar.gz"
docker run --rm -v "$UPLOADS_VOLUME:/source:ro" alpine:3.22 tar -czf - -C /source . > "$BACKUP_DIR/uploads.tar.gz"
docker compose start app

tar -tzf "$BACKUP_DIR/db.tar.gz" >/dev/null
tar -tzf "$BACKUP_DIR/uploads.tar.gz" >/dev/null
ls -lh "$BACKUP_DIR"
```

Store `db.tar.gz`, `uploads.tar.gz`, and a protected copy of `.env` off-host.

### Restore

```bash
BACKUP_DIR="$(pwd)/backups/REPLACE_WITH_BACKUP_DIR"
test -f "$BACKUP_DIR/db.tar.gz" && test -f "$BACKUP_DIR/uploads.tar.gz"

# On a fresh host without an existing container, create it first:
# docker compose pull && docker compose create --no-build app

APP_ID="$(docker compose ps --all -q app)"
DB_VOLUME="$(docker inspect "$APP_ID" --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}')"
UPLOADS_VOLUME="$(docker inspect "$APP_ID" --format '{{range .Mounts}}{{if eq .Destination "/data/uploads"}}{{.Name}}{{end}}{{end}}')"

docker compose stop app
docker run --rm -i -v "$DB_VOLUME:/target" alpine:3.22 sh -c 'rm -rf /target/* /target/.[!.]* /target/..?* && tar -xzf - -C /target' < "$BACKUP_DIR/db.tar.gz"
docker run --rm -i -v "$UPLOADS_VOLUME:/target" alpine:3.22 sh -c 'rm -rf /target/* /target/.[!.]* /target/..?* && tar -xzf - -C /target' < "$BACKUP_DIR/uploads.tar.gz"
docker compose start app
curl -f http://127.0.0.1:8080/api/health
```

---

## Upgrading

Always back up first. Stop the old container before pulling updated Compose definitions (never pass `-v` or `--volumes`):

```bash
docker compose down --remove-orphans
git pull --ff-only
sed -i 's/^DINGCARD_VERSION=.*/DINGCARD_VERSION=0.64.0/' .env
docker compose config --quiet
docker compose pull
docker compose up -d --no-build
docker compose ps app
curl -f http://127.0.0.1:8080/api/health
```

## Building from Source

To test local changes or build an untagged commit directly:

```bash
docker compose up -d --build app
curl -f http://127.0.0.1:8080/api/health
```

Online renders use bundled assets, system fonts, embedded images, and uploads owned by the caller. Embed external images before submitting the document. Original uploads require an owner session or an images-scoped bearer token. Forward both `/uploads/` and `/share/` to Fastify and disable public caching for these paths. Purge old image responses from CDN caches when upgrading.
