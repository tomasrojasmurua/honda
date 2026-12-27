"""Los seis tesoros hundidos y la corona. Mismo espacio de diseño que las criaturas: 48×44."""
import numpy as np
from creatures import CORAL, GOLD, PURPLE, TEAL, sin
from pixel import ramp

CLAY = ramp('#4a1c1c #7c3224 #b2532e #da8248 #f2b274 #ffe0ac')
JADE = ramp('#0c2f36 #125648 #22865a #46b474 #8adc96 #d8f8c4')
STONE = ramp('#221c3a #40385c #665e84 #928cac #c0bcd0 #ecebf2')
BRONZE = ramp('#3a2020 #6c3c26 #a2682f #d09a48 #f0cc7c #fff2c0')


def twinkle(a, spots, t):
    """Destellos que se turnan."""
    for i, (x, y, size) in enumerate(spots):
        q = size * max(0, sin(t, i / len(spots)))
        if q > 0.5:
            a.flat(np.minimum(a.capsule(x - q, y, x + q, y, 0.45), a.capsule(x, y - q, x, y + q, 0.45)), '#ffffff')


def doubloon(a, t):
    for x, y, r in ((13, 35, 7), (36, 36, 7.6), (25, 39, 6)):
        a.solid(a.ellipse(x, y, r, r * .5), GOLD, 3, bias=-.1)
        a.flat(a.ellipse(x, y - .6, r * .6, r * .24), '#cc8426')
    a.solid(a.ellipse(24, 19, 16.4, 16.4), GOLD, 4)
    a.solid(a.ellipse(24, 19, 13, 13), GOLD[:5], 2, bias=-.06)
    for k in range(20):
        ang = k * np.pi / 10
        a.flat(a.ellipse(24 + np.cos(ang) * 14.7, 19 + np.sin(ang) * 14.7, .8, .8), '#93511f')
    for y, w in ((23, 8), (27, 5)):  # olas y un sol: la moneda de este mundo
        a.solid(a.curve([(24 - w, y), (24 - w * .5, y - 2), (24, y), (24 + w * .5, y - 2), (24 + w, y)], 1), GOLD, 1.2, bias=.2)
    a.solid(np.maximum(a.ellipse(24, 19, 5, 5), a.Y - 18.6), GOLD, 3, bias=.24)
    for k in range(5):
        ang = np.pi + (k + .5) * np.pi / 5
        a.flat(a.capsule(24 + np.cos(ang) * 6.6, 18.6 + np.sin(ang) * 6.6, 24 + np.cos(ang) * 9, 18.6 + np.sin(ang) * 9, .7), '#fff6bf')
    a.flat(a.curve([(12, 13), (15, 8.6), (19.6, 5.8)], .8), '#ffffff')
    twinkle(a, ((35, 8, 3), (12, 27, 2.4), (39, 32, 2.4)), t)


def amphora(a, t):
    for side in (-1, 1):
        a.solid(a.curve([(24 + side * 5, 7), (24 + side * 13, 8), (24 + side * 11.6, 18)], 1.7, 1.5), CLAY, 1.8)
    a.solid(a.poly([(20.4, 36), (27.6, 36), (30, 42), (18, 42)], .6), CLAY, 3)
    body = a.poly([(20, 9), (28, 9), (28.6, 13), (36, 19), (36.4, 26), (30, 35), (26.4, 38), (21.6, 38), (18, 35), (11.6, 26), (12, 19), (19.4, 13)], 1)
    a.solid(body, CLAY, 10)
    a.solid(a.ellipse(24, 7.4, 6.6, 2.4), CLAY, 2); a.flat(a.ellipse(24, 7, 4.6, 1.2), '#2a1014')
    a.flat(np.abs(a.Y - 18.6) - .7, '#4a1c1c', clip=body); a.flat(np.abs(a.Y - 28.6) - .7, '#4a1c1c', clip=body)
    a.flat(np.abs(a.Y - 23.6 - np.sin(a.X * .95) * 2) - .9, '#ffe0ac', clip=body)
    for x in (14.6, 21.2, 27.8, 34.4):
        a.flat(a.ellipse(x, 26.6, .8, .8), '#4a1c1c', clip=body)
    a.flat(a.curve([(15.6, 24), (15.4, 19.6), (19, 15.6)], .7), '#fff2dc')
    a.flat(a.curve([(31, 14.6), (29.4, 19), (32, 22.4)], .5), '#4a1c1c')
    for x, y in ((29.6, 33), (31.6, 30.6), (27.4, 35)):
        a.solid(a.ellipse(x, y, 1.5, 1.3), TEAL, 1.4)
    twinkle(a, ((13, 12, 2.6), (36, 13, 2.2)), t)


