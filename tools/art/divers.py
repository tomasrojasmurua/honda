"""Buzos: diez personajes con casco de bronce. Cabeza (avatar) y cuerpo completo nadando."""
import numpy as np
from creatures import CORAL, CREAM, GOLD, SLATE, TEAL, sin
from pixel import ramp

BRASS = ramp('#4a2320 #85451f #bd7a2a #e6ac45 #ffd980 #fff5cf')
RUBBER = ramp('#141830 #252c4c #3d4870 #5f6e98 #8d9cc0')

# nombre, traje, pelaje
CREW = [
    ('gato', ramp('#5e1534 #96243f #cf3d48 #f0674f #ff9a66'), ramp('#6b3320 #a85a2a #e08a3a #f9b45a #ffdc94')),
    ('rana', ramp('#4a2a10 #8a5516 #cc8c22 #f0bc3c #ffe27a'), ramp('#16503a #2b8d50 #5cb955 #94dc66 #d0f59a')),
    ('zorro', ramp('#0b3a4a #10626a #1a9088 #40bfa8 #8ae8c8'), ramp('#6b2418 #b0421f #e8682c #ff934a #ffc27d')),
    ('panda', ramp('#1f4a24 #347a34 #58ac48 #8cd668 #c8f59a'), ramp('#8a92b0 #b8c0d8 #dfe5f2 #f4f7ff #ffffff')),
    ('conejo', ramp('#26134a #452078 #6f35a8 #a055d0 #cf87e8'), ramp('#7a5a6a #b08a94 #dcb8ba #f5dcd8 #fff4f0')),
    ('robot', ramp('#131c4a #1f3a7d #2f66b3 #4a98dc #86c9f2'), SLATE[1:]),
    ('pinguino', ramp('#6a3410 #a85a18 #e08426 #ffb04a #ffd98a'), ramp('#101428 #1c2444 #303f66 #4a5c88 #7088b0')),
    ('perro', ramp('#5c1f4a #94306c #d04c90 #f27cb0 #ffb4d0'), ramp('#6a4630 #a07448 #d0a468 #ecca90 #fff0c8')),
    ('mono', ramp('#46520e #728018 #a8b828 #d4de50 #f2f69a'), ramp('#2c1a18 #52302a #7c4c3a #a87050 #cc9870')),
    ('dino', ramp('#3a4258 #66708c #98a4be #c6d0e2 #f2f6ff'), ramp('#143c50 #1c6478 #2c9494 #58c4a8 #a4ecc4')),
]


