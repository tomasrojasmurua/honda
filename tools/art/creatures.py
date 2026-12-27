"""Las catorce ilustraciones de carta. Espacio de diseño: 48×44. `t` va de 0 a 1 (ciclo de animación)."""
import numpy as np
from pixel import ramp

TAU = 2 * np.pi
sin = lambda t, phase=0.0: np.sin(TAU * (t + phase))

CORAL = ramp('#5e1534 #96243f #cf3d48 #f0674f #ff9a66 #ffd09a')
ORANGE = ramp('#5c1f2b #97342d #d05a2c #f08a35 #ffbb4f #ffe48f')
GOLD = ramp('#5a2d22 #93511f #cc8426 #efb53a #ffdf6a #fff6bf')
CREAM = ramp('#9c7a72 #c9a78c #e8d0a8 #f8ecc9 #fffaea')
GREEN = ramp('#0f3a3a #15604a #2b8d50 #5cb955 #a2dc66 #e0f59a')
OLIVE = ramp('#2c2a26 #54472c #866a33 #b8953f #e0c25a #f8e695')
TEAL = ramp('#0b2f4a #10566a #178688 #35b8a4 #7be3c2 #cffae0')
BLUE = ramp('#131c4a #1f3a7d #2f66b3 #4a98dc #86c9f2 #d3f0ff')
SLATE = ramp('#1a2140 #303f66 #4f6690 #7a94b8 #aac3da #e0eef5')
PURPLE = ramp('#26134a #452078 #6f35a8 #a055d0 #cf87e8 #f5c4fa')
PINK = ramp('#54195c #8c2a80 #c94a9c #ee7bb4 #ffb0cc #ffe2ea')
MAROON = ramp('#170d26 #2c1539 #4a2049 #6f3055 #994a5e #c97a70')


def boot(a, t):
    """Una bota perdida, con un inquilino que se asoma."""
    s = sin(t)
    leather = ramp('#2c1a24 #54302c #84502f #b0763e #d8a45c #f4d290')
    a.solid(a.capsule(9, 37.5, 41, 37.5, 2.6), MAROON, 2.4)
    a.solid(a.box(33, 33, 9, 7, 1), MAROON, 3)
    leg = a.poly([(25, 9), (41, 8), (40.5, 34), (24, 34)], 1)
    foot = a.poly([(6, 31), (10, 25.4), (18, 23.4), (26, 18), (40, 24), (40.5, 35), (7, 35.4)], 1)
    a.solid(np.minimum(leg, foot), leather, 9)
    a.solid(a.capsule(8.6, 32, 13, 28, 3.4, 4.6), leather, 4, bias=0.05)
    a.solid(a.ellipse(33, 9, 8.6, 3), leather[:3], 2)
    a.flat(a.ellipse(33, 9, 6.8, 1.9), '#1a0d18')
    for k in range(4):  # cordones
        y = 15 + k * 4
        a.flat(a.capsule(23.4 - k * .9, y, 30 - k * .6, y + 1.8, 0.7), '#fff0c8')
        a.flat(a.ellipse(30.6 - k * .6, y + 2, 1, 1), '#ffd95a')
    a.flat(a.curve([(24, 14), (18, 13 + s), (17, 18 + s), (13, 19 + s * 1.6)], 0.7), '#fff0c8')
    patch = a.box(33, 24, 6, 6, .6)
    a.solid(patch, TEAL, 3)
    for x, y in ((32.4, 23.4), (39, 23.4), (32.4, 30), (39, 30)):
        a.flat(a.box(x, y, 1.2, 1.2), '#fff0c8')
    for x, y, q in ((12, 34, 1.6), (15.4, 35, 1.1), (21, 34.6, 1.3)):  # percebes
        a.solid(a.ellipse(x, y, q, q), CREAM, 1.4)
    for x, tall, lean in ((28, 11, -3), (37.6, 9, 3)):
        a.solid(a.curve([(x, 40), (x + lean * .3, 36), (x + lean + s, 40 - tall)], 1.1, .6), GREEN, 1.2)
    peek = 4.4 + s * 1.2
    a.solid(a.ellipse(33, 10.4 - peek, 4.8, 4.4), GREEN, 4, clip=a.Y - 9.4)
    for side in (-1, 1):
        a.eye(33 + side * 2.6, 8.4 - peek, 1.8, (-0.3, 0.2))


