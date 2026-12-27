"""Logo, cofre, bote, luna y el corte vertical del océano."""
import numpy as np
from creatures import CORAL, CREAM, GOLD, GREEN, PINK, PURPLE, SLATE, TEAL, angler, jelly, puffer
from divers import BRASS
from pixel import Art, BAYER, ramp, rgb

SEA_W, SEA_H = 320, 1100
WATERLINE = 176


def logo():
    a = Art(158, 58, 1, (2, 2))
    metal = ramp('#7a1f3a #b8304a #e84f4c #ff8055 #ffb56a #ffe9ae')
    bar = lambda *p, r=4.6: a.capsule(*p, r)
    letters = {
        'H': np.minimum(np.minimum(bar(7, 10, 7, 44), bar(25, 10, 25, 44)), bar(7, 27, 25, 27, r=4)),
        'N': np.minimum(np.minimum(bar(72, 10, 72, 44), bar(90, 10, 90, 44)), bar(72, 12, 90, 42, r=4)),
        'D': np.minimum(np.minimum(bar(102, 10, 102, 44), a.curve([(102, 10), (112, 11), (118, 18), (119, 27), (118, 36), (112, 43), (102, 44)], 4.6)), 1e9),
    }
    for d in letters.values():
        a.flat(np.minimum(d, 1e9) - 1.6, '#2a0f2e')
    for d in letters.values():
        shift = np.roll(np.roll(d, 3, 0), 0, 1)
        a.flat(shift - 0.4, '#5e1534')
        a.solid(d, metal, 4.6, bias=0.02)
    for cx, content in ((48.5, 'pez'), (139, 'farol')):
        a.flat(a.ellipse(cx, 28.5, 18, 20.5), '#2a0f2e')
        a.solid(a.ellipse(cx, 27, 16.6, 19), BRASS, 5)
        a.solid(a.ellipse(cx, 27, 12.4, 14.4), BRASS[:3], 2)
        glass = a.ellipse(cx, 27, 11, 13)
        a.flat(glass, '#0d2f52')
        a.flat(np.maximum(glass, a.Y - 22), '#14527a')
        sub = Art(a.w, a.h, 0.42, ((cx + 2) / 0.42 - 25.5, (27 + 2) / 0.42 - 23))
        (puffer if content == 'pez' else angler)(sub, 0.2)
        sub.outline()
        mask = (sub.alpha * (glass <= 0))
        a._paint(mask, sub.color)
        a.flat(a.curve([(cx - 8, 21), (cx - 6, 17), (cx - 3, 15)], 0.9), '#d8fbff')
        for q in range(8):
            ang = q * np.pi / 4 + np.pi / 8
            a.flat(a.ellipse(cx + np.cos(ang) * 14.5, 27 + np.sin(ang) * 16.8, 1, 1), '#fff5cf')
    a.outline('#1a0a24', 0.1)
    return a.image()


def chest(opened):
    a = Art(40, 34, 1, (2, 2))
    wood = ramp('#3a1a1e #6b3320 #9c5a2a #c98440 #e8b060')
    if opened:
        a.glow(18, 14, 18, '#ffe48f', 0.9)
        a.solid(a.poly([(4, 13), (6, 3), (30, 3), (32, 13)], 1), wood, 4, bias=-0.15)
        a.solid(a.ellipse(18, 15, 13, 6), GOLD, 5)
        for x, y in ((10, 12), (15, 10), (21, 10.6), (26, 12.4), (18, 13)):
            a.solid(a.ellipse(x, y, 2.6, 2.3), GOLD, 2)
        a.solid(a.ellipse(13, 13.6, 2, 2), CORAL, 2)
        a.solid(a.ellipse(23.5, 13.6, 2, 2), TEAL, 2)
    else:
        a.solid(a.poly([(3, 15), (4, 7), (9, 3.4), (27, 3.4), (32, 7), (33, 15)], 1), wood, 5)
    a.solid(a.box(3, 15, 30, 14, 1.5), wood, 4)
    for x in (3, 15.6, 28.4):
        a.solid(a.box(x, 15 if opened else 5, 4.6, 14 if opened else 24, 1), GOLD, 2)
    a.solid(a.box(2.4, 14, 31.2, 3.6, 1), GOLD, 2)
    a.solid(a.ellipse(18, 19.6, 3.4, 3.8), GOLD, 3)
    a.flat(np.minimum(a.ellipse(18, 19, 1, 1), a.capsule(18, 19, 18, 21.4, 0.6)), '#3a1a1e')
    a.outline()
    return a.image()


