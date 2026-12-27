#!/usr/bin/env python3
"""Bundle src/* + vendored three.js r170 + Blender-baked WebP PBR assets into one zero-external-resource index.html.

Usage: python3 build.py
"""
from pathlib import Path
import base64
import hashlib
import json
import re
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
ASSETS = ROOT / "assets"
MODULES = [name + ".js" for name in "levels physics audio shaders fx rover scenery world ui game main".split()]
BAKED_TEXTURES = [
    ("cliffAlbedo", "cliff_albedo.webp"),
    ("cliffNormal", "cliff_normal.webp"),
    ("grassAlbedo", "grass_albedo.webp"),
    ("grassNormal", "grass_normal.webp"),
    ("sakuraCluster", "sakura_cluster.webp"),
    ("foliageCluster", "foliage_cluster.webp"),
    ("flowersStrip", "flowers_strip.webp"),
    ("trackNormal", "track_normal.webp"),
]


def three_namespace(library: str):
    m = re.search(r"\nexport\s*\{([^}]+)\};\s*$", library)
    if not m:
        sys.exit("Cannot locate the Three.js export list")
    pairs = []
    for entry in m.group(1).split(","):
        parts = [p.strip() for p in entry.strip().split(" as ")]
        pairs.append((parts[-1], parts[0]))
    body = library[: m.start()]
    ns = "{" + ",".join(json.dumps(public) + ":" + local for public, local in pairs) + "}"
    return body, ns


def embed_assets():
    asset_map = {}
    total_bytes = 0
    for key, filename in BAKED_TEXTURES:
        path = ASSETS / filename
        if not path.exists():
            sys.exit("Missing Blender-baked asset: " + str(path))
        raw = path.read_bytes()
        total_bytes += len(raw)
        asset_map[key] = "data:image/webp;base64," + base64.b64encode(raw).decode("ascii")
    return "window.__SKYRAIL_ASSETS__ = " + json.dumps(asset_map, separators=(",", ":")) + ";\n", total_bytes


def main():
    shell = (SRC / "shell.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    library = (ROOT / "vendor" / "three.module.js").read_text(encoding="utf-8")
    license_text = (ROOT / "vendor" / "LICENSE-three.txt").read_text(encoding="utf-8")
    # Three includes reference URLs in comments and the DOM namespace literal.
    library = library.replace("http://www.w3.org/1999/xhtml", "http:" + r"\x2f\x2fwww.w3.org/1999/xhtml")
    library = re.sub(r"https?://", "", library)
    body, ns = three_namespace(library)
    assets_js, assets_bytes = embed_assets()
    pieces = []
    for name in MODULES:
        p = SRC / name
        code = p.read_text(encoding="utf-8")
        if "</script" in code.lower():
            sys.exit("Unsafe closing script tag in " + name)
        pieces.append("/* ===== %s ===== */\n%s" % (name, code))

    script = (
        "/* three.js r170 (MIT) — " + license_text.replace("*/", "* /").strip().replace("\n", " ") + " */\n"
        "(() => {\n'use strict';\n"
        "const THREE = (() => {\n" + body + "\nreturn " + ns + ";\n})();\n"
        "window.THREE = THREE;\n"
        + assets_js
        + "\n\n".join(pieces)
        + "\n})();\n"
    )
    html = shell.replace("/*__STYLE__*/", css).replace("/*__SCRIPT__*/", script)
    if "/*__STYLE__*/" in html or "/*__SCRIPT__*/" in html:
        sys.exit("Shell placeholders do not match")

    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    print(
        "[done] index.html: %s B (assets %s B), sha256 %s"
        % (
            format(out.stat().st_size, ","),
            format(assets_bytes, ","),
            hashlib.sha256(out.read_bytes()).hexdigest()[:16],
        )
    )


if __name__ == "__main__":
    main()
