"""Personajes de HONDO esculpidos en 3D: campos de distancia fundidos y convertidos en mallas.

Ejes: x derecha, y arriba, z hacia la cámara. Cada pieza lleva color y sombra propia por vértice.
Uso: python3 tools/art/models.py [modelo…] && node tools/art/simplify.mjs <three.js>
"""
import json
import pathlib
import struct
import sys

import numpy as np
from skimage.measure import marching_cubes

OUT = pathlib.Path('/tmp/modelos')  # mallas densas; las afina tools/art/simplify.mjs
TAU = 2 * np.pi
V = lambda *a: np.array(a, np.float32)


# --- Formas: reciben puntos (…, 3) y devuelven distancia ---
def ball(c, r):
    return lambda p: np.linalg.norm(p - V(*c), axis=-1) - r


def egg(c, r, turn=0.0):
    """Elipsoide; `turn` gira en el plano xy."""
    c, r = V(*c), V(*r)
    k, s = np.cos(turn), np.sin(turn)

    def f(p):
        q = p - c
        q = np.stack([q[..., 0] * k + q[..., 1] * s, -q[..., 0] * s + q[..., 1] * k, q[..., 2]], -1)
        k0 = np.linalg.norm(q / r, axis=-1)
        k1 = np.linalg.norm(q / (r * r), axis=-1) + 1e-6
        return k0 * (k0 - 1) / k1
    return f


def stick(a, b, ra, rb=None):
    a, b, rb = V(*a), V(*b), ra if rb is None else rb
    ab = b - a

    def f(p):
        t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
        return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
    return f