def star(a, t):
    cx, cy, sway = 24, 23, sin(t) * 0.07
    body = None
    tips = []
    for i in range(5):
        ang = -np.pi / 2 + i * TAU / 5 + sway * (1 if i % 2 else -1)
        tips.append((cx + np.cos(ang) * 17.5, cy + np.sin(ang) * 17.5, ang))
        arm = a.capsule(cx, cy, *tips[-1][:2], 8.2, 2.9)
        body = arm if body is None else np.minimum(body, arm)
    a.solid(body, CORAL, 6.5)
    for x, y, ang in tips:
        for k in (0.5, 0.7, 0.88):
            px, py = cx + (x - cx) * k, cy + (y - cy) * k
            a.flat(a.ellipse(px, py, 1.15, 1.15), '#ffe0a8')
    for px, py in ((17, 30), (31, 30), (24, 13)):
        a.flat(a.ellipse(px, py, 0.8, 0.8), '#ffd09a')
    a.eye(19.6, 21.5, 2.5, (0.5, 0.2))
    a.eye(28.4, 21.5, 2.5, (-0.3, 0.2))
    a.flat(a.curve([(21.8, 26.3), (24, 27.8), (26.4, 26.3)], 0.65), '#5e1534')


def crab(a, t):
    bob = sin(t) * 0.8
    for side in (-1, 1):
        for i, (dx, dy) in enumerate(((19, 4), (18.5, 9), (14, 13))):
            lift = sin(t, i / 3) * 1.1
            a.solid(a.curve([(24 + side * 9, 27 + i * 1.6), (24 + side * (dx - 3), 23 + dy * 0.6 + lift),
                             (24 + side * dx, 27 + dy)], 1.9, 0.9), ORANGE, 2)
        cx, cy = 24 + side * 17, 13.5 + bob * side
        a.solid(a.curve([(24 + side * 11, 24), (24 + side * 18, 21), (cx, cy + 4)], 2.3, 2.4), ORANGE, 2.5)
        claw = a.ellipse(cx, cy, 6.2, 7.4, side * 0.35)
        gap = 1.5 + 0.9 * sin(t, 0.25)
        wedge = a.poly([(cx - side * 1, cy + 1.5), (cx - side * 4 - gap, cy - 11), (cx - side * 0.5 + gap, cy - 11)])
        a.solid(np.maximum(claw, -wedge), CORAL, 5)
        a.solid(a.capsule(24 + side * 5, 21, 24 + side * 5.5, 13.5 + bob, 1.3), ORANGE, 2)
    shell = a.ellipse(24, 26.5 + bob * 0.4, 14.5, 9.8)
    a.solid(shell, CORAL, 9)
    a.solid(a.ellipse(24, 33 + bob * 0.4, 9.5, 3), CREAM, 3, clip=shell + 1)
    for x, y in ((15, 23), (19, 20), (29, 20), (33, 23), (24, 19.4)):
        a.flat(a.ellipse(x, y, 1.2, 0.9), '#ffc98c')
    for side in (-1, 1):
        a.eye(24 + side * 5.7, 12.5 + bob, 2.9, (-0.3 * side, 0.5))
    a.flat(a.curve([(20.5, 28), (24, 30), (27.5, 28)], 0.7), '#5e1534')


