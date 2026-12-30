# Vercel frontend and VM backend

This is an opt-in production setup. The existing Windows/local installation is unchanged unless `CIT_DEPLOYMENT_ROLE` is explicitly set. Nothing in these files provisions a VM, changes DNS, creates a Vercel project or publishes LinkedIn content automatically.

## Where each part runs

| Vercel | Ubuntu VM |
| --- | --- |
| Next.js pages, fonts, browser JavaScript and CSS | Python business dashboard and CRM APIs |
| Server rendering and session checks | LinkedIn Next.js API service, publishing/analytics worker |
| Server-only reads through an authenticated HTTPS database bridge | LibSQL database, CRM SQLite, uploads, configuration and Chrome profiles |

The Next.js application is not a static export. Its server-rendered pages currently use Drizzle/LibSQL and Auth.js. Those small reads use a separate server-only transport credential over TLS to the VM. Database credentials never go to browser JavaScript. Stateful API operations and file writes stay on the VM, rather than trying to write Vercel's temporary filesystem.

The browser uses one origin, for example `https://cit.example.com`. Next.js `beforeFiles` rewrites send `/api/*`, `/static/*`, `/uploads/*`, and the legacy `/` shell to `https://backend.example.com`. `/dashboard/*`, sign-in pages, and Next assets render on Vercel. Both services use the same original `AUTH_SECRET`. Auth.js sets host-only secure cookies at the frontend origin; the VM validates the forwarded session instead of accepting an "admin" proxy header. No wildcard CORS or cross-domain cookie sharing is enabled.

The production ingress verifies the configured host and browser Origin, then adapts the request to the unchanged loopback-only core guard. Only this explicit deployment entrypoint is public inside the Compose network. Existing `sellbird dashboard` remains loopback-only. Caddy exposes ports 80/443; the databases, core port and LinkedIn service have no public port mappings. The LibSQL HTTP protocol requires a separate long random bearer credential and rejects browser provenance headers. It is a privileged server credential and belongs only in Vercel's server environment and the VM's private env file.

## One-time prerequisites

1. Ubuntu VM with Docker Engine and the Docker Compose plugin; Git and Python 3 installed. Start with one browser worker slot on a small VM. The VM needs outbound network access for builds and LinkedIn. This repository's Docker images include the Claude CLI; features using that CLI still need their own supported account/API configuration.
2. Two names you control: frontend domain in Vercel, backend domain pointing to your VM. Permit public HTTP/HTTPS for Caddy, and restrict SSH to your administrative access. Do not publish database/container ports. Caddy obtains TLS after backend DNS resolves and ports 80/443 reach the VM.
3. Private Git repository containing the complete source, including `vendor/linkedgrow`, all deployment files, and license notices. The current checkout contains uncommitted/untracked implementation files: review and commit those before deployment. Never commit `.env`, `data/`, browser profiles, generated secrets, or backups. The project remains subject to its AGPL license.
4. The verified original backup directory, containing `CIT-project.zip`, `linkedin-runtime.tgz`, and `backup-manifest.json`. Transfer it privately to the VM for the initial data migration. Keep a separate off-VM backup.

## Prepare secrets (once)

On the trusted machine holding the backup, run with your real names:

```bash
python3 scripts/prepare-deployment.py \
  --app-url https://cit.example.com \
  --backend-url https://backend.example.com \
  --email operator@example.com \
  --backup-dir /private/path/to/before-vercel-vm-BACKUP
```

On Windows use `.venv\Scripts\python.exe` for the same command. It creates `deploy/.env.production` and `deploy/.env.vercel`, with LF line endings and restrictive permissions where supported. It copies the ORIGINAL authentication/encryption keys from the backup, generates only a separate database-bridge token, refuses to overwrite existing files, and never prints values. On Windows protect the files using your account's filesystem access controls.

Transfer `.env.production` privately to `/opt/cit/deploy/.env.production` on the VM (`chmod 600`). Import `.env.vercel` into the Vercel project's **Production server environment**, not client/public variables. Do not set `ENCRYPTION_KEY` on Vercel: media and credential mutations run on the VM. Never use `NEXT_PUBLIC_*` for secrets. Set the same `CIT_RELEASE` Git SHA on both sides; the release scripts handle it after initial linking. Preview environments need separate staging backend/data/keys; do not connect public branch previews to production data.

