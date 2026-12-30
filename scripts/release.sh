#!/usr/bin/env bash
# Run from a trusted developer machine/WSL with SSH and the Vercel CLI configured.
set -Eeuo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
git -C "$ROOT" ls-files --error-unmatch deploy/compose.vm.yml vendor/linkedgrow/package.json scripts/deploy-vm.sh >/dev/null 2>&1 || { echo 'Commit the complete CIT/deployment source before releasing.' >&2; exit 1; }
TARGET="${CIT_SSH_TARGET:?Set CIT_SSH_TARGET to your VM SSH user@host}"
[[ "$TARGET" =~ ^[A-Za-z0-9_][A-Za-z0-9_.@:-]*$ ]] || { echo 'Invalid SSH target.' >&2; exit 1; }
RELEASE="$(git -C "$ROOT" rev-parse HEAD)"
[[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ]] || { echo 'Commit tracked changes before releasing.' >&2; exit 1; }
command -v vercel >/dev/null || { echo 'Install/link Vercel CLI before releasing.' >&2; exit 1; }
# Strict host-key checking stays enabled. Provision the VM in /opt/cit first.
ssh -o StrictHostKeyChecking=yes "$TARGET" bash -s -- "$RELEASE" <<'REMOTE'
set -Eeuo pipefail
release="$1"
[[ "$release" =~ ^[0-9a-f]{40}$ ]] || exit 1
cd /opt/cit
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo 'VM checkout has uncommitted source changes.' >&2; exit 1; }
git fetch origin "$release"
git checkout --detach "$release"
bash scripts/deploy-vm.sh "$release"
REMOTE
bash "$ROOT/scripts/deploy-frontend.sh" "$RELEASE"
echo "Released $RELEASE to the VM and Vercel. Verify /cit-release and /api/health match."
