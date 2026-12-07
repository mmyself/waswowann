#!/usr/bin/env python3
"""waswowannctl - CLI for 24/7 Contabo VPN deployment of WasWoWann API & Expo Mobile App."""

from __future__ import annotations

import argparse
import base64
import datetime
import json
import os
import re
import shlex
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_REMOTE_HOST = os.environ.get("WASWOWANN_SSH_HOST", "ubuntu@100.103.155.40")
DEFAULT_API_URL = "https://waswowann.net-stuff.de"
DEFAULT_APP_URL = "https://app.waswowann.net-stuff.de"
CADDY_BASE_DIR = "/home/ubuntu/caddy"
CADDY_USERS_DIR = f"{CADDY_BASE_DIR}/users"
REMOTE_DATA_DIR = "/home/ubuntu/waswowann-data"
REMOTE_ENV_FILE = "/home/ubuntu/waswowann-backend.env"
REMOTE_API_SRC = "/home/ubuntu/waswowann-api-src"
REMOTE_MOBILE_SRC = "/home/ubuntu/waswowann-mobile"
REMOTE_EXPO_STATE = "/home/ubuntu/waswowann-mobile-state"
EXPO_STATE_UUID = "c8a4b9e2-7f13-4d61-9a82-3e51c0d94b7a"


def _run_ssh(host: str, script: str, *, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["ssh", "-o", "BatchMode=yes", host, "bash", "-s"],
        input=script,
        text=True,
        check=check,
    )


def _read_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip("\"'")
    return values


def _build_remote_backend_env(api_url: str) -> str:
    local_env = _read_env_file(REPO_ROOT / "backend" / ".env")
    hermes_env = _read_env_file(Path.home() / ".hermes" / ".env")

    google_key = local_env.get("GOOGLE_API_KEY") or hermes_env.get("GOOGLE_API_KEY") or ""
    agy_key = local_env.get("AGY_BRIDGE_AUTH_KEY") or ""
    agy_url = local_env.get("AGY_BRIDGE_URL") or ""
    if google_key:
        provider = "google"
        model = "gemini-2.5-flash"
    else:
        provider = local_env.get("GEMINI_PROVIDER", "google")
        model = local_env.get("GEMINI_MODEL", "gemini-2.5-flash")

    api_origin = api_url.rstrip("/")
    allowed_origins = ",".join(
        dict.fromkeys(
            [
                api_origin,
                "https://waswowann.healthy.net-stuff.de",
                "https://waswowann.net-stuff.de",
                "http://localhost:3000",
            ]
        )
    )

    lines = [
        "HOST=0.0.0.0",
        "PORT=8000",
        f"FRONTEND_ORIGIN={api_origin}",
        f"FRONTEND_ALLOWED_ORIGINS={allowed_origins}",
        "DATABASE_PATH=/data/waswowann.sqlite3",
        "METACORE_DB_PATH=/data/metacore.sqlite3",
        "PHOTO_STORAGE_DIR=/data/photos",
        "TEMP_STORAGE_DIR=/data/tmp",
        "LOCAL_IMPORT_DIR=/data/incoming",
        f"IMPORT_TIMEZONE={local_env.get('IMPORT_TIMEZONE', 'Europe/Berlin')}",
        f"GEMINI_PROVIDER={provider}",
        f"GEMINI_MODEL={model}",
        f"GOOGLE_API_KEY={google_key}",
        f"AGY_BRIDGE_URL={agy_url}",
        f"AGY_BRIDGE_AUTH_KEY={agy_key}",
        f"FUSION_DEFAULT_SIGMA_METERS={local_env.get('FUSION_DEFAULT_SIGMA_METERS', '20')}",
        f"FUSION_DEFAULT_SIGMA_SECONDS={local_env.get('FUSION_DEFAULT_SIGMA_SECONDS', '60')}",
    ]
    return "\n".join(lines) + "\n"


def render_caddy_snippet(api_url: str, app_url: str) -> str:
    template_path = REPO_ROOT / "ops" / "caddy" / "waswowann.caddy"
    snippet = template_path.read_text(encoding="utf-8")
    api_host = urlparse(api_url).netloc or "waswowann.healthy.net-stuff.de"
    app_host = urlparse(app_url).netloc or "waswowann-app.healthy.net-stuff.de"
    snippet = snippet.replace("waswowann.healthy.net-stuff.de", api_host)
    snippet = snippet.replace("waswowann-app.healthy.net-stuff.de", app_host)
    return snippet


