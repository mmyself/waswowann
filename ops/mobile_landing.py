"""Landing page and Expo SDK version helpers for WasWoWann Mobile VPN distribution."""

from __future__ import annotations

import html
import json
import re
from pathlib import Path
from urllib.parse import urlparse


def detect_sdk_version(package_json_path: Path) -> str:
    """Derive Expo SDK version (e.g. '58.0.0') from mobile/package.json."""
    data = json.loads(package_json_path.read_text(encoding="utf-8"))
    raw = str(data.get("dependencies", {}).get("expo", "")).strip()
    match = re.search(r"(\d+)", raw)
    if not match:
        raise ValueError(f"Konnte Expo SDK-Version nicht aus {package_json_path} lesen: {raw!r}")
    return f"{match.group(1)}.0.0"


def render_mobile_landing_html(
    public_base_url: str,
    api_base_url: str,
    sdk_version: str,
    app_version: str,
    built_at: str,
    commit_sha: str,
) -> str:
    """Render an Editorial Light installation & launch page for Expo Go over NetBird VPN."""
    base = public_base_url.rstrip("/")
    parsed = urlparse(base)
    exps_url = f"exps://{parsed.netloc}{parsed.path}".rstrip("/")
    safe_exps = html.escape(exps_url)
    safe_https = html.escape(base)
    safe_api = html.escape(api_base_url.rstrip("/"))
    safe_sdk = html.escape(sdk_version)
    safe_ver = html.escape(app_version)
    safe_time = html.escape(built_at)
    safe_commit = html.escape(commit_sha or "lokal")

    return f"""<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>WasWoWann Mobil · Expo Go im VPN</title>
  <style>
    :root {{
      --paper: #FAFAFA;
      --surface: #FFFFFF;
      --ink: #111111;
      --muted: #71717A;
      --line: #E4E4E7;
      --rust: #D9482B;
      --rust-soft: #FDF1EE;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      padding: 28px 16px 48px;
      background: var(--paper);
      color: var(--ink);
      font-family: 'Avenir Next', Avenir, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      line-height: 1.6;
    }}
    .wrap {{
      max-width: 660px;
      margin: 0 auto;
    }}
    .eyebrow {{
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--rust);
      margin-bottom: 10px;
    }}
    .dot {{
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--rust);
    }}
    h1 {{
      font-family: Georgia, 'Times New Roman', serif;
      font-weight: 500;
      font-size: 2.25rem;
      line-height: 1.15;
      margin: 0 0 10px;
      letter-spacing: -0.02em;
    }}
    .lead {{
      color: var(--muted);
      margin: 0 0 24px;
    }}
    .card {{
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 20px;
      box-shadow: 0 10px 26px rgba(17, 17, 17, 0.05);
      margin-bottom: 18px;
    }}
    .btn-primary {{
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 46px;
      padding: 10px 22px;
      background: var(--ink);
      color: #FFFFFF;
      text-decoration: none;
      font-weight: 700;
      border-radius: 4px;
      font-size: 15px;
    }}
    .btn-primary span {{
      margin-left: 10px;
      color: #F4A391;
    }}
    .url-box {{
      margin-top: 14px;
      padding: 10px 12px;
      background: var(--paper);
      border: 1px solid var(--line);
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      word-break: break-all;
      user-select: all;
    }}
    ol {{
      padding-left: 20px;
      margin: 12px 0 0;
    }}
    li {{
      margin-bottom: 8px;
    }}
    .meta {{
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--muted);
      margin-top: 14px;
    }}
    .api-pill {{
      display: inline-block;
      margin-top: 8px;
      padding: 4px 8px;
      background: var(--rust-soft);
      border: 1px solid #E8B9AC;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--ink);
    }}
  </style>
</head>
<body>
  <main class="wrap">
    <div class="eyebrow"><span class="dot"></span> WasWoWann · Mobil im NetBird-VPN</div>
    <h1>WasWoWann auf deinem Handy</h1>
    <p class="lead">Beobachtungen fotografieren, Standort erfassen und den Zukunftsgraphen unterwegs direkt im VPN nutzen — rund um die Uhr ohne laufenden Mac.</p>

    <section class="card">
      <a class="btn-primary" href="{safe_exps}">In Expo Go öffnen <span>↗</span></a>
      <div class="url-box">{safe_exps}</div>
      <div class="api-pill">API: {safe_api}</div>
      <div class="meta">
        Version {safe_ver} · Expo SDK {safe_sdk} · Build {safe_commit} · {safe_time}
      </div>
    </section>

    <section class="card">
      <strong>Kurzanleitung (kein Login nötig):</strong>
      <ol>
        <li><strong>NetBird-VPN</strong> auf dem Handy einschalten.</li>
        <li>Die App <strong>Expo Go</strong> (App Store / Google Play) installieren.</li>
        <li>Oben auf <strong>„In Expo Go öffnen“</strong> tippen oder in Expo Go über <em>Enter URL manually</em> <code>{safe_exps}</code> einfügen (alternativ <code>{safe_https}</code>).</li>
        <li>Die App verbindet sich automatisch direkt mit deinem WasWoWann-Server im VPN.</li>
      </ol>
    </section>
  </main>
</body>
</html>
"""