## Build and migrate the VM

Clone the private repository to `/opt/cit`, check out the committed release, and put the private env file in `deploy/`. Do not run the old local Compose files as the production stack. The production stack has its own fixed volume names and cannot overwrite the current Windows volumes.

```bash
cd /opt/cit
export CIT_RELEASE=$(git rev-parse HEAD)
python3 scripts/prepare-deployment.py --check deploy/.env.production
docker compose --env-file deploy/.env.production -f deploy/compose.vm.yml config --quiet
docker compose --env-file deploy/.env.production -f deploy/compose.vm.yml build core linkedgrow-app linkedgrow-worker

# Only for the FIRST migration into EMPTY production volumes:
bash scripts/import-backup-vm.sh /private/path/to/backup "$CIT_RELEASE"

bash scripts/deploy-vm.sh "$CIT_RELEASE"
```

The importer validates both archive hashes, refuses nonempty destinations, copies CRM/config/knowledge and all four LinkedIn volumes, preserves ownership, and omits Chrome's nonportable process locks. It does not overwrite source code. Sessions are preserved as files, but LinkedIn may still request verification after moving to a new server/address. Initial settings referring to Windows-specific local executables or paths may need adjustment on Linux.

Check `https://backend.example.com/api/health` returns `ok: true`, `apiVersion: 1` and the release SHA. This is a readiness endpoint, not access to data. The worker starts after the backend API is healthy. Existing scheduled work can resume when you start the worker, so review paused/queued work before a real migration.

## Link Vercel

- Import the same private repository. **Root Directory: `vendor/linkedgrow`**. Framework: Next.js, Node.js 24. Use the committed `vercel.json` build/install commands. `CIT_DEPLOYMENT_ROLE=frontend` must be set for both build and runtime.
- Add your frontend domain and import the private `.env.vercel` values into Production. Configure the same `APP_URL`/`AUTH_URL` on both sides; these must match the actual frontend domain exactly.
- Disable automatic production Git deployments initially: deployment order is VM first, frontend second. Previews must use isolated staging settings or remain disabled. Use the Vercel CLI's `vercel link` inside `vendor/linkedgrow` once, verifying the intended project.
- From the trusted developer checkout, run `bash scripts/deploy-frontend.sh FULL_GIT_SHA`. It refuses to deploy if the VM health endpoint reports a different release/API version. It passes only the release identifier on the command line; other values are already in Vercel's environment.
- Verify `https://cit.example.com/cit-release` (Vercel) and `/api/health` (VM) report the same release. Then test sign-in, both navigation sections, discovery, draft creation, images/PDFs, calendar and analytics. Publish only an explicitly approved test post.

## Future changes: one release command

Make and test the change, commit it, and push it to the private repository. From a trusted machine (WSL/Linux/macOS) with Vercel CLI linked and a verified SSH host key:

```bash
export CIT_SSH_TARGET=deploy-user@YOUR_VM
bash scripts/release.sh
```

This fetches the exact committed SHA into `/opt/cit`, builds the three application images, backs up existing data, updates the VM, waits for health, and deploys the matching Vercel frontend. A failed VM deployment stops the sequence before Vercel changes. If the frontend deployment fails, the healthy new backend stays running; retry the frontend step or use the deliberate rollback procedure. An account allowed to run Docker effectively controls the VM; use an administrative deployment account you trust.

For VM-only updates, `bash scripts/update-vm.sh` performs a fast-forward Git update and the same checked VM deployment. Source code is baked into release-tagged images rather than bind-mounted. Databases, credentials and uploads stay in named volumes. Secrets are not replaced on upgrades. Avoid pruning prior release images until a release has been verified.

## Backups and rollback

`bash scripts/backup-vm.sh` archives a consistent stopped-service copy of the five data volumes, private env and image manifest under `$HOME/cit-backups`; gzip integrity and SHA256 sums are checked. It restarts only the previously running application services on exit. Data backups contain credentials: protect them and copy them off the VM. Caddy's certificate volumes are persisted separately; they can be reissued and are not part of the app-data archive.

