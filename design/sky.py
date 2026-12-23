"""Draws the three small pictures behind every page (.hud-sky in HudEffects.css).

They replace seven live gradients: the browser redraws the sky with every new
piece of page, and the gradients took four times as long. Needs Pillow:
python3 design/sky.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).parent.parent / "app/src/assets"
S = 2  # drawn at twice the size for sharp screens
BG = (0x05, 0x0B, 0x14)  # --bg in tokens.css

# Scan lines every 4px, and two star fields that share one 672 x 336 tile.
W, H = 672 * S, 336 * S
sky = Image.new("RGBA", (W, H))
px = sky.load()


def blend(x, y, colour, alpha):
    x, y = x % W, y % H
    *under, a = px[x, y]
    a /= 255
    out = alpha + a * (1 - alpha)
    px[x, y] = tuple(round((c * alpha + u * a * (1 - alpha)) / out) for c, u in zip(colour, under)) + (round(out * 255),)


def stars(step_x, step_y, left, top, colour, alpha):
    for cx in range(0, W, step_x * S):
        for cy in range(0, H, step_y * S):
            mx, my = cx + (left + step_x / 2) * S, cy + (top + step_y / 2) * S
            for x in range(int(mx) - 4, int(mx) + 5):
                for y in range(int(my) - 4, int(my) + 5):
                    far = math.hypot(x + 0.5 - mx, y + 0.5 - my) / S
                    shade = alpha * max(0, min(1, (1.5 - far) / 0.5))
                    if shade:
                        blend(x, y, colour, shade)


stars(224, 168, 46, 80, (0x51, 0xCA, 0xFF), 0.4)
stars(168, 112, 0, 0, (0x80, 0xFA, 0xFF), 0.53)
for y in range(H):
    if (H - 1 - y) % (4 * S) < S:
        for x in range(W):
            blend(x, y, (0x91, 0xFA, 0xFF), 0.031)
sky.quantize(64, method=Image.Quantize.FASTOCTREE).save(OUT / "sky-stars.png", optimize=True)

grid = Image.new("RGBA", (56 * S, 56 * S))
draw = ImageDraw.Draw(grid)
draw.rectangle([0, 0, 56 * S, S - 1], fill=(0x40, 0x9F, 0xD5, 18))
draw.rectangle([0, 0, S - 1, 56 * S], fill=(0x40, 0x9F, 0xD5, 18))
grid.save(OUT / "sky-grid.png", optimize=True)

# A soft diagonal shade over the grid, stretched to the page.
fade = Image.new("RGBA", (64, 36))
wide, high, angle = 1440, 1600, math.radians(120)
dx, dy = math.sin(angle), -math.cos(angle)
length = abs(wide * dx) + abs(high * dy)
for x in range(64):
    for y in range(36):
        t = (((x + 0.5) / 64 - 0.5) * wide * dx + ((y + 0.5) / 36 - 0.5) * high * dy) / length + 0.5
        fade.putpixel((x, y), BG + (round(255 * max(0, min(1, t / 0.55 if t < 0.55 else (1 - t) / 0.45))),))
fade.save(OUT / "sky-fade.png", optimize=True)
