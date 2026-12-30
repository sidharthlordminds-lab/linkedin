#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
[[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ]] || { echo 'Commit tracked changes first.' >&2; exit 1; }
git -C "$ROOT" pull --ff-only
bash "$ROOT/scripts/deploy-vm.sh" "$(git -C "$ROOT" rev-parse HEAD)"
