"""Genera todo el arte en assets/: `npm run art` (requiere numpy, Pillow y fonttools)."""
import json
import pathlib
import sys

import numpy as np
from PIL import Image

import creatures
import divers
import font
import habitats
import scenery
import treasures
from pixel import Art, BAYER, ramp, rgb

OUT = pathlib.Path(__file__).resolve().parents[2] / 'assets'
FRAMES = 4
CARD_W, CARD_H = 64, 88
MINI_W, MINI_H = 28, 38
DIVER = 114
LOOT_W, LOOT_H = 33, 31
GLYPHS = font.glyphs()

# Ventana de cada carta: el agua se oscurece con el valor.
WATERS = {'0': '#9ad8c8 #2c7c8c', '1': '#7fe3c8 #2fa9a8', '2': '#8fe0d0 #2b9cab', '3': '#74d3d6 #238bb0', '4': '#68c2de #1f78ad',
          '5': '#5aaedc #1f66a4', '6': '#5a93d4 #2a4d98', '7': '#4f78c0 #26397f', '8': '#4a5cae #222a68',
          '9': '#40478f #1c1f54', '10': '#352a6c #0f0a2c',
          '11': '#5a3a90 #1a0c3a', '12': '#2a4a86 #0a1030', **dict.fromkeys(treasures.ALL, '#3c8c98 #1a2656'), 'B': '#c8fff0 #45bcd0',
          'K': '#9ac8ff #3050b8', 'O': '#ffd890 #d8703c'}
PLATE = ramp('#5a3a3a #a8744a #e2b36c #f8e2ae #fffaea')
# El marco mejora con el valor: bronce, plata y oro.
BRONZE = ramp('#4a2420 #84462c #b8703c #dc9c5c #f8cf98')
SILVER = ramp('#2c3654 #56668c #8a9cc0 #bccbe2 #f2f8ff')
GOLDEN = ramp('#6a3410 #b0701c #e6a92c #ffd95a #fff8c4')
FRAME = PLATE
ART = {**creatures.ALL, **treasures.ALL}
SPECIAL_FRAME = ramp('#3a1440 #7a2a6a #c04a86 #f58aa0 #ffd6c8')


def text(a, s, x, y, color, scale=1):
    for char in s:
        if char == ' ':
            x += 4 * scale
            continue
        rows, top = GLYPHS[char]
        for j, row in enumerate(rows):
            for i, cell in enumerate(row):
                if cell == '#':
                    a.flat(a.box(x + i * scale, y + (j - top) * scale, scale, scale), color)
        x += (len(rows[0]) + 1) * scale


def width(s, scale=1):
    return (sum(4 if c == ' ' else len(GLYPHS[c][0][0]) + 1 for c in s) - 1) * scale


def water(a, d, colors):
    light, dark = (np.array(rgb(c), float) for c in colors.split())
    ys = a.Y[d <= 0]
    f = np.clip((a.Y - ys.min()) / (ys.max() - ys.min()), 0, 1)
    f = np.clip(np.round(f * 6 + a.bayer) / 6, 0, 1)[..., None]
    a._paint(d <= 0, light * (1 - f) + dark * f)
    for x0, w in ((14, 5), (27, 9), (44, 5)):
        a.flat(np.abs(a.X * 1.0 - x0 * a.w / 64 + (a.Y - a.h) * 0.35 + 18 * a.w / 64) - w * a.w / 64 / 2, '#ffffff', clip=d, opacity=0.16)


def badge(key):
    """Lo que dice la placa: el número, los puntos de un tesoro o nada."""
    return key if key.isdigit() else f'+{key[1:]}' if key in treasures.ALL else ''


def metal(key):
    if key in treasures.ALL:
        return GOLDEN
    if not key.isdigit():
        return SPECIAL_FRAME
    return BRONZE if int(key) <= 4 else SILVER if int(key) <= 8 else GOLDEN


