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
OPT_DIR = os.path.join(ASSETS, "opt")
OUT = os.path.join(ROOT, "index.html")

# 贴图 -> (相对路径, 目标宽, 目标高, WebP 质量, 灰度模式)
# 原始大图保留在 assets/ 下不改动，优化后的 WebP 缓存到 assets/opt/。
ASSET_SPECS = {
    "day": ("earth_day_5120.jpg", 2048, 1024, 72, False),
    "night": ("earth_night_3600.jpg", 1536, 768, 72, False),
    "spec": ("fallback/fb_spec.jpg", 1024, 512, 56, True),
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


def optimize_image(src_path: str, key: str, width: int, height: int, quality: int, gray: bool) -> str:
    os.makedirs(OPT_DIR, exist_ok=True)
    tag = "L" if gray else "RGB"
    dst_path = os.path.join(OPT_DIR, f"{key}_{width}x{height}_q{quality}_{tag}.webp")
    src_mtime = os.path.getmtime(src_path)
    if os.path.exists(dst_path) and os.path.getmtime(dst_path) >= src_mtime:
        return dst_path

    # 优先使用 Pillow 缩放并导出 WebP (method=6)
    try:
        from PIL import Image
        with Image.open(src_path) as im:
            mode = "L" if gray else "RGB"
            if im.mode != mode:
                im = im.convert(mode)
            if im.size != (width, height):
                im = im.resize((width, height), Image.Resampling.LANCZOS)
            im.save(dst_path, format="WEBP", quality=quality, method=6)
        return dst_path
    except Exception:
        pass

    # 回退到 cwebp CLI
    try:
        cmd = [
            "cwebp", "-quiet", "-m", "6", "-q", str(quality),
            "-resize", str(width), str(height),
            src_path, "-o", dst_path,
        ]
        res = subprocess.run(cmd, capture_output=True)
        if res.returncode == 0 and os.path.exists(dst_path):
            return dst_path
    except Exception:
        pass

    # 若均不可用则回退原图
    return src_path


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
    for key, (rel, w, h, q, gray) in ASSET_SPECS.items():
        p = os.path.join(ASSETS, rel)
        if not os.path.exists(p):
            print(f"  [warn] 贴图缺失，回退到程序化贴图：{rel}")
            continue
        opt_p = optimize_image(p, key, w, h, q, gray)
        uri = data_uri(opt_p)
        parts.append(f'"{key}":"{uri}"')
        orig_kb = os.path.getsize(p) / 1024
        opt_kb = os.path.getsize(opt_p) / 1024
        b64_kb = len(uri) / 1024
        print(f"  贴图 {key:6s} {os.path.basename(opt_p):30s} {orig_kb:7.1f} KB -> {opt_kb:6.1f} KB (base64 {b64_kb:6.1f} KB)")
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