def puffer(a, t):
    r = 13.2 + sin(t) * 0.8
    cx, cy = 23, 22
    for i in range(15):
        ang = i * TAU / 15 + 0.1
        c, s = np.cos(ang), np.sin(ang)
        a.solid(a.poly([(cx + c * (r + 5), cy + s * (r + 5)), (cx + c * r - s * 2.1, cy + s * r + c * 2.1),
                        (cx + c * r + s * 2.1, cy + s * r - c * 2.1)]), GOLD, 2, bias=-0.1)
    flap = sin(t, 0.1) * 2
    a.solid(a.poly([(34, 20), (44, 13 + flap), (42, 22), (44, 30 + flap), (34, 24)], 0.8), ORANGE, 3)
    body = a.ellipse(cx, cy, r, r)
    a.solid(body, GOLD, 12)
    a.solid(a.ellipse(cx - 1, cy + 10, 12.5, 8.6), CREAM, 7, clip=body + 0.4)
    for x, y, q in ((25, 11, 1.9), (30, 15, 2.2), (32, 21, 1.6), (20, 12, 1.3), (27, 17, 1.2)):
        a.flat(a.ellipse(x, y, q, q * 0.8), '#a85f22', clip=body)
    a.solid(a.poly([(28, 22), (36, 18 - flap * 0.6), (37, 25), (32, 28)], 0.7), ORANGE, 3)
    a.eye(16.5, 18, 4, (-0.8, 0.3))
    a.solid(a.ellipse(10.8, 25.5, 2.4, 2.1), CORAL, 2)
    a.flat(a.ellipse(10, 25.6, 1, 0.8), '#5e1534')
    for x, y in ((18, 30), (24, 32), (30, 29), (21, 26.5)):
        a.flat(a.ellipse(x, y, 0.7, 0.7), '#c9a78c')


def seahorse(a, t):
    s = sin(t) * 0.9
    a.solid(a.poly([(29, 19), (38, 14 + s * 2), (39, 21 + s), (36, 27 + s), (29, 25)], 0.6), PINK, 4)
    for k in range(3):
        a.flat(a.capsule(30, 20 + k * 2.2, 37, 17 + k * 3.4 + s, 0.45), '#c94a9c')
    tail = [(24, 29), (22, 34), (24.5, 39.5), (30.5, 39.5), (32, 35.2), (28.8, 34)]
    a.solid(a.curve(tail, 4.6, 1.2), GOLD, 3.5)
    a.solid(a.curve([(22.5, 9.5), (27.5, 14), (28.5, 21), (24, 30)], 4.8, 5.2), GOLD, 5)
    belly = a.curve([(22.5, 17), (23, 22), (20.8, 28)], 3.1, 3.4)
    a.solid(belly, CREAM, 3.5)
    for k in range(5):
        a.flat(a.capsule(19, 17.5 + k * 2.9, 25.5, 17 + k * 2.9, 0.4), '#cc8426', clip=belly)
    for x, y in ((25, 3.5), (28.8, 5.5), (31, 9.5), (32.2, 14)):
        a.solid(a.poly([(x - 2, y + 4), (x + 1.8, y - 1.6), (x + 1.6, y + 5)], 0.5), ORANGE, 2)
    a.solid(a.capsule(19, 11.5, 9, 14.5, 2.9, 1.9), GOLD, 3)
    a.solid(a.ellipse(8.4, 14.7, 1.8, 2.5), ORANGE, 2)
    a.solid(a.ellipse(22, 9.5, 6.4, 6), GOLD, 5.5)
    a.eye(20.5, 8.8, 3, (-0.6, 0.2))
    a.flat(a.ellipse(25.5, 12.6, 1.4, 1), '#ff9a66')


def turtle(a, t):
    f = sin(t) * 3
    a.solid(a.curve([(35, 27), (41, 30 - f * 0.4), (44, 34 - f * 0.6)], 3, 1.4), GREEN, 3)
    a.solid(a.curve([(30, 29), (34, 36 + f * 0.4), (38, 40 + f * 0.5)], 3, 1.6), GREEN, 3, bias=-0.15)
    a.solid(a.capsule(14, 21, 7.5, 17.5, 4.2, 5.2), GREEN, 5)
    a.eye(6.8, 16.2, 2.3, (-0.5, 0.1))
    a.flat(a.curve([(2.8, 20), (5, 21), (7.5, 20.6)], 0.55), '#0f3a3a')
    shell = a.ellipse(26, 21, 15, 11.4, 0.12)
    a.solid(a.ellipse(26, 23.4, 15, 10.6, 0.12), CREAM, 5, bias=-0.1)
    a.solid(shell, OLIVE, 10)
    plate = '#4a3a28'
    hexagon = [(20.5, 14.5), (29.5, 14), (33.5, 20.5), (30, 27), (21, 27), (17, 20.5)]
    for p, q in zip(hexagon, hexagon[1:] + hexagon[:1]):
        a.flat(a.capsule(*p, *q, 0.55), plate, clip=shell)
        cx, cy = p[0] - 25.5, p[1] - 20.5
        a.flat(a.capsule(*p, p[0] + cx * 1.4, p[1] + cy * 1.4, 0.55), plate, clip=shell)
    a.flat(a.curve([(21.5, 17.5), (24, 16), (27, 15.9)], 0.6), '#fff6bf')
    a.solid(a.curve([(17, 26), (14, 33 + f * 0.7), (17, 40 + f)], 4, 1.6), GREEN, 3.6)
    for k in range(4):
        a.flat(a.ellipse(14.6 + (k % 2) * 2, 30 + k * 2 + f * 0.6, 0.9, 0.8), '#15604a')