def compass(a, t):
    a.solid(a.ellipse(24, 5, 4, 4), BRONZE, 2); a.flat(a.ellipse(24, 5, 2, 2), '#1a1230')
    a.solid(a.ellipse(24, 25, 17, 17), BRONZE, 5)
    a.solid(a.ellipse(24, 25, 13.4, 13.4), ramp('#a88a6a #d8c094 #f4e6c0 #fffaea'), 9)
    for k in range(16):
        ang = k * np.pi / 8
        r = 9.6 if k % 4 == 0 else 11
        a.flat(a.capsule(24 + np.cos(ang) * r, 25 + np.sin(ang) * r, 24 + np.cos(ang) * 12, 25 + np.sin(ang) * 12, .5), '#6c3c26')
    ang = -.9 + sin(t) * .3
    c, s = np.cos(ang), np.sin(ang)
    for sign, colors in ((1, CORAL), (-1, ramp('#1a2140 #303f66 #4f6690 #7a94b8'))):
        a.solid(a.poly([(24 + sign * c * 10.6, 25 + sign * s * 10.6), (24 - s * 2.7, 25 + c * 2.7), (24 + s * 2.7, 25 - c * 2.7)]), colors, 2)
    a.solid(a.ellipse(24, 25, 2.2, 2.2), GOLD, 2)
    a.flat(a.curve([(14, 20), (17, 16), (21, 14)], 1), '#ffffff', opacity=.85)
    for x, y in ((9.6, 34), (38.4, 34), (24, 40.6)):
        a.flat(a.ellipse(x, y, .9, .9), '#fff2c0')
    twinkle(a, ((38, 13, 3), (10, 15, 2.2)), t)


def mask(a, t):
    for k in range(7):  # penacho
        ang = np.pi + (k + .5) * np.pi / 7
        tip = (24 + np.cos(ang) * 21, 20 + np.sin(ang) * 18.6)
        a.solid(a.capsule(24 + np.cos(ang) * 9, 19 + np.sin(ang) * 9, *tip, 2.6, 2), (CORAL, GOLD, TEAL)[k % 3], 2)
        a.flat(a.ellipse(*tip, .9, .9), '#ffffff')
    face = a.poly([(12, 14), (18, 10), (30, 10), (36, 14), (35.6, 27), (30, 37), (24, 41), (18, 37), (12.4, 27)], 1.4)
    a.solid(face, JADE, 9)
    a.solid(np.abs(a.Y - 14.4) - 1.6, GOLD, 1.6, clip=face)
    a.solid(a.ellipse(24, 14.4, 2.6, 2.6), CORAL, 2)
    for side in (-1, 1):
        a.solid(a.ellipse(24 + side * 11.6, 29, 2.6, 3.2), GOLD, 2)
        a.solid(a.ellipse(24 + side * 5.4, 22, 4.2, 3), GOLD, 2)
        a.flat(a.ellipse(24 + side * 5.4, 22.2, 2.8, 1.8), '#0c1426')
        a.flat(a.ellipse(24 + side * 5.4 + sin(t) * .8, 22.2, 1, 1.2), '#7dffd8')
        a.flat(a.capsule(24 + side * 9.4, 28, 24 + side * 7, 31, .6), '#0c2f36')
    a.solid(a.poly([(24, 20), (27, 28.6), (21, 28.6)], .7), JADE, 2, bias=.2)
    a.flat(a.box(18.6, 31.6, 10.8, 3.8, 1), '#0c1426')
    for x in (20.6, 24, 27.4):
        a.flat(a.box(x - 1.2, 32.2, 2.3, 2.6), '#fff2c0')
    a.flat(a.curve([(14.6, 27), (14.4, 21), (15.4, 18)], .6), '#eafff0')


