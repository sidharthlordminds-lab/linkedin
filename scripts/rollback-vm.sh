#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
export CIT_RELEASE="${1:-}"
[[ "$CIT_RELEASE" =~ ^[0-9a-f]{40}$ ]] || { echo 'Usage: bash scripts/rollback-vm.sh FULL_GIT_SHA' >&2; exit 1; }
mkdir -p "$ROOT/.deploy-state"
exec 9>"$ROOT/.deploy-state/lock"
flock -n 9 || { echo 'Another deployment is running.' >&2; exit 1; }
for component in core web worker; do docker image inspect "cit-$component:$CIT_RELEASE" >/dev/null; done
echo 'Rolling back application images only. Database changes are NOT reverted.'
echo 'Use a tested data restore for an incompatible schema; do not blindly downgrade.'
docker compose --env-file "${CIT_ENV_FILE:-$ROOT/deploy/.env.production}" \
  -f "$ROOT/deploy/compose.vm.yml" up -d --no-build --pull never --wait --wait-timeout 300
printf '%s\n' "$CIT_RELEASE" > "$ROOT/.deploy-state/current"
