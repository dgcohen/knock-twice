"""Draws the app icons as pixel art: python3 scripts/icons.py (needs Pillow).

The same recipe as `chrome` in src/light.js, on a coarse 32 x 32 grid."""
import math
from PIL import Image, ImageDraw

N = 32
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
PAGE, JOINT, LIT = (228, 224, 212), (203, 197, 182), (243, 241, 234)
BRICKS = [(181, 92, 66), (55, 128, 126), (198, 158, 78), (84, 113, 148)]


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def ball(px, cx, cy, r):
    for y in range(N):
        for x in range(N):
            qx, qy = (x + .5 - cx) / r, (y + .5 - cy) / r
            d = math.hypot(qx, qy)
            if d > 1:
                continue
            if d > 1 - 1 / r:
                px[x, y] = (14, 14, 16, 255)
                continue
            nz = math.sqrt(1 - d * d)
            up = -qy - .12 + .3 * qx * qx
            g = 1 + (.36 - 1) * smooth(.02, .72, up) if up > 0 else .84 * smooth(.06, .8, -up)
            step = g * 5
            seam = min(1, max(0, (step % 1 - .33) * 3))
            g = min(1, (int(step) + (seam > (BAYER[y % 4][x % 4] + .5) / 16)) / 5)
            l = math.sqrt(.45 ** 2 + .55 ** 2 + .9 ** 2)
            if (-.45 * qx - .55 * qy + .9 * nz) / l > .965:
                g = 1
            px[x, y] = tuple(round(c * g + 6) for c in (242, 246, 249)) + (255,)


def scene():
    im = Image.new('RGBA', (N, N), PAGE + (255,))
    px = im.load()
    for y in range(N):  # flagstones
        for x in range(N):
            low = (y // 8) % 2
            if y % 8 == 7 or (x + low * 5) % 11 == 0:
                px[x, y] = JOINT + (255,)
            elif y % 8 == 0 or (x + low * 5) % 11 == 1:
                px[x, y] = LIT + (255,)
    d = ImageDraw.Draw(im)
    for k, c in enumerate(BRICKS):  # a wall along the top
        x = k * 8
        d.rectangle([x, 0, x + 7, 6], fill=c)
        d.line([x, 0, x + 7, 0], fill=tuple(min(255, v + 38) for v in c))
        d.line([x, 6, x + 7, 6], fill=tuple(int(v * .45) for v in c))
        d.line([x + 7, 0, x + 7, 6], fill=tuple(int(v * .45) for v in c))
    for y in range(N):  # shadows, half the dots
        for x in range(N):
            under = y in (7, 8) or math.hypot((x - 19.5) / 10.5, (y - 23.5) / 8.5) < 1
            if under and (x + y) % 2:
                px[x, y] = tuple(int(v * .62) for v in px[x, y][:3]) + (255,)
    ball(px, 15.5, 19.5, 9.5)
    return im


full = scene().convert('RGB')  # no transparency: Apple refuses icons that have any
grow = lambda im, size: im.resize((size, size), Image.NEAREST)
grow(full, 1024).save('app/assets/icon.png')
for size in (180, 192, 512):
    # A whole multiple first, then down: every art pixel keeps the same width.
    grow(full, 1536).resize((size, size), Image.LANCZOS if size % N else Image.NEAREST).save(f'public/icon-{size}.png')

# Android cuts its icons into circles or other shapes and only promises to show the
# middle two thirds, so there the marble stands alone on a plain color.
front = Image.new('RGBA', (N, N), (0, 0, 0, 0))
ball(front.load(), 16, 16, 8.5)
grow(front, 1024).save('app/assets/adaptive-icon.png')