def _apply_remote_caddy(host: str, api_url: str, app_url: str) -> int:
    api_host = urlparse(api_url).netloc or "waswowann.net-stuff.de"
    app_host = urlparse(app_url).netloc or "app.waswowann.net-stuff.de"
    if not (api_host.endswith(".healthy.net-stuff.de") and app_host.endswith(".healthy.net-stuff.de")):
        script = """set -euo pipefail
podman exec healthy-proxy caddy validate --config /etc/caddy/Caddyfile >/dev/null
podman exec healthy-proxy caddy reload --config /etc/caddy/Caddyfile >/dev/null
"""
        return _run_ssh(host, script, check=False).returncode

    snippet_text = render_caddy_snippet(api_url, app_url)
    remote_caddy_file = f"{CADDY_USERS_DIR}/waswowann.caddy"
    snippet_b64 = base64.b64encode(snippet_text.encode("utf-8")).decode("ascii")
    script = f"""set -euo pipefail
mkdir -p {shlex.quote(CADDY_USERS_DIR)}
TARGET={shlex.quote(remote_caddy_file)}
TMP="${{TARGET}}.tmp.$$"
BAK="${{TARGET}}.bak.$$"
HAD_ORIG=0
if [ -f "$TARGET" ]; then
  cp -p "$TARGET" "$BAK"
  HAD_ORIG=1
fi
python3 - <<'PY' "$TMP" {shlex.quote(snippet_b64)}
import base64, pathlib, sys
pathlib.Path(sys.argv[1]).write_bytes(base64.b64decode(sys.argv[2]))
PY
chmod 644 "$TMP"
mv -f "$TMP" "$TARGET"
if ! podman exec healthy-proxy caddy validate --config /etc/caddy/Caddyfile >/dev/null; then
  echo "Caddy-Validierung fehlgeschlagen!" >&2
  if [ "$HAD_ORIG" -eq 1 ] && [ -f "$BAK" ]; then
    mv -f "$BAK" "$TARGET"
  else
    rm -f "$TARGET"
  fi
  exit 1
fi
rm -f "$BAK"
podman exec healthy-proxy caddy reload --config /etc/caddy/Caddyfile >/dev/null
"""
    res = _run_ssh(host, script, check=False)
    return res.returncode


def _backup_sqlite_file(src: Path, dest: Path) -> None:
    src_conn = sqlite3.connect(str(src), timeout=30.0)
    try:
        dest_conn = sqlite3.connect(str(dest))
        try:
            src_conn.backup(dest_conn)
        finally:
            dest_conn.close()
    finally:
        src_conn.close()


