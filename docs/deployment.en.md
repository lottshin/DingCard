# Docker Deployment & Maintenance

**English** · [简体中文](deployment.md)

Deploy the full DingCard application with Docker Compose. The `app` service serves the frontend, `/api`, and `/uploads` and persists data in named volumes (`db`, `uploads`). The `renderer` service runs Chromium offline.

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

The published pin in `.env.example` (`DINGCARD_VERSION=0.64.0`) predates renderer isolation. In a checkout containing this change, build the shared image under a local tag.

```bash
sed -i 's/^DINGCARD_VERSION=.*/DINGCARD_VERSION=isolated-local/' .env
docker compose config --quiet
docker compose build app
docker compose up -d --no-build --pull never
docker compose ps app renderer
curl -f http://127.0.0.1:8080/api/health
```

For a prebuilt deployment, set `DINGCARD_VERSION` to a published tag whose release notes include renderer isolation, then use `docker compose pull`. Before startup, verify that the image contains both entry points.

```bash
docker compose run --rm --no-deps --pull never --entrypoint node renderer -e "for (const f of ['src/isolatedApi.js', 'src/renderSupervisor.js']) require('node:fs').accessSync(f)"
```

Expected API health response:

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
| `DINGCARD_VERSION` | Shared image tag for both services. This checkout uses `isolated-local` for source builds. |
| `JWT_SECRET` | Random secret signing auth tokens. Required; never commit `.env`. |
| `WEB_PORT` | Host port binding. Use `127.0.0.1:8080` behind a host reverse proxy. |
| `JWT_EXPIRY` | Session token lifetime (default `7d`). |
| `USER_QUOTA_BYTES` | Per-user image storage quota. |
| `MAX_UPLOAD_BYTES` | Per-image upload limit enforced by Fastify (recreate `app` after changing). |
| `DINGCARD_ADMIN_TOKEN` | Optional admin dashboard token. When set, `/admin` shows instance totals (users, drafts, uploads, shares, API tokens); when unset, `/admin` is not registered. |
| `PIXABAY_KEY` / `UNSPLASH_KEY` / `PEXELS_KEY` | Optional stock-photo search keys (proxied server-side, never baked into the frontend). When all three are empty, stock search falls back to keyless CC0 Openverse. |

For `POST /api/decks`, the API sends the job and authorized image data over a Unix socket. The renderer has only loopback networking, a read-only root filesystem, bundled Chromium and CJK fonts. Only the API receives application secrets and mounts the database and uploads. Chromium runs as UID 65534. After every job Docker restarts the renderer and clears its temporary files. Budget for its 2 GiB memory, 2 CPU and 256 process limits plus the API and operating system.

`/api/health` checks the API. For a render returning 503, inspect `docker compose ps -a renderer` and `docker compose logs --tail=100 renderer`. After upgrading, verify both a freeform export and a Markdown export referencing your own upload.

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

# On a fresh host, prepare the compatible image as in First Deployment, then run:
# docker compose create --no-build --pull never app

APP_ID="$(docker compose ps --all -q app)"
DB_VOLUME="$(docker inspect "$APP_ID" --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}')"
UPLOADS_VOLUME="$(docker inspect "$APP_ID" --format '{{range .Mounts}}{{if eq .Destination "/data/uploads"}}{{.Name}}{{end}}{{end}}')"

docker compose stop app
docker run --rm -i -v "$DB_VOLUME:/target" alpine:3.22 sh -c 'rm -rf /target/* /target/.[!.]* /target/..?* && tar -xzf - -C /target' < "$BACKUP_DIR/db.tar.gz"
docker run --rm -i -v "$UPLOADS_VOLUME:/target" alpine:3.22 sh -c 'rm -rf /target/* /target/.[!.]* /target/..?* && tar -xzf - -C /target' < "$BACKUP_DIR/uploads.tar.gz"
docker compose up -d --no-build --pull never
curl -f http://127.0.0.1:8080/api/health
```

---

## Upgrading

Back up first. The commands below upgrade from source. Keep the Compose project name and volumes when replacing the old stack.

```bash
docker compose down --remove-orphans
git pull --ff-only
sed -i 's/^DINGCARD_VERSION=.*/DINGCARD_VERSION=isolated-local/' .env
docker compose config --quiet
docker compose build app
docker compose up -d --no-build --pull never
docker compose ps app renderer
curl -f http://127.0.0.1:8080/api/health
```

## Building from Source

To test local changes or build an untagged commit directly:

```bash
sed -i 's/^DINGCARD_VERSION=.*/DINGCARD_VERSION=isolated-local/' .env
docker compose build app
docker compose up -d --no-build --pull never
curl -f http://127.0.0.1:8080/api/health
```

Before rolling back to a release with in-process rendering, block `POST /api/decks` (including the trailing slash) at the reverse proxy and restrict direct API access. Reopen it after verifying exports on a compatible release.

Online renders use bundled assets, system fonts, embedded images, and uploads owned by the caller. Embed external images before submitting the document. Original uploads require an owner session or an images-scoped bearer token. Forward both `/uploads/` and `/share/` to Fastify and disable public caching for these paths. Purge old image responses from CDN caches when upgrading.