def jelly(a, t):
    pulse = sin(t)
    rx, ry = 14.5 + pulse * 1.1, 12.5 - pulse * 0.9
    for i in range(7):
        x = 13 + i * 3.7
        sway = lambda k: sin(t, k * 0.22 + i * 0.13) * 1.7
        a.solid(a.curve([(x, 20), (x + sway(1), 27), (x + sway(2), 34), (x + sway(3), 41 - (i % 2) * 4)], 1.0, 0.5),
                PINK, 1.2, bias=0.05)
    for i in range(3):
        x = 19 + i * 5
        sway = lambda k: sin(t, k * 0.3 + i * 0.2) * 1.4
        a.solid(a.curve([(x, 20), (x + sway(1), 26), (x + sway(2), 32)], 2.6, 1), PURPLE, 2.4, bias=0.12)
    dome = np.maximum(a.ellipse(24, 19, rx, ry), a.Y - 21.5 + np.cos((a.X - 24) * 1.35) * 0.9)
    a.solid(dome, PURPLE, 9)
    a.solid(np.maximum(a.ellipse(24, 19, rx - 4, ry - 4), a.Y - 17), PINK, 7, clip=dome)
    a.flat(a.curve([(14.5, 15), (17, 10.6), (21, 8.6)], 0.9), '#ffe2ea')
    a.flat(a.ellipse(28.5, 9.6, 1.4, 0.9), '#ffe2ea')
    for x in (13.5, 18.5, 24, 29.5, 34.5):
        a.flat(a.ellipse(x, 19.2, 0.9, 0.9), '#fff0a8')


def manta(a, t):
    f = sin(t) * 2.6
    a.solid(a.curve([(25, 28), (28, 35), (34, 40 + f * 0.3), (41, 40)], 1.4, 0.5), BLUE, 1.6)
    left = [(24, 9), (17, 13), (8, 17 + f), (1.5, 24 + f * 1.4), (10, 25 + f * 0.5), (18, 28), (24, 32)]
    right = [(48 - x, y) for x, y in reversed(left[1:-1])]
    body = a.poly(left + right, 0.8)
    a.solid(body, BLUE, 9)
    a.solid(a.ellipse(24, 20, 6.5, 11), BLUE, 7, bias=0.12, clip=body + 0.6)
    for side in (-1, 1):
        a.solid(a.curve([(24 + side * 3.6, 11), (24 + side * 5.4, 6.4), (24 + side * 3.8, 3.4)], 1.9, 1.1), BLUE, 2)
        a.solid(a.poly([(24 + side * 6, 13.5), (24 + side * 11, 16 + f * 0.3), (24 + side * 8, 20)], 0.6), SLATE, 3, bias=0.3)
        a.eye(24 + side * 6.8, 12, 1.8, (0.2 * side, 0.2))
        for k in range(3):
            a.flat(a.capsule(24 + side * 2.6, 20 + k * 2.4, 24 + side * 5, 19.4 + k * 2.4, 0.45), '#131c4a')
        for x, y in ((13, 21), (16.5, 23.6), (10, 23)):
            a.flat(a.ellipse(24 + side * (24 - x) * 0.98, y + f * 0.7, 0.8, 0.7), '#d3f0ff', clip=body + 0.8)
    a.flat(a.curve([(21, 9.8), (24, 10.8), (27, 9.8)], 0.6), '#131c4a')


