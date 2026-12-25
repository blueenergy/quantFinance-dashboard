#!/usr/bin/env python3
"""Generate the mobile PWA icons (180 / 192 / 512, v2).

Dependency-light on purpose: numpy + stdlib zlib only, no Pillow.
Run from anywhere: python3 mobile/scripts/gen_icons.py

Design (v2): deep-blue diagonal gradient with soft cyan glow, four ascending
candlesticks with a gold accent candle, subtle drop shadows and a faint
faded trend line. Content stays inside the maskable safe zone (80% circle).
Bump ICON_VERSION when changing the artwork; manifest/index/sw references
use the versioned filenames for cache busting.
"""
import struct
import zlib
from pathlib import Path

import numpy as np

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "icons"
SIZES = (180, 192, 512)
ICON_VERSION = "v2"

# (center x, wick top, wick bottom, body top, body bottom, body half-width, accent)
CANDLES = [
    (0.300, 0.300, 0.735, 0.445, 0.650, 0.042, False),
    (0.435, 0.245, 0.680, 0.355, 0.565, 0.045, False),
    (0.570, 0.275, 0.610, 0.325, 0.515, 0.048, True),
    (0.705, 0.205, 0.555, 0.255, 0.455, 0.050, False),
]


def rounded_rect_sdf(xx, yy, cx, cy, hw, hh, r):
    qx = np.abs(xx - cx) - (hw - r)
    qy = np.abs(yy - cy) - (hh - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def blend(img, rgb, alpha):
    alpha = np.clip(alpha, 0.0, 1.0)[..., None]
    rgb = np.asarray(rgb, dtype=np.float64)
    img[..., :3] = img[..., :3] * (1 - alpha) + rgb * alpha


def render(size):
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float64) / (size - 1)
    edge = 1.15 / size

    def coverage(sdf):
        return np.clip(0.5 - sdf / edge, 0.0, 1.0)

    # Base: diagonal blue gradient (#0E63E0 -> #0742A8 -> #03184E).
    t = np.clip(xx * 0.72 + yy * 0.55, 0.0, 1.0)
    t = t * t * (3 - 2 * t)
    start = np.array([14, 99, 224], dtype=np.float64)
    mid = np.array([7, 66, 168], dtype=np.float64)
    end = np.array([3, 24, 78], dtype=np.float64)
    img = np.zeros((size, size, 4), dtype=np.float64)
    for channel in range(3):
        img[..., channel] = np.where(
            t < 0.55,
            start[channel] * (1 - t / 0.55) + mid[channel] * (t / 0.55),
            mid[channel] * (1 - (t - 0.55) / 0.45) + end[channel] * ((t - 0.55) / 0.45),
        )
    img[..., 3] = 255.0

    # Soft cyan glow top-left.
    glow = np.exp(-(((xx - 0.24) / 0.52) ** 2 + ((yy - 0.18) / 0.50) ** 2) * 2.1) * 0.42
    blend(img, (86, 175, 255), glow)

    # Warm glow behind the golden candle.
    accent_glow = np.exp(-(((xx - 0.56) / 0.30) ** 2 + ((yy - 0.42) / 0.32) ** 2) * 2.0) * 0.13
    blend(img, (255, 190, 70), accent_glow)

    # Bottom-right vignette for depth.
    vignette = np.clip((xx - 0.52) * 0.55 + (yy - 0.52) * 0.55, 0, 1) * 0.22
    blend(img, (1, 12, 42), vignette)

    # Faint rising trend line behind the candles (faded at both ends).
    x0, y0 = 0.205, 0.680
    x1, y1 = 0.795, 0.290
    progress = np.clip((xx - x0) / (x1 - x0), 0, 1)
    line_y = y0 + (y1 - y0) * progress - 0.035 * np.sin(np.pi * progress)
    dline = np.where((xx >= x0) & (xx <= x1), np.abs(yy - line_y), 9.0)
    fade = (np.clip((xx - x0) / 0.14, 0, 1) * np.clip((x1 - xx) / 0.14, 0, 1)) ** 0.7
    blend(img, (150, 220, 255), np.exp(-(dline / 0.030) ** 2) * 0.09 * fade)
    blend(img, (220, 244, 255), np.clip(1 - (dline - 0.006) / (edge * 1.4), 0, 1) * 0.24 * fade)

    wick_hw = 0.015

    # Unified soft drop shadow behind all candles.
    shadow_alpha = np.zeros_like(xx)
    for cx, wt, wb, bt, bb, bhw, _accent in CANDLES:
        shifted_wick = rounded_rect_sdf(xx, yy, cx + 0.006, (wt + wb) / 2 + 0.020, wick_hw, (wb - wt) / 2, wick_hw)
        shifted_body = rounded_rect_sdf(xx, yy, cx + 0.006, (bt + bb) / 2 + 0.020, bhw, (bb - bt) / 2, 0.016)
        sdf = np.minimum(shifted_wick, shifted_body)
        shadow = np.clip(1 - sdf / 0.050, 0, 1) ** 2 * 0.42
        shadow_alpha = 1 - (1 - shadow_alpha) * (1 - shadow)
    blend(img, (1, 10, 36), shadow_alpha)

    # Candles: wick + gradient body + top highlight.
    for cx, wt, wb, bt, bb, bhw, accent in CANDLES:
        wick = rounded_rect_sdf(xx, yy, cx, (wt + wb) / 2, wick_hw, (wb - wt) / 2, wick_hw)
        body = rounded_rect_sdf(xx, yy, cx, (bt + bb) / 2, bhw, (bb - bt) / 2, 0.016)

        blend(img, (214, 234, 255), coverage(wick) * 0.94)

        v = np.clip((yy - bt) / max(bb - bt, 1e-6), 0, 1)[..., None]
        if accent:
            top = np.array([255, 218, 112], dtype=np.float64)
            bottom = np.array([244, 154, 18], dtype=np.float64)
        else:
            top = np.array([255, 255, 255], dtype=np.float64)
            bottom = np.array([222, 237, 255], dtype=np.float64)
        body_rgb = top[None, None, :] * (1 - v) + bottom[None, None, :] * v
        alpha = coverage(body)[..., None]
        img[..., :3] = img[..., :3] * (1 - alpha) + body_rgb * alpha

        highlight = np.exp(-((yy - (bt + 0.014)) / 0.010) ** 2) * coverage(body) * 0.32
        highlight_rgb = (255, 245, 210) if accent else (255, 255, 255)
        blend(img, highlight_rgb, highlight)

    return np.clip(img, 0, 255).astype(np.uint8)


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
        path = OUT_DIR / f"icon-{size}-{ICON_VERSION}.png"
        write_png(path, render(size))
        print(f"wrote {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