def boat():
    a = Art(74, 52, 1, (2, 2))
    wood = ramp('#3a1a2a #6b2d34 #a04a38 #cf7444 #f2a860')
    a.solid(a.capsule(33, 30, 33, 3, 1.1), wood, 1.5)
    a.solid(a.poly([(35, 5), (53, 25), (35, 27)], 0.5), CREAM, 9)
    a.solid(a.poly([(31, 9), (31, 26), (17, 26)], 0.5), CORAL, 7)
    a.solid(a.poly([(33, 1), (42, 3), (33, 5.6)]), GOLD, 2)
    a.solid(a.box(43, 23, 11, 8, 1), CREAM, 4)
    a.flat(a.box(45.5, 25, 3, 3.4), '#ffdf6a')
    a.solid(a.poly([(3, 29), (66, 28), (59, 42), (12, 42)], 1.5), wood, 8)
    a.flat(a.poly([(4, 31), (64, 30.4), (63, 33), (5, 33.4)]), '#ffe0a8')
    for x in (18, 30, 42):
        a.solid(a.ellipse(x, 37, 2.6, 2.6), GOLD, 2)
        a.flat(a.ellipse(x, 37, 1.4, 1.4), '#1b4a6b')
    a.outline('#1c1030')
    return a.image()


def lerp_stops(y, stops):
    ys = [s[0] for s in stops]
    cols = np.array([rgb(s[1]) for s in stops], float)
    return np.stack([np.interp(y, ys, cols[:, i]) for i in range(3)], -1)


def noise1(x, seed, octaves=4, base=0.011):
    r = np.random.default_rng(seed)
    out = np.zeros_like(x, float)
    for o in range(octaves):
        out += np.sin(x * base * 2 ** o * (1 + r.random() * 0.4) + r.random() * 9) / 1.8 ** o
    return out