def tube(points, ra, rb=None, steps=5, k=0.0):
    """Trazo suave por los puntos."""
    rb = ra if rb is None else rb
    q = [V(*x) for x in points]
    q = [2 * q[0] - q[1], *q, 2 * q[-1] - q[-2]]
    path = []
    for i in range(1, len(q) - 2):
        for j in range(steps):
            t = j / steps
            path.append(.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t ** 2
                              + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    path.append(q[-2])
    n = len(path) - 1
    return join(*[stick(path[i], path[i + 1], ra + (rb - ra) * i / n, ra + (rb - ra) * (i + 1) / n) for i in range(n)], k=k)


def block(c, half, r=0.05):
    c, half = V(*c), V(*half)

    def f(p):
        q = np.abs(p - c) - half + r
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    return f


def ring(c, R, r, axis=2):
    c = V(*c)

    def f(p):
        q = p - c
        flat = np.delete(q, axis, -1)
        return np.hypot(np.linalg.norm(flat, axis=-1) - R, q[..., axis]) - r
    return f


def blade(points, thick, r=0.055):
    """Aleta: polígono en xy con espesor en z que se afina hacia el borde."""
    pts = np.array(points, np.float32)
    for cut in (.18, .25):  # redondea las puntas
        after = np.roll(pts, -1, 0)
        pts = np.stack([pts * (1 - cut) + after * cut, pts * cut + after * (1 - cut)], 1).reshape(-1, 2)

    def f(p):
        x, y = p[..., 0], p[..., 1]
        d = np.full(x.shape, 1e9, np.float32)
        inside = np.zeros(x.shape, bool)
        for (ax, ay), (bx, by) in zip(pts, np.roll(pts, -1, 0)):
            ex, ey = bx - ax, by - ay
            t = np.clip(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1)
            d = np.minimum(d, np.hypot(x - ax - ex * t, y - ay - ey * t))
            with np.errstate(divide='ignore', invalid='ignore'):
                inside ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
        d = np.where(inside, -d, d)
        z = np.abs(p[..., 2]) - thick * np.clip(-d / (thick * 4), 0, 1) ** .7
        return np.maximum(d, z * .75) - r
    return f


def join(*shapes, k=0.0):
    def f(p):
        d = shapes[0](p)
        for s in shapes[1:]:
            e = s(p)
            if k:
                h = np.clip(.5 + .5 * (d - e) / k, 0, 1)
                d = d * (1 - h) + e * h - k * h * (1 - h)
            else:
                d = np.minimum(d, e)
        return d
    return f


def carve(a, b, k=0.0):
    def f(p):
        d, e = a(p), -b(p)
        if not k:
            return np.maximum(d, e)
        h = np.clip(.5 - .5 * (d - e) / k, 0, 1)
        return d * (1 - h) + e * h + k * h * (1 - h)
    return f


both = lambda a, b: lambda p: np.maximum(a(p), b(p))


def place(f, move=(0, 0, 0), turn=(0, 0, 0), size=1.0):
    """Coloca una forma: escala, gira (x, y, z) y mueve."""
    (a, b, c), m = turn, V(*move)
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    M = (rz @ ry @ rx).astype(np.float32)
    return lambda p: f(((p - m) @ M) / size) * size


mirror = lambda f: lambda p: f(np.concatenate([p[..., :2], np.abs(p[..., 2:])], -1))


def noise(p, seed=0, octaves=3, freq=1.0):
    r = np.random.default_rng(seed)
    out = 0
    for o in range(octaves):
        for _ in range(3):
            w = r.normal(size=3); w = w / np.linalg.norm(w) * freq * 2 ** o * 2.2
            out = out + np.sin(p @ w.astype(np.float32) + r.random() * TAU) / 2 ** o / 3
    return out


# --- Color ---
def tone(text):
    v = np.array([int(text[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


soft = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
blend = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]
plain = lambda c: lambda p, n: np.broadcast_to(tone(c), p.shape)


def shade(low, high, a, b, axis=1):
    """Degradado entre dos colores a lo largo de un eje."""
    return lambda p, n: blend(tone(low), tone(high), soft(a, b, p[..., axis]))


# --- Mallas ---
class Model:
    def __init__(self, name):
        self.name, self.parts = name, []

    def add(self, name, shape, paint, low, high, detail=64, rough=.45, metal=0.0, coat=.35, glow=0.0, hinge=None):
        self.parts.append(dict(name=name, shape=shape, paint=paint, low=V(*low), high=V(*high), detail=detail,
                               look=dict(rough=rough, metal=metal, coat=coat, glow=glow), hinge=hinge))
        return self

    def save(self):
        whole = lambda p: np.min([part['shape'](p) for part in self.parts], 0)
        header, blobs, offset, total = [], [], 0, 0
        for part in self.parts:
            low, high = part['low'], part['high']
            step = (high - low).max() / part['detail']
            n = np.ceil((high - low) / step).astype(int) + 1
            axes = [low[i] + np.arange(n[i]) * step for i in range(3)]
            grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float32)
            field = np.stack([part['shape'](sheet) for sheet in grid])
            v, faces, _, _ = marching_cubes(field, 0, spacing=(step,) * 3)
            v = (v + low).astype(np.float32)
            a, b, c = (v[faces[:, i]] for i in range(3))
            keep = np.linalg.norm(np.cross(b - a, c - a), axis=1) > step * step * 1e-4
            faces = faces[keep]
            e = step * .6
            normal = np.stack([part['shape'](v + V(*(e * (i == j) for j in range(3)))) - part['shape'](v - V(*(e * (i == j) for j in range(3))))
                               for i in range(3)], -1)
            normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-9
            face = np.cross(v[faces[:, 1]] - v[faces[:, 0]], v[faces[:, 2]] - v[faces[:, 0]])
            if (face * normal[faces[:, 0]]).sum(1).mean() < 0:
                faces = faces[:, ::-1]
            # Oclusión: qué tan encerrado está cada punto por el resto del cuerpo.
            shadow = np.ones(len(v))
            for reach, weight in ((.09, .5), (.24, .32), (.5, .2)):
                shadow -= weight * np.clip(1 - whole(v + normal * reach) / reach, 0, 1)
            color = np.clip(part['paint'](v, normal), 0, 1) * (np.clip(shadow, .18, 1)[:, None] ** V(1, .94, .82))
            center, half = (v.max(0) + v.min(0)) / 2, float((v.max(0) - v.min(0)).max() / 2) + 1e-6
            data = [np.round((v - center) / half * 32767).astype('<i2'), np.round(normal * 127).astype(np.int8),
                    np.round(np.clip(color, 0, 1) * 65535).astype('<u2'), faces.astype('<u4' if len(v) > 65535 else '<u2')]
            entry = dict(name=part['name'], look=part['look'], center=center.tolist(), half=half, hinge=part['hinge'], wide=len(v) > 65535, at=[])
            for array in data:
                raw = array.tobytes(); raw += b'\0' * (-len(raw) % 4)
                entry['at'].append([offset, array.size]); blobs.append(raw); offset += len(raw)
            header.append(entry); total += len(faces)
        text = json.dumps(header, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / f'{self.name}.bin').write_bytes(struct.pack('<I', len(text)) + text + b''.join(blobs))
        print(f'{self.name}: {total} triángulos, {(offset + len(text)) / 1024:.0f} KB', flush=True)


def eyes(model, x, y, z, r, look=(-.35, 0, .55), white='#fffdf2', iris='#141a30', glow=0.0, both_sides=True):
    """Ojos de juguete: blanco, pupila y brillo."""
    side = mirror if both_sides else (lambda f: f)
    d = V(*look); d = d / np.linalg.norm(d)
    c = V(x, y, z)
    pupil = c + d * r * .5
    spark = c + d * r * .96 + V(-.02, .3, .1) * r
    reach = r * 1.25
    box = ((x - reach, y - reach, -(z + reach) if both_sides else z - reach), (x + reach, y + reach, z + reach))
    model.add('ojo', side(ball(c, r)), plain(white), *box, detail=72 if both_sides else 34, rough=.12, coat=1, glow=glow)
    model.add('pupila', side(ball(pupil, r * .64)), plain(iris), *box, detail=72 if both_sides else 34, rough=.08, coat=1)
    model.add('brillo', side(ball(spark, r * .17)), plain('#ffffff'), *box, detail=110 if both_sides else 60, rough=.3, glow=.9)


def puffer():
    m = Model('globo')
    body = ball((0, 0, 0), 1.3)
    n = 90
    i = np.arange(n) + .5
    phi, theta = np.arccos(1 - 2 * i / n), np.pi * (1 + 5 ** .5) * i
    spots = np.stack([np.cos(theta) * np.sin(phi), np.cos(phi), np.sin(theta) * np.sin(phi)], -1)
    spikes = [stick(s * 1.2, s * 1.72, .13, .015) for s in spots if not (s[0] < -.62 and abs(s[2]) < .8) and not (s[0] > .82)]

    def skin(p, n_):
        c = blend(tone('#fff3d0'), tone('#ffb728'), soft(-.45, .15, p[..., 1] + .12 * np.sin(p[..., 0] * 3)))
        spot = noise(p, 4, 2, 1.5) + p[..., 1] * .55
        c = blend(c, tone('#a85514'), soft(.95, 1.15, spot))
        return blend(c, tone('#fff0b8'), soft(1.42, 1.72, np.linalg.norm(p, axis=-1)) * .8)
    m.add('cuerpo', join(body, *spikes, k=.12), skin, (-1.85,) * 3, (1.85,) * 3, 104)
    m.add('cola', join(blade([(1.15, 0), (2.2, .75), (2.05, 0), (2.2, -.75)], .13), k=.1), shade('#ff7a1e', '#ffc04a', 1.2, 2.2, 0), (1, -1, -.4), (2.4, 1, .4), 50, hinge=[1.2, 0, 0])
    fin = place(blade([(0, .3), (.75, .5), (.85, 0), (.7, -.42), (0, -.25)], .09), (.35, -.1, 1.2), (0, -.75, 0))
    m.add('aletas', mirror(fin), shade('#ff7a1e', '#ffc04a', .3, 1.1, 0), (.2, -.8, -2), (1.4, .7, 2), 72)
    m.add('boca', join(ring((-1.32, -.22, 0), .15, .085, 0)), plain('#e8566a'), (-1.6, -.6, -.4), (-1.1, .2, .4), 34)
    eyes(m, -.82, .34, .78, .43, look=(-.62, .02, .75))
    return m


def shark():
    m = Model('tiburon')
    trunk = join(egg((-.2, 0, 0), (1.95, .82, .74)), stick((1.1, .05, 0), (2.35, .12, 0), .48, .13), egg((-1.55, .1, 0), (.85, .52, .52)), k=.32)
    mouth = place(egg((0, 0, 0), (.62, .3, .72)), (-1.62, -.42, 0), (0, 0, -.16))
    dorsal = blade([(-.4, .55), (.35, 1.75), (.62, 1.68), (.75, .5)], .13)
    tail = blade([(2.05, .1), (2.75, 1.25), (3.02, 1.2), (2.72, .2), (2.95, -.62), (2.75, -.68), (2.1, -.02)], .1)
    fin = place(blade([(-.35, 0), (.3, 0), (.85, -1.2), (.55, -1.25)], .1), (-.35, -.35, .55), (-.85, 0, 0))
    body = carve(join(trunk, dorsal, tail, mirror(fin), k=.16), mouth, .05)

    def skin(p, n):
        belly = soft(-.05, -.3, p[..., 1] + .05 * np.sin(p[..., 0] * 2.2) + .1 * n[..., 1])
        c = blend(tone('#5f86b4'), tone('#a8c6e4'), soft(.1, 1.1, p[..., 1] * .6 + n[..., 1] * .55))
        c = blend(c, tone('#fdf6e6'), belly * soft(2.2, 1.7, p[..., 0]))
        for k in range(3):
            line = np.abs(p[..., 0] + .5 - k * .17 - .12 * (p[..., 1] - .1) ** 2) + soft(.24, .34, np.abs(p[..., 1] - .08)) * .1
            c = blend(c, tone('#2a4468'), soft(.045, .02, line) * soft(.3, .5, np.abs(p[..., 2])))
        return blend(c, tone('#8c1f38'), soft(.05, -.02, mouth(p)))
    m.add('cuerpo', body, skin, (-2.6, -1.7, -1.7), (3.15, 1.9, 1.7), 120, hinge=[.4, 0, 0])
    teeth = []
    for z in np.linspace(-.5, .5, 8):
        x = -2.08 + z * z * 1.0
        teeth += [stick((x, -.2, z), (x - .03, -.42, z), .065, .008), stick((x + .1, -.64, z + .06), (x + .06, -.46, z + .06), .055, .008)]
    m.add('dientes', join(*teeth), plain('#ffffff'), (-2.4, -.8, -.75), (-1.5, -.05, .75), 80, rough=.2, coat=1)
    eyes(m, -1.42, .3, .42, .21, look=(-.45, 0, .85))
    m.add('ceño', mirror(stick((-1.68, .5, .5), (-1.22, .62, .5), .05, .07)), plain('#3a5a86'), (-1.9, .3, -.8), (-1, .8, .8), 64)
    return m


def turtle():
    m = Model('tortuga')
    dome = both(egg((.2, .05, 0), (1.42, .98, 1.18)), lambda p: -.12 - p[..., 1])
    centers = [(.2, 0)] + [(.2 + np.cos(a) * .92, np.sin(a) * .8) for a in np.arange(6) * TAU / 6 + .5] + [(.2 + np.cos(a) * 1.75, np.sin(a) * 1.55) for a in np.arange(12) * TAU / 12]
    centers = np.array(centers, np.float32)

    def seams(p):
        # Distancia al borde entre placas, vistas desde arriba.
        flat = np.stack([p[..., 0], p[..., 2]], -1)
        d = np.sort(np.linalg.norm(flat[..., None, :] - centers, axis=-1), -1)
        return (d[..., 1] - d[..., 0]) / 2
    plated = lambda p: dome(p) + .055 * soft(.09, .02, seams(p)) - .02

    def scute(p, n):
        c = blend(tone('#8a5a1c'), tone('#e8b440'), soft(.0, .34, seams(p)))
        return blend(blend(c, tone('#ffe28a'), soft(.45, 1.0, p[..., 1]) * .5), tone('#4a2c12'), soft(.07, .02, seams(p)))
    m.add('caparazón', plated, scute, (-1.4, -.3, -1.35), (1.8, 1.2, 1.35), 108, rough=.35, coat=.7)
    m.add('borde', both(egg((.2, -.1, 0), (1.52, .3, 1.28)), lambda p: p[..., 1] - .02), plain('#f2d79a'), (-1.5, -.5, -1.4), (1.9, .1, 1.4), 80)
    green = lambda p, n: blend(blend(tone('#1f8a4a'), tone('#8fd85a'), soft(-.5, .5, p[..., 1] + n[..., 1] * .4)), tone('#157040'), soft(.35, .5, noise(p, 9, 2, 3.2)))
    head = join(egg((-1.78, .3, 0), (.56, .48, .48)), stick((-1.5, .15, 0), (-.7, -.05, 0), .32, .4), k=.2)
    m.add('cabeza', head, green, (-2.5, -.6, -.7), (-.4, .95, .7), 72)
    front = place(blade([(-.1, .28), (.55, .2), (1.75, -.55), (1.62, -.85), (.3, -.35), (-.15, -.2)], .12, .07), (-.55, -.2, .75), (0, -1.15, -.12))
    rear = place(blade([(0, .2), (.75, .05), (.85, -.3), (0, -.25)], .1, .06), (1.15, -.22, .65), (0, -.65, -.1))
    m.add('aletas', mirror(join(front, k=0)), green, (-1.3, -1.5, -2.6), (1.0, .3, 2.6), 120, hinge=[-.4, -.2, 0])
    m.add('patas', mirror(rear), green, (.8, -.9, -1.8), (2.4, .2, 1.8), 84)
    m.add('sonrisa', tube([(-2.26, .12, .3), (-2.36, .1, 0), (-2.26, .12, -.3)], .035), plain('#0f4a2c'), (-2.5, -.05, -.5), (-2.1, .3, .5), 50)
    eyes(m, -1.98, .46, .3, .2, look=(-.6, .02, .7))
    return m


def angler():
    m = Model('farol')
    body = join(egg((.25, 0, 0), (1.45, 1.25, 1.12)), egg((-.75, .45, 0), (.95, .62, .85)), egg((-.8, -.82, 0), (1.15, .46, .95)), k=.35)
    mouth = join(egg((-1.25, -.18, 0), (1.25, .5, 1.05)), egg((-.6, -.2, 0), (.9, .42, .7)), k=.2)
    crest = join(*[stick((x, .95 + h * .2, 0), (x + .18, 1.25 + h, 0), .16, .03) for x, h in ((-.25, .22), (.1, .42), (.5, .32), (.85, .1))], k=.08)
    tail = blade([(1.5, 0), (2.5, .95), (2.35, .05), (2.55, -.85)], .13)
    fin = place(blade([(0, .3), (.8, .55), (.95, 0), (.7, -.5), (0, -.2)], .09), (.35, -.25, 1.0), (0, -.8, 0))
    hide = carve(join(body, crest, tail, mirror(fin), k=.14), mouth, .08)

    def skin(p, n):
        c = blend(tone('#4a1c3e'), tone('#a8486a'), soft(-.9, 1.1, p[..., 1] + n[..., 1] * .5))
        c = blend(c, tone('#e08a86'), soft(.62, .8, noise(p, 12, 2, 2.6)))
        return blend(c, tone('#1a0714'), soft(.08, -.04, mouth(p)))
    m.add('cuerpo', hide, skin, (-2.2, -1.55, -1.9), (2.75, 2.0, 1.9), 120, rough=.5, hinge=[.6, 0, 0])
    teeth = []
    for i, z in enumerate(np.linspace(-.78, .78, 9)):
        x = -1.52 + z * z * .85
        teeth.append(stick((x, .2, z * .95), (x - .06, -.28 - .12 * (i % 2), z * .95), .075, .008))
        teeth.append(stick((x - .16, -.62, z), (x - .2, -.12 + .1 * (i % 2), z), .075, .008))
    m.add('dientes', join(*teeth), plain('#eafff0'), (-2.1, -.85, -1), (-.6, .35, 1), 100, rough=.2, coat=1, glow=.12)
    m.add('caña', tube([(-.45, .95, 0), (-.6, 1.75, 0), (-1.35, 2.1, 0), (-1.95, 1.72, 0)], .085, .045), plain('#8a3a5a'), (-2.2, .7, -.3), (-.2, 2.3, .3), 80)
    m.add('luz', ball((-2.02, 1.55, 0), .24), plain('#7dffd8'), (-2.4, 1.2, -.4), (-1.7, 1.9, .4), 36, rough=.2, glow=5)
    eyes(m, -1.05, .72, .62, .27, look=(-.5, 0, .8), white='#8ff5dc', glow=.5)
    return m


def diver():
    """Buzo en picada. El casco va aparte para que la cara siempre mire a cámara."""
    m = Model('buzo')
    brass = lambda p, n: blend(tone('#a86418'), tone('#ffcf5a'), soft(-1.2, 1.1, p[..., 1] + n[..., 1] * .5))
    hole = lambda p: np.maximum(np.linalg.norm(p[..., :2] - V(0, -.02), axis=-1) - .92, -p[..., 2])
    shell = carve(carve(ball((0, 0, 0), 1.3), ball((0, 0, 0), 1.17)), hole, .03)
    bolts = [ball((np.cos(a) * 1.0, np.sin(a) * 1.0 - .02, .86), .085) for a in np.arange(8) * TAU / 8 + TAU / 16]
    valve = join(stick((0, 1.2, 0), (0, 1.48, 0), .24, .2), ball((0, 1.55, 0), .2), k=.05)
    ports = mirror_x(join(ring((1.24, 0, 0), .34, .1, 0), stick((1.1, 0, 0), (1.36, 0, 0), .32), k=.03))
    m.add('casco', join(shell, valve, ports, ring((0, -1.12, 0), .84, .15, 1), k=.04), brass, (-1.65, -1.45, -1.45), (1.65, 1.8, 1.45), 116, rough=.24, metal=.85, coat=.6)
    m.add('aro', join(ring((0, -.02, .87), .95, .13, 2), *bolts), lambda p, n: blend(tone('#ffc850'), tone('#fff0b0'), soft(.95, 1.02, p[..., 2])), (-1.2, -1.2, .6), (1.2, 1.2, 1.1), 96, rough=.2, metal=.8, coat=.6)
    head = join(egg((0, -.12, .1), (.74, .66, .62)), k=0)
    ears = mirror_x(stick((.42, .32, .15), (.56, .74, .2), .26, .05))
    fur = lambda p, n: blend(blend(tone('#f08a2c'), tone('#ffb75a'), soft(-.6, .5, p[..., 1] + n[..., 1] * .3)), tone('#a84e14'),
                             np.maximum(soft(.07, .03, np.abs(p[..., 0])), soft(.07, .03, np.abs(np.abs(p[..., 0]) - .2))) * soft(.28, .36, p[..., 1]) * soft(.0, .2, p[..., 2]))
    m.add('cara', join(head, ears, k=.1), fur, (-1, -.95, -.7), (1, .95, .85), 80, rough=.65, coat=.1)
    m.add('hocico', mirror_x(egg((.15, -.32, .66), (.21, .16, .14))), plain('#fff0d8'), (-.5, -.6, .4), (.5, -.1, .9), 56, rough=.7, coat=.1)
    m.add('nariz', egg((0, -.2, .8), (.09, .065, .06)), plain('#ff6f86'), (-.2, -.35, .6), (.2, -.05, .95), 34, rough=.3)
    m.add('ojos', mirror_x(egg((.3, -.03, .62), (.12, .17, .1))), plain('#1a1428'), (-.6, -.3, .4), (.6, .25, .85), 70, rough=.06, coat=1)
    m.add('chispa', mirror_x(ball((.265, .04, .72), .042)), plain('#ffffff'), (-.45, -.1, .6), (.45, .15, .85), 90, glow=.9)

    c = Model('cuerpo')
    suit = lambda p, n: blend(blend(tone('#b8283a'), tone('#ff6a4a'), soft(-.6, 1.4, p[..., 1] + n[..., 1] * .6)), tone('#ffd24a'),
                              soft(.06, .03, np.abs((p @ V(.72, .62, 0)) - 1.72)))
    axis = V(.76, .65, 0)
    torso = join(stick(axis * .85, axis * 2.35, .74, .62), ball(axis * .75, .7), k=.2)
    arm = tube([(.55, .1, .62), (.05, -.95, .85), (-.95, -1.55, .75)], .3, .24, k=.1)
    other = tube([(.65, .2, -.62), (.6, -.7, -1.0), (.1, -1.35, -.95)], .3, .22, k=.1)
    c.add('traje', join(torso, arm, other, k=.16), suit, (-1.4, -1.95, -1.4), (2.7, 2.5, 1.4), 116, rough=.55, coat=.25)
    c.add('guantes', join(ball((-1.08, -1.62, .75), .3), ball((.02, -1.48, -.94), .28), k=0), plain('#fff0d0'), (-1.5, -2, -1.4), (.5, -1.1, 1.2), 72, rough=.7)
    lamp = join(stick((-1.12, -1.7, .75), (-1.72, -2.12, .75), .16, .2), stick((-1.72, -2.12, .75), (-1.95, -2.28, .75), .24, .34), k=.05)
    c.add('linterna', lamp, brass, (-2.5, -2.8, .2), (-.8, -1.3, 1.3), 60, rough=.25, metal=.8)
    c.add('foco', ball((-1.98, -2.3, .75), .27), plain('#fff6d0'), (-2.4, -2.7, .3), (-1.6, -1.9, 1.2), 40, glow=6)
    belt = both(lambda p: np.abs((p @ axis) - 1.28) - .11, lambda p: torso(p) - .07)
    c.add('cinturón', join(belt, k=0), plain('#33263f'), (-.3, -.4, -1), (2.2, 2.1, 1), 84, rough=.4)
    tanks = mirror(stick(axis * .75 + V(-.42, .5, .36), axis * 2.2 + V(-.42, .5, .36), .36))
    c.add('tanques', tanks, lambda p, n: blend(tone('#1fa08c'), tone('#fff2c4'), soft(.09, .05, np.abs((p @ axis) - 1.15))), (-.5, .3, -.95), (1.9, 2.6, .95), 92, rough=.22, metal=.35, coat=.9)
    c.add('manguera', tube([(1.35, 2.0, .3), (.7, 2.35, .9), (-.15, 1.95, .85), (-.35, 1.35, .3)], .11, .1), plain('#39466e'), (-.7, 1.0, 0), (1.7, 2.7, 1.2), 72, rough=.5)
    for side, z in (('L', .36), ('R', -.36)):
        hip = axis * 2.2 + V(0, 0, z)
        leg = tube([hip, hip + V(.75, .72, 0), hip + V(1.35, 1.5, 0)], .36, .25, k=.1)
        c.add(f'pierna{side}', join(leg, ball(hip + V(.72, .7, 0), .34), k=.1), lambda p, n: blend(suit(p, n), tone('#28304e'), soft(.42, .36, np.linalg.norm(p - V(*(axis * 2.2 + V(.72, .7, 0))) , axis=-1)) * 0),
              hip - .6, hip + V(2.0, 2.2, .6), 60, rough=.55, hinge=hip.tolist())
        fin = place(blade([(-.2, 0), (-.36, 1.05), (-.3, 1.4), (.3, 1.4), (.36, 1.05), (.2, 0)], .09, .05), hip + V(1.42, 1.58, 0), (0, .5, -.72))
        ribs = [place(stick((x, .2, 0), (x * 1.25, 1.35, 0), .05), hip + V(1.42, 1.58, 0), (0, .5, -.72)) for x in (-.2, 0, .2)]
        c.add(f'aleta{side}', join(fin, *ribs, k=.05), shade('#f09a1e', '#ffe070', float(hip[1]) + 1.4, float(hip[1]) + 2.8), hip + V(.8, 1.0, -.7), hip + V(3.0, 3.1, .7), 64, rough=.35, hinge=hip.tolist())
    return [m, c]


def mirror_x(f):
    return lambda p: f(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))


def leviathan():
    hide = lambda p, n: blend(blend(tone('#170b30'), tone('#5b3a9c'), soft(-1.6, 3.4, p[..., 1] + n[..., 1] * 1.4 + noise(p, 3, 2, .8) * .5)), tone('#9a7ae0'), soft(.7, .86, noise(p, 21, 2, 1.5)) * .55)
    gum = lambda f, inner: lambda p, n: blend(f(p, n), tone('#a8285a'), soft(.12, -.02, inner(p)))
    up, low = Model('monstruo'), Model('mandibula')
    maw = join(egg((0, -.9, 1.2), (3.3, 2.0, 3.6)), k=0)
    skull = join(egg((0, 1.1, -.6), (4.0, 2.6, 3.6)), egg((0, .7, 1.6), (3.3, 1.6, 2.4)), mirror_x(egg((2.3, 1.9, 1.3), (1.35, 1.0, 1.2))), k=.8)
    top = lambda p: skull(p) + noise(p, 5, 3, 1.1) * .05
    crown = [stick((x, 3.2 - abs(x) * .32, z), (x * 1.18, 4.5 - abs(x) * .42, z - .9), .5, .04) for x, z in ((0, .2), (-1.25, 0), (1.25, 0), (-2.45, -.3), (2.45, -.3), (0, -1.6), (-1.6, -1.7), (1.6, -1.7))]
    brow = mirror_x(stick((.85, 2.05, 3.0), (3.0, 3.1, 1.9), .42, .62))
    nostril = mirror_x(egg((.55, 1.35, 3.95), (.2, .14, .4), .5))
    sockets = mirror_x(ball((2.0, 1.95, 2.45), .92))
    upper = both(carve(carve(carve(join(top, *crown, brow, k=.28), maw, .12), sockets, .15), nostril, .05), lambda p: -p[..., 1] - .15 + .28 * np.cos(p[..., 0] * .5))
    up.add('craneo', upper, gum(hide, lambda p: np.maximum(maw(p), p[..., 1] - 1.1)), (-4.6, -.9, -4.4), (4.6, 4.9, 4.5), 128, rough=.42, coat=.6)
    up.add('ojos', mirror_x(ball((1.95, 1.92, 2.3), .86)), lambda p, n: blend(tone('#ff5a1e'), tone('#ffe066'), soft(1.6, 2.5, p[..., 1])), (.8, .8, 1.2), (3.1, 3.1, 3.4), 44, rough=.1, coat=1, glow=1.7)
    up.parts[-1]['low'], up.parts[-1]['detail'] = V(-3.1, .8, 1.2), 90
    slit = mirror_x(egg((1.8, 1.9, 3.06), (.14, .62, .2)))
    up.add('pupilas', slit, plain('#12020c'), (-2.2, 1.1, 2.7), (2.2, 2.7, 3.4), 80, rough=.05, coat=1)

    def fangs(y, up_, seed):
        r = np.random.default_rng(seed); out = []
        for a in np.linspace(-1.32, 1.32, 13) + (.11 if up_ else 0):  # los de abajo encajan entre los de arriba
            reach = 2.85 if up_ else 3.08
            x, z = np.sin(a) * reach, np.cos(a) * reach + .75
            h = (1.15 + r.random() * .55) * (1.25 if abs(a) < .75 else .9)
            out.append(stick((x, y, z), (x * .97, y + (h if up_ else -h), z * 1.02), .31, .02))
        return join(*out)
    ivory = lambda y0, y1: shade('#fffbee', '#b89a86', y0, y1)
    up.add('colmillos', fangs(-.05, False, 5), ivory(-1.0, .1), (-3.5, -2.0, .2), (3.5, .35, 4.3), 128, rough=.18, coat=1)
    chin = join(egg((0, -1.4, -.2), (3.7, 1.5, 3.6)), egg((0, -1.25, 1.7), (3.2, 1.15, 2.3)), k=.6)
    lower = both(carve(lambda p: chin(p) + noise(p, 8, 3, 1.1) * .05, egg((0, -.1, 1.0), (2.75, 1.6, 3.1)), .1), lambda p: p[..., 1] + .75 - .25 * np.cos(p[..., 0] * .5))
    low.add('quijada', lower, gum(hide, egg((0, -.1, 1.0), (2.85, 1.7, 3.2))), (-4.1, -3.3, -4.1), (4.1, -.2, 4.4), 116, rough=.42, coat=.6)
    low.add('colmillos', fangs(-.75, True, 9), ivory(.2, -.8), (-3.5, -1.05, .2), (3.5, 1.35, 4.3), 128, rough=.18, coat=1)
    low.add('lengua', egg((0, -1.35, 1.5), (1.5, .4, 2.4)), plain('#c83a6a'), (-1.7, -1.9, -1), (1.7, -.8, 4.1), 50, rough=.25, coat=1)
    return [up, low]


def scenery():
    def rock(name, seed, a, b):
        m = Model(name)
        shape = join(egg((0, -1.2, 0), (3.4, 1.5, 1.9)), egg((-1.2, -2.2, -.2), (1.9, 1.7, 1.4)), egg((1.1, -.9, .2), (1.6, 1.0, 1.3)), k=.7)
        rough = lambda p: np.maximum(shape(p), p[..., 1] - .02 - .12 * np.sin(p[..., 0] * 1.7)) + noise(p, seed, 4, .9) * .22
        paint = lambda p, n: blend(blend(tone(a), tone(b), soft(-2.6, .4, p[..., 1] + noise(p, seed + 1, 3, 1.4) * .5)), tone('#8fd06a' if name == 'arrecife' else b), soft(.45, .85, n[..., 1]) * soft(-1.3, -.3, p[..., 1]))
        return m.add('roca', rough, paint, (-4, -4.2, -2.4), (4, .6, 2.4), 104, rough=.9, coat=0)
    out = [rock('arrecife', 31, '#1c4a5c', '#5aa894'), rock('repisa', 47, '#1a2450', '#5b78b8'), rock('abismo', 58, '#120a2c', '#4a2f86')]

    def branch(p0, ang, tilt, length, width, depth, r):
        if depth == 0:
            return []
        d = V(np.sin(ang) * np.cos(tilt), np.cos(ang), np.sin(tilt) * .7)
        p1 = p0 + d * length
        kids = [stick(p0, p1, width, width * .78)]
        for da in (-.55, .5):
            kids += branch(p1, ang + da + r.normal(0, .12), tilt + r.normal(0, .5), length * .74, width * .76, depth - 1, r)
        return kids
    coral = Model('coral')
    coral.add('ramas', join(*branch(V(0, 0, 0), 0, 0, .72, .17, 5, np.random.default_rng(3)), k=.05), lambda p, n: blend(tone('#8a8a8a'), tone('#ffffff'), soft(.2, 2.3, p[..., 1])), (-1.7, -.2, -1.1), (1.7, 2.8, 1.1), 104, rough=.6, coat=.2)
    sponge = Model('esponja')
    tubes = [carve(stick((x, 0, z), (x * 1.5, h, z), .26, .36), stick((x * 1.4, h * .8, z), (x * 1.6, h + .5, z), .2, .25), .04) for x, z, h in ((-.5, 0, 1.4), (.05, .15, 2.1), (.55, -.1, 1.15), (.15, -.5, 1.0))]
    sponge.add('tubos', join(*tubes, k=.06), lambda p, n: blend(tone('#6a6a6a'), tone('#ffffff'), soft(0, 1.8, p[..., 1])), (-1.3, -.4, -1), (1.4, 2.7, .8), 92, rough=.7, coat=.1)
    col = Model('columna')
    flute = lambda p: np.hypot(p[..., 0], p[..., 2]) - .5 + .045 * np.cos(np.arctan2(p[..., 2], p[..., 0]) * 12)
    shaft = both(lambda p: flute(p) * .8, lambda p: np.abs(p[..., 1] - 2.2) - 2.0)
    col.add('fuste', join(shaft, block((0, .12, 0), (.72, .14, .72)), block((0, 4.32, 0), (.72, .14, .72)), ring((0, 4.08, 0), .5, .12, 1), ring((0, .36, 0), .54, .11, 1), k=.03), shade('#4a4f98', '#aab0ea', 0, 4.4), (-.85, -.1, -.85), (.85, 4.55, .85), 120, rough=.8, coat=0)
    out += [coral, sponge, col]
    ship = Model('barco')
    hull = lambda p: (lambda t: np.hypot(np.maximum(np.abs(p[..., 2]) / (1.2 * np.clip(1 - np.abs(p[..., 0] / 3.75) ** 2.4, .03, 1)), 0), np.clip(-(p[..., 1]) / (1.65 - .07 * p[..., 0] ** 2), 0, None)) - 1)(0) * .55
    deck = both(hull, lambda p: p[..., 1] - .12 - .075 * p[..., 0] ** 2)
    deck = carve(both(deck, lambda p: np.abs(p[..., 0]) - 3.45), egg((0, .55, 0), (3.0, .75, .85)), .05)
    planks = lambda p: deck(p) + .035 * soft(.06, .01, np.abs((p[..., 1] * 3.2) % 1 - .5) / 3.2)
    ship.add('casco', planks, lambda p, n: blend(tone('#3a2838'), tone('#9a7078'), soft(-1.6, .6, p[..., 1] + noise(p, 6, 3, 1.3) * .4)), (-3.7, -1.8, -1.35), (3.7, 1.3, 1.35), 124, rough=.85, coat=0)
    ship.add('mastil', join(stick((.3, -.6, 0), (-.5, 3.6, 0), .13, .08), stick((-1.2, 2.3, 0), (.9, 2.75, 0), .07)), plain('#7a5560'), (-1.5, -.8, -.4), (1.2, 3.9, .4), 90, rough=.85, coat=0)
    ship.add('vela', lambda p: np.maximum(blade([(-.95, 2.3), (.55, 2.6), (.3, 1.0), (-.1, 1.35), (-.5, .75)], .03, .03)(p - np.stack([p[..., 0] * 0, p[..., 0] * 0, .25 * np.sin(p[..., 1] * 1.6)], -1)), -1), plain('#5a78b0'), (-1.3, .5, -.5), (.9, 2.9, .6), 72, rough=.9, coat=0)
    ship.add('ventanas', mirror(join(*[ball((x, -.55, 1.02 - x * x * .03), .15) for x in (-1.4, -.4, .6, 1.6)])), plain('#ffb84a'), (-1.7, -.8, -1.3), (1.9, -.3, 1.3), 110, glow=2.2)
    out.append(ship)
    return out


ALL = {'globo': puffer, 'tiburon': shark, 'tortuga': turtle, 'farol': angler, 'buzo': diver, 'monstruo': leviathan, 'escenario': scenery}

if __name__ == '__main__':
    for key in sys.argv[1:] or ALL:
        made = ALL[key]()
        for model in made if isinstance(made, list) else [made]:
            model.save()
