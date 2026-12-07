from __future__ import annotations

import json
import sys
from pathlib import Path

OPS_DIR = Path(__file__).resolve().parents[2] / "ops"
if str(OPS_DIR) not in sys.path:
    sys.path.insert(0, str(OPS_DIR))

from mobile_landing import detect_sdk_version, render_mobile_landing_html  # noqa: E402
from waswowannctl import extract_launch_asset_url, render_caddy_snippet  # noqa: E402


def test_detect_sdk_version(tmp_path: Path) -> None:
    pkg = tmp_path / "package.json"
    pkg.write_text(json.dumps({"dependencies": {"expo": "~58.1.1"}}), encoding="utf-8")
    assert detect_sdk_version(pkg) == "58.0.0"


def test_render_mobile_landing_html_contains_exps_and_api() -> None:
    html = render_mobile_landing_html(
        public_base_url="https://waswowann-app.healthy.net-stuff.de",
        api_base_url="https://waswowann.healthy.net-stuff.de",
        sdk_version="58.0.0",
        app_version="1.0.0",
        built_at="2026-12-07T11:00:00Z",
        commit_sha="6a9df23",
    )
    assert "exps://waswowann-app.healthy.net-stuff.de" in html
    assert "https://waswowann.healthy.net-stuff.de" in html
    assert "Expo SDK 58.0.0" in html
    assert "6a9df23" in html
    assert "kein Login nötig" in html


def test_render_caddy_snippet_rewrites_custom_hosts() -> None:
    rendered = render_caddy_snippet("https://waswowann.net-stuff.de", "https://app.waswowann.net-stuff.de")
    assert "host waswowann.net-stuff.de" in rendered
    assert "host app.waswowann.net-stuff.de" in rendered
    assert "waswowann-api:8000" in rendered
    assert "waswowann-mobile:8081" in rendered


def test_extract_launch_asset_url_json_and_multipart() -> None:
    json_manifest = json.dumps({"launchAsset": {"url": "https://app.waswowann.net-stuff.de/bundle.js"}})
    assert extract_launch_asset_url(json_manifest) == "https://app.waswowann.net-stuff.de/bundle.js"

    multipart_manifest = (
        "------boundary\r\n"
        'Content-Disposition: form-data; name="manifest"\r\n'
        "Content-Type: application/json\r\n\r\n"
        '{"id":"123","launchAsset":{"url":"https://app.waswowann.net-stuff.de/ios.bundle"}}\r\n'
        "------boundary--\r\n"
    )
    assert extract_launch_asset_url(multipart_manifest) == "https://app.waswowann.net-stuff.de/ios.bundle"
