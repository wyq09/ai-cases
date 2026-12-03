#!/usr/bin/env python3
"""把 src/* + three.js + 地球贴图打成零外部资源的单文件 index.html。

用法：python3 build.py [--dev]
  --dev  不压缩 JS（便于调试）
"""
import base64
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
ASSETS = os.path.join(ROOT, "assets")
OUT = os.path.join(ROOT, "index.html")

# 贴图 -> window.__ASSETS 的键。缺失的键由 src/main.js 里的程序化贴图兜底。
ASSET_MAP = {
    "day": "earth_day_5120.jpg",
    "night": "earth_night_3600.jpg",
    "spec": "fallback/fb_spec.jpg",
}
MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def bundle(dev: bool) -> str:
    esbuild = os.path.join(ROOT, "node_modules", ".bin", "esbuild")
    cmd = [esbuild, os.path.join(SRC, "main.js"), "--bundle", "--format=iife",
           "--target=es2020", "--legal-comments=none", "--log-level=warning"]
    if not dev:
        cmd.append("--minify")
    cmd += ["--outfile=/dev/stdout"]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        sys.stderr.write(res.stderr)
        raise SystemExit("esbuild 打包失败")
    if res.stderr.strip():
        sys.stderr.write(res.stderr)
    return res.stdout


def data_uri(path: str) -> str:
    ext = os.path.splitext(path)[1].lower()
    with open(path, "rb") as f:
        b = base64.b64encode(f.read()).decode("ascii")
    return f"data:{MIME.get(ext, 'application/octet-stream')};base64,{b}"


def main() -> None:
    dev = "--dev" in sys.argv
    js = bundle(dev)
    # 内联脚本里不能出现 </script
    js = js.replace("</script", "<\\/script")

    parts = []
    for key, rel in ASSET_MAP.items():
        p = os.path.join(ASSETS, rel)
        if not os.path.exists(p):
            print(f"  [warn] 贴图缺失，回退到程序化贴图：{rel}")
            continue
        parts.append(f'"{key}":"{data_uri(p)}"')
        print(f"  贴图 {key:6s} {rel:28s} {os.path.getsize(p) / 1e6:6.2f} MB")
    assets_js = "window.__ASSETS={" + ",".join(parts) + "};"

    with open(os.path.join(SRC, "index.html"), encoding="utf-8") as f:
        html = f.read()
    if "/*__ASSETS__*/" not in html or "/*__BUNDLE__*/" not in html:
        raise SystemExit("src/index.html 缺少占位符")
    html = html.replace("/*__ASSETS__*/", assets_js).replace("/*__BUNDLE__*/", js)

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"  JS     {len(js) / 1e6:6.2f} MB")
    print(f"  => {os.path.relpath(OUT, ROOT)}  {os.path.getsize(OUT) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
