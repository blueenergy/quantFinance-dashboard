#!/usr/bin/env python3
"""Generate the mobile PWA icons (180 / 192 / 512).

Dependency-light on purpose: numpy + stdlib zlib only, no Pillow.
Run from anywhere: python3 mobile/scripts/gen_icons.py
"""
import struct
import zlib
from pathlib import Path

import numpy as np

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "icons"
SIZES = (180, 192, 512)

# (center x, wick top, wick bottom, body top, body bottom, accent)
CANDLES = [
    (0.30, 0.30, 0.72, 0.44, 0.64, False),
    (0.43, 0.24, 0.66, 0.34, 0.54, False),
    (0.57, 0.28, 0.60, 0.32, 0.52, True),
    (0.70, 0.18, 0.55, 0.24, 0.46, False),
]


def rounded_rect_sdf(xx, yy, cx, cy, hw, hh, r):
    qx = np.abs(xx - cx) - (hw - r)
    qy = np.abs(yy - cy) - (hh - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def blend(img, rgb, alpha, size):
    alpha = np.clip(alpha, 0.0, 1.0)[..., None]
    img[..., 0:3] = img[..., 0:3] * (1 - alpha) + np.array(rgb, dtype=np.float64) * alpha


def render(size):
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float64) / (size - 1)

    # Diagonal brand gradient #0a6cd2 → #03367f.
    t = np.clip((xx + yy) / 2.0, 0.0, 1.0)
    start = np.array([10, 108, 210], dtype=np.float64)
    end = np.array([3, 54, 127], dtype=np.float64)
    img = np.zeros((size, size, 4), dtype=np.float64)
    for channel in range(3):
        img[..., channel] = start[channel] * (1 - t) + end[channel] * t
    img[..., 3] = 255.0

    # Soft top-left glow.
    glow = np.clip(1 - np.hypot(xx - 0.15, yy - 0.1) * 1.15, 0, 1) ** 2 * 0.16
    blend(img, (255, 255, 255), glow, size)

    edge = 1.2 / size

    def coverage(sdf):
        return np.clip(0.5 - sdf / edge, 0.0, 1.0)

    def draw_candle(cx, w_top, w_bottom, b_top, b_bottom, accent):
        wick_hw = 0.011
        wick_cy = (w_top + w_bottom) / 2
        wick_hh = (w_bottom - w_top) / 2
        wick_sdf = rounded_rect_sdf(xx, yy, cx, wick_cy, wick_hw, wick_hh, wick_hw)
        blend(img, (255, 255, 255), coverage(wick_sdf), size)

        body_hw = 0.038
        body_cy = (b_top + b_bottom) / 2
        body_hh = (b_bottom - b_top) / 2
        body_sdf = rounded_rect_sdf(xx, yy, cx, body_cy, body_hw, body_hh, 0.014)
        color = (255, 179, 0) if accent else (255, 255, 255)
        blend(img, color, coverage(body_sdf), size)

    for candle in CANDLES:
        draw_candle(*candle)

    rgba = np.clip(img, 0, 255).astype(np.uint8)
    return rgba


def write_png(path, rgba):
    height, width, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[row].tobytes() for row in range(height))

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in SIZES:
        path = OUT_DIR / f"icon-{size}.png"
        write_png(path, render(size))
        print(f"wrote {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
