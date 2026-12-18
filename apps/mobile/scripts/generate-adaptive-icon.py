#!/usr/bin/env python3
"""
Build launcher icons from the master artwork.

Android adaptive icons apply a circular/squircle mask (~17% inset). Foreground art must
fit inside the 66% safe zone or edges get clipped.

This script:
  1. Trims letterbox padding from source (if needed)
  2. Scales artwork to fit inside the safe zone (contain — never cover-crop)
  3. Writes adaptive-icon-foreground.png + app-icon.png and syncs Android mipmaps
"""
from __future__ import annotations

import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
ANDROID_RES = os.path.join(ROOT, "android", "app", "src", "main", "res")
for _name in ("gumasta-launcher-master.png", "gumasta-launcher-master.jpg", "gumasta-brand.png", "app-icon.png"):
    _candidate = os.path.join(ASSETS, _name)
    if os.path.isfile(_candidate):
        SRC = _candidate
        break
else:
    SRC = os.path.join(ASSETS, "app-icon.png")
OUT_FG = os.path.join(ROOT, "assets", "adaptive-icon-foreground.png")
OUT_ICON = os.path.join(ROOT, "assets", "app-icon.png")
SIZE = 1024
# Google adaptive icon safe zone — logo must fit inside this fraction of the canvas.
ANDROID_SAFE_ZONE = 0.66
# iOS / legacy square icon — slightly larger but still fully inside rounded rect.
APP_ICON_SAFE_ZONE = 0.78
# Must match app.json android.adaptiveIcon.backgroundColor and res/values/colors.xml iconBackground
ADAPTIVE_BG = (30, 77, 43)  # #1e4d2b — Gumasta app icon green


def is_padding_pixel(r: int, g: int, b: int, a: int, thresh: int = 28) -> bool:
    if a < 12:
        return True
    if r <= thresh and g <= thresh and b <= thresh:
        return True
    # Export / screenshot letterbox — must not count as logo
    if r >= 245 and g >= 245 and b >= 245:
        return True
    return False


def trim_letterbox(im: Image.Image, thresh: int = 28) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    min_x, min_y, max_x, max_y = w, h, 0, 0
    found = False
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if is_padding_pixel(r, g, b, a, thresh):
                continue
            found = True
            min_x = min(min_x, x)
            min_y = min(min_y, y)
            max_x = max(max_x, x)
            max_y = max(max_y, y)
    if not found:
        return im
    return im.crop((min_x, min_y, max_x + 1, max_y + 1))


def content_bbox(im: Image.Image, thresh: int = 28) -> tuple[int, int, int, int] | None:
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    min_x, min_y, max_x, max_y = w, h, 0, 0
    found = False
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if is_padding_pixel(r, g, b, a, thresh):
                continue
            found = True
            min_x = min(min_x, x)
            min_y = min(min_y, y)
            max_x = max(max_x, x)
            max_y = max(max_y, y)
    if not found:
        return None
    return min_x, min_y, max_x + 1, max_y + 1


def foreground_on_brand_background(im: Image.Image, size: int, safe_fraction: float) -> Image.Image:
    """Adaptive foreground: full canvas brand green + logo (no white halo on launchers)."""
    logo = fit_inside_safe_zone(im, size, safe_fraction)
    canvas = Image.new("RGBA", (size, size), ADAPTIVE_BG + (255,))
    canvas.paste(logo, (0, 0), logo)
    return canvas