def _sync_data_to_remote(host: str) -> None:
    local_data = REPO_ROOT / "data"
    if not local_data.is_dir():
        raise FileNotFoundError(f"Lokaler Datenordner fehlt: {local_data}")

    tmp_dir = Path(tempfile.mkdtemp(prefix="waswowann-data-sync-"))
    try:
        for db_name in ("waswowann.sqlite3", "metacore.sqlite3"):
            src_db = local_data / db_name
            if src_db.is_file() and src_db.stat().st_size > 0:
                print(f"💾 Erstelle konsistentes SQLite-Backup für {db_name} ...")
                _backup_sqlite_file(src_db, tmp_dir / db_name)

        _run_ssh(host, f"mkdir -p {shlex.quote(REMOTE_DATA_DIR)}/photos {shlex.quote(REMOTE_DATA_DIR)}/tmp {shlex.quote(REMOTE_DATA_DIR)}/incoming")

        for db_file in sorted(tmp_dir.glob("*.sqlite3")):
            subprocess.run(
                ["rsync", "-avz", str(db_file), f"{host}:{REMOTE_DATA_DIR}/{db_file.name}"],
                check=True,
            )

        local_photos = local_data / "photos"
        if local_photos.is_dir():
            print("📤 Synchronisiere Fotos nach Contabo ...")
            subprocess.run(
                ["rsync", "-avz", f"{local_photos}/", f"{host}:{REMOTE_DATA_DIR}/photos/"],
                check=True,
            )
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def cmd_deploy_api(args: argparse.Namespace) -> int:
    host = args.host
    api_url = args.api_url.rstrip("/")
    app_url = args.app_url.rstrip("/")

    for req in (REPO_ROOT / "backend" / "Dockerfile", REPO_ROOT / "ops" / "caddy" / "waswowann.caddy"):
        if not req.is_file():
            print(f"❌ Erforderliche Datei fehlt: {req}", file=sys.stderr)
            return 1

    if args.dry_run:
        print("🔎 Dry-Run für deploy-api:")
        print(f"  Ziel-Host:      {host}")
        print(f"  API-URL:        {api_url}")
        print(f"  Quell-Sync:     backend/, metacore/, .dockerignore -> {host}:{REMOTE_API_SRC}/")
        print(f"  Daten-Volume:   {REMOTE_DATA_DIR} -> /data (sync_data={bool(args.sync_data)})")
        print("  Container:      waswowann-api -> healthy-net (:8000)")
        print(f"  Caddy-Snippet:  {host}:{CADDY_USERS_DIR}/waswowann.caddy")
        return 0

    _run_ssh(host, f"mkdir -p {shlex.quote(REMOTE_API_SRC)} {shlex.quote(REMOTE_DATA_DIR)}/photos {shlex.quote(REMOTE_DATA_DIR)}/tmp {shlex.quote(REMOTE_DATA_DIR)}/incoming")

    has_remote_db = _run_ssh(host, f"test -s {shlex.quote(REMOTE_DATA_DIR)}/waswowann.sqlite3", check=False).returncode == 0
    if args.sync_data or not has_remote_db:
        _sync_data_to_remote(host)

    print(f"📤 Synchronisiere backend/ & metacore/ -> {host}:{REMOTE_API_SRC}/ ...")
    subprocess.run(
        [
            "rsync",
            "-avz",
            "--delete",
            "--exclude",
            ".venv/",
            "--exclude",
            "__pycache__/",
            "--exclude",
            ".pytest_cache/",
            "--exclude",
            ".ruff_cache/",
            "--exclude",
            "*.egg-info/",
            "--exclude",
            ".env",
            "--exclude",
            ".DS_Store",
            str(REPO_ROOT / "backend"),
            str(REPO_ROOT / "metacore"),
            str(REPO_ROOT / ".dockerignore"),
            f"{host}:{REMOTE_API_SRC}/",
        ],
        check=True,
    )

    env_b64 = base64.b64encode(_build_remote_backend_env(api_url).encode("utf-8")).decode("ascii")
    deploy_script = f"""set -euo pipefail
TMP_ENV="{REMOTE_ENV_FILE}.tmp.$$"
python3 - <<'PY' "$TMP_ENV" {shlex.quote(env_b64)}
import base64, pathlib, sys
pathlib.Path(sys.argv[1]).write_bytes(base64.b64decode(sys.argv[2]))
PY
chmod 600 "$TMP_ENV"
mv -f "$TMP_ENV" {shlex.quote(REMOTE_ENV_FILE)}

podman build --network=host -f {shlex.quote(REMOTE_API_SRC)}/backend/Dockerfile -t localhost/waswowann-api:latest {shlex.quote(REMOTE_API_SRC)}
podman rm -f waswowann-api >/dev/null 2>&1 || true
podman run -d \\
  --name waswowann-api \\
  --network healthy-net \\
  --restart unless-stopped \\
  --memory 1g \\
  --env-file {shlex.quote(REMOTE_ENV_FILE)} \\
  -v {shlex.quote(REMOTE_DATA_DIR)}:/data:Z \\
  localhost/waswowann-api:latest >/dev/null

READY=0
for _ in $(seq 1 30); do
  if podman exec waswowann-api python3 -c "import urllib.request; r=urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2); assert r.status == 200" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done
if [ "$READY" -ne 1 ]; then
  echo "waswowann-api Healthcheck (/api/health) fehlgeschlagen!" >&2
  podman logs --tail 40 waswowann-api >&2 || true
  exit 1
fi
echo "✅ waswowann-api läuft und meldet /api/health = 200."
"""
    print("🐳 Baue und starte waswowann-api Container ...")
    res = _run_ssh(host, deploy_script, check=False)
    if res.returncode != 0:
        return res.returncode

    print("🔄 Aktualisiere Caddy-Routing für WasWoWann ...")
    caddy_rc = _apply_remote_caddy(host, api_url, app_url)
    if caddy_rc != 0:
        return caddy_rc

    print(f"🚀 WasWoWann-API live im VPN: {api_url}/api/health")
    return 0


