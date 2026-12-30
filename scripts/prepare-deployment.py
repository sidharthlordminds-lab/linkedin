"""Create private deployment env files without printing or regenerating old keys."""
from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import tarfile
from pathlib import Path
from urllib.parse import urlsplit


def origin(raw: str) -> str:
    url = urlsplit(raw)
    if (url.scheme != "https" or not url.hostname or url.username or url.password
            or url.path not in ("", "/") or url.query or url.fragment):
        raise ValueError("Use an HTTPS origin without a path, query or credentials")
    if url.port == 0:
        raise ValueError("Invalid port")
    host = url.hostname.encode("idna").decode("ascii").lower()
    if not re.fullmatch(r"[a-z0-9.-]+|[0-9a-f:]+", host):
        raise ValueError("Invalid deployment hostname")
    authority = f"[{host}]" if ":" in host else host
    if url.port and url.port != 443:
        authority += f":{url.port}"
    return "https://" + authority


def read_env(text: str) -> dict[str, str]:
    # Generated files intentionally use unquoted values. Never execute/source an env.
    result = {}
    for line in text.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        key, separator, value = line.partition("=")
        if not separator or not re.fullmatch(r"[A-Z][A-Z0-9_]*", key):
            raise ValueError("Malformed deployment environment file")
        if any(c.isspace() for c in value) or any(c in value for c in "'$`\"\\#"):
            raise ValueError("Unexpected quoting or whitespace in deployment environment")
        if key in result:
            raise ValueError("Duplicate deployment environment key")
        result[key] = value
    return result


def validate(values: dict[str, str]):
    app = origin(values.get("APP_URL", ""))
    backend = origin(values.get("CIT_BACKEND_ORIGIN", ""))
    if app == backend:
        raise ValueError("Frontend and backend origins must differ")
    if values.get("CIT_BACKEND_HOST") != urlsplit(backend).netloc:
        raise ValueError("CIT_BACKEND_HOST must match CIT_BACKEND_ORIGIN")
    if not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", values.get("AUTH_SECRET", "")):
        raise ValueError("Missing or malformed original AUTH_SECRET")
    if not re.fullmatch(r"[0-9a-fA-F]{64}", values.get("ENCRYPTION_KEY", "")):
        raise ValueError("Missing or malformed original ENCRYPTION_KEY")
    if not re.fullmatch(r"[A-Za-z0-9_-]{43,128}", values.get("CIT_DATABASE_TOKEN", "")):
        raise ValueError("Missing or malformed CIT_DATABASE_TOKEN")
    if not re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+", values.get("CIT_TLS_EMAIL", "")):
        raise ValueError("Set a valid CIT_TLS_EMAIL")
    if values.get("COMPOSE_PROFILES", "") not in {"", "caddy"}:
        raise ValueError("COMPOSE_PROFILES must be empty for Nginx or caddy for managed HTTPS")
    port = values.get("CIT_BACKEND_PORT", "18555")
    if not port.isdecimal() or not 1024 <= int(port) <= 65535:
        raise ValueError("CIT_BACKEND_PORT must be an unprivileged TCP port")
    if values.get("WORKER_SLOTS", "1") not in {"1", "2", "3", "4"}:
        raise ValueError("WORKER_SLOTS must be between 1 and 4")


def write_private(path: Path, values: dict[str, str]):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
        f.write("".join(f"{key}={value}\n" for key, value in values.items()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", type=Path, help="Validate an existing VM env file")
    parser.add_argument("--app-url")
    parser.add_argument("--backend-url")
    parser.add_argument("--email")
    parser.add_argument("--proxy", choices=["caddy", "nginx"], default="caddy")
    parser.add_argument("--backup-dir", type=Path, help="Existing backup containing linkedin-runtime.tgz")
    parser.add_argument("--output", type=Path, default=Path("deploy/.env.production"))
    parser.add_argument("--vercel-output", type=Path, default=Path("deploy/.env.vercel"))
    args = parser.parse_args()
    if args.check:
        validate(read_env(args.check.read_text(encoding="utf-8")))
        print("Deployment environment is valid (no secrets printed).")
        return
    if not all([args.app_url, args.backend_url, args.email, args.backup_dir]):
        parser.error("Specify --app-url, --backend-url, --email and --backup-dir, or --check")
    # Fail before writing either file if one already exists. Keys are never rotated
    # by a repeated preparation command.
    if args.output.exists() or args.vercel_output.exists():
        parser.error("An output already exists; preserve it and use --check")
    with tarfile.open(args.backup_dir / "linkedin-runtime.tgz", "r:gz") as archive:
        member = archive.getmember("config/secrets.env")
        if not member.isfile() or member.size > 16384:
            raise ValueError("Invalid secrets entry in backup")
        old = read_env(archive.extractfile(member).read().decode("utf-8"))
    app, backend = origin(args.app_url), origin(args.backend_url)
    values = {"APP_URL": app, "CIT_BACKEND_ORIGIN": backend,
              "CIT_BACKEND_HOST": urlsplit(backend).netloc, "CIT_TLS_EMAIL": args.email,
              "WORKER_SLOTS": "1", "COMPOSE_PROFILES": "caddy" if args.proxy == "caddy" else "",
              "CIT_BACKEND_PORT": "18555", "AUTH_SECRET": old.get("AUTH_SECRET", ""),
              "ENCRYPTION_KEY": old.get("ENCRYPTION_KEY", ""),
              "CIT_DATABASE_TOKEN": secrets.token_urlsafe(48)}
    validate(values)
    write_private(args.output, values)
    write_private(args.vercel_output, {
        "CIT_DEPLOYMENT_ROLE": "frontend", "LINKEDGROW_EDITION": "self-hosted",
        "NEXT_PUBLIC_LINKEDGROW_SELLBIRD": "1", "APP_URL": app, "AUTH_URL": app,
        "AUTH_TRUST_HOST": "true", "CIT_BACKEND_ORIGIN": backend,
        "TURSO_DATABASE_URL": backend, "AUTH_SECRET": values["AUTH_SECRET"],
        "TURSO_AUTH_TOKEN": values["CIT_DATABASE_TOKEN"],
    })
    print(json.dumps({"vmEnv": str(args.output), "vercelEnv": str(args.vercel_output),
                      "existingKeysPreserved": True}))


if __name__ == "__main__":
    main()