def moray(a, t):
    s = sin(t) * 1.2
    spine = [(43, 38), (35, 40), (28, 34), (32, 25), (30, 16 + s * 0.4), (21, 12.5 + s)]
    a.solid(a.curve([(x + 2.2, y - 2.6) for x, y in spine[1:]], 5.4, 5.8), GREEN, 3, bias=0.1)
    body = a.curve(spine, 5, 7)
    a.solid(body, OLIVE, 6.5)
    for x, y, q in ((38, 38.5, 1.6), (33, 37.4, 1.3), (29, 33, 1.7), (31.5, 28, 1.4), (34, 24, 1.6), (29.5, 21, 1.8),
                    (33, 17, 1.4), (26, 9.6, 1.7), (22, 7.8, 1.1), (30, 12, 1.3), (27, 26, 1), (41, 40, 1)):
        a.flat(a.ellipse(x, y + s * 0.4, q, q * 0.85), '#54472c', clip=body + 0.7)
    jaw = 1.6 + sin(t, 0.2) * 1.2
    a.solid(a.capsule(20, 18 + s, 8, 20.5 + s + jaw, 4.4, 2.6), OLIVE, 4, bias=-0.1)
    mouth = a.poly([(22, 14.5 + s), (5, 13.5 + s), (6.5, 18.6 + s + jaw), (20, 18.5 + s)])
    a.flat(mouth, '#5e1534')
    a.solid(a.capsule(21, 10.5 + s, 7, 11.6 + s, 6, 2.9), OLIVE, 5)
    for x in (7, 10, 13, 16):
        a.flat(a.poly([(x - 1.1, 14 + s), (x + 1.1, 14 + s), (x - 0.2, 17.4 + s)]), '#fffaea')
        a.flat(a.poly([(x, 19.6 + s + jaw * 0.8), (x + 2, 19.4 + s + jaw * 0.8), (x + 0.8, 16.8 + s + jaw * 0.8)]), '#fffaea')
    a.eye(15.5, 8.6 + s, 2.6, (-0.5, 0.2), iris='#7a1428', white='#ffe48f')
    a.flat(a.ellipse(5.6, 10.2 + s, 0.7, 0.6), '#2c2a26')


def shark(a, t):
    s = sin(t) * 1.8
    a.solid(a.poly([(38, 21), (46.5, 9 + s), (43.5, 21 + s * 0.6), (46, 31 + s), (37, 25)], 0.5), SLATE, 3)
    a.solid(a.poly([(21, 14), (27.5, 3), (31, 5), (31, 16)], 0.7), SLATE, 4)
    body = a.poly([(1.5, 21), (6, 15.6), (14, 12.4), (23, 12), (32, 16), (41, 21.5 + s * 0.3), (41, 24 + s * 0.3),
                   (32, 28.5), (22, 32), (12, 30), (5, 26)], 1)
    a.solid(body, SLATE, 9)
    a.solid(a.poly([(0, 24), (10, 26), (24, 25.6), (42, 24.4), (30, 34), (8, 34)], 0.5), CREAM, 6, clip=body + 0.2, bias=0.08)
    mouth = a.curve([(5, 24.5), (9, 27.2), (15, 25.6)], 1.7, 1.4)
    a.flat(mouth, '#5e1534', clip=body)
    for x, y in ((6.2, 24.2), (8.6, 25.6), (11, 25.7), (13.4, 25)):
        a.flat(a.poly([(x - 1, y - 0.6), (x + 1, y - 0.6), (x, y + 1.7)]), '#ffffff')
    for k in range(3):
        a.flat(a.curve([(19 + k * 2.4, 18.6), (18.2 + k * 2.4, 21.5), (19 + k * 2.4, 24.4)], 0.5), '#1a2140')
    a.solid(a.poly([(21, 26), (29, 27), (33, 38 - s * 0.5), (28, 36)], 0.8), SLATE, 4, bias=-0.05)
    a.eye(10, 19, 2.1, (-0.3, 0.1))
    a.flat(a.capsule(7.6, 16, 12.2, 17, 0.8), '#303f66')
    a.flat(a.ellipse(4, 20.2, 0.6, 0.6), '#1a2140')
    a.flat(a.curve([(14, 14), (19, 13.2), (22, 13.6)], 0.5), '#e0eef5')


