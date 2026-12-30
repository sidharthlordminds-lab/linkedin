#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
RELEASE="${1:-}"
[[ "$RELEASE" =~ ^[0-9a-f]{40}$ ]] || { echo 'Usage: bash scripts/deploy-frontend.sh FULL_GIT_SHA' >&2; exit 1; }
[[ "$(git -C "$ROOT" rev-parse HEAD)" == "$RELEASE" ]] || { echo 'Check out the requested release first.' >&2; exit 1; }
[[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ]] || { echo 'Commit tracked changes before deploying.' >&2; exit 1; }
command -v vercel >/dev/null || { echo 'Install the Vercel CLI and link the project first.' >&2; exit 1; }
git -C "$ROOT" ls-files --error-unmatch deploy/compose.vm.yml vendor/linkedgrow/package.json scripts/deploy-vm.sh >/dev/null 2>&1 || { echo 'Commit the complete CIT/deployment source before releasing.' >&2; exit 1; }
ENV_FILE="${CIT_ENV_FILE:-$ROOT/deploy/.env.production}"
python3 "$ROOT/scripts/prepare-deployment.py" --check "$ENV_FILE"
python3 - "$ENV_FILE" "$RELEASE" <<'PY'
import json,sys,urllib.request
from pathlib import Path
sys.path.insert(0,str(Path(sys.argv[1]).resolve().parent.parent/'scripts'))
# Only the nonsecret origin is read here; the env file is never executed.
values=dict(line.split('=',1) for line in Path(sys.argv[1]).read_text().splitlines() if line and not line.startswith('#'))
with urllib.request.urlopen(values['CIT_BACKEND_ORIGIN']+'/api/health',timeout=30) as r:
    health=json.load(r)
assert health.get('ok') and health.get('apiVersion')==1 and health.get('release')==sys.argv[2], 'Deploy and verify the matching VM release first'
PY
cd "$ROOT/vendor/linkedgrow"
# Import deploy/.env.vercel into this project's Production environment once.
# Disable automatic production deployment so the backend always goes first.
vercel deploy --prod --build-env "CIT_RELEASE=$RELEASE" --env "CIT_RELEASE=$RELEASE"
