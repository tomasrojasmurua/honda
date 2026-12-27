"""El lugar de cada carta: catorce escenas de 54×62 que se hunden con el valor."""
import numpy as np
from creatures import CORAL, GOLD, GREEN, PINK, PURPLE, SLATE, TEAL, jelly
from pixel import Art, ramp, rgb
from scenery import coral_fan, kelp, noise1, tube_sponge

W, H = 54, 62
SAND = ramp('#7a5a4a #b08a5a #d8b878 #f2dca0 #fff2c8')
REEF = ramp('#17324a #24506a #3a7482 #62a092 #a0cc9c')
DEEP = ramp('#0c0f30 #161c4a #26306a #3e4c90 #6074b8')
ABYSS = ramp('#06030f #10081f #20123c #35205c #523688')


def water(a, light, dark, steps=7):
    f = np.clip(a.Y / H, 0, 1)
    f = np.clip(np.round(f * steps + a.bayer) / steps, 0, 1)[..., None]
    a._paint(a.X > -9, np.array(rgb(light), float) * (1 - f) + np.array(rgb(dark), float) * f)


def rays(a, strength, color='#ffffff', sources=((8, 7), (24, 4), (36, 9))):
    for x0, width in sources:
        fade = np.clip(1 - a.Y / (H * 0.95), 0, 1)
        inside = np.abs(a.X - x0 - a.Y * 0.34) < width / 2 + a.Y * 0.05
        a.flat(np.where(inside & (fade + a.bayer * 0.7 > 0.25), -1, 1), color, opacity=strength)


def ridge(a, y, color, seed, amp=3.0, opacity=1.0):
    a.flat(y + noise1(a.X, seed, 3, 0.11) * amp - a.Y, color, opacity=opacity)


def floor(a, y, colors, seed, amp=1.4):
    a.solid(y + noise1(a.X, seed, 3, 0.14) * amp - a.Y, colors, 7, 0.7)


def rock(a, x, y, rx, ry, colors, seed=1):
    a.solid(a.ellipse(x, y, rx, ry) + noise1(a.X + a.Y * .6, seed, 3, 0.3) * 1.1, colors, min(rx, ry) * 0.8, 0.8)


def pebbles(a, seed, count, y0, colors):
    rng = np.random.default_rng(seed)
    for _ in range(count):
        q = 0.8 + rng.random() * 1.6
        a.solid(a.ellipse(rng.random() * W, y0 + rng.random() * (H - y0), q * 1.3, q), colors, 1.6)


def specks(a, seed, count, color, opacity=0.6):
    rng = np.random.default_rng(seed)
    for _ in range(count):
        x, y = rng.integers(0, W), rng.integers(0, H)
        a.flat(a.box(x, y, 1, 1), color, opacity=opacity)


def junk(a):
    water(a, '#9ad8c8', '#2c7c8c'); rays(a, .18, '#ffffe0')
    ridge(a, 40, '#4aa4a6', 41, 3)
    iron = ramp('#2c3654 #4c5a7c #7486a8 #a8b8d0')
    a.solid(a.capsule(47, 28, 47, 56, 1.5), iron, 1.6); a.solid(a.capsule(42, 34, 52, 34, 1.2), iron, 1.4)
    ring = a.ellipse(47, 25, 3.2, 3.2); a.solid(np.maximum(ring, -(ring + 1.6)), iron, 1.2)
    kelp(a, 4, 62, 34, GREEN, 5)
    floor(a, 54, SAND, 12); pebbles(a, 21, 8, 56, SAND)


def tidepool(a):
    water(a, '#a6f2d6', '#2fa5a6'); rays(a, .22, '#ffffe0')
    ridge(a, 36, '#58c4ba', 3, 4); ridge(a, 44, '#3aa5a4', 5, 3)
    floor(a, 51, SAND, 7); pebbles(a, 3, 9, 54, SAND)
    coral_fan(a, 5, 54, 7, PINK, 4); coral_fan(a, 49, 55, 6, CORAL, 8)


def beach(a):
    water(a, '#a2ecdc', '#2a98ae'); rays(a, .2, '#ffffe0')
    ridge(a, 40, '#4fb6bc', 9, 3)
    rock(a, 50, 48, 12, 11, REEF, 3); rock(a, 1, 53, 9, 8, REEF, 6)
    floor(a, 53, SAND, 2); pebbles(a, 8, 12, 55, SAND)