def sea_back():
    """Fondo opaco: cielo de atardecer, agua por zonas y siluetas lejanas."""
    w, h = SEA_W, SEA_H
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    dither = np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w]
    sky = [(0, '#2b1b52'), (50, '#5a2a6e'), (95, '#b0476f'), (135, '#ef7a5c'), (165, '#ffb765'), (176, '#ffd98a')]
    sea = [(176, '#35b0a8'), (215, '#1f93a3'), (330, '#17739a'), (470, '#1b5389'), (620, '#1f3a73'), (780, '#1c2658'),
           (930, '#150f36'), (1100, '#0b0620')]
    band = lambda v, size: (np.floor(v / size + dither * 1.05 + 0.5)) * size
    img = np.where((yy < WATERLINE)[..., None], lerp_stops(np.minimum(band(yy, 9), 176), sky),
                   lerp_stops(np.maximum(band(yy, 26), 176), sea))
    put = lambda mask, color, o=1.0: img.__setitem__(mask, img[mask] * (1 - o) + np.array(rgb(color)) * o)

    rng = np.random.default_rng(4)
    for _ in range(46):
        x, y = rng.integers(0, w), int(rng.random() ** 1.6 * 88)
        put((xx == x) & (yy == y), '#fff3d0', 0.4 + rng.random() * 0.6)
    moon = np.hypot(xx - 92, yy - 128)
    put((moon < 34) & (dither > 0.05), '#ff9f7a', 0.28)
    put(moon < 20, '#ffe9b8')
    put((moon < 20) & (np.hypot(xx - 86, yy - 122) > 19), '#ffc98c')
    for cx, cy, r in ((85, 123, 3.4), (97, 134, 4.4), (99, 121, 2.2), (88, 136, 2)):
        put(np.hypot(xx - cx, yy - cy) < r, '#f8cf98')
    for cx, cy, s, color in ((78, 108, .8, '#d8627a'), (112, 144, 1, '#f08d70'), (285, 112, 1.2, '#f08d70'), (185, 100, .8, '#d8627a')):
        for dx, dy, rx, ry in ((0, 0, 26, 4), (-10, -4, 12, 5), (8, -5, 14, 6)):
            put((((xx - cx - dx * s) / rx / s) ** 2 + ((yy - cy - dy * s) / ry / s) ** 2 < 1) & (yy < cy + 3), color, 0.85)
    for seed, base, amp, color in ((3, 160, 9, '#a2446f'), (8, 169, 6, '#6e2f64')):
        put((yy < WATERLINE) & (yy > base - noise1(xx, seed, base=0.02) * amp), color)
    put((yy >= WATERLINE) & (yy < WATERLINE + 2), '#fff1c4')
    put((yy >= WATERLINE + 2) & (yy < WATERLINE + 4), '#8be8cf')

    # Haces de luz que se apagan con la profundidad.
    for x0, width, slope, strength in ((70, 26, .34, .2), (128, 14, .26, .16), (172, 34, .3, .2), (236, 18, .22, .15), (20, 16, .36, .14)):
        depth = yy - WATERLINE
        inside = np.abs(xx - x0 - depth * slope) < width / 2 + depth * 0.07
        fade = np.clip(1 - depth / 420, 0, 1)
        put(inside & (depth > 3) & (fade + dither * 0.5 > 0.45), '#bff5de', strength)

    # Siluetas lejanas: terrazas de roca a distintas profundidades.
    for i, (top, side, color) in enumerate(((300, 1, '#1a6b8e'), (395, -1, '#1a5f8a'), (500, 1, '#1b4a7f'), (600, -1, '#1d3f77'),
                                            (700, 1, '#1b2f64'), (800, -1, '#1a2352'), (905, 1, '#150f3a'))):
        reach = 105 + noise1(yy, i + 20, base=0.03) * 20 - np.clip(top + 26 - yy, 0, 60) ** 1.35
        dist = (w - xx) if side > 0 else xx
        lower = 150 + noise1(xx, i + 50, base=0.05) * 14
        put((dist < reach) & (yy > top + noise1(xx, i, base=0.06) * 6) & (yy < top + lower - (reach - dist) * -0.2), color, 0.85)
    for _ in range(170):
        x, y = rng.integers(0, w), rng.integers(200, h)
        put((xx == x) & (yy == y), '#c8f5f0' if y < 700 else '#8f7ad8', 0.35)
    return img


def rock(a, d, colors, seed, moss=None):
    """Roca con vetas y borde superior iluminado."""
    vein = noise1(a.X * 1.3 + a.Y * 2.1, seed, 3, 0.09) + noise1(a.Y * 2 - a.X, seed + 1, 3, 0.07)
    rough = d + noise1(a.X, seed + 2, 3, 0.16) * 1.6 + noise1(a.Y, seed + 3, 3, 0.18) * 1.6
    a.solid(rough, colors, 13, 0.8)
    a.flat(np.maximum(rough + 3, np.abs(vein - 0.5) - 0.09), '#%02x%02x%02x' % tuple(int(v) for v in colors[0]), opacity=0.8)
    if moss:
        above = np.roll(rough, 4, 0)
        a.flat(np.maximum(rough, -above + 0.2), moss)