def extract_launch_asset_url(manifest_body: str) -> str:
    """Extract launchAsset.url from a JSON or multipart/mixed Expo manifest."""
    stripped = manifest_body.strip()
    if stripped.startswith("{"):
        payload = json.loads(stripped)
        return str(payload.get("launchAsset", {}).get("url") or "")
    match = re.search(r"(\{.*\})", manifest_body, flags=re.DOTALL)
    if not match:
        return ""
    payload = json.loads(match.group(1))
    return str(payload.get("launchAsset", {}).get("url") or "")


def _prewarm_expo_bundles(public_url: str) -> None:
    """Trigger Metro compilation for android and ios bundles so Expo Go does not time out on cold start."""
    base = public_url.rstrip("/")
    for platform in ("android", "ios"):
        print(f"🔥 Wärme Metro-Bundle vor ({platform}) ...")
        req = urllib.request.Request(
            f"{base}/",
            headers={
                "Expo-Platform": platform,
                "Expo-Protocol-Version": "1",
                "Expo-Runtime-Version": "exposdk:58.0.0",
                "Accept": "application/expo+json,application/json,multipart/mixed",
            },
        )
        t0 = time.monotonic()
        with urllib.request.urlopen(req, timeout=20) as resp:
            manifest_body = resp.read().decode("utf-8", errors="replace")
        bundle_url = extract_launch_asset_url(manifest_body)
        if not bundle_url:
            raise RuntimeError(f"Konnte launchAsset.url für {platform} nicht aus Manifest lesen.")
        with urllib.request.urlopen(bundle_url, timeout=150) as bresp:
            size_bytes = len(bresp.read())
            status = bresp.status
        dt_s = time.monotonic() - t0
        if status != 200 or size_bytes < 100_000:
            raise RuntimeError(f"Prewarm für {platform} unerwartet: HTTP {status}, {size_bytes} Bytes")
        print(f"✅ Bundle vorgewärmt ({platform}): {size_bytes / (1024 * 1024):.1f} MB in {dt_s:.1f}s")


