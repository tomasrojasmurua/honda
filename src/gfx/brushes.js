/**
 * Pinceles: luces y formas suaves dibujadas una sola vez en lienzos chicos.
 * En cada cuadro solo se copian, que es muchísimo más barato que rehacerlas fila por fila.
 */
function sketch(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'));
  return canvas;
}

function disc(ctx, cx, cy, radius, color) {
  ctx.fillStyle = color;
  for (let dy = -radius; dy <= radius; dy += 2) {
    const half = Math.round(Math.sqrt(radius * radius - dy * dy));
    ctx.fillRect(cx - half, cy + dy, half * 2, 2);
  }
}

const HALO = 88;
/** Claridad que rodea al buzo en lo oscuro. */
const halo = () => sketch(HALO * 2, HALO * 2, (ctx) => {
  for (const [radius, strength] of [[84, 0.28], [64, 0.36], [44, 0.5]]) disc(ctx, HALO, HALO, radius, `rgba(0, 0, 0, ${strength})`);
});

const CONE = { w: 240, h: 130, x: 158 };
/** Cono de linterna hacia abajo a la izquierda; la punta queda en (CONE.x, 0). */
const cone = (layers, color) => sketch(CONE.w, CONE.h, (ctx) => {
  for (const [spread, strength] of layers) {
    ctx.fillStyle = `rgba(${color}, ${strength})`;
    for (let i = 0; i < CONE.h; i += 2) {
      const half = 2 + i * spread;
      ctx.fillRect(Math.round(CONE.x - i * 0.62 - half), i, Math.round(half * 2), 2);
    }
  }
});

const RAY = { w: 260, h: 420 };
const ray = (width) => sketch(RAY.w, RAY.h, (ctx) => {
  for (let y = 0; y < RAY.h; y += 3) {
    ctx.fillStyle = `rgba(190, 255, 226, ${(1 - y / RAY.h).toFixed(3)})`;
    ctx.fillRect(Math.round(y * 0.34), y, width + Math.round(y * 0.07), 3);
  }
});

const ORB = 8;
const orb = (color) => sketch(ORB * 2, ORB * 2, (ctx) => {
  for (const [radius, alpha] of [[7, 0.1], [4, 0.2], [1, 0.9]]) {
    ctx.fillStyle = `rgba(${color}, ${alpha})`;
    ctx.fillRect(ORB - radius, ORB - Math.round(radius / 2), radius * 2, Math.max(1, radius));
    ctx.fillRect(ORB - Math.round(radius / 2), ORB - radius, Math.max(1, radius), radius * 2);
  }
});

export { CONE, HALO, ORB, disc };

export const makeBrushes = () => ({
  halo: halo(),
  shade: cone([[0.62, 0.35], [0.42, 0.5], [0.24, 0.6]], '0, 0, 0'),
  beam: cone([[0.5, 0.07], [0.26, 0.12]], '255, 226, 140'),
  rays: [0, 1, 2, 3].map((i) => ray(10 + i * 3)),
  orbs: ['125, 255, 216', '207, 135, 232', '134, 201, 242'].map(orb),
});
