"""Write a separate HTTP Nginx site for CIT; never edit an existing site.

After nginx -t and reload, Certbot can add HTTPS to this specific server_name.
"""
import argparse
import importlib.util
import re
from pathlib import Path


def render(values):
    hostname = values["CIT_BACKEND_HOST"]
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?", hostname):
        raise ValueError("Nginx setup needs a plain DNS hostname without a port")
    port = values.get("CIT_BACKEND_PORT", "18555")
    if not port.isdecimal() or not 1024 <= int(port) <= 65535:
        raise ValueError("Invalid local backend port")
    if values.get("COMPOSE_PROFILES", ""):
        raise ValueError("Disable the caddy profile before configuring existing Nginx")
    return f"""# CIT backend only. Existing websites are not modified.
server {{
    listen 80;
    listen [::]:80;
    server_name {hostname};
    client_max_body_size 210m;

    location / {{
        proxy_pass http://127.0.0.1:{port};
        proxy_http_version 1.1;
        proxy_set_header Host {hostname};
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header Connection "";
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
        proxy_request_buffering off;
        proxy_buffering off;
    }}
}}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env", type=Path, default=Path("deploy/.env.production"))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    spec = importlib.util.spec_from_file_location("prepare_deployment", Path(__file__).with_name("prepare-deployment.py"))
    preparation = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(preparation)
    values = preparation.read_env(args.env.read_text(encoding="utf-8"))
    preparation.validate(values)
    content = render(values)
    # An existing config may have Certbot's TLS changes. Never overwrite it.
    with args.output.open("x", encoding="utf-8", newline="\n") as out:
        out.write(content)
    print(f"Created {args.output}. Test with nginx -t before reloading.")


if __name__ == "__main__":
    main()