def face(a, kind, fur, x, y, k):
    """Cara dentro del visor, centrada en (x, y); k = tamaño (1 ≈ 18 px de ancho)."""
    e = lambda dx, dy, rx, ry, rot=0: a.ellipse(x + dx * k, y + dy * k, rx * k, ry * k, rot)
    p = lambda *pts: a.poly([(x + dx * k, y + dy * k) for dx, dy in pts], 0.3 * k)
    visor = e(0, 0, 9, 8.6)
    a.flat(visor, '#0f4a63')
    a.flat(np.maximum(visor, a.Y - y + 1.5 * k), '#1b7088')
    dark = '#17162c'
    if kind == 'gato':
        for s in (-1, 1):
            a.solid(p((s * 6.8, -7.4), (s * 6.8, -1), (s * 1.6, -4)), fur, 3 * k, clip=visor)
    if kind == 'zorro':
        for s in (-1, 1):
            a.solid(p((s * 6.6, -8.2), (s * 7.4, -1), (s * 1.4, -4)), fur, 3 * k, clip=visor)
    if kind == 'conejo':
        for s in (-1, 1):
            a.solid(e(s * 2.8, -5.6, 1.8, 4, s * 0.2), fur, 2 * k, clip=visor)
            a.flat(e(s * 2.8, -5.4, 0.8, 2.6, s * 0.2), '#ff9ab0', clip=visor)
    if kind == 'panda':
        for s in (-1, 1):
            a.flat(e(s * 5.4, -5, 2.4, 2.4), dark, clip=visor)
    if kind == 'robot':
        a.solid(a.box(x - 6.2 * k, y - 4 * k, 12.4 * k, 10 * k, 1.8 * k), fur, 3 * k, clip=visor)
        a.flat(a.capsule(x, y - 4 * k, x, y - 6.6 * k, 0.6 * k), '#aac3da')
        a.flat(e(0, -6.8, 1.3, 1.2), '#ff6a5a')
        a.flat(a.box(x - 4.8 * k, y - 2.2 * k, 9.6 * k, 4.4 * k, 1 * k), dark)
        for s in (-1, 1):
            a.flat(e(s * 2.4, 0, 1.4, 1.5), '#7dffd8')
        a.flat(a.box(x - 2.6 * k, y + 3.6 * k, 5.2 * k, 1.1 * k), dark)
        return
    if kind == 'perro':
        for s in (-1, 1):
            a.solid(e(s * 6.6, .6, 2.4, 5, -s * .25), ramp('#3a2018 #6a3c28 #94583a #b87850'), 2 * k, clip=visor)
    if kind == 'mono':
        for s in (-1, 1):
            a.solid(e(s * 7, 1, 2.6, 2.8), fur, 2 * k, clip=visor); a.flat(e(s * 7, 1, 1.3, 1.5), '#f0b48c', clip=visor)
    if kind == 'dino':
        for dx in (-4, 0, 4):
            a.solid(p((dx - 2, -3.4), (dx, -8 + abs(dx) * .3), (dx + 2, -3.4)), CORAL, 2 * k, clip=visor)
    a.solid(e(0, 1.6, 7, 6), fur, 6 * k, clip=visor)
    head = np.maximum(visor, e(0, 1.6, 7, 6))
    if kind == 'pinguino':
        for s in (-1, 1):
            a.flat(e(s * 2.6, 1.6, 3, 3.6), '#fdfbf0', clip=head)
        a.flat(e(0, 5, 5, 3), '#fdfbf0', clip=head)
    if kind == 'mono':
        for s in (-1, 1):
            a.flat(e(s * 2.4, .8, 2.9, 2.8), '#f0c8a0', clip=head)
        a.flat(e(0, 4.6, 5, 3.2), '#f0c8a0', clip=head)
    if kind == 'perro':
        a.flat(e(3.2, 0, 2.9, 3.2), '#94583a', clip=head); a.flat(e(0, 4.8, 3.8, 2.8), '#fff4e4', clip=head)
    if kind == 'zorro':
        for s in (-1, 1):
            a.flat(e(s * 4.2, 4.4, 3.4, 2.8), '#fff4e4', clip=np.maximum(visor, e(0, 1.6, 7, 6)))
    if kind == 'gato':
        for dx in (-1.6, 0, 1.6):
            a.flat(a.capsule(x + dx * k, y - 4 * k, x + dx * k, y - 2.2 * k, 0.4 * k), '#a85a2a')
    if kind == 'rana':
        for s in (-1, 1):
            a.solid(e(s * 3.9, -3.2, 2.9, 2.9), fur, 3 * k, clip=visor)
            a.flat(e(s * 3.9, -3.4, 1.9, 1.9), '#fdfbf0')
            a.flat(e(s * 3.6, -3.2, 1.2, 1.3), dark)
        a.flat(a.curve([(x - 3.8 * k, y + 2.8 * k), (x, y + 4.2 * k), (x + 3.8 * k, y + 2.8 * k)], 0.5 * k), '#16503a')
        return
    for s in (-1, 1):
        if kind == 'panda':
            a.flat(e(s * 3.1, 0.8, 2.3, 2.5, s * 0.4), dark)
            a.flat(e(s * 2.9, 0.6, 1, 1.1), '#ffffff')
        else:
            a.flat(e(s * 3, 0.8, 1.25, 1.6), dark)
            a.flat(e(s * 3 - 0.4, 0.2, 0.5, 0.55), '#ffffff')
    if kind == 'pinguino':
        a.solid(p((-2, 2.6), (2, 2.6), (0, 5.4)), GOLD, 2 * k)
        return
    if kind == 'dino':
        for s in (-1, 1):
            a.flat(e(s * 1.2, 4, .5, .5), dark)
        a.flat(a.curve([(x - 3 * k, y + 5.6 * k), (x, y + 6.4 * k), (x + 3 * k, y + 5.6 * k)], 0.4 * k), dark)
        return
    a.flat(e(0, 3.3, *((1.7, 1.2) if kind == 'perro' else (1.1, 0.8))), '#ff7a8a' if kind in ('gato', 'conejo') else dark)
    a.flat(a.curve([(x - 1.6 * k, y + 4.7 * k), (x, y + 5.5 * k), (x + 1.6 * k, y + 4.7 * k)], 0.4 * k), '#5e2a30')


def helmet(a, kind, suit, fur, x, y, k):
    e = lambda dx, dy, rx, ry: a.ellipse(x + dx * k, y + dy * k, rx * k, ry * k)
    a.solid(a.capsule(x - 13 * k, y, x + 13 * k, y, 2.8 * k), suit, 3 * k)
    a.solid(a.capsule(x, y - 12 * k, x, y - 14 * k, 2.6 * k), BRASS, 2.6 * k)
    a.solid(e(0, 0, 13, 12.8), BRASS, 9 * k)
    a.solid(e(0, 0.4, 10.8, 10.4), BRASS[:4], 2 * k)
    face(a, kind, fur, x, y + 0.4 * k, k)
    for q in range(8):
        ang = q * np.pi / 4 + np.pi / 8
        a.flat(e(np.cos(ang) * 11.6, np.sin(ang) * 11.3, 0.8, 0.8), '#fff5cf')
    a.flat(a.curve([(x - 6.4 * k, y - 2.4 * k), (x - 5 * k, y - 5 * k), (x - 2.4 * k, y - 6.6 * k)], 0.7 * k), '#e8ffff', opacity=0.85)


def avatar(a, index):
    kind, suit, fur = CREW[index]
    a.solid(a.poly([(3, 34), (6, 27), (14, 24.6), (18, 24.6), (26, 27), (29, 34)], 1), suit, 5)
    a.solid(a.capsule(9, 26.6, 23, 26.6, 2.2), BRASS, 2.4)
    helmet(a, kind, suit, fur, 16, 15, 0.98)