def angler(a, t):
    s = sin(t) * 1.2
    a.solid(a.poly([(36, 20), (45, 13 + s), (43, 22), (45.5, 31 + s), (36, 27)], 0.6), MAROON, 3)
    a.solid(a.poly([(24, 12), (29, 5.5), (32, 9), (35, 7.5), (36, 15)], 0.5), MAROON, 3)
    a.solid(a.ellipse(25, 24, 15, 13.6), MAROON, 11)
    a.solid(a.capsule(22, 33.5, 7, 28.5, 6, 3.6), MAROON, 5, bias=-0.05)
    a.flat(a.poly([(24, 23), (5.5, 18), (3.5, 27), (22, 32.5)]), '#0d0716')
    a.solid(a.capsule(22, 18.2, 8, 17.6, 5.4, 2.4), MAROON, 4)
    for x, y, h in ((7, 19, 5), (10.6, 20, 7), (14.4, 21, 5.4), (18, 22, 6)):
        a.flat(a.poly([(x - 1, y), (x + 1.1, y), (x - 0.3, y + h)]), '#e9f7e4')
    for x, y, h in ((5.6, 27.6, 6), (9, 28.8, 5), (12.6, 30, 7), (16.4, 31, 5)):
        a.flat(a.poly([(x - 1, y), (x + 1.1, y), (x + 0.2, y - h)]), '#cfe6cf')
    a.solid(a.poly([(28, 26), (36, 24 + s), (37, 32 + s), (31, 33)], 0.6), MAROON, 3, bias=0.12)
    a.eye(20.6, 15.4, 2.8, (-0.6, 0.3), iris='#101428', white='#8ff5dc')
    for x, y in ((29, 19), (32, 23), (27, 34), (33, 29), (26, 15)):
        a.flat(a.ellipse(x, y, 0.8, 0.8), '#c97a70')
    lx, ly = 8.5 + s * 0.7, 7.5 + s * 0.5
    a.solid(a.curve([(24, 11), (20, 4), (13, 2.6), (lx, ly - 1)], 1.1, 0.7), MAROON, 1.5, bias=0.25)
    a.glow(lx, ly, 9.5, '#7dffd8', 0.85 + 0.15 * sin(t, 0.3))
    a.flat(a.ellipse(lx, ly, 2.7, 2.7), '#7dffd8')
    a.flat(a.ellipse(lx - 0.4, ly - 0.5, 1.5, 1.5), '#ffffff')


def squid(a, t):
    s = sin(t) * 1.4
    for i, (x, y, bend, phase) in enumerate(((44, 40, -5, 0), (46, 31, 4, .2), (38, 43, -6, .4), (45, 35.5, 3, .6), (30, 43, -5, .8), (41, 41, -7, .1))):
        w = sin(t, phase) * 1.8
        mid = ((27 + x) / 2 + bend * 0.3, (28 + y) / 2 + bend * 0.4 + w)
        a.solid(a.curve([(26, 27), mid, (x, y + w), (x + 2, y - 3 + w)], 2.5, 0.8), PINK, 2.2, bias=-0.12 + i * 0.03)
    a.solid(a.poly([(3, 9 + s * .5), (13, 1.5), (19, 6), (8, 19), (1, 18 - s * .5)], 0.8), PURPLE, 4)
    a.solid(a.capsule(9, 9, 24, 24.5, 5.2, 7.6), PINK, 7)
    a.solid(a.ellipse(27, 27.5, 6.6, 6), PINK, 5)
    for x, y, q in ((11, 7.4, 1.2), (15, 9.4, 1.6), (14, 15, 1.1), (19, 13.6, 1.3), (20, 19.6, 1.4), (24.4, 17.4, 1.1)):
        a.flat(a.ellipse(x, y, q, q * 0.85), '#a8307e')
    a.eye(23.4, 28.8, 3, (0.5, 0.4), iris='#101428', white='#ffe48f')
    a.eye(31, 23.6, 2.4, (0.4, 0.4), iris='#101428', white='#ffe48f')
    a.flat(a.curve([(8.6, 5.4), (13, 8.4), (17, 12.4)], 0.6), '#ffe2ea')


