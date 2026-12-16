#!/usr/bin/env python3
"""
Generate progressive lunar color maps (2K & 4K) and a derived tangent-space
normal map from clean_moon.jpg using Pillow.

Note: normal_moon.jpg is derived relief computed from surface luminance
gradients in clean_moon.jpg (high-pass filtered to emphasize craters over
broad mare albedo shifts). It is NOT real LRO elevation/DEM data.
"""

import os
from PIL import Image, ImageChops, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_COLOR = os.path.join(ROOT, "clean_moon.jpg")
OUT_DIR = os.path.join(ROOT, "textures")


def wrap_horizontal(img: Image.Image, pad: int) -> Image.Image:
    """Pad an equirectangular image horizontally by wrapping opposite edges."""
    w, h = img.size
    canvas = Image.new(img.mode, (w + pad * 2, h))
    canvas.paste(img, (pad, 0))
    canvas.paste(img.crop((w - pad, 0, w, h)), (0, 0))
    canvas.paste(img.crop((0, 0, pad, h)), (w + pad, 0))
    return canvas


def build_normal_map(src: Image.Image, width: int = 2048, height: int = 1024) -> Image.Image:
    """Derive a seamless equirectangular tangent-space normal map."""
    gray = src.convert("L").resize((width, height), Image.Resampling.LANCZOS)

    # High-pass filter suppresses broad dark-mare albedo borders while keeping crater relief
    pad = 24
    wrapped = wrap_horizontal(gray, pad)
    blurred_low = wrapped.filter(ImageFilter.GaussianBlur(radius=14))
    # Signed difference centered at 128: 128 + (wrapped - blurred_low)
    # Using ImageChops.add_modulo? Better: compute with point/blend via two clamped halves
    pos = ImageChops.subtract(wrapped, blurred_low)
    neg = ImageChops.subtract(blurred_low, wrapped)
    # Re-center at 128: highpass = 128 + pos - neg
    base_128 = Image.new("L", wrapped.size, 128)
    highpass = ImageChops.subtract(ImageChops.add(base_128, pos), neg)
    # Blend 75% high-pass + 25% subtle fine detail
    height_map = Image.blend(highpass, wrapped, 0.20)
    # Slight smoothing to reduce JPEG block noise before derivatives
    height_map = height_map.filter(ImageFilter.GaussianBlur(radius=0.85))

    # Sobel X and Y kernels -> tangent-space R (X), G (Y), B (Z)
    # scale=2.2 gives crisp crater slopes without clipping; offset=128 centers 0 slope at 128
    sobel_x = ImageFilter.Kernel(
        (3, 3),
        [-1, 0, 1, -2, 0, 2, -1, 0, 1],
        scale=1.6,
        offset=128,
    )
    sobel_y = ImageFilter.Kernel(
        (3, 3),
        [1, 2, 1, 0, 0, 0, -1, -2, -1],
        scale=1.6,
        offset=128,
    )

    nx = height_map.filter(sobel_x).crop((pad, 0, pad + width, height))
    ny = height_map.filter(sobel_y).crop((pad, 0, pad + width, height))

    # Approximate Z channel close to 245..255 for tangent-space normal
    # Compute subtle attenuation from slope magnitude via LUT for speed
    dx_bytes = nx.tobytes()
    dy_bytes = ny.tobytes()
    nz_bytes = bytearray(width * height)
    for i in range(width * height):
        gx = (dx_bytes[i] - 128) / 127.0
        gy = (dy_bytes[i] - 128) / 127.0
        z2 = max(0.05, 1.0 - min(0.95, gx * gx + gy * gy))
        nz_bytes[i] = int(128 + 127 * (z2 ** 0.5))
    nz = Image.frombytes("L", (width, height), bytes(nz_bytes))

    return Image.merge("RGB", (nx, ny, nz))


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    src = Image.open(SRC_COLOR).convert("RGB")

    # 1. Fast 2K color map (< 500 KB)
    out_2k = os.path.join(OUT_DIR, "moon_color_2k.jpg")
    img_2k = src.resize((2048, 1024), Image.Resampling.LANCZOS)
    img_2k.save(out_2k, "JPEG", quality=76, optimize=True, progressive=True)

    # 2. High-res 4K color map (< 1.5 MB)
    out_4k = os.path.join(OUT_DIR, "moon_color_4k.jpg")
    img_4k = src.resize((4096, 2048), Image.Resampling.LANCZOS)
    img_4k = img_4k.filter(ImageFilter.UnsharpMask(radius=1.2, percent=45, threshold=4))
    img_4k.save(out_4k, "JPEG", quality=78, optimize=True, progressive=True)

    # 3. Derived tangent-space normal map (< 1.5 MB)
    out_norm = os.path.join(OUT_DIR, "normal_moon.jpg")
    normal_img = build_normal_map(src, 2048, 1024)
    normal_img.save(out_norm, "JPEG", quality=84, optimize=True, progressive=True)

    for path in (out_2k, out_4k, out_norm):
        size_kb = os.path.getsize(path) / 1024.0
        print(f"Generated {os.path.relpath(path, ROOT)}: {size_kb:.1f} KB")


if __name__ == "__main__":
    main()