def fit_inside_safe_zone(im: Image.Image, size: int, safe_fraction: float) -> Image.Image:
    """Contain-scale logo inside safe zone — no edge clipping on launcher masks."""
    im = im.convert("RGBA")
    bbox = content_bbox(im)
    if bbox:
        im = im.crop(bbox)
    max_side = int(size * safe_fraction)
    ratio = min(max_side / im.width, max_side / im.height)
    nw, nh = max(1, int(im.width * ratio)), max(1, int(im.height * ratio))
    logo = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(logo, ((size - nw) // 2, (size - nh) // 2), logo)
    return canvas


def to_opaque_icon(rgba: Image.Image, bg: tuple[int, int, int]) -> Image.Image:
    base = Image.new("RGB", rgba.size, bg)
    base.paste(rgba, mask=rgba.split()[3])
    return base


def is_full_bleed_launcher(im: Image.Image) -> bool:
    w, h = im.size
    return w >= 900 and h >= 900 and abs(w - h) <= 4


def corners_are_light(im: Image.Image, thresh: int = 240) -> bool:
    im = im.convert("RGBA")
    w, h = im.size
    pts = [(2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3)]
    px = im.load()
    bright = 0
    for x, y in pts:
        r, g, b, a = px[x, y]
        if a > 200 and r >= thresh and g >= thresh and b >= thresh:
            bright += 1
    return bright >= 3


def fit_full_image_contain(
    im: Image.Image,
    size: int,
    safe_fraction: float,
    bg: tuple[int, int, int],
) -> Image.Image:
    """Scale entire artwork (incl. white card) inside safe zone — no logo-only crop."""
    im = im.convert("RGBA")
    max_side = int(size * safe_fraction)
    ratio = min(max_side / im.width, max_side / im.height)
    nw, nh = max(1, int(im.width * ratio)), max(1, int(im.height * ratio))
    logo = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), bg + (255,))
    canvas.paste(logo, ((size - nw) // 2, (size - nh) // 2), logo)
    return canvas


def sync_android_mipmaps(app_icon: Image.Image, foreground: Image.Image) -> None:
    launcher_sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    fg_sizes = {
        "mipmap-mdpi": 108,
        "mipmap-hdpi": 162,
        "mipmap-xhdpi": 216,
        "mipmap-xxhdpi": 324,
        "mipmap-xxxhdpi": 432,
    }
    if not os.path.isdir(ANDROID_RES):
        print("⊘ android/res not found — skip mipmap sync (Expo prebuild only)")
        return
    for folder, px in launcher_sizes.items():
        out_dir = os.path.join(ANDROID_RES, folder)
        if not os.path.isdir(out_dir):
            continue
        icon = app_icon.resize((px, px), Image.Resampling.LANCZOS)
        icon.save(os.path.join(out_dir, "ic_launcher.webp"), "WEBP", quality=92)
        icon.save(os.path.join(out_dir, "ic_launcher_round.webp"), "WEBP", quality=92)
    for folder, px in fg_sizes.items():
        out_dir = os.path.join(ANDROID_RES, folder)
        if not os.path.isdir(out_dir):
            continue
        fg = foreground.resize((px, px), Image.Resampling.LANCZOS)
        fg.save(os.path.join(out_dir, "ic_launcher_foreground.webp"), "WEBP", quality=92)
    print("✓ Android mipmap webp icons updated")


def main() -> None:
    if not os.path.isfile(SRC):
        raise SystemExit(f"Missing source icon: {SRC}")

    raw = Image.open(SRC).convert("RGBA")
    if is_full_bleed_launcher(raw):
        trimmed = raw
    else:
        trimmed = trim_letterbox(raw)

    bg = (255, 255, 255) if corners_are_light(trimmed) else ADAPTIVE_BG
    if is_full_bleed_launcher(trimmed) and corners_are_light(trimmed):
        foreground = fit_full_image_contain(trimmed, SIZE, ANDROID_SAFE_ZONE, bg)
        app_rgba = fit_full_image_contain(trimmed, SIZE, APP_ICON_SAFE_ZONE, bg)
    else:
        foreground = foreground_on_brand_background(trimmed, SIZE, ANDROID_SAFE_ZONE)
        app_rgba = fit_inside_safe_zone(trimmed, SIZE, APP_ICON_SAFE_ZONE)

    foreground.save(OUT_FG, optimize=True)
    opaque = to_opaque_icon(app_rgba, bg)
    opaque.save(OUT_ICON, optimize=True)
    sync_android_mipmaps(opaque, foreground)

    bbox = foreground.getbbox()
    fill_pct = 0.0
    if bbox:
        fill_pct = max(bbox[2] - bbox[0], bbox[3] - bbox[1]) / SIZE * 100
    print(f"✓ source {SRC}")
    print(f"✓ trimmed {raw.size} → {trimmed.size}")
    print(f"✓ {OUT_FG} (safe zone {ANDROID_SAFE_ZONE:.0%}, artwork ~{fill_pct:.0f}% of canvas)")
    print(f"✓ {OUT_ICON} (safe zone {APP_ICON_SAFE_ZONE:.0%}, opaque)")


if __name__ == "__main__":
    main()