`bash scripts/rollback-vm.sh PREVIOUS_FULL_GIT_SHA` reuses local release images and waits for readiness. It rolls back application code only. It does not reverse database migrations. For incompatible schema changes, stop all application/database services and perform an intentional restore of the matching data/config backup into separate volumes, then verify before replacing the active set. Never use `docker compose down -v` for updates. Pair a VM rollback with Vercel's matching previous deployment.

## Operational limits and validation boundary

Vercel external rewrites currently have a 120-second upstream timeout. LinkedIn publishing and sync are already queued VM jobs, so browser requests should return quickly. Some synchronous AI/enrichment requests can still exceed this limit on a slow provider; in that case use smaller batches or move the specific operation to a queued job before relying on it for large batches. Frontend upload traffic still passes through Vercel routing. Validate the sizes you use for PDFs/video on your actual Vercel plan; large assets may need direct signed uploads/S3 rather than proxying. Do not assume static hosting removes platform payload or timeout constraints.

The local installation and split modes are tested separately. Preparation does not establish that DNS, TLS, Vercel routing limits, OAuth redirect registrations, firewall rules or the real VM work correctly: those require staging/live verification once domains and account access are supplied. No live deployment is performed by adding these files.

References: [Next.js rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites), [Vercel proxy timeout](https://vercel.com/docs/limits), [Vercel root directory](https://vercel.com/docs/builds/configure-a-build), [Docker production Compose](https://docs.docker.com/compose/how-tos/production/), [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https).

## Preparation verification (2026-12-30)

- Frontend role: optimized Next.js build and TypeScript validation passed with dummy server credentials. VM rewrite destinations were inspected in the built routes manifest; the dummy credentials were absent from generated browser JavaScript.
- VM role: Python core image and Next.js backend image built successfully. Production Compose configuration and deployment shell scripts passed syntax validation.
- Python regression checks: 394 passed, 10 skipped across deployment, dashboard authentication and local access tests. TypeScript deployment contract: 3 passed.
- Full original backup restored into isolated directories; CRM integrity passed and live volumes were not modified.
- Isolated split stack: TLS frontend-to-VM connection, shared secure-cookie login, server-rendered dashboard database reads, Python CRM authorization, CSS, draft save, image upload/readback and cross-origin refusal passed. Fresh fixture databases were used; no LinkedIn worker ran and no posts were published.
- This verifies application compatibility locally. Actual Vercel platform routing, production DNS/TLS, VM firewall, provider callbacks and large media/slow AI requests remain deployment acceptance checks.

To reproduce the isolated split test after building the three check images:

```bash
# The frontend-check Dockerfile takes an LF-formatted dummy environment via
# BuildKit secret frontend_env; never use real production secrets in a test image.
python3 scripts/smoke-split.py
# Stop the isolated fixture afterward (keep test volumes for inspection):
docker compose -p cit-split-check -f deploy/compose.smoke.yml stop
```

## Existing Nginx on the VM

If ports 80/443 already serve another website, keep Nginx running. Use a distinct backend hostname; do not replace an existing server_name. For the current VM a temporary example is `cit-api.2-25-2-143.sslip.io`, which resolves to 2.25.2.143. This is third-party temporary DNS, not a domain you own.

Generate settings with `--proxy nginx`. This leaves `COMPOSE_PROFILES` empty and exposes the core only at `127.0.0.1:18555`. `COMPOSE_PROFILES=caddy` enables the optional Caddy container on machines without an existing web proxy. Keep the same proxy selection for subsequent deploys.

Before changing Nginx, back up `/etc/nginx` privately. On Ubuntu with `sites-available`/`sites-enabled`:

```bash
cd /opt/cit
# Write a new CIT-only site. Refuses to overwrite an existing file.
python3 scripts/render-nginx.py --env deploy/.env.production --output /etc/nginx/sites-available/cit-backend
ln -s /etc/nginx/sites-available/cit-backend /etc/nginx/sites-enabled/cit-backend
nginx -t && systemctl reload nginx
# Certbot's Nginx plugin must be installed. Use your hostname and TLS email:
certbot --nginx -d cit-api.2-25-2-143.sslip.io --email YOUR_EMAIL --agree-tos --redirect
```

Do not use standalone Certbot mode, stop the existing Nginx service, overwrite its existing default site, or start Caddy on the occupied ports. Inspect certificate issuance errors before retrying. After backend deployment, verify the exact hostname's `/api/health` and its release before deploying Vercel.
