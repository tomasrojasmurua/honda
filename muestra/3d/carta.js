/** La carta 3D: marco de metal, escenario pintado y el animal asomándose afuera. */
import { sculpture } from './modelos.js';
import * as T from './vendor/three.min.js';

const W = 3.2, H = 4.4;
export const FACES = {
  5: { name: 'Tortuga', model: 'tortuga', size: 0.62, colors: ['#7fe8d0', '#1c7f9c', '#0b3a63'], at: [0.1, 0.05] },
  9: { name: 'Tiburón', model: 'tiburon', size: 0.54, colors: ['#9fd4ff', '#2f63b0', '#14235c'], at: [0, 0.1] },
  10: { name: 'Pez farol', model: 'farol', size: 0.56, colors: ['#7a4aa8', '#2c1a5e', '#0c0728'], at: [0.12, -0.08] },
  3: { name: 'Pez globo', model: 'globo', size: 0.68, colors: ['#ffd9a0', '#e2708a', '#6a2a6c'], at: [0.05, 0.05] },
};

function rounded(w, h, r, kind = T.Shape) {
  const s = new kind(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}
function canvas(w, h, paint) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function panel(texture, options) {
  const shape = new T.ShapeGeometry(rounded(W - 0.22, H - 0.22, 0.26), 10);
  const p = shape.attributes.position, uv = shape.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (W - 0.22) + 0.5, p.getY(i) / (H - 0.22) + 0.5);
  return new T.Mesh(shape, new T.MeshStandardMaterial({ map: texture, roughness: 0.55, fog: false, ...options }));
}

const FONT = "Fredoka, 'Trebuchet MS', sans-serif";
function paintFront({ name, colors }) {
  return canvas(512, 720, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    colors.forEach((color, i) => g.addColorStop(i / 2, color));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < 9; i++) { // rayos
      const x = 120 + i * 46, ray = c.createLinearGradient(0, 0, 0, h * 0.75);
      ray.addColorStop(0, `rgb(255 255 255 / ${0.1 + (i % 3) * 0.07})`); ray.addColorStop(1, 'rgb(255 255 255 / 0)');
      c.fillStyle = ray; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 18, 0); c.lineTo(x * 1.7 - 90, h * 0.75); c.lineTo(x * 1.7 - 170, h * 0.75); c.fill();
    }
    const halo = c.createRadialGradient(w / 2, h * 0.44, 10, w / 2, h * 0.44, 260);
    halo.addColorStop(0, 'rgb(255 255 255 / .28)'); halo.addColorStop(1, 'rgb(255 255 255 / 0)');
    c.fillStyle = halo; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    [[0.72, 0.5], [0.79, 0.8]].forEach(([y, a], i) => { // cerros
      c.fillStyle = colors[2]; c.globalAlpha = a; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, h * y - Math.sin(x / (52 + i * 21) + i * 2) * 26 - Math.sin(x / 23 + i) * 8);
      c.lineTo(w, h); c.fill();
    });
    c.globalAlpha = 1;
    const shade = c.createLinearGradient(0, h * 0.78, 0, h * 0.9);
    shade.addColorStop(0, 'rgb(10 8 40 / 0)'); shade.addColorStop(1, 'rgb(10 8 40 / .85)');
    c.fillStyle = shade; c.fillRect(0, h * 0.78, w, h * 0.22);
    c.font = `600 66px ${FONT}`; c.textAlign = 'center'; c.fillStyle = '#fff4d6'; c.fillText(name, w / 2, h - 44);
  });
}
const paintBack = () => canvas(512, 720, (c, w, h) => {
  const g = c.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 430);
  g.addColorStop(0, '#2f5fc4'); g.addColorStop(1, '#121a58');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgb(160 205 255 / .22)'; c.lineWidth = 5;
  for (let y = -20; y < h + 40; y += 44) for (let x = (y / 44 % 2) * 32 - 32; x < w + 40; x += 64) { c.beginPath(); c.arc(x, y, 32, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(x, y, 18, 0, Math.PI); c.stroke(); }
  c.strokeStyle = '#ffd268'; c.lineWidth = 6; c.beginPath(); c.roundRect(26, 26, w - 52, h - 52, 34); c.stroke();
});
const paintCoin = (number) => canvas(256, 256, (c) => {
  c.fillStyle = '#fff6dc'; c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#3a1444'; c.font = `600 ${number.length > 1 ? 150 : 180}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(number, 128, 138);
});

let shared;
/** `dress` viste al animal; `metal` es el entorno de reflejos. */
export async function makeCard(key, dress, metal) {
  if (!shared) {
    await document.fonts.load(`600 40px Fredoka`).catch(() => {});
    const ring = rounded(W, H, 0.36);
    ring.holes.push(rounded(W - 0.36, H - 0.36, 0.22));
    const frame = new T.ExtrudeGeometry(ring, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 4, curveSegments: 10 });
    frame.translate(0, 0, -0.08);
    shared = {
      frame, gold: new T.MeshPhysicalMaterial({ color: '#ffa62e', metalness: 0.9, roughness: 0.3, clearcoat: 0.4, envMap: metal, envMapIntensity: 0.85, fog: false }),
      back: paintBack(), coin: new T.CylinderGeometry(0.46, 0.46, 0.2, 40), helmet: await sculpture('buzo', dress), faces: {},
    };
    shared.coin.rotateX(Math.PI / 2);
    for (const part of ['cara', 'hocico', 'nariz', 'ojos', 'chispa']) shared.helmet.remove(shared.helmet.parts[part]);
  }
  const face = FACES[key], card = new T.Group();
  shared.faces[key] ??= { front: paintFront(face), coin: paintCoin(key) };
  const front = panel(shared.faces[key].front, { envMap: metal, envMapIntensity: 0.35 }), back = panel(shared.back, { envMap: metal, envMapIntensity: 0.5, roughness: 0.4 });
  front.position.z = 0.015; back.position.z = -0.015; back.rotation.y = Math.PI;
  const coin = new T.Mesh(shared.coin, shared.gold);
  coin.position.set(-W / 2 + 0.52, H / 2 - 0.52, 0.16);
  const disc = new T.Mesh(new T.PlaneGeometry(0.74, 0.74), new T.MeshStandardMaterial({ map: shared.faces[key].coin, roughness: 0.85, fog: false, envMap: metal, envMapIntensity: 0.15 }));
  disc.geometry = shared.disc ??= (() => { const g = new T.ShapeGeometry(rounded(0.74, 0.74, 0.37), 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 0.74 + 0.5, p.getY(i) / 0.74 + 0.5); return g; })();
  disc.position.copy(coin.position).setZ(0.265);
  const crest = shared.helmet.clone();
  crest.scale.set(0.62, 0.62, 0.22); crest.position.z = -0.1; crest.rotation.y = Math.PI;
  const animal = await sculpture(face.model, dress);
  animal.scale.setScalar(face.size); animal.position.set(...face.at, 0.75); animal.rotation.y = 0.5;
  card.add(new T.Mesh(shared.frame, shared.gold), front, back, coin, disc, crest, animal);
  card.traverse((o) => { o.castShadow = o.receiveShadow = false; });
  return Object.assign(card, { key, animal, crest, home: animal.scale.x });
}