def coral_fan(a, x, y, size, colors, seed):
    r = np.random.default_rng(seed)
    def grow(px, py, ang, length, width):
        if length < 3.4:
            return
        qx, qy = px + np.cos(ang) * length, py + np.sin(ang) * length
        a.solid(a.capsule(px, py, qx, qy, width, width * 0.8), colors, width)
        for da in (-0.5, 0.45):
            grow(qx, qy, ang + da + r.normal(0, 0.12), length * 0.74, width * 0.8)
    grow(x, y, -np.pi / 2, size, size * 0.19)


def kelp(a, x, y, height, colors, seed):
    pts = [(x + np.sin(k * 0.9 + seed) * 4, y - height * k / 7) for k in range(8)]
    a.solid(a.curve(pts, 1.5, 0.7, 5), colors, 1.5)
    for k in range(1, 7):
        side = 1 if k % 2 else -1
        px, py = pts[k]
        a.solid(a.ellipse(px + side * 5, py - 2, 5.4, 1.9, -side * 0.6), colors, 2)


def tube_sponge(a, x, y, colors):
    for dx, h in ((-6, 15), (0, 23), (6, 12)):
        a.solid(a.capsule(x + dx, y, x + dx * 1.3, y - h, 3, 3.6), colors, 3)
        a.solid(a.ellipse(x + dx * 1.3, y - h - 2, 3.6, 1.7), colors[:3], 2)