def frame(a, colors, r):
    a.flat(a.box(0, 0, a.w, a.h, r), '#1a1230')
    a.solid(a.box(1, 1, a.w - 2, a.h - 2, r - 1), colors, 2.2, 0.3, bias=0.08)


def corners(a, key, colors):
    """Cantoneras remachadas; las cartas altas llevan una gema."""
    gem = {**dict.fromkeys(treasures.ALL, '#cf87e8'), 'B': '#7be3c2', 'K': '#86c9f2', 'O': '#ffb27d'}.get(key) or (
        '#ff5a6a' if int(key) >= 9 else '#7be3c2' if int(key) >= 5 else '#ffd980')
    for x, y in ((60, 4), (60, 84), (4, 84)):
        a.solid(a.ellipse(x, y, 4.6, 4.6), colors, 3)
        a.flat(a.ellipse(x, y, 2.5, 2.5), '#1a1230')
        a.flat(a.ellipse(x, y, 1.9, 1.9), gem)
        a.flat(a.box(x - 1.5, y - 1.5, 1, 1), '#ffffff')


def figure(key, t):
    """La criatura o tesoro, en su lugar de la carta pero sin ella."""
    s = Art(CARD_W, CARD_H, 1.12, (32 / 1.12 - 24, ((44 if key in treasures.ALL else 39) + np.sin(t * 2 * np.pi) * 0.9) / 1.12 - 22))
    ART[key](s, t)
    s.outline()
    if key == '10':  # mira a la derecha para que el número no tape su farol
        s.alpha, s.color = s.alpha[:, ::-1], s.color[:, ::-1]
    return s