def whale(a, t):
    s = sin(t) * 1.6
    a.solid(a.poly([(37, 24), (43, 13 + s), (47.4, 8 + s), (46.6, 16 + s), (47.6, 22 + s), (41, 20 + s), (39, 28)], 0.7), SLATE, 3, bias=-0.1)
    body = a.poly([(2, 11), (6, 6.4), (18, 5), (29, 8), (37, 16), (42, 21), (40, 27), (31, 32), (18, 33.6), (7, 31), (2.4, 26)], 1.4)
    a.solid(body, SLATE, 11, bias=-0.07)
    a.solid(a.capsule(20, 34, 5, 31.2, 2.8, 1.8), CREAM, 3)
    a.flat(a.curve([(3, 28.4), (11, 29.6), (21, 31)], 0.7), '#1a2140')
    for x in (6, 9, 12, 15, 18):
        a.flat(a.poly([(x - .9, 31.4), (x + .9, 31.6), (x, 28.4)]), '#ffffff')
    a.solid(a.poly([(23, 29), (30, 30), (30, 39 - s * .5), (25, 38 - s * .4)], 0.8), SLATE, 3, bias=-0.16)
    a.eye(20.4, 24, 2, (-0.4, 0.1))
    a.flat(a.capsule(17.6, 20.8, 23, 20.6, 0.7), '#303f66')
    for p, q in (((6, 12), (12, 15)), ((9, 9.4), (13.4, 11.4)), ((7, 18), (10, 22)), ((27, 14), (32, 18))):
        a.flat(a.capsule(*p, *q, 0.5), '#aac3da', clip=body)
    for k in range(3):
        a.flat(a.curve([(28 + k * 3, 21 + k), (30 + k * 3, 24 + k * .4), (29 + k * 3, 27)], 0.4), '#303f66', clip=body)
    for x, y, q in ((7, 1.4 - s * .3, 1.3), (11, -0.4 + s * .3, 0.9)):
        a.flat(a.ellipse(x, y, q, q), '#e8ffff')


def pearl(a, t):
    a.solid(a.poly([(24, 27), (5, 20), (6, 9), (14, 3.6), (24, 2), (34, 3.6), (42, 9), (43, 20)], 1.4), PINK, 8)
    for x in (9, 14, 19, 24, 29, 34, 39):
        a.flat(a.capsule(24 + (x - 24) * 0.25, 24, x, 5.5 + abs(x - 24) * 0.33, 0.45), '#c94a9c')
    a.solid(a.ellipse(24, 25, 17, 6.4), MAROON, 5, bias=-0.1)
    a.solid(a.poly([(4, 24), (12, 28.4), (24, 30), (36, 28.4), (44, 24), (39, 35), (30, 40), (18, 40), (9, 35)], 1.2), PINK, 7)
    for x in (12, 18, 24, 30, 36):
        a.flat(a.capsule(24 + (x - 24) * 0.7, 38, x, 30 - abs(x - 24) * 0.1, 0.45), '#c94a9c')
    a.solid(a.ellipse(24, 21.5, 8, 8), ramp('#8a86b8 #b3b4dc #d6dcf2 #eef4ff #ffffff'), 8)
    a.flat(a.ellipse(20.8, 18, 1.9, 1.5), '#ffffff')
    a.flat(a.curve([(27, 27), (29.6, 25), (30.6, 22)], 0.6), '#ffd6e8')
    k = [(0, 0), (1, 1.6), (0, 2.6), (1, 1)][int(t * 4) % 4]
    for x, y, q in ((35, 12, k[1]), (12, 13, 2.4 - k[1] * 0.8), (31, 6, 1.2)):
        a.flat(np.minimum(a.capsule(x - q, y, x + q, y, 0.45), a.capsule(x, y - q, x, y + q, 0.45)), '#ffffff')


