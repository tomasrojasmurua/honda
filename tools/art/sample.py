"""Arte de la muestra de estilos (muestra/): `hd` ilustrado y `px` pixel, ambos con mapa de normales."""
import pathlib
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import build
import creatures
import divers
import habitats
import scenery
from pixel import LIGHT, Art, ramp, rgb
from smooth import SmoothArt

OUT = pathlib.Path(__file__).resolve().parents[2] / 'muestra/assets'
CARDS = {'5': 'Tortuga', '9': 'Tiburón', '10': 'Pez farol', '3': 'Pez globo'}
FONT = sys.argv[1] if len(sys.argv) > 1 else 'DejaVuSans-Bold.ttf'


class LitArt(Art):
    """Pixel art que además recuerda hacia dónde mira cada punto."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.normal = np.zeros((self.h, self.w, 3))
        self.normal[..., 2] = 1

    def solid(self, d, colors, volume=8, *args, **kwargs):
        mask = super().solid(d, colors, volume, *args, **kwargs)
        gy, gx = np.gradient(d)
        length = np.hypot(gx, gy) + 1e-9
        edge = 1 - np.clip(-d / volume, 0, 1)
        nx, ny = gx / length * edge, gy / length * edge
        n = np.dstack([nx, ny, np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))])
        self.normal[mask] = n[mask]
        return mask

    normals = SmoothArt.normals


def save(art, style, name):
    folder = OUT / style
    folder.mkdir(parents=True, exist_ok=True)
    if style == 'px':
        art.image().save(folder / f'{name}.png'); art.normals().save(folder / f'{name}-n.png')
        return
    image, normal = art.image(), art.normals().convert('RGB')
    image.save(folder / f'{name}.webp', quality=90, method=6)
    normal.resize((image.width // 2, image.height // 2), Image.LANCZOS).save(folder / f'{name}-n.webp', quality=88, method=6)


def canvas(style, w, h, scale, origin=(0, 0)):
    return LitArt(w, h, 1, origin) if style == 'px' else SmoothArt(w, h, scale, origin)


# --- Versiones suaves de lo que en pixel art va tramado o escalonado ---
def soft_water(a, light, dark, steps=7):
    f = np.clip(a.Y / habitats.H, 0, 1)[..., None]
    f = f * f * (3 - 2 * f)
    a._paint((a.X > -9).astype(np.float32), np.array(rgb(light), np.float32) * (1 - f) + np.array(rgb(dark), np.float32) * f)


def soft_rays(a, strength, color='#ffffff', sources=((8, 7), (24, 4), (36, 9))):
    for x0, width in sources:
        across = np.abs(a.X - x0 - a.Y * 0.34) / (width / 2 + a.Y * 0.08)
        beam = np.clip(1 - across, 0, 1) ** 1.2 * np.clip(1 - a.Y / habitats.H, 0, 1)
        a._paint((beam * strength * 2.4).astype(np.float32), np.broadcast_to(np.array(rgb(color), np.float32), a.color.shape))


def local(function, bounds):
    """Dibuja un adorno en un lienzo chico y lo pega: en alta definición ahorra casi todo el trabajo."""
    def wrapped(a, x, y, *args):
        if not isinstance(a, SmoothArt):
            return function(a, x, y, *args)
        left, top, right, bottom = bounds(*args)
        s = a.scale
        i, j = int((x - left) * s), int((y - top) * s)
        part = SmoothArt(left + right, top + bottom, s, (-i / s, -j / s))
        function(part, x, y, *args)
        y0, y1, x0, x1 = max(0, j), min(a.h, j + part.h), max(0, i), min(a.w, i + part.w)
        if y1 <= y0 or x1 <= x0:
            return None
        big, small = np.s_[y0:y1, x0:x1], np.s_[y0 - j:y1 - j, x0 - i:x1 - i]
        m = part.alpha[small]
        total = m + a.alpha[big] * (1 - m)
        k = (m / np.maximum(total, 1e-4))[..., None]
        a.color[big] = part.color[small] * k + a.color[big] * (1 - k)
        a.normal[big] = part.normal[small] * m[..., None] + a.normal[big] * (1 - m[..., None])
        a.alpha[big] = total
        return None
    return wrapped


for module in (scenery, habitats):
    module.coral_fan = local(scenery.coral_fan, lambda size, *_: (size * 3.4, size * 4, size * 3.4, size * .6))
    module.kelp = local(scenery.kelp, lambda height, *_: (16, height + 8, 16, 4))
    module.tube_sponge = local(scenery.tube_sponge, lambda *_: (16, 34, 16, 6))


def card_hd(key, name):
    s = 8
    a = SmoothArt(64, 88, s)
    metal = build.metal(key)
    a.flat(a.box(0, 0, 64, 88, 6), '#140c2c')
    a.solid(a.box(.7, .7, 62.6, 86.6, 5.4), metal, 2.4)
    a.flat(a.box(3.7, 3.7, 56.6, 80.6, 3.6), '#140c2c')
    window = a.box(4.4, 4.4, 55.2, 79.2, 3)
    scene = SmoothArt(64, 88, s, (5, 5))
    scene.Y = scene.Y * (62 / 80)  # el paisaje ocupa toda la carta
    scene.X = scene.X
    water, rays = habitats.water, habitats.rays
    habitats.water, habitats.rays = soft_water, soft_rays
    habitats.ALL[key](scene)
    habitats.water, habitats.rays = water, rays
    vignette = np.clip(np.hypot((scene.X - 27) / 40, (scene.Y - 28) / 44) - .55, 0, 1)[..., None]
    scene.color = scene.color * (1 - vignette * .8) + np.array([12, 6, 40]) * vignette * .8
    a._paint(a.cover(window), scene.color)
    figure = SmoothArt(64, 88, s * 1.16, (32 / 1.16 - 24, 41 / 1.16 - 22))
    figure.w, figure.h = a.w, a.h
    figure = SmoothArt(64 / 1.16, 88 / 1.16, s * 1.16, (32 / 1.16 - 24, 41 / 1.16 - 22))
    creatures.ALL[key](figure, .12)
    figure.outline()
    if key == '10':
        figure.alpha, figure.color = figure.alpha[:, ::-1], figure.color[:, ::-1]
    fa = np.zeros_like(a.alpha); fc = np.zeros_like(a.color)
    h, w = min(a.h, figure.h), min(a.w, figure.w)
    fa[:h, :w] = figure.alpha[:h, :w]; fc[:h, :w] = figure.color[:h, :w]
    shadow = np.roll(np.roll(a.blur(fa, 1.5), int(3 * s), 0), int(1.2 * s), 1) * a.cover(window) * .5
    a._paint(shadow, np.broadcast_to(np.array([10, 4, 36], np.float32), a.color.shape))
    a._paint(fa, fc)
    band = np.clip((a.Y - 62) / 14, 0, 1) * a.cover(window) * .88
    a._paint(band.astype(np.float32), np.broadcast_to(np.array(rgb('#160e34'), np.float32), a.color.shape))
    a.solid(a.ellipse(12.4, 13, 9.6, 9.6), metal, 3)
    a.solid(a.ellipse(12.4, 13, 7.6, 7.6), ramp('#d8b070 #f4dcA0 #fff4d6 #ffffff'.replace('A', 'a')), 7)
    image = a.image()
    draw = ImageDraw.Draw(image)
    number = ImageFont.truetype(FONT, int((11.5 if len(key) == 1 else 9) * s))
    draw.text((12.4 * s, 13.1 * s), key, font=number, fill='#3a1444', anchor='mm')
    title = ImageFont.truetype(FONT, int(7 * s))
    draw.text((32 * s, 76.6 * s), name, font=title, fill='#140c2c', anchor='mm', stroke_width=5, stroke_fill='#140c2c')
    draw.text((32 * s, 76 * s), name, font=title, fill='#fff4d6', anchor='mm')
    return image


def back_hd():
    s = 8
    a = SmoothArt(64, 88, s)
    a.flat(a.box(0, 0, 64, 88, 6), '#140c2c')
    a.solid(a.box(.7, .7, 62.6, 86.6, 5.4), build.GOLDEN, 2.4)
    inner = a.box(4, 4, 56, 80, 3.4)
    a.solid(inner, ramp('#0e2c4e #15507c #1d749c'), 26)
    waves = np.abs(((a.Y + np.sin(a.X * .45) * 2.2) % 8) - 4) - .55
    a.flat(waves, '#2f9ab8', clip=inner, opacity=.5)
    a.solid(a.ellipse(32, 44, 20, 20), divers.BRASS, 5)
    a.solid(a.ellipse(32, 44, 15.4, 15.4), ramp('#0a1c3c #0f3a62 #1c6a90'), 13)
    o = SmoothArt(64 / .6, 88 / .6, s * .6, (32 / .6 - 24, 44 / .6 - 21))
    creatures.octopus(o, .1); o.outline()
    h, w = min(a.h, o.h), min(a.w, o.w)
    m = np.zeros_like(a.alpha); c = np.zeros_like(a.color)
    m[:h, :w] = o.alpha[:h, :w]; c[:h, :w] = o.color[:h, :w]
    a._paint(m * a.cover(a.ellipse(32, 44, 15, 15)), c)
    for q in range(8):
        a.solid(a.ellipse(32 + np.cos(q * np.pi / 4) * 17.7, 44 + np.sin(q * np.pi / 4) * 17.7, 1.2, 1.2), build.GOLDEN, 1.2)
    return a.image()


def main():
    for style in ('px', 'hd'):
        if style == 'px':  # cuadros de animación en una tira
            strip = LitArt(114 * 8, 114, 1)
            for f in range(8):
                a = LitArt(114, 114, 1.5, (38 - divers.CENTER[0], 38 - divers.CENTER[1])); divers.swimmer(a, 0, 'swim', f / 8); a.outline()
                at = np.s_[:, f * 114:f * 114 + 114]
                strip.color[at], strip.alpha[at], strip.normal[at] = a.color, a.alpha, a.normal
            save(strip, style, 'diver')
        else:
            a = SmoothArt(76, 76, 9, (38 - divers.CENTER[0], 38 - divers.CENTER[1])); divers.swimmer(a, 0, 'swim', .1); a.outline(); save(a, style, 'diver')
        for key in CARDS:
            a = LitArt(33, 31, .62, (2, 2)) if style == 'px' else SmoothArt(53, 50, 5, (2, 2))
            creatures.ALL[key](a, .12); a.outline(); save(a, style, f'loot-{key}')
        top = canvas(style, 240, 170, 4); scenery.leviathan_top(top); save(top, style, 'jaw-top')
        low = canvas(style, 240, 120, 4); scenery.leviathan_low(low); save(low, style, 'jaw-low')
        # El arrecife completo usa el tamaño del lienzo: se intercambia la clase.
        original = scenery.Art
        made = []
        def reef(w, h):
            made.append(canvas(style, w, h, 3)); return made[-1]
        scenery.Art = reef
        scenery.sea_front()
        scenery.Art = original
        save(made[0], style, 'reef')
        print(style, 'listo', flush=True)
    for key, name in CARDS.items():
        card_hd(key, name).save(OUT / 'hd' / f'card-{key}.webp', quality=92, method=6)
        build.card(key, name, 0).save(OUT / 'px' / f'card-{key}.png')
    back_hd().save(OUT / 'hd/back.webp', quality=92, method=6)
    build.back().save(OUT / 'px/back.png')
    Image.open(OUT.parents[1] / 'assets/sea-back.png').save(OUT / 'px/sea.png')


if __name__ == '__main__':
    main()