def sea_front():
    """Capa cercana transparente: arrecife, naufragio, ruinas y chimeneas."""
    a = Art(SEA_W, SEA_H)
    reef = ramp('#1d2f4f #2d4d68 #48707c #7a9c8c #b8c89a')
    dusk = ramp('#131d44 #1e3160 #305082 #4c78a4 #7fa8c0')
    deep = ramp('#0a0a26 #14153c #232658 #3a3f7c #5c62a0')
    abyss = ramp('#05030f #0c071f #190f38 #2c1c58 #493280')
    left = lambda y, reach, th: a.poly([(-20, y), (reach * .55, y - 5), (reach, y + 5), (reach * .82, y + th * .5), (reach * .4, y + th), (-20, y + th * 1.25)], 3)
    right = lambda y, reach, th: a.poly([(340, y), (320 - reach * .55, y - 5), (320 - reach, y + 5), (320 - reach * .82, y + th * .5), (320 - reach * .4, y + th), (340, y + th * 1.25)], 3)

    kelp(a, 74, 392, 88, GREEN, 1); kelp(a, 88, 396, 60, GREEN, 3)
    rock(a, left(392, 118, 62), reef, 1, '#8fcf7a')
    coral_fan(a, 60, 390, 13, CORAL, 5); coral_fan(a, 98, 396, 8, PINK, 6); tube_sponge(a, 34, 389, GOLD)

    kelp(a, 252, 316, 66, GREEN, 2)
    rock(a, right(318, 104, 52), reef, 9, '#8fcf7a')
    coral_fan(a, 268, 316, 11, PINK, 9); tube_sponge(a, 292, 315, PURPLE); coral_fan(a, 232, 322, 7, GOLD, 3)

    rock(a, right(560, 132, 74), dusk, 14, '#5aa39a')
    # Naufragio recostado sobre la repisa.
    wood = ramp('#1c1a34 #33304e #54496a #7d6a80 #a89498')
    hull = a.poly([(196, 520), (212, 552), (296, 560), (326, 512), (326, 498), (300, 516), (230, 524)], 1)
    a.solid(hull, wood, 12)
    for k in range(4):
        a.flat(a.curve([(200 + k * 3, 526 + k * 8), (250, 531 + k * 8), (320, 510 + k * 10)], 0.6), '#1c1a34', clip=hull)
    for x in (226, 248, 270):
        a.flat(a.ellipse(x, 537, 3.6, 3.6), '#141230'); a.flat(a.ellipse(x, 537, 2, 2), '#e8b25a')
    a.solid(a.capsule(252, 522, 238, 462, 2.2, 1.4), wood, 2)
    a.solid(a.capsule(230, 484, 258, 477, 1.2), wood, 1.4)
    a.solid(a.poly([(232, 486), (256, 480), (252, 503), (246, 497), (240, 508)]), dusk, 5)
    coral_fan(a, 206, 556, 8, PURPLE, 12)

    rock(a, left(668, 122, 70), dusk, 20, '#4a8a98')
    coral_fan(a, 84, 668, 11, PURPLE, 15); tube_sponge(a, 44, 665, TEAL); coral_fan(a, 108, 674, 7, TEAL, 16)

    # Ruinas: templo hundido.
    rock(a, right(830, 140, 80), deep, 30)
    stone = ramp('#15143a #25265a #3d4180 #636aa8 #98a2cc')
    for x, top in ((206, 772), (230, 756), (254, 756), (278, 790)):
        a.solid(a.box(x - 5, top, 10, 832 - top, 1), stone, 4)
        for g in (-2, 1):
            a.flat(a.box(x + g, top + 5, 1, 822 - top), '#15143a')
        a.solid(a.box(x - 7.5, top - 4, 15, 5, 1), stone, 2)
        a.solid(a.box(x - 7.5, 826, 15, 6, 1), stone, 2)
    a.solid(a.box(218, 744, 48, 8, 1), stone, 3)
    a.solid(a.poly([(216, 743), (242, 728), (268, 743)], 1), stone, 5)
    a.flat(a.ellipse(242, 738, 2.8, 2.8), '#7dffd8')

    rock(a, left(940, 128, 84), abyss, 40)
    for x, y, h in ((36, 938, 40), (62, 938, 26), (92, 944, 18)):
        a.solid(a.capsule(x, y, x + 2, y - h, 9, 5), abyss, 7)
        a.solid(a.ellipse(x + 2, y - h - 4, 5, 2), CORAL, 2)
        a.glow(x + 2, y - h - 6, 13, '#ff7a4a', 0.7)
    for x, y in ((14, 952), (52, 956), (80, 954), (108, 950)):
        a.glow(x, y, 7, '#7dffd8', 0.7); a.flat(a.ellipse(x, y, 1.6, 1.6), '#c8fff0')

    floor = 1062 + noise1(a.X, 60, base=0.03) * 9 - a.Y
    a.solid(floor, abyss, 14, 0.9)
    for i, x in enumerate(range(12, 320, 27)):
        y = 1066 - (i * 7) % 9
        coral_fan(a, x, y, 5 + (i * 5) % 6, PURPLE if i % 2 else TEAL, 70 + i)
        a.glow(x + 9, y - 6, 6, '#cf87e8' if i % 2 else '#7dffd8', 0.6)
    a.alpha = np.where(a.alpha > 0.5, 1, a.alpha)
    return a.image()


HIDE = ramp('#04020c #0b0618 #150c2c #241648 #3a2468 #5a3c8c')
TOOTH = ramp('#6a5a78 #a89a9c #dccfb4 #fbf3d8 #ffffff')
JAW_W, JAW_TOP, JAW_LOW = 240, 170, 120


def _teeth(a, line, up, seed):
    """Hilera de colmillos a lo largo de la encía."""
    rng = np.random.default_rng(seed)
    x = 4
    while x < JAW_W - 4:
        width = 9 + rng.random() * 7
        length = (20 + rng.random() * 16) * (1.25 if 60 < x < 180 else 0.9)
        y = line(x + width / 2)
        tip = (x + width / 2 + (rng.random() - .5) * 5, y + (-length if up else length))
        a.solid(a.poly([(x, y + (3 if up else -3)), (x + width, y + (3 if up else -3)), tip], 0.5), TOOTH, 5)
        x += width + 1.5


