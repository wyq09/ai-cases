#!/usr/bin/env python3
"""Bundle loading-ui-10 src/* into a standalone zero-external-resource index.html.

Usage: python3 build.py
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"

JS_MODULES = [
    "core.js",
    "audio.js",
    "effects-a.js",
    "effects-b.js",
    "app.js",
]


def main() -> int:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = []
    for name in JS_MODULES:
        code = (SRC / name).read_text(encoding="utf-8")
        js_parts.append(f"// === {name} ===\n{code}")
    js_bundle = "\n\n".join(js_parts)

    if "/*__INLINE_CSS__*/" not in template or "/*__INLINE_JS__*/" not in template:
        print("ERROR: template.html missing inline placeholders", file=sys.stderr)
        return 1

    out = template.replace("/*__INLINE_CSS__*/", css, 1)
    out = out.replace("/*__INLINE_JS__*/", js_bundle, 1)

    target = ROOT / "index.html"
    target.write_text(out, encoding="utf-8")
    kb = target.stat().st_size / 1024.0
    print(f"Built {target.name} ({kb:.1f} KB) from {len(JS_MODULES)} JS modules + styles.css")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