def garden(a):
    water(a, '#86dede', '#1f82ac'); rays(a, .18)
    ridge(a, 38, '#3aa2be', 12, 4); ridge(a, 47, '#2c86ac', 15, 3)
    tube_sponge(a, 46, 56, PURPLE); coral_fan(a, 7, 56, 9, PINK, 5); coral_fan(a, 27, 58, 5, GOLD, 9)
    floor(a, 55, REEF, 4)


def meadow(a):
    water(a, '#7ed0e2', '#1c6ea4'); rays(a, .18)
    ridge(a, 46, '#2f86b0', 21, 3)
    for x, y, tall, seed in ((3, 62, 52, 1), (11, 62, 34, 2), (44, 62, 44, 4), (52, 62, 56, 3)):
        kelp(a, x, y, tall, GREEN, seed)
    floor(a, 56, REEF, 8)


def lagoon(a):
    water(a, '#7ccaec', '#1c5c9c'); rays(a, .26, '#e8ffff', ((6, 9), (22, 6), (38, 12)))
    for x in range(0, 54, 7):  # espejo de la superficie
        a.flat(a.capsule(x, 1 + (x % 3), x + 4, 1.4 + (x % 3), .6), '#e8ffff', opacity=.6)
    ridge(a, 48, '#2a78b0', 25, 3); ridge(a, 55, '#1d5e92', 28, 2)
    coral_fan(a, 47, 62, 7, TEAL, 6)


def drift(a):
    water(a, '#7a9ae0', '#28408e'); rays(a, .14)
    for x, y, size, t in ((7, 48, .16, .1), (46, 12, .13, .5), (48, 50, .2, .8)):
        far = Art(a.w, a.h, a.scale * size, (((x + ORIGIN[0]) / size) - 24, ((y + ORIGIN[1]) / size) - 22))
        jelly(far, t)
        a._paint(far.alpha * .5, far.color)
    specks(a, 5, 26, '#d8e4ff')


def sunwell(a):
    water(a, '#7ab4ec', '#20347c')
    for r, o in ((26, .16), (17, .22), (9, .35)):
        a.flat(a.ellipse(27, 2, r, r * .8), '#f4ffff', opacity=o)
    rays(a, .16, '#ffffff', ((12, 5), (25, 8), (38, 5)))
    for x, y in ((8, 40), (12, 43), (6, 45), (45, 36), (48, 39), (43, 41)):
        a.flat(a.ellipse(x, y, 1.6, .8), '#1a2a68', opacity=.8)
    ridge(a, 57, '#18265e', 31, 2)


def cave(a):
    water(a, '#5a70c4', '#1a2058'); rays(a, .12)
    specks(a, 9, 14, '#a8b8f0')
    rock(a, 56, 14, 13, 20, DEEP, 11); rock(a, 51, 52, 21, 15, DEEP, 13); rock(a, 0, 57, 13, 9, DEEP, 14)
    coral_fan(a, 6, 52, 6, PURPLE, 7)


def wreck(a):
    water(a, '#4c5eac', '#141a4c'); rays(a, .1)
    hull = a.poly([(10, 44), (17, 56), (50, 58), (62, 36), (56, 34), (44, 42), (22, 42)], .6)
    a.flat(hull, '#1a2560')
    a.flat(a.capsule(36, 44, 30, 14, 1.1, .7), '#1a2560'); a.flat(a.capsule(26, 24, 40, 21, .7), '#1a2560')
    a.flat(a.poly([(27, 25), (39, 23), (37, 36), (32, 33), (29, 38)]), '#222e70')
    for x in (26, 34, 42):
        a.flat(a.ellipse(x, 49, 1.7, 1.7), '#e8b25a', opacity=.8)
    floor(a, 57, DEEP, 9); specks(a, 2, 14, '#a8b8f0')


def vents(a):
    water(a, '#3c2c78', '#0c0726')
    for x, top in ((6, 40), (47, 34), (39, 48)):
        a.glow(x + 1, top - 4, 12, '#ff7a4a', .55)
        a.solid(a.capsule(x, 64, x + 1, top, 6, 2.6), ABYSS, 4)
        a.solid(a.ellipse(x + 1, top - 1.4, 2.6, 1.1), CORAL, 1.4)
    floor(a, 57, ABYSS, 5); specks(a, 12, 20, '#7dffd8', .7)