def bubble(a, t):
    s = sin(t) * 0.7
    def ball(cx, cy, rx, ry):
        a.flat(a.ellipse(cx, cy, rx, ry), '#4fc3e8', opacity=0.45)
        d = a.ellipse(cx, cy, rx, ry)
        a.solid(np.maximum(d, -(d + max(1.4, rx * 0.17))), TEAL, 2.5, bias=0.2)
        a.flat(a.curve([(cx - rx * 0.62, cy - ry * 0.1), (cx - rx * 0.5, cy - ry * 0.5), (cx - rx * 0.12, cy - ry * 0.68)],
                       max(0.6, rx * 0.1)), '#ffffff')
        a.flat(a.ellipse(cx + rx * 0.42, cy + ry * 0.45, max(0.6, rx * 0.1), max(0.6, rx * 0.08)), '#e8ffff')
    ball(22, 24, 15.5 + s, 15.5 - s)
    ball(39.5, 11 - s * 2, 5.4, 5.4)
    ball(42, 31 + s * 2, 3.2, 3.2)
    ball(8, 6 + s, 2.6, 2.6)


def current(a, t):
    for arm in range(3):
        pts = []
        for k in range(12):
            q = k / 11
            ang = arm * TAU / 3 + q * 4.4 - t * TAU / 3
            r = 2.5 + q * 18
            pts.append((24 + np.cos(ang) * r * 1.08, 22 + np.sin(ang) * r * 0.94))
        a.solid(a.curve(pts, 1.4, 4.4, 4), BLUE if arm else TEAL, 4, bias=0.05)
        a.flat(a.curve([(x - 0.8, y - 1) for x, y in pts[4:10]], 0.45, 0.6, 4), '#e8fbff')
    a.flat(a.ellipse(24, 22, 3, 2.7), '#0b1d44')
    for k in range(6):
        ang = k * TAU / 6 + t * TAU / 6
        a.flat(a.ellipse(24 + np.cos(ang) * 20.5, 22 + np.sin(ang) * 18, 1.1, 1.1), '#cffae0')


def octopus(a, t):
    arms = [  # detrás hacia delante: puntos del brazo derecho, fase
        ([(6, 22), (14, 21), (19, 14), (22, 9), (19.5, 6.5)], 0.0),
        ([(6, 24), (13, 27), (19, 25), (22.4, 21), (20.4, 18.4)], 0.25),
        ([(5, 25), (10, 32), (16, 36), (20.5, 33.5), (18.6, 30.6)], 0.5),
        ([(2.6, 25), (4, 33), (7, 40), (11.6, 40.6), (11.6, 37.4)], 0.75),
    ]
    for depth, (points, phase) in enumerate(arms):
        for side in (1, -1):
            s = sin(t, phase + (0.5 if side < 0 else 0)) * 1.3
            path = [(24 + side * x, y + s * k / 4) for k, (x, y) in enumerate(points)]
            a.solid(a.curve(path, 3.5, 1.1), CORAL, 3, bias=-0.16 + depth * 0.05)
            for x, y in path[1:3]:
                a.flat(a.ellipse(x, y + 1.3, 0.9, 0.7), '#ffd09a')
    a.solid(a.ellipse(24, 13.5, 11.6, 12 + sin(t) * 0.6), CORAL, 11)
    a.solid(a.ellipse(24, 23, 9.2, 5.6), CORAL, 6)
    for x, y, q in ((17.5, 6.6, 1.5), (21, 4.2, 1), (30, 6, 1.7), (33, 10.4, 1.1), (15, 11, 1)):
        a.flat(a.ellipse(x, y, q, q * 0.8), '#ffb27d')
    a.eye(18.6, 17.6, 3, (0.5, 0.3))
    a.eye(29.4, 17.6, 3, (-0.5, 0.3))
    a.flat(a.capsule(15, 12, 21, 13.6, 0.8), '#5e1534')
    a.flat(a.capsule(33, 12, 27, 13.6, 0.8), '#5e1534')
    a.flat(a.curve([(21.6, 24), (24, 25.4), (26.6, 23.6)], 0.7), '#5e1534')


ALL = {'0': boot, '1': star, '2': crab, '3': puffer, '4': seahorse, '5': turtle, '6': jelly, '7': manta, '8': moray,
       '9': shark, '10': angler, '11': squid, '12': whale, 'P': pearl, 'B': bubble, 'K': current, 'O': octopus}
