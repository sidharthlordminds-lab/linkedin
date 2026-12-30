#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
git -C "$ROOT" ls-files --error-unmatch deploy/compose.vm.yml vendor/linkedgrow/package.json scripts/deploy-vm.sh >/dev/null 2>&1 || { echo 'Commit the complete CIT/deployment source before releasing.' >&2; exit 1; }
ENV_FILE="${CIT_ENV_FILE:-$ROOT/deploy/.env.production}"
export CIT_RELEASE="${1:-}"
[[ "$CIT_RELEASE" =~ ^[0-9a-f]{40}$ ]] || { echo 'Usage: bash scripts/deploy-vm.sh FULL_GIT_SHA' >&2; exit 1; }
[[ "$(git -C "$ROOT" rev-parse HEAD)" == "$CIT_RELEASE" ]] || { echo 'Check out the requested release first.' >&2; exit 1; }
[[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ]] || { echo 'Tracked source changes must be committed before deployment.' >&2; exit 1; }
python3 "$ROOT/scripts/prepare-deployment.py" --check "$ENV_FILE"
mkdir -p "$ROOT/.deploy-state"
exec 9>"$ROOT/.deploy-state/lock"
flock -n 9 || { echo 'Another deployment is running.' >&2; exit 1; }
compose=(docker compose --env-file "$ENV_FILE" -f "$ROOT/deploy/compose.vm.yml")
"${compose[@]}" config --quiet
# Build all application images before stopping the current release.
"${compose[@]}" build core linkedgrow-app linkedgrow-worker
if docker volume inspect cit-production-db >/dev/null 2>&1; then
  CIT_DEPLOY_LOCK_HELD=1 bash "$ROOT/scripts/backup-vm.sh"
fi
if [[ -f "$ROOT/.deploy-state/current" ]]; then cp "$ROOT/.deploy-state/current" "$ROOT/.deploy-state/previous"; fi
"${compose[@]}" up -d --no-build --wait --wait-timeout 300
"${compose[@]}" exec -T core python -c "import json,urllib.request; d=json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/api/health',headers={'Host':'localhost'}))); assert d['ok'] and d['release']=='$CIT_RELEASE' and d['apiVersion']==1"
printf '%s\n' "$CIT_RELEASE" > "$ROOT/.deploy-state/current"
echo "VM release $CIT_RELEASE is healthy. Deploy the matching frontend next."
