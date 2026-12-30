#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP="$(realpath -- "${1:?Usage: bash scripts/import-backup-vm.sh BACKUP_DIRECTORY FULL_GIT_SHA}")"
RELEASE="${2:-}"
[[ "$RELEASE" =~ ^[0-9a-f]{40}$ ]] || { echo 'Use a full Git release SHA.' >&2; exit 1; }
for service in core linkedgrow-db linkedgrow-app linkedgrow-worker; do
  if [[ -n "$(docker ps -q --filter label=com.docker.compose.project=cit-production --filter "label=com.docker.compose.service=$service")" ]]; then
    echo 'Stop production services before importing a backup.' >&2; exit 1
  fi
done
mkdir -p "$ROOT/.deploy-state"
exec 9>"$ROOT/.deploy-state/lock"
flock -n 9 || { echo 'Another deployment/backup is running.' >&2; exit 1; }
docker image inspect "cit-core:$RELEASE" >/dev/null
for name in core-home db config uploads profiles; do docker volume create "cit-production-$name" >/dev/null; done
docker run --rm --user 0 --entrypoint python \
  --mount "type=bind,src=$BACKUP,dst=/backup,readonly" \
  --mount type=volume,src=cit-production-core-home,dst=/restore/core-home \
  --mount type=volume,src=cit-production-db,dst=/restore/db \
  --mount type=volume,src=cit-production-config,dst=/restore/config \
  --mount type=volume,src=cit-production-uploads,dst=/restore/uploads \
  --mount type=volume,src=cit-production-profiles,dst=/restore/profiles \
  "cit-core:$RELEASE" /opt/cit/scripts/restore-deployment.py
