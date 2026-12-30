"""Import a verified local CIT backup into EMPTY production Docker volumes.

Run only inside the core helper container with /backup mounted read-only and
the five destination volumes mounted under /restore. No live restore/overwrite.
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sqlite3
import tarfile
import zipfile
from pathlib import Path, PurePosixPath


def relative_name(name: str) -> PurePosixPath:
    rel = PurePosixPath(name)
    if rel.is_absolute() or ".." in rel.parts or "\\" in name or "\0" in name:
        raise ValueError("Unsafe path in backup")
    return rel


def restore(backup: Path, root: Path):
    manifest = json.loads((backup / "backup-manifest.json").read_text())
    for filename in ("CIT-project.zip", "linkedin-runtime.tgz"):
        expected = manifest["archives"][filename]["sha256"]
        with (backup / filename).open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
                raise ValueError("Backup checksum mismatch")
    targets = {part: root / part for part in ("core-home", "db", "config", "uploads", "profiles")}
    for path in targets.values():
        path.mkdir(parents=True, exist_ok=True)
        if any(path.iterdir()):
            raise ValueError("Restore destinations must be empty; existing data will not be overwritten")
    with tarfile.open(backup / "linkedin-runtime.tgz", "r:gz") as archive:
        # Validate the entire index before writing a file.
        members = archive.getmembers()
        for member in members:
            rel = relative_name(member.name)
            if not rel.parts or rel.parts[0] not in targets or rel.parts[0] == "core-home":
                raise ValueError("Unexpected runtime volume in backup")
            if not (member.isdir() or member.isfile() or member.issym()):
                raise ValueError("Unsupported runtime archive entry")
        for member in members:
            rel = relative_name(member.name)
            # Chrome's process locks/sockets are not portable. Other symlinks
            # are also omitted rather than followed outside the destination.
            if member.issym() or rel.name.startswith("Singleton"):
                continue
            target = root.joinpath(*rel.parts)
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(member) as src, target.open("xb") as out:
                    shutil.copyfileobj(src, out)
                target.chmod(member.mode & 0o777)
    with zipfile.ZipFile(backup / "CIT-project.zip") as archive:
        for member in archive.infolist():
            rel = relative_name(member.filename)
            if not rel.parts or rel.parts[0] != "CIT":
                raise ValueError("Unexpected project archive root")
            path = PurePosixPath(*rel.parts[1:])
            if not path.parts or not (path.parts[0] in {"data", "prompts", "skills"}
                    or str(path) in {".env", "sellbird.yaml", "sellbird.local.yaml"}):
                continue
            target = targets["core-home"].joinpath(*path.parts)
            if member.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(member) as src, target.open("xb") as out:
                shutil.copyfileobj(src, out)
    secrets_file = targets["config"] / "secrets.env"
    if not secrets_file.is_file():
        raise ValueError("Original encryption configuration is missing")
    secrets_file.chmod(0o600)
    if (targets["core-home"] / ".env").exists():
        (targets["core-home"] / ".env").chmod(0o600)
    crm = targets["core-home"] / "data" / "sellbird.db"
    if crm.exists():
        conn = sqlite3.connect(crm.as_uri() + "?mode=ro", uri=True)
        try:
            if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise ValueError("CRM integrity check failed")
        finally:
            conn.close()
    # Tokens copied from Windows must satisfy the Linux token-store checks.
    for target in targets["core-home"].rglob("*"):
        target.chmod(0o700 if target.is_dir() else 0o600)
    targets["core-home"].chmod(0o700)
    if hasattr(os, "chown"):
        for target in root.rglob("*"):
            os.chown(target, 10001, 10001, follow_symlinks=False)
    print("Backup imported into empty volumes; CRM integrity verified. Start production only after env validation.")


if __name__ == "__main__":
    restore(Path("/backup"), Path("/restore"))
