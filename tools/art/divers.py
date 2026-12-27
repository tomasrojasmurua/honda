"""Buzos: seis animales con casco de bronce. Cabeza (avatar) y cuerpo completo nadando."""
import numpy as np
from creatures import CREAM, GOLD, SLATE, sin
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
    a.solid(e(0, 1.6, 7, 6), fur, 6 * k, clip=visor)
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
    a.flat(e(0, 3.3, 1.1, 0.8), '#ff7a8a' if kind in ('gato', 'conejo') else dark)
    a.flat(a.curve([(x - 1.5 * k, y + 5 * k), (x, y + 4.5 * k), (x + 1.5 * k, y + 5 * k)], 0.4 * k), '#5e2a30')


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


def swimmer(a, index, t):
    """Buzo descendiendo, 48×48."""
    kind, suit, fur = CREW[index]
    s = sin(t)
    a.solid(a.capsule(30, 24, 38, 16, 4.6), SLATE, 5, bias=-0.1)
    a.solid(a.capsule(29, 25, 37, 17, 1.2), GOLD, 1.4, clip=a.X - 60)
    for side, phase in ((1, 0), (-1, 0.5)):
        kick = sin(t, phase) * 3.4
        a.solid(a.curve([(31, 21 + side * 2), (36, 14 + kick * 0.5 + side * 2.6), (41, 9 + kick + side * 3)], 3.4, 2.4), suit, 3.4,
                bias=-0.12 if side > 0 else 0)
        a.solid(a.poly([(39, 8 + kick + side * 3), (43, 11 + kick + side * 3), (48, 3 + kick * 1.4 + side * 3),
                        (43, -1 + kick * 1.4 + side * 3)], 0.6), GOLD, 3)
    a.solid(a.capsule(24, 27, 32, 20, 6.8, 5.6), suit, 6)
    a.flat(a.capsule(26, 17.6, 33.4, 26.2, 0.9), '#ffd980', clip=a.capsule(24, 27, 32, 20, 6.8, 5.6))
    a.solid(a.curve([(25, 29), (22, 38 + s), (14, 42 + s * 1.4)], 3, 2.3), suit, 3)
    a.solid(a.ellipse(12.6, 42.4 + s * 1.4, 2.8, 2.6), CREAM, 2.6)
    helmet(a, kind, suit, fur, 16.5, 26.5, 0.86)
    a.solid(a.capsule(9.5, 45 + s * 1.4, 5, 47 + s * 1.4, 1.9), RUBBER, 2)
