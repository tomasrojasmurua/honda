"""El mismo pincel de `pixel.py`, sin píxeles: bordes suaves, sombreado continuo y mapa de normales."""
import cv2
import numpy as np
from PIL import Image

from pixel import BOUNCE, LIGHT, Art, rgb

smoothstep = lambda t: t * t * (3 - 2 * t)


class SmoothArt(Art):
    def __init__(self, w, h, scale=1.0, origin=(0, 0)):
        super().__init__(int(round(w * scale)), int(round(h * scale)), scale, origin)
        self.X, self.Y = self.X.astype(np.float32), self.Y.astype(np.float32)
        self.color = self.color.astype(np.float32)
        self.alpha = self.alpha.astype(np.float32)
        self.bayer = np.zeros_like(self.X)
        self.normal = np.zeros((self.h, self.w, 3), np.float32)
        self.normal[..., 2] = 1

    def blur(self, field, units):
        return cv2.GaussianBlur(field.astype(np.float32), (0, 0), max(0.3, units * self.scale))

    def cover(self, d, clip=None):
        mask = np.clip(0.5 - d * self.scale, 0, 1)
        if clip is not None:
            mask = mask * np.clip(0.5 - clip * self.scale, 0, 1)
        return mask.astype(np.float32)

    def solid(self, d, colors, volume=8, dither=0, bias=0.0, clip=None, opacity=1.0, light=LIGHT):
        mask = self.cover(d, clip)
        # Cúpula suave: la altura sube desde el borde y se redondea hacia el centro.
        t = np.clip(-d / (volume * 1.25), 0, 1)
        height = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1)) * volume
        height = self.blur(height, min(1.9, volume * 0.2))
        gy, gx = np.gradient(height * self.scale)
        nz = 1 / np.sqrt(gx * gx + gy * gy + 1)
        nx, ny = -gx * nz, -gy * nz
        lum = (nx * light[0] + ny * light[1] + nz * light[2]) * 0.62 + 0.36 + bias
        f = np.clip(lum, 0, 0.999) * (len(colors) - 1)
        i = np.floor(f).astype(int)
        w = smoothstep(f - i)[..., None]
        paint = colors[i] * (1 - w) + colors[np.minimum(i + 1, len(colors) - 1)] * w
        if volume >= 2:
            bounce = np.clip(nx * 0.55 + ny * 0.83 - 0.25, 0, 1)[..., None] * 0.6
            paint = paint * (1 - bounce) + np.array(BOUNCE) * bounce
            half = np.array([light[0], light[1], light[2] + 1]); half = half / np.linalg.norm(half)
            shine = np.clip(nx * half[0] + ny * half[1] + nz * half[2], 0, 1) ** 38
            paint = paint + (255 - paint) * (shine * 0.42)[..., None]
            self._occlude(mask, min(1.6, volume * 0.22))
        self.normal = self.normal * (1 - mask[..., None]) + np.dstack([nx, ny, nz]) * mask[..., None]
        return self._paint(mask, paint, opacity)

    def _occlude(self, mask, reach):
        """Sombra suave de cada forma sobre las que quedan debajo."""
        shift = np.float32([[1, 0, reach * 0.5 * self.scale], [0, 1, reach * 0.9 * self.scale]])
        shade = self.blur(cv2.warpAffine(mask, shift, (self.w, self.h)), reach * 0.6)
        k = (shade * (1 - mask) * 0.55)[..., None]
        self.color = self.color * (1 - k) + np.array([14, 8, 44]) * k

    def flat(self, d, color, clip=None, opacity=1.0):
        return self._paint(self.cover(np.asarray(d, np.float32), clip), np.broadcast_to(np.array(rgb(color), np.float32), self.color.shape), opacity)

    def glow(self, cx, cy, radius, color, strength=1.0):
        f = np.clip(1 - np.hypot(self.X - cx, self.Y - cy) / radius, 0, 1)
        self._paint((f ** 1.8).astype(np.float32), np.broadcast_to(np.array(rgb(color), np.float32), self.color.shape), 0.48 * strength)

    def outline(self, color='#0b1026', tint=0.4):
        """Contorno fino y oscuro, teñido por lo que rodea."""
        width = 0.75
        solid = (self.alpha > 0.5).astype(np.uint8)
        dist = cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5) / self.scale
        ring = np.clip((width - dist) * self.scale + 0.5, 0, 1).astype(np.float32)
        spread = self.blur(self.color * self.alpha[..., None], 1.2) / np.maximum(self.blur(self.alpha, 1.2), 1e-3)[..., None]
        ink = spread * tint * 0.6 + np.array(rgb(color)) * (1 - tint)
        a = self.alpha[..., None]
        self.color = self.color * a + ink * (1 - a)
        self.alpha = np.maximum(self.alpha, ring)

    def normals(self):
        out = np.zeros((self.h, self.w, 4), np.uint8)
        out[..., :3] = np.clip(self.normal * 127.5 + 127.5, 0, 255)
        out[..., 3] = 255
        return Image.fromarray(out, 'RGBA')