def ruins(a):
    water(a, '#5c3c98', '#140a32')
    stone = ramp('#1a1244 #2a1e60 #40307e #5e4a9e #8670c0')
    for x, top in ((6, 24), (17, 34), (46, 16)):
        a.solid(a.box(x - 3.4, top, 6.8, 44, .6), stone, 3)
        a.flat(a.box(x - .6, top + 3, 1, 40), '#1a1244')
        a.solid(a.box(x - 5, top - 2.6, 10, 3.2, .6), stone, 1.6)
    a.solid(a.box(-2, 19.4, 13, 3, .5), stone, 2)
    floor(a, 56, ABYSS, 6); specks(a, 4, 16, '#cf87e8', .7)
    a.glow(27, 60, 9, '#cf87e8', .5)


def trench(a):
    water(a, '#3a62a6', '#070a24'); rays(a, .16, '#a8d0ff', ((26, 12),))
    a.solid(a.poly([(-4, 8), (5, 20), (3, 34), (10, 48), (8, 66), (-4, 66)], 1), DEEP, 6)
    a.solid(a.poly([(58, 2), (50, 16), (52, 32), (45, 46), (47, 66), (58, 66)], 1), DEEP, 6)
    specks(a, 7, 22, '#a8d0ff', .6)
    for i in range(6):
        a.flat(a.ellipse(12 + i * 1.7, 11 - i * 1.7, .9, .9), '#e8ffff', opacity=.8)


def hoard(a):
    """Bodega hundida: el oro queda siempre delante de la penumbra."""
    water(a, '#3c8c98', '#1a2656'); rays(a, .2, '#ffe9a0', ((14, 8), (32, 11)))
    plank = ramp('#1c1a3a #2c2a52 #40406c')
    for x in (4, 50):
        a.solid(a.capsule(x, -2, x + (4 if x < 9 else -4), 64, 3), plank, 3)
    a.solid(a.capsule(-2, 7, 56, 4, 2.2), plank, 2)
    rng = np.random.default_rng(11)
    for _ in range(30):
        x, y = rng.random() * W, 55 + rng.random() * 8 - abs(rng.random() - .5) * 2
        a.solid(a.ellipse(x, y, 3, 1.9), GOLD, 1.8)
    specks(a, 6, 14, '#ffe9a0', .7)


def fizz(a):
    water(a, '#d4fff2', '#38acc6'); rays(a, .28)
    rng = np.random.default_rng(6)
    for _ in range(20):
        x, y, r = rng.random() * W, rng.random() * H, .8 + rng.random() * 2.6
        ring = a.ellipse(x, y, r, r)
        a.flat(np.maximum(ring, -(ring + .9)), '#ffffff', opacity=.6)
    ridge(a, 57, '#2a90ac', 8, 2)


def whirl(a):
    water(a, '#a8d4ff', '#2440a0')
    r, ang = np.hypot(a.X - 27, a.Y - 31), np.arctan2(a.Y - 31, a.X - 27)
    bands = np.sin(ang * 3 - r * .42)
    a.flat(np.where(bands + a.bayer * .5 > .55, -1, 1), '#d8f0ff', opacity=.35)
    a.flat(np.where(bands + a.bayer * .5 < -.65, -1, 1), '#162a78', opacity=.4)


def den(a):
    water(a, '#ffe2a0', '#c85c34'); rays(a, .22, '#fff6d0')
    clay = ramp('#5a2420 #8c3e28 #c06838 #e89a58 #ffd090')
    a.solid(a.ellipse(47, 50, 9, 10), clay, 7); a.solid(a.ellipse(46, 40, 5, 2), clay, 2); a.flat(a.ellipse(46, 40, 3.4, 1.1), '#3a1418')
    rock(a, 3, 55, 11, 10, clay, 5)
    floor(a, 57, SAND, 4); pebbles(a, 5, 8, 58, SAND)


ALL = {'0': junk, '1': tidepool, '2': beach, '3': garden, '4': meadow, '5': lagoon, '6': drift, '7': sunwell, '8': cave, '9': wreck,
       '10': vents, '11': ruins, '12': trench, **dict.fromkeys(('T2', 'T4', 'T6', 'T8', 'T10', 'T20'), hoard), 'B': fizz, 'K': whirl, 'O': den}
ORIGIN = 5, 5


def paint(target, key, window):
    """Pinta el hábitat dentro de la ventana de la carta."""
    scene = Art(target.w, target.h, 1, ORIGIN)
    ALL[key](scene)
    # Viñeta: las orillas se oscurecen y la criatura queda al centro.
    edge = np.hypot((scene.X - W / 2) / (W * .62), (scene.Y - H / 2) / (H * .62)) + scene.bayer * .18
    scene.color = np.where((edge > 1)[..., None], scene.color * .74 + np.array([10, 6, 34]) * .26, scene.color)
    target._paint((window <= 0) * (scene.alpha > 0), scene.color)