def coffer(a, t):
    wood = ramp('#3a1a1e #6b3320 #9c5a2a #c98440 #e8b060')
    a.glow(24, 17, 21, '#ffe48f', .8 + .2 * sin(t))
    a.solid(a.poly([(8, 17), (10, 5), (14, 2.6), (34, 2.6), (38, 5), (40, 17)], 1), wood, 5, bias=-.16)
    a.solid(a.poly([(11, 17), (12.6, 7), (35.4, 7), (37, 17)], .6), PURPLE[:3], 4)
    for x, y in ((14, 19), (20, 16.4), (26, 15.8), (32, 17), (36, 19.4), (17, 20), (23, 19.6), (29, 20)):
        a.solid(a.ellipse(x, y, 3.8, 3.2), GOLD, 2.6)
    a.solid(a.poly([(17, 12.6), (20.4, 12.6), (22, 15), (18.7, 19), (15.4, 15)], .3), CORAL, 2)
    a.solid(a.poly([(29.4, 11.4), (32.6, 11.4), (34.4, 14), (31, 18), (27.6, 14)], .3), TEAL, 2)
    a.solid(a.box(6, 20, 36, 19, 1.6), wood, 5)
    for y in (26, 32):
        a.flat(np.maximum(np.abs(a.Y - y) - .4, a.box(7, 20, 34, 18, 1)), '#3a1a1e')
    for x in (6, 21, 37):
        a.solid(a.box(x, 20, 5.4, 19, 1), GOLD, 2)
    a.solid(a.box(5.4, 19, 37.2, 4, 1), GOLD, 2)
    a.solid(a.ellipse(23.8, 27, 4.2, 4.8), GOLD, 3)
    a.flat(np.minimum(a.ellipse(23.8, 26, 1.3, 1.3), a.capsule(23.8, 26, 23.8, 29.4, .7)), '#3a1a1e')
    twinkle(a, ((13, 13, 3), (37, 11, 2.6), (26, 9, 2.4)), t)


def idol(a, t):
    a.glow(24, 20, 23, '#cf87e8', .5 + .25 * sin(t))
    a.solid(a.box(9, 36, 30, 6, 1), STONE, 3); a.solid(a.box(12.6, 32, 22.8, 5, 1), STONE, 3)
    for side in (-1, 1):  # espirales
        a.solid(a.curve([(24 + side * 9, 26), (24 + side * 16, 25), (24 + side * 17, 18), (24 + side * 12.6, 17), (24 + side * 13, 21)], 2.3, 1.3), GOLD, 2)
    body = a.poly([(15, 33), (13.6, 18), (17, 8), (24, 4), (31, 8), (34.4, 18), (33, 33)], 1.4)
    a.solid(body, GOLD, 9)
    a.solid(a.ellipse(24, 11, 5.6, 4.8), GOLD, 3, bias=.12)
    a.solid(a.ellipse(24, 11, 3.5, 3.1), PURPLE, 3, bias=.14); a.flat(a.ellipse(22.8, 9.8, .9, .8), '#ffffff')
    for side in (-1, 1):
        a.flat(a.ellipse(24 + side * 4.8, 19.4, 3.4, 2.2, side * .3), '#5a2d22')
        a.flat(a.ellipse(24 + side * 4.8, 19.4, 1.9 + .3 * sin(t), 1.3), '#ff8af0')
    a.solid(a.capsule(24, 19.6, 24, 23, 1.4, 2), GOLD, 1.6, bias=.16)
    a.flat(a.curve([(18, 26), (21, 28), (24, 26.6), (27, 28), (30, 26)], .9), '#5a2d22')
    for x in (18, 24, 30):
        a.flat(a.box(x - .8, 30, 1.6, 2.4), '#93511f')
    twinkle(a, ((13, 8, 3), (36, 10, 3), (24, 1.6, 2)), t)


def crown(a, t):
    a.glow(24, 24, 22, '#ffe48f', .7)
    rim = [(6, 32), (4, 13), (14, 22), (24, 6), (34, 22), (44, 13), (42, 32)]
    a.solid(a.poly(rim, 1.2), GOLD, 6)
    a.solid(a.box(5, 31, 38, 8, 1.6), GOLD, 3, bias=.08)
    for x, y, colors in ((4.4, 12, CORAL), (24, 5.4, TEAL), (43.6, 12, CORAL)):
        a.solid(a.ellipse(x, y, 3, 3), colors, 3)
    for x, colors in ((12, TEAL), (24, CORAL), (36, TEAL)):
        a.solid(a.ellipse(x, 35, 2.7, 2.5), colors, 2)
    a.flat(a.curve([(9, 29), (8, 20)], .7), '#ffffff')
    twinkle(a, ((14, 15, 3), (35, 14, 3)), t)


ALL = {'T2': doubloon, 'T4': amphora, 'T6': compass, 'T8': mask, 'T10': coffer, 'T20': idol}