def card(key, name, t):
    special = not key.isdigit()
    colors = metal(key)
    a = Art(CARD_W, CARD_H)
    frame(a, colors, 5)
    a.flat(a.box(4, 4, 56, 80, 3), '#1a1230')
    window = a.box(5, 5, 54, 62, 2)
    habitats.paint(a, key, window)
    for i in range(6):
        by = (58 - (i * 17 + t * 14) % 50)
        a.flat(a.ellipse(9 + (i * 23) % 47, by + 6, 0.8 + i % 2 * 0.6, 0.8 + i % 2 * 0.6), '#e8ffff', clip=window, opacity=0.6)
    s = figure(key, t)
    # Sombra que despega a la criatura del fondo.
    shade = np.zeros_like(s.alpha)
    shade[3:, 2:] = s.alpha[:-3, :-2] > 0.5
    a._paint(shade * (window <= 0) * 0.34, np.broadcast_to(np.array([12.0, 6, 40]), a.color.shape))
    a._paint(s.alpha, s.color)
    a.solid(a.box(5, 68, 54, 15, 1), ramp('#5a3410 #7c4c14 #a06a1e') if key in treasures.ALL else ramp('#4a1440 #6a2460 #8a3476') if special else ramp('#1c1640 #2a2350 #3c3268'), 6, 0.3)
    a.flat(a.box(5, 67, 54, 1), '#%02x%02x%02x' % tuple(int(v) for v in colors[3]))
    text(a, name, 32 - width(name) // 2, 73, '#1a1230')
    text(a, name, 32 - width(name) // 2, 72, '#fff4d6')
    corners(a, key, colors)
    if badge(key):
        n = width(badge(key), 2)
        a.flat(a.box(3, 3, n + 9, 22, 4), '#1a1230')
        a.solid(a.box(3, 3, n + 8, 21, 4), colors, 3, 0.2)
        a.solid(a.box(5, 5, n + 4, 17, 2), PLATE[2:], 2, 0.2, bias=0.12)
        text(a, badge(key), 7, 7, '#3a1c38', 2)
    return a.image()


def mini(key):
    special = not badge(key)
    a = Art(MINI_W, MINI_H)
    frame(a, metal(key), 3)
    window = a.box(2, 2 if special else 12, 24, 34 if special else 24, 1)
    a.flat(window - 1, '#1a1230')
    water(a, window, WATERS[key])
    if not special:
        a.flat(a.box(2, 2, 24, 9), '#ffd95a' if key in treasures.ALL else '#fff0c8')
        text(a, badge(key), 3, 3, '#3a1c38')  # a la izquierda: se lee aunque la mano se solape
    s = Art(MINI_W, MINI_H, 0.5, (4, 14 if special else 25))
    ART[key](s, 0.12)
    s.outline()
    a._paint(s.alpha, s.color)
    return a.image()


def back():
    a = Art(CARD_W, CARD_H)
    frame(a, GOLDEN, 5)
    inner = a.box(4, 4, 56, 80, 3)
    a.flat(inner, '#1a1230')
    a.solid(a.box(5, 5, 54, 78, 2), ramp('#123a5c #17507a #1d6a94'), 14)
    waves = np.sin(a.X * 0.45) * 2.4 + a.Y
    a.flat(np.where((waves % 10) < 1.6, -1, 1), '#2f8fb0', clip=a.box(6, 6, 52, 76, 2))
    a.solid(a.ellipse(32, 44, 20, 20), divers.BRASS, 5)
    a.flat(a.ellipse(32, 44, 15, 15), '#0d2f52')
    s = Art(CARD_W, CARD_H, 0.56, (32 / 0.56 - 24, 44 / 0.56 - 21))
    creatures.octopus(s, 0.1)
    s.outline()
    a._paint(s.alpha * (a.ellipse(32, 44, 15, 15) <= 0), s.color)
    for q in range(8):
        ang = q * np.pi / 4
        a.flat(a.ellipse(32 + np.cos(ang) * 17.6, 44 + np.sin(ang) * 17.6, 1.1, 1.1), '#fff5cf')
    return a.image()


def deck(level):
    """Mazo visto en ángulo, de 0 (vacío) a 10 (completo)."""
    a = Art(36, 54)
    base = 14
    if level == 0:
        d = a.box(4, base, 28, 38, 3)
        a.flat(d, '#0b0618', opacity=0.5)
        a.flat(np.where((np.abs(d + .5) < .8) & ((a.X + a.Y) % 6 < 3), -1, 1), '#8a83b8')
        return a.image()
    a.flat(a.box(5, base + 2, 30, 38, 3), '#0b0618', opacity=0.45)
    for i in range(level):
        y = base - i * 1.3
        a.flat(a.box(3, y, 29, 39, 3), '#1a1230')
        a.flat(a.box(4, y + 1, 27, 37, 2), '#fff0c8' if i % 2 else '#c9a78c')
    y = base - (level - 1) * 1.3
    a.solid(a.box(4, y, 27, 37, 2), GOLDEN, 1.6, 0.3)
    a.solid(a.box(6, y + 2, 23, 33, 1), ramp('#123a5c #17507a #1d6a94 #2a86ac'), 8)
    a.solid(a.ellipse(17.5, y + 18.5, 8, 8), divers.BRASS, 3)
    a.flat(a.ellipse(17.5, y + 18.5, 5.6, 5.6), '#0d2f52')
    s = Art(36, 54, 0.22, (17.5 / 0.22 - 24, (y + 18.5) / 0.22 - 21))
    creatures.octopus(s, 0.1)
    a._paint((s.alpha > 0.5) * (a.ellipse(17.5, y + 18.5, 5.4, 5.4) <= 0), s.color)
    return a.image()


def sheet(images, columns):
    w, h = images[0].size
    out = Image.new('RGBA', (w * columns, h * -(-len(images) // columns)))
    for i, image in enumerate(images):
        out.paste(image, (i % columns * w, i // columns * h))
    return out


def save(image, name):
    """Guarda sin pérdida; con 256 colores o menos usa paleta, que pesa mucho menos."""
    solid = image.convert('RGBA')
    if len(solid.getcolors(1 << 24)) <= 256:
        image = solid.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
        if image.convert('RGBA').tobytes() != solid.tobytes():
            image = solid
    image.save(OUT / name, optimize=True)


def main():
    OUT.mkdir(exist_ok=True)
    icons = font.build(OUT / 'hondo.woff')
    names = {'0': 'Bota', '1': 'Estrella', '2': 'Cangrejo', '3': 'Pez globo', '4': 'Caballito', '5': 'Tortuga', '6': 'Medusa', '7': 'Manta',
             '8': 'Morena', '9': 'Tiburón', '10': 'Pez farol', '11': 'Calamar', '12': 'Cachalote', 'T2': 'Doblón', 'T4': 'Ánfora', 'T6': 'Brújula', 'T8': 'Máscara',
             'T10': 'Cofre', 'T20': 'Ídolo', 'B': 'Burbuja', 'K': 'Corriente', 'O': 'Pulpo'}
    save(sheet([card(k, n, f / FRAMES) for k, n in names.items() for f in range(FRAMES)], FRAMES), 'cards.png')
    save(sheet([figure(k, f / FRAMES).image() for k in names for f in range(FRAMES)], FRAMES), 'heroes.png')
    save(sheet([mini(k) for k in names], len(names)), 'minis.png')
    save(back(), 'back.png')
    save(sheet([deck(level) for level in range(11)], 11), 'deck.png')

    avatars, swimmers = [], []
    for i in range(len(divers.CREW)):
        a = Art(36, 36, 1, (2, 2)); divers.avatar(a, i); a.outline(); avatars.append(a.image())
        for pose, frames in divers.POSES:
            for f in range(frames):
                a = Art(DIVER, DIVER, 1.5, (DIVER / 3 - divers.CENTER[0], DIVER / 3 - divers.CENTER[1]))
                divers.swimmer(a, i, pose, f / frames); a.outline(); swimmers.append(a.image())
    save(sheet(avatars, len(avatars)), 'avatars.png')
    save(sheet(swimmers, sum(frames for _, frames in divers.POSES)), 'divers.png')

    # Criaturas sueltas: el botín que nada alrededor del buzo.
    loot = []
    for key in names:
        for f in range(FRAMES):
            a = Art(LOOT_W, LOOT_H, 0.62, (2, 2)); ART[key](a, f / FRAMES); a.outline(); loot.append(a.image())
    save(sheet(loot, FRAMES), 'loot.png')
    top, low = scenery.jaws()
    save(top, 'jaw-top.png'); save(low, 'jaw-low.png')
    for i, scale in enumerate((0.34, 0.56, 0.82)):
        save(scenery.lurker(scale), f'lurker-{i}.png')

    save(scenery.logo(), 'logo.png')
    prize = Art(52, 46, 1, (2, 2)); treasures.crown(prize, 0.25); prize.outline(); save(prize.image(), 'crown.png')
    save(scenery.boat(), 'boat.png')
    Image.fromarray(np.clip(scenery.sea_back(), 0, 255).astype(np.uint8)).save(OUT / 'sea-back.png')
    save(scenery.sea_front(), 'sea-front.png')

    for size in (192, 512):
        icon = Art(48, 48)
        water(icon, icon.box(0, 0, 48, 48), '#2fa9a8 #14305c')
        d = Art(48, 48, 1.16, (4.7, 5)); divers.avatar(d, 0); d.outline(); icon._paint(d.alpha, d.color)
        big = icon.image().resize((size // 48 * 48,) * 2, Image.NEAREST)
        canvas = Image.new('RGBA', (size, size), '#14305c')
        canvas.paste(big.resize((size, size), Image.NEAREST))
        canvas.convert('RGB').save(OUT / f'icon-{size}.png')

    js = ',\n'.join(f"  {k}: '\\u{v:04x}'" for k, v in icons.items())
    (OUT.parent / 'src/ui/icons.js').write_text(
        f'// Generado por tools/art/build.py: íconos de la fuente «Hondo».\nexport const ICONS = Object.freeze({{\n{js},\n}});\n')


if __name__ == '__main__':
    sys.exit(main())
