#!/usr/bin/env python3
"""Bundle vendored Three.js r170 and src/ modules into a single offline HTML file."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
REPO_ROOT = ROOT.parent
SRC = ROOT / "src"
THREE_SOURCE = REPO_ROOT / "pelican-bike-3d" / "vendor" / "three.module.js"

MODULES = [
    "constants.js",
    "textures.js",
    "shaders.js",
    "bike.js",
    "pelican.js",
    "stage.js",
    "audio.js",
    "postfx.js",
    "ui.js",
    "main.js",
]


def inline_three() -> str:
    if not THREE_SOURCE.exists():
        sys.exit(f"Missing vendored Three.js at {THREE_SOURCE}")
    code = THREE_SOURCE.read_text(encoding="utf-8")
    export_idx = code.rfind("\nexport {")
    if export_idx == -1:
        sys.exit("Could not locate export block in three.module.js")
    export_end = code.find("};", export_idx)
    if export_end == -1:
        sys.exit("Could not locate end of export block in three.module.js")

    names_block = code[export_idx + len("\nexport {"):export_end]
    if " as " in names_block:
        sys.exit("Unexpected export alias in three.module.js")

    body = code[:export_idx]
    return (
        "const THREE = (function(){\n"
        + body
        + "\nreturn {"
        + names_block
        + "};\n})();\n"
    )


def main() -> None:
    shell = (SRC / "shell.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    three_code = inline_three()

    pieces = []
    for name in MODULES:
        path = SRC / name
        if not path.exists():
            sys.exit(f"Missing module: {path}")
        pieces.append(f"// ===== {name} =====\n" + path.read_text(encoding="utf-8"))

    # Prevent accidental </script> sequence inside inlined JS
    bundle = (
        three_code
        + "\nwindow.THREE = THREE;\n"
        + "(function(){\n'use strict';\n"
        + "\n\n".join(pieces)
        + "\n})();\n"
    ).replace("</script>", "<\\/script>")

    html = (
        shell
        .replace("/*STYLE_INLINE*/", css)
        .replace("/*SCRIPT_INLINE*/", bundle)
    )
    if "/*STYLE_INLINE*/" in html or "/*SCRIPT_INLINE*/" in html:
        sys.exit("Template placeholders did not match")

    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    size_kb = out.stat().st_size / 1024
    print(f"[build] Wrote {out} ({size_kb:,.1f} KB, zero external dependencies)")


if __name__ == "__main__":
    main()