def cmd_deploy_mobile(args: argparse.Namespace) -> int:
    sys.path.insert(0, str(REPO_ROOT / "ops"))
    from mobile_landing import detect_sdk_version, render_mobile_landing_html

    host = args.host
    public_url = args.url.rstrip("/")
    api_url = args.api_url.rstrip("/")

    mobile_dir = REPO_ROOT / "mobile"
    app_json_path = mobile_dir / "app.json"
    pkg_json_path = mobile_dir / "package.json"
    dockerfile_path = mobile_dir / "Dockerfile"
    caddy_src = REPO_ROOT / "ops" / "caddy" / "waswowann.caddy"

    for req in (app_json_path, pkg_json_path, dockerfile_path, caddy_src):
        if not req.is_file():
            print(f"❌ Erforderliche Datei fehlt: {req}", file=sys.stderr)
            return 1

    remote_landing_dir = f"{CADDY_BASE_DIR}/waswowann-mobile"

    if args.dry_run:
        print("🔎 Dry-Run für deploy-mobile:")
        print(f"  Quelle (lokal):         {mobile_dir}")
        print(f"  Rsync nach Host:        {host}:{REMOTE_MOBILE_SRC}/")
        print(f"  Container & Netzwerk:   waswowann-mobile -> healthy-net ({public_url})")
        print(f"  Standard-API-URL:       {api_url}")
        print(f"  Persistenter ExpoState: {REMOTE_EXPO_STATE} -> /root/.expo")
        print(f"  Landing-Page (Caddy):   {host}:{remote_landing_dir}/index.html")
        print(f"  Caddy-Snippet:          {host}:{CADDY_USERS_DIR}/waswowann.caddy")
        return 0

    commit_sha = ""
    git_res = subprocess.run(
        ["git", "-C", str(REPO_ROOT), "rev-parse", "--short", "HEAD"],
        capture_output=True,
        text=True,
    )
    if git_res.returncode == 0:
        commit_sha = git_res.stdout.strip()

    app_data = json.loads(app_json_path.read_text(encoding="utf-8"))
    app_version = str(app_data.get("expo", {}).get("version", "1.0.0"))
    sdk_version = detect_sdk_version(pkg_json_path)
    now_utc = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    built_at = now_utc.isoformat().replace("+00:00", "Z")
    build_id = f"{commit_sha or 'dev'}-{now_utc.strftime('%Y%m%d%H%M%S')}"

    landing_html = render_mobile_landing_html(
        public_base_url=public_url,
        api_base_url=api_url,
        sdk_version=sdk_version,
        app_version=app_version,
        built_at=built_at,
        commit_sha=commit_sha,
    )

    tmp_root = Path(tempfile.mkdtemp(prefix="waswowann-mobile-landing-"))
    try:
        landing_file = tmp_root / "index.html"
        landing_file.write_text(landing_html, encoding="utf-8")

        _run_ssh(host, f"mkdir -p {shlex.quote(REMOTE_MOBILE_SRC)} {shlex.quote(remote_landing_dir)} {shlex.quote(CADDY_USERS_DIR)}")
        print(f"📤 Übertrage Landingpage -> {host}:{remote_landing_dir}/index.html ...")
        subprocess.run(
            ["rsync", "-avz", str(landing_file), f"{host}:{remote_landing_dir}/index.html"],
            check=True,
        )

        print(f"📤 Synchronisiere mobile/ -> {host}:{REMOTE_MOBILE_SRC}/ ...")
        subprocess.run(
            [
                "rsync",
                "-avz",
                "--delete",
                "--exclude",
                "node_modules/",
                "--exclude",
                ".expo/",
                "--exclude",
                "dist/",
                "--exclude",
                "ios/",
                "--exclude",
                "android/",
                "--exclude",
                ".git/",
                f"{mobile_dir}/",
                f"{host}:{REMOTE_MOBILE_SRC}/",
            ],
            check=True,
        )

        container_script = f"""set -euo pipefail
SRC={shlex.quote(REMOTE_MOBILE_SRC)}
STATE_DIR={shlex.quote(REMOTE_EXPO_STATE)}
mkdir -p "$STATE_DIR"
if [ ! -f "$STATE_DIR/state.json" ]; then
  printf '{{"uuid":"{EXPO_STATE_UUID}"}}\\n' > "$STATE_DIR/state.json"
  chmod 600 "$STATE_DIR/state.json"
fi
podman build --network=host -t localhost/waswowann-mobile:latest "$SRC"
podman rm -f waswowann-mobile >/dev/null 2>&1 || true
podman run -d \\
  --name waswowann-mobile \\
  --network healthy-net \\
  --restart unless-stopped \\
  --memory 1g \\
  -v "$STATE_DIR:/root/.expo:Z" \\
  -e CI=1 \\
  -e EXPO_NO_TELEMETRY=1 \\
  -e EXPO_OFFLINE=1 \\
  -e EXPO_PACKAGER_PROXY_URL={shlex.quote(public_url)} \\
  -e WASWOWANN_BUILD_ID={shlex.quote(build_id)} \\
  -e EXPO_PUBLIC_BUILD_ID={shlex.quote(build_id)} \\
  -e EXPO_PUBLIC_API_URL={shlex.quote(api_url)} \\
  localhost/waswowann-mobile:latest >/dev/null

READY=0
for _ in $(seq 1 30); do
  if podman exec waswowann-mobile node -e "fetch('http://127.0.0.1:8081/status').then(r=>r.text()).then(t=>{{if(!t.includes('packager-status:running'))process.exit(1)}}).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done
if [ "$READY" -ne 1 ]; then
  echo "waswowann-mobile Healthcheck (/status) fehlgeschlagen!" >&2
  podman logs --tail 40 waswowann-mobile >&2 || true
  exit 1
fi
echo "✅ waswowann-mobile läuft (Build: {build_id}) und meldet packager-status:running."
"""
        print("🐳 Baue und starte waswowann-mobile Container (Expo SDK Server) ...")
        ctr_res = _run_ssh(host, container_script, check=False)
        if ctr_res.returncode != 0:
            return ctr_res.returncode

        print("🔄 Aktualisiere Caddy-Routing für WasWoWann ...")
        caddy_rc = _apply_remote_caddy(host, api_url, public_url)
        if caddy_rc != 0:
            return caddy_rc

        _prewarm_expo_bundles(public_url)

        exps_url = public_url.replace("https://", "exps://").replace("http://", "exp://")
        print(f"🚀 WasWoWann Mobile live im VPN: {exps_url} (Landingpage: {public_url})")
        return 0
    finally:
        shutil.rmtree(tmp_root, ignore_errors=True)