def rotated(a, angle, cx, cy):
    """Gira el sistema de coordenadas del lienzo alrededor de (cx, cy). Devuelve cómo deshacerlo."""
    before = a.X, a.Y
    c, s = np.cos(angle), np.sin(angle)
    x, y = a.X - cx, a.Y - cy
    a.X, a.Y = cx + x * c + y * s, cy - x * s + y * c
    return before


POSES = [('swim', 8), ('dash', 4), ('rise', 4), ('hurt', 8)]
CENTER = 24, 23


def swimmer(a, index, pose, t):
    """Buzo completo. swim: desciende; dash: se lanza; rise: sube; hurt: da vueltas sin control."""
    kind, suit, fur = CREW[index]
    s = sin(t)
    angle = {'swim': 0.05 * s, 'dash': -0.42, 'rise': 2.05, 'hurt': t * 2 * np.pi}[pose]
    kick_size = {'swim': 3.4, 'dash': 4.6, 'rise': 4.6, 'hurt': 7}[pose]
    straight = rotated(a, angle, *CENTER)

    for x, y in ((37.6, 15), (33.6, 11.4)):  # dos tanques con válvula y franjas
        a.solid(a.capsule(x - 8, y + 8.4, x, y, 3.9), TEAL, 4, bias=-0.08)
        a.solid(a.capsule(x + .4, y - .4, x + 2.4, y - 2.4, 1.5), BRASS, 1.6)
        a.flat(a.capsule(x - 6.4, y + 3.6, x - 2.6, y + 7.4, 0.8), '#ffd980', clip=a.capsule(x - 8, y + 8.4, x, y, 3.9))
    for side, phase in ((1, 0), (-1, 0.5)):
        kick = sin(t * (2 if pose == 'hurt' else 1), phase) * kick_size
        shade = -0.12 if side > 0 else 0
        a.solid(a.curve([(31, 21 + side * 2), (37, 15 + kick * 0.4 + side * 2.8), (42, 9 + kick + side * 3.2)], 3.6, 2.4), suit, 3.4, bias=shade)
        a.solid(a.capsule(36.4, 15.6 + kick * .4 + side * 2.8, 37.4, 14.6 + kick * .4 + side * 2.8, 3), RUBBER, 2.4, bias=shade)
        fin = [(40, 8 + kick + side * 3), (44, 11.4 + kick + side * 3), (51, 2 + kick * 1.5 + side * 3), (45, -3 + kick * 1.5 + side * 3)]
        a.solid(a.poly(fin, 0.7), GOLD, 3, bias=shade)
        a.flat(a.capsule(43, 8 + kick + side * 3, 47.6, 0.6 + kick * 1.45 + side * 3, 0.5), '#93511f')
    torso = a.capsule(24, 27, 32, 20, 7, 5.8)
    a.solid(torso, suit, 6)
    a.flat(a.capsule(26, 17.4, 33.6, 26.4, 1.1), '#33263f', clip=torso)
    a.solid(a.ellipse(30.6, 23, 1.8, 1.8), GOLD, 1.6)
    a.flat(a.capsule(21, 21.4, 29, 30, 0.8), '#ffd980', clip=torso)
    # Manguera de aire: del tanque al casco.
    a.solid(a.curve([(38, 12), (31, 6), (20, 10), (16, 16)], 1.5, 1.3), RUBBER, 1.6, bias=0.1)

    if pose == 'hurt':
        hand = (10, 40 + s * 3)
    elif pose == 'rise':
        hand = (6, 36)
    else:
        hand = (13, 42.4 + s * 1.4)
    a.solid(a.curve([(25, 29), ((25 + hand[0]) / 2 + 2, (29 + hand[1]) / 2 + 3), hand], 3.1, 2.4), suit, 3)
    a.solid(a.ellipse(*hand, 2.9, 2.7), CREAM, 2.6)
    if pose != 'hurt':  # la linterna se pierde con el ataque
        a.solid(a.capsule(hand[0] - 3, hand[1] + 2.4, hand[0] - 7, hand[1] + 4.6, 1.9, 2.5), BRASS, 2)
        a.flat(a.ellipse(hand[0] - 7.6, hand[1] + 5, 1.6, 1.6), '#ffffff')

    # El casco gira de lugar, pero la cara queda derecha (salvo al dar vueltas).
    hx, hy = 16.5, 26.5
    if pose != 'hurt':
        a.X, a.Y = straight
        c, n = np.cos(angle), np.sin(angle)
        dx, dy = hx - CENTER[0], hy - CENTER[1]
        hx, hy = CENTER[0] + dx * c - dy * n, CENTER[1] + dx * n + dy * c
    helmet(a, kind, suit, fur, hx, hy, 0.86)
    if pose == 'hurt':
        for path in ([(12, 21), (15, 25), (13.4, 28), (17, 32)], [(15, 25), (20, 24), (22, 27)]):
            for p, q in zip(path, path[1:]):
                a.flat(a.capsule(*p, *q, 0.5), '#ffffff')
    a.X, a.Y = straight