def leviathan_top(a):
    gum = lambda x: 118 + 16 * np.sin(np.clip(x / JAW_W, 0, 1) * np.pi)
    _teeth(a, gum, False, 5)
    edge = 118 + 16 * np.sin(np.clip(a.X / JAW_W, 0, 1) * np.pi)
    crown = 14 + ((a.X - 120) / 120) ** 2 * 34 + np.sin(a.X * .16) * 2
    head = np.maximum(a.Y - edge, crown - a.Y)
    a.solid(head, HIDE, 40, 0.7)
    for i in range(9):  # crestas
        x = 24 + i * 24
        a.solid(a.poly([(x - 9, 40 + abs(x - 120) * .16), (x, 2 + abs(x - 120) * .3), (x + 9, 40 + abs(x - 120) * .16)], 1), HIDE, 6)
    a.solid(np.abs(a.Y - edge + 5) - 4, ramp('#2a0a24 #54143c #8c2450'), 4, clip=head)
    for side in (-1, 1):
        cx = 120 + side * 56
        a.solid(a.ellipse(cx, 66, 34, 21, side * 0.3), HIDE[:3], 6)
        a.glow(cx, 66, 40, '#ff5a3a', 0.8)
        eye = a.ellipse(cx, 67, 22, 11, side * 0.36)
        a.solid(eye, ramp('#a81c1c #f0502a #ffb03a #fff0a0'), 9)
        a.flat(a.ellipse(cx - side * 3, 67, 2.6, 10), '#14040c', clip=eye)
        a.flat(a.ellipse(cx - side * 9, 62, 2.4, 1.8), '#ffffff')
        a.solid(a.capsule(cx - side * 27, 66, cx + side * 26, 40, 6, 9), HIDE, 7, bias=0.06)
        a.flat(a.ellipse(120 + side * 13, 98, 4.6, 2.6, side * 0.5), '#04020c')
    for x, y, q in ((38, 98, 3), (54, 108, 2), (92, 86, 2.4), (150, 90, 2), (188, 104, 3), (206, 94, 2), (120, 46, 3), (104, 34, 2), (138, 32, 2)):
        a.flat(a.ellipse(x, y, q, q * .8), '#5a3c8c')


def leviathan_low(a):
    gum = lambda x: 44 + 16 * np.sin(np.clip(x / JAW_W, 0, 1) * np.pi)
    _teeth(a, gum, True, 9)
    edge = 44 + 16 * np.sin(np.clip(a.X / JAW_W, 0, 1) * np.pi)
    a.solid(edge - a.Y, HIDE, 40, 0.7)
    a.solid(np.abs(a.Y - edge - 5) - 4, ramp('#2a0a24 #54143c #8c2450'), 4, clip=edge - a.Y)
    for x, y, q in ((40, 74, 3), (70, 84, 2), (110, 92, 3), (150, 82, 2), (190, 78, 3)):
        a.flat(a.ellipse(x, y, q, q * .8), '#5a3c8c')


def jaws():
    top = Art(JAW_W, JAW_TOP); leviathan_top(top)
    low = Art(JAW_W, JAW_LOW); leviathan_low(low)
    return top.image(), low.image()


def lurker(scale):
    """El mismo monstruo, lejano: una sombra con ojos."""
    w, h = int(JAW_W * scale), int(210 * scale)
    a = Art(w, h, scale)
    a.flat(a.ellipse(120, 118, 100, 88), '#04020c')
    low = Art(w, h, scale, (0, 118)); leviathan_low(low)
    low.alpha *= np.hypot((low.X - 120) / 112, (low.Y - 10) / 84) < 1
    top = Art(w, h, scale); leviathan_top(top)
    top.alpha *= np.hypot((top.X - 120) / 116, (top.Y - 96) / 96) < 1
    for part, dim in ((low, .5), (top, .62)):
        hot = part.color[..., 0] > 150
        tone = np.where(hot[..., None] & (part.Y < 95)[..., None], part.color, part.color * dim + np.array([8, 10, 34]) * (1 - dim))
        a._paint(part.alpha, tone)
    return a.image()