def cmd_deploy_all(args: argparse.Namespace) -> int:
    api_args = argparse.Namespace(
        host=args.host,
        api_url=args.api_url,
        app_url=args.url,
        sync_data=args.sync_data,
        dry_run=args.dry_run,
    )
    rc = cmd_deploy_api(api_args)
    if rc != 0:
        return rc
    mobile_args = argparse.Namespace(
        host=args.host,
        url=args.url,
        api_url=args.api_url,
        dry_run=args.dry_run,
    )
    return cmd_deploy_mobile(mobile_args)


def cmd_status(args: argparse.Namespace) -> int:
    script = """set -euo pipefail
podman ps -a --filter "name=waswowann-" --format "table {{.Names}}\\t{{.Status}}\\t{{.Image}}"
"""
    return _run_ssh(args.host, script, check=False).returncode


def cmd_logs(args: argparse.Namespace) -> int:
    name = "waswowann-api" if args.target == "api" else "waswowann-mobile"
    cmd = ["ssh", "-o", "BatchMode=yes", args.host, "podman", "logs", f"--tail={args.lines}"]
    if args.follow:
        cmd.append("-f")
    cmd.append(name)
    return subprocess.run(cmd, check=False).returncode


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="WasWoWann Contabo VPN Ops CLI")
    parser.add_argument("--host", default=DEFAULT_REMOTE_HOST, help=f"SSH-Ziel (Default: {DEFAULT_REMOTE_HOST})")
    sub = parser.add_subparsers(dest="command", required=True)

    p_api = sub.add_parser("deploy-api", help="Baut und startet waswowann-api auf Contabo hinter Caddy")
    p_api.add_argument("--api-url", default=DEFAULT_API_URL)
    p_api.add_argument("--app-url", default=DEFAULT_APP_URL)
    p_api.add_argument("--sync-data", action="store_true", help="Synchronisiert lokale SQLite-DBs & Fotos nach Contabo")
    p_api.add_argument("--dry-run", action="store_true")
    p_api.set_defaults(func=cmd_deploy_api)

    p_mob = sub.add_parser("deploy-mobile", help="Baut und startet waswowann-mobile (Expo Go Server) hinter Caddy")
    p_mob.add_argument("--url", default=DEFAULT_APP_URL)
    p_mob.add_argument("--api-url", default=DEFAULT_API_URL)
    p_mob.add_argument("--dry-run", action="store_true")
    p_mob.set_defaults(func=cmd_deploy_mobile)

    p_all = sub.add_parser("deploy-all", help="Rollt Backend + Mobile App gemeinsam auf Contabo aus")
    p_all.add_argument("--api-url", default=DEFAULT_API_URL)
    p_all.add_argument("--url", default=DEFAULT_APP_URL)
    p_all.add_argument("--sync-data", action="store_true")
    p_all.add_argument("--dry-run", action="store_true")
    p_all.set_defaults(func=cmd_deploy_all)

    p_status = sub.add_parser("status", help="Zeigt den Container-Status auf Contabo")
    p_status.set_defaults(func=cmd_status)

    p_logs = sub.add_parser("logs", help="Zeigt Container-Logs")
    p_logs.add_argument("target", choices=["api", "mobile"])
    p_logs.add_argument("--lines", type=int, default=60)
    p_logs.add_argument("-f", "--follow", action="store_true")
    p_logs.set_defaults(func=cmd_logs)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
