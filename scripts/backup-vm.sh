#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${CIT_ENV_FILE:-$ROOT/deploy/.env.production}"
export CIT_RELEASE="${CIT_RELEASE:-$(cat "$ROOT/.deploy-state/current" 2>/dev/null || true)}"
[[ "$CIT_RELEASE" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$ ]] || { echo 'Set CIT_RELEASE or deploy a release first.' >&2; exit 1; }
if [[ "${CIT_DEPLOY_LOCK_HELD:-0}" != "1" ]]; then
  mkdir -p "$ROOT/.deploy-state"
  exec 9>"$ROOT/.deploy-state/lock"
  flock -n 9 || { echo 'Another deployment/backup is running.' >&2; exit 1; }
fi
python3 "$ROOT/scripts/prepare-deployment.py" --check "$ENV_FILE"
compose=(docker compose --env-file "$ENV_FILE" -f "$ROOT/deploy/compose.vm.yml")
docker image inspect "cit-core:$CIT_RELEASE" >/dev/null
for name in core-home db config uploads profiles; do
  docker volume inspect "cit-production-$name" >/dev/null
done
BACKUP="${CIT_BACKUP_DIR:-$HOME/cit-backups}/$(date -u +%Y%m%dT%H%M%SZ)-$CIT_RELEASE"
mkdir -p -- "$BACKUP"
chmod 700 "$BACKUP"
mapfile -t running < <("${compose[@]}" ps --status running --services | grep -E '^(core|linkedgrow-app|linkedgrow-worker|linkedgrow-db)$' || true)
restart() {
  if ((${#running[@]})); then "${compose[@]}" start --wait "${running[@]}"; fi
}
trap restart EXIT
"${compose[@]}" stop core linkedgrow-worker linkedgrow-app linkedgrow-db
docker run --rm --user 0 --entrypoint tar \
  --mount type=volume,src=cit-production-core-home,dst=/snapshot/core-home,readonly \
  --mount type=volume,src=cit-production-db,dst=/snapshot/db,readonly \
  --mount type=volume,src=cit-production-config,dst=/snapshot/config,readonly \
  --mount type=volume,src=cit-production-uploads,dst=/snapshot/uploads,readonly \
  --mount type=volume,src=cit-production-profiles,dst=/snapshot/profiles,readonly \
  --mount "type=bind,src=$BACKUP,dst=/backup" "cit-core:$CIT_RELEASE" \
  -czf /backup/runtime.tgz -C /snapshot core-home db config uploads profiles
cp -- "$ENV_FILE" "$BACKUP/production.env"
"${compose[@]}" images --format json > "$BACKUP/images.json"
gzip -t "$BACKUP/runtime.tgz"
(cd -- "$BACKUP" && sha256sum runtime.tgz production.env images.json > SHA256SUMS)
printf '%s\n' "$BACKUP"
