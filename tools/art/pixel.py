"""Pincel de pixel art: formas matemáticas sombreadas con rampas de color y tramado.

Cada forma es un campo de distancia (negativo adentro). `Art.solid` le da volumen,
luz desde arriba a la izquierda y tramado de Bayer sobre una rampa corta de colores.
"""
import numpy as np
from PIL import Image

BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.47
LIGHT = np.array([-0.5, -0.72, 0.5]) / np.linalg.norm([-0.5, -0.72, 0.5])

BOUNCE = (120, 170, 235)


def rgb(color):
    return tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))


def ramp(text):
    """'#111111 #222222' de oscuro a claro."""
    return np.array([rgb(c) for c in text.split()], dtype=float)


class Art:
    """Lienzo de w×h píxeles. Las coordenadas se dan en unidades de diseño (`scale` px por unidad)."""

    def __init__(self, w, h, scale=1.0, origin=(0, 0)):
        self.w, self.h, self.scale = w, h, scale
        iy, ix = np.mgrid[0:h, 0:w]
        self.X = (ix + 0.5) / scale - origin[0]
        self.Y = (iy + 0.5) / scale - origin[1]
        self.color = np.zeros((h, w, 3))
        self.alpha = np.zeros((h, w))
        self.bayer = np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w]

    # --- formas ---
    def ellipse(self, cx, cy, rx, ry, rot=0):
        c, s = np.cos(rot), np.sin(rot)
        x, y = self.X - cx, self.Y - cy
        u, v = (x * c + y * s) / rx, (-x * s + y * c) / ry
        k0 = np.hypot(u, v)
        k1 = np.hypot(u / rx, v / ry) + 1e-9
        return np.where(k0 < 1e-6, -min(rx, ry), k0 * (k0 - 1) / k1)

    def capsule(self, ax, ay, bx, by, ra, rb=None):
        rb = ra if rb is None else rb
        dx, dy = bx - ax, by - ay
        t = np.clip(((self.X - ax) * dx + (self.Y - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        return np.hypot(self.X - ax - t * dx, self.Y - ay - t * dy) - (ra + (rb - ra) * t)

    def curve(self, points, ra, rb=None, steps=10):
        """Trazo suave (Catmull-Rom) por los puntos, con grosor de ra a rb."""
        rb = ra if rb is None else rb
        p = [np.array(q, float) for q in points]
        p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
        path = []
        for i in range(1, len(p) - 2):
            for k in range(steps):
                t = k / steps
                path.append(0.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t
                                   + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t ** 2
                                   + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
        path.append(p[-2])
        n = len(path) - 1
        d = np.full((self.h, self.w), 1e9)
        for i in range(n):
            d = np.minimum(d, self.capsule(*path[i], *path[i + 1],
                                           ra + (rb - ra) * i / n, ra + (rb - ra) * (i + 1) / n))
        return d

    def poly(self, points, rounding=0):
        pts = np.array(points, float)
        d = np.full((self.h, self.w), 1e9)
        inside = np.zeros((self.h, self.w), bool)
        for (ax, ay), (bx, by) in zip(pts, np.roll(pts, -1, 0)):
            ex, ey = bx - ax, by - ay
            wx, wy = self.X - ax, self.Y - ay
            t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-9), 0, 1)
            d = np.minimum(d, np.hypot(wx - ex * t, wy - ey * t))
            crosses = (ay > self.Y) != (by > self.Y)
            with np.errstate(divide='ignore', invalid='ignore'):
                inside ^= crosses & (self.X < (bx - ax) * (self.Y - ay) / (by - ay) + ax)
        return np.where(inside, -d, d) - rounding

    def box(self, x, y, w, h, r=0):
        qx = np.abs(self.X - x - w / 2) - w / 2 + r
        qy = np.abs(self.Y - y - h / 2) - h / 2 + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    # --- pintura ---
    def _paint(self, mask, color, opacity=1.0):
        a = mask * opacity
        out = a + self.alpha * (1 - a)
        safe = np.where(out > 0, out, 1)[..., None]
        self.color = (color * a[..., None] + self.color * (self.alpha * (1 - a))[..., None]) / safe
        self.alpha = out
        return mask

    def solid(self, d, colors, volume=8, dither=0.55, bias=0.0, clip=None, opacity=1.0, light=LIGHT):
        """Rellena con volumen. `volume`: radio del borde redondeado. `bias`: aclara u oscurece."""
        mask = d <= 0 if clip is None else (d <= 0) & (clip <= 0)
        gy, gx = np.gradient(d)
        norm = np.hypot(gx, gy) + 1e-9
        edge = 1 - np.clip(-d / volume, 0, 1)
        nx, ny = gx / norm * edge, gy / norm * edge
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
        lum = np.clip((nx * light[0] + ny * light[1] + nz * light[2]) * 0.62 + 0.36 + bias, 0, 0.999)
        n = len(colors)
        index = np.clip(np.floor(lum * n + self.bayer * dither), 0, n - 1).astype(int)
        paint = colors[index]
        if volume >= 2 and n > 3:
            # Luz de rebote: un filo frío en el borde opuesto al sol.
            bounce = (edge > 0.72) & (nx * 0.55 + ny * 0.83 > 0.5)
            paint = np.where(bounce[..., None], paint * 0.62 + np.array(BOUNCE) * 0.38, paint)
            self._contact(mask)
        return self._paint(mask, paint, opacity)

    def _contact(self, mask):
        """Sombra de contacto: la forma nueva oscurece lo que tapa, abajo a la derecha."""
        near = np.zeros_like(mask)
        near[1:, 1:] |= mask[:-1, :-1]
        near[1:, :] |= mask[:-1, :]
        near &= ~mask & (self.alpha > 0.5)
        self.color[near] = self.color[near] * 0.62 + np.array([14, 8, 40]) * 0.38

    def flat(self, d, color, clip=None, opacity=1.0):
        mask = d <= 0 if clip is None else (d <= 0) & (clip <= 0)
        return self._paint(mask, np.broadcast_to(np.array(rgb(color), float), self.color.shape), opacity)

    def glow(self, cx, cy, radius, color, strength=1.0):
        """Halo tramado: sin transparencias suaves, puro píxel."""
        f = 1 - np.hypot(self.X - cx, self.Y - cy) / radius
        for level, opacity in ((0.12, 0.22), (0.4, 0.3), (0.68, 0.4)):
            self._paint(f + self.bayer * 0.22 > level, np.broadcast_to(np.array(rgb(color), float), self.color.shape),
                        opacity * strength)

    def outline(self, color='#0b1026', tint=0.32):
        """Contorno de 1 px que toma parte del color vecino."""
        solid = self.alpha > 0.55
        near = np.zeros_like(self.color)
        hits = np.zeros((self.h, self.w))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            m = np.zeros_like(solid)
            c = np.zeros_like(self.color)
            ys, yd = (slice(max(0, -dy), self.h - max(0, dy)), slice(max(0, dy), self.h + min(0, dy)))
            xs, xd = (slice(max(0, -dx), self.w - max(0, dx)), slice(max(0, dx), self.w + min(0, dx)))
            m[yd, xd] = solid[ys, xs]
            c[yd, xd] = self.color[ys, xs]
            near += c * m[..., None]
            hits += m
        edge = (hits > 0) & ~solid
        mix = near / np.maximum(hits, 1)[..., None] * tint + np.array(rgb(color)) * (1 - tint)
        self.color[edge] = mix[edge]
        self.alpha[edge] = 1

    def eye(self, x, y, r=3.2, look=(0.6, 0), iris='#101428', white='#fdfbf0'):
        self.flat(self.ellipse(x, y, r + 0.7, r + 0.7), '#131a33')
        self.flat(self.ellipse(x, y, r, r), white)
        self.flat(self.ellipse(x + look[0], y + look[1], r * 0.68, r * 0.74), iris)
        self.flat(self.ellipse(x + look[0] - r * 0.28, y + look[1] - r * 0.34, max(0.55, r * 0.26), max(0.55, r * 0.26)), '#ffffff')

    def image(self):
        out = np.zeros((self.h, self.w, 4), np.uint8)
        out[..., :3] = np.clip(self.color + 0.5, 0, 255)
        out[..., 3] = np.clip(self.alpha * 255 + 0.5, 0, 255)
        return Image.fromarray(out, 'RGBA')
