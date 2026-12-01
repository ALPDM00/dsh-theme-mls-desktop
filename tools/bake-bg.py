#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 tauceti.world 的线框几何离线烘焙成背景图层（参考实现，零依赖）。

产物两类：
  1. planet.bin     行星线框：u32 顶点数(个 vec3) + u32 索引数 + int16 vec3[] + u16 idx[]
                    顶点已归一化到单位球（值 /32767）。
  2. print-*.png    地点地图印张：RGBA，线为纯白不透明、背景全透明。
                    运行时用 CSS mask（mask-image）填 accent 色，所以烘死颜色没意义。

用法：
  python tools/bake-bg.py --src <tauceti 镜像>/_mirror/cdn --out assets/bg
  python tools/bake-bg.py --src ... --out ... --only Outpost   # 只烘一个地点
"""
import argparse
import io
import json
import os
import struct
import sys
import time
import zipfile
import zlib

# ---------------------------------------------------------------------------
#  格式（实测自 .chunks，2026-11-26）
#  文件 = 若干连续段：[u32 zipLen][zip 数据]
#  zip 内只有一个条目，compress_type=0（STORED，未压缩）
#  条目内容 = [u32 nFloats][u32 nIdx][f32 × nFloats][u32 × nIdx]
#  地点地图：nIdx 两两成对，是 LineSegments（线段，不是三角面）
#  坐标：地点地图在 XZ 平面（原站相机 [0,3000,0.001] 俯视原点，Y 是高度）
# ---------------------------------------------------------------------------

PLANET = "3fdfae69-bf8b-4f7a-a2a2-d331afedae3a.chunks"

#  location -> (chunks 文件, 取景中心 x, 取景中心 z, 半宽(单位), 输出名)
VIEWS = [
    ("Outpost",    "4a5b068f-2bcc-4c19-ac2c-33f4fadba063.chunks", -10.93,  3.61,  9.0, "print-outpost-pinwheel"),
    ("Outpost",    "4a5b068f-2bcc-4c19-ac2c-33f4fadba063.chunks",   1.46,  1.34,  7.0, "print-outpost-dorms"),
    ("Perimeter",  "9fdba452-9beb-41a4-9100-19a6948e3587.chunks",  18.36, -13.75, 10.0, "print-perimeter-station"),
    ("Perimeter",  "9fdba452-9beb-41a4-9100-19a6948e3587.chunks", -26.82,  -5.08, 10.0, "print-perimeter-hauler"),
    ("Dire Marsh", "8a7afd32-1c1e-4e9e-8649-80a1415d08ba.chunks",  -9.48,  -8.22, 10.0, "print-dmarsh-greenhouse"),
    ("Dire Marsh", "8a7afd32-1c1e-4e9e-8649-80a1415d08ba.chunks", -17.41,   6.35, 10.0, "print-dmarsh-ponds"),
]

PRINT_W = 1800
PRINT_H = 1044          # 约 1.72:1，和窗口常见比例接近


def decode(path):
    raw = open(path, "rb").read()
    off, verts, idx = 0, [], []
    while off < len(raw):
        (n,) = struct.unpack("<I", raw[off:off + 4])
        z = zipfile.ZipFile(io.BytesIO(raw[off + 4:off + 4 + n]))
        b = z.read(z.namelist()[0])
        nv, ni = struct.unpack("<2I", b[:8])
        verts.extend(struct.unpack("<%df" % nv, b[8:8 + nv * 4]))
        idx.extend(struct.unpack("<%dI" % ni, b[8 + nv * 4:8 + nv * 4 + ni * 4]))
        off += 4 + n
    return verts, idx


def png_rgba(w, h, buf):
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + bytes(buf[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b""))


def bake_print(src, fn, cx, cz, half, out_png):
    t0 = time.time()
    V, I = decode(os.path.join(src, fn))
    n = len(V) // 3
    s = PRINT_W / (2.0 * half)
    ox = PRINT_W / 2 - cx * s
    oy = PRINT_H / 2 - cz * s
    px = [0] * n
    py = [0] * n
    for i in range(n):
        px[i] = int(ox + V[i * 3] * s)
        py[i] = int(oy - V[i * 3 + 2] * s)      # XZ 平面：z 当竖直方向
    buf = bytearray(PRINT_W * PRINT_H * 4)
    segs = len(I) // 2
    lit = 0
    for k in range(segs):
        a, c = I[2 * k], I[2 * k + 1]
        x1, y1, x2, y2 = px[a], py[a], px[c], py[c]
        dx, dy = x2 - x1, y2 - y1
        steps = max(abs(dx), abs(dy))
        if steps <= 0 or steps > 8192:
            continue
        sx, sy = dx / steps, dy / steps
        x, y = float(x1), float(y1)
        for _ in range(steps + 1):
            xi, yi = int(x), int(y)
            if 0 <= xi < PRINT_W and 0 <= yi < PRINT_H:
                o = (yi * PRINT_W + xi) * 4
                if buf[o + 3] == 0:
                    lit += 1
                buf[o] = buf[o + 1] = buf[o + 2] = 255
                buf[o + 3] = 255
            x += sx
            y += sy
    data = png_rgba(PRINT_W, PRINT_H, buf)
    open(out_png, "wb").write(data)
    print("  %-34s %dx%d  lit=%d  png=%.2fMB  %.1fs"
          % (os.path.basename(out_png), PRINT_W, PRINT_H, lit, len(data) / 1048576, time.time() - t0))


def bake_planet(src, out_bin):
    V, I = decode(os.path.join(src, PLANET))
    n = len(V) // 3
    q = []
    for i in range(n):
        q += [max(-32767, min(32767, int(round(V[i * 3 + j] * 2 * 32767)))) for j in range(3)]
    body = struct.pack("<II", n, len(I)) + struct.pack("<%dh" % len(q), *q) + struct.pack("<%dH" % len(I), *I)
    open(out_bin, "wb").write(body)
    print("  %-34s verts=%d idx=%d  bin=%.1fKB" % (os.path.basename(out_bin), n, len(I), len(body) / 1024))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="tauceti 镜像的 _mirror/cdn 目录")
    ap.add_argument("--out", required=True, help="输出目录（如 assets/bg）")
    ap.add_argument("--only", default=None, help="只烘某个地点（Outpost / Perimeter / Dire Marsh）")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)

    print("planet:")
    bake_planet(a.src, os.path.join(a.out, "planet.bin"))

    print("prints:")
    for loc, fn, cx, cz, half, name in VIEWS:
        if a.only and a.only.lower() != loc.lower():
            continue
        bake_print(a.src, fn, cx, cz, half, os.path.join(a.out, name + ".png"))

    manifest = {
        "generated": time.strftime("%Y-%m-%d %H:%M"),
        "note": "prints are white-on-transparent RGBA; tint at runtime with CSS mask + --mar-accent",
        "printSize": [PRINT_W, PRINT_H],
        "views": [{"location": v[0], "name": v[4], "center": [v[2], v[3]], "halfWidth": v[5 - 1]}
                  for v in VIEWS],
    }
    open(os.path.join(a.out, "manifest.json"), "w", encoding="utf-8").write(
        json.dumps(manifest, ensure_ascii=False, indent=1))
    print("done ->", a.out)


if __name__ == "__main__":
    main()
