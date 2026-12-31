"""
Replaces default Capacitor Android mipmap launcher icons with Vintage Cam's icons.
Runs automatically in GitHub Actions after `npx cap add android`.
"""
import os
import sys

try:
    from PIL import Image
except ImportError:
    print("Pillow not installed; skipping icon replacement.")
    sys.exit(0)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RES_DIR = os.path.join(ROOT, "android", "app", "src", "main", "res")
ANY_SRC = os.path.join(ROOT, "icons", "icon-512.png")
MASK_SRC = os.path.join(ROOT, "icons", "icon-maskable-512.png")

if not os.path.isdir(RES_DIR):
    print("android res directory not found; skipping.")
    sys.exit(0)

any_im = Image.open(ANY_SRC).convert("RGBA")
mask_im = Image.open(MASK_SRC).convert("RGB")

DENSITIES = {
    "mipmap-mdpi": (48, 108),
    "mipmap-hdpi": (72, 162),
    "mipmap-xhdpi": (96, 216),
    "mipmap-xxhdpi": (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}

for folder, (launcher_px, fg_px) in DENSITIES.items():
    out_dir = os.path.join(RES_DIR, folder)
    if not os.path.isdir(out_dir):
        continue
    mask_im.resize((launcher_px, launcher_px), Image.Resampling.LANCZOS).save(
        os.path.join(out_dir, "ic_launcher.png"), "PNG"
    )
    any_im.resize((launcher_px, launcher_px), Image.Resampling.LANCZOS).save(
        os.path.join(out_dir, "ic_launcher_round.png"), "PNG"
    )
    # Adaptive icon foreground (centered at ~66% inside safe zone)
    fg = Image.new("RGBA", (fg_px, fg_px), (0, 0, 0, 0))
    inner = int(fg_px * 0.62)
    logo = any_im.resize((inner, inner), Image.Resampling.LANCZOS)
    off = ((fg_px - inner) // 2, (fg_px - inner) // 2)
    fg.paste(logo, off, logo)
    fg.save(os.path.join(out_dir, "ic_launcher_foreground.png"), "PNG")

print("Replaced Android mipmap icons with Vintage Cam artwork.")
