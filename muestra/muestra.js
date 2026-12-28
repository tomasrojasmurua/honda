/** Muestra de estilos de HONDO: la misma escena en pixel de hoy, pixel con luz e ilustración. */
import * as code from './shaders.js';

const WIDTH = 195;
const REEF = { w: 320, h: 1100 };
const START = 215;
const SEQUENCE = ['5', '9', '10', '3', '3'];
const STYLES = {
  hoy: { art: 'px', pixel: true, polish: 0 },
  pixel: { art: 'px', pixel: true, polish: 1 },
  ilustrado: { art: 'hd', pixel: false, polish: 1 },
};
const $ = (selector) => document.querySelector(selector);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const random = (a, b) => a + Math.random() * (b - a);

const canvas = $('canvas');
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
if (!gl) { $('#say').textContent = 'Este navegador no permite gráficos acelerados.'; throw new Error('sin webgl2'); }
const FLOAT = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');

// --- Utilidades de WebGL ---
function program(vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(p, i);
    at[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
  }
  return { p, at };
}
const programs = {
  sea: program(code.QUAD, code.SEA), sprite: program(code.QUAD, code.SPRITE), fill: program(code.QUAD, code.FILL),
  dots: program(code.DOTS, code.DOT), bright: program(code.SCREEN, code.BRIGHT), blur: program(code.SCREEN, code.BLUR),
  finish: program(code.SCREEN, code.FINISH),
};
const quad = gl.createVertexArray();
gl.bindVertexArray(quad);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const MAX_DOTS = 700;
const dotData = new Float32Array(MAX_DOTS * 8);
const dots = gl.createVertexArray();
const dotBuffer = gl.createBuffer();
gl.bindVertexArray(dots);
gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
gl.bufferData(gl.ARRAY_BUFFER, dotData.byteLength, gl.DYNAMIC_DRAW);
for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }

function texture(source, smooth) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  if (smooth) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  return t;
}
function target(w, h, smooth) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (FLOAT) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, smooth ? gl.LINEAR : gl.NEAREST);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, f, w, h };
}
const release = (list) => { for (const { t, f } of list) { gl.deleteTexture(t); gl.deleteFramebuffer(f); } };

// --- Arte ---
/** `cut`: imagen con transparencia, que WebGL necesita premultiplicada desde la carga. */
const picture = async (url, cut = false) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url);
  return createImageBitmap(await response.blob(), { premultiplyAlpha: cut ? 'premultiply' : 'none', colorSpaceConversion: 'none' });
};
const NAMES = ['diver', 'reef', 'jaw-top', 'jaw-low', 'loot-5', 'loot-9', 'loot-10', 'loot-3'];
async function loadArt(style) {
  const kind = style === 'hd' ? 'webp' : 'png', smooth = style === 'hd';
  const art = {};
  await Promise.all(NAMES.map(async (name) => {
    const [skin, relief] = await Promise.all(['', '-n'].map((end) => picture(`assets/${style}/${name}${end}.${kind}`, !end)));
    art[name] = { skin: texture(skin, smooth), relief: texture(relief, smooth) };
  }));
  if (style === 'px') art.sea = { skin: texture(await picture('assets/px/sea.png'), false) };
  for (const key of ['5', '9', '10', '3']) { new Image().src = `assets/${style}/card-${key}.${kind}`; }
  new Image().src = `assets/${style}/back.${kind}`;
  return art;
}

// --- Escena ---
const arts = {};
let styleName = 'ilustrado', style = STYLES.ilustrado;
/** Fracción de la resolución completa; baja sola si el teléfono no da abasto. */
let quality = 1;
let view = { w: WIDTH, h: 400 }, unit = 2, buffers = null;
let time = 0, last = 0;
const cam = { y: START, to: START, v: 0 };
const diver = { x: 105, y: 190, turn: 0, turnTo: 0, dash: 0, hurt: 0 };
let loot = [], bubbles = [], sparks = [], dives = 0, step = 0;
const dust = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: random(0.4, 1.3) }));
let bite = null, flash = 0, flashTint = [1, 0.9, 0.6], gray = 0, grayTo = 0, burstLight = 0, shake = 0;

function resize() {
  const box = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * ratio);
  canvas.height = Math.round(box.height * ratio);
  unit = canvas.width / WIDTH;
  view = { w: WIDTH, h: canvas.height / unit };
  if (buffers) release(Object.values(buffers));
  const [w, h] = style.pixel ? [WIDTH, Math.round(view.h)] : [Math.round(canvas.width * quality), Math.round(canvas.height * quality)];
  const bw = 200, bh = Math.round(200 * view.h / view.w);
  buffers = {
    scene: target(w, h, !style.pixel), a: target(bw, bh, true), a2: target(bw, bh, true),
    b: target(bw >> 2, bh >> 2, true), b2: target(bw >> 2, bh >> 2, true),
  };
}

function use(name) {
  gl.useProgram(programs[name].p);
  return programs[name].at;
}
const bind = (slot, t, at) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(at, slot); };

let lights;
function setLights() {
  const deep = clamp((cam.y - 260) / 560);
  const lit = style.polish;
  const lamp = { x: diver.x + Math.cos(diver.turn) * -28 - Math.sin(diver.turn) * 37, y: diver.y + Math.sin(diver.turn) * -28 + Math.cos(diver.turn) * 37 };
  const direction = Math.PI * 0.68 + diver.turn;
  const lure = loot.find((item) => item.key === '10' && !item.free);
  const list = [
    { x: diver.x - 6, y: diver.y - 8, z: 34, r: 105, c: [0.62, 0.66, 0.72].map((v) => v * (0.35 + deep)) },
    lure ? { x: lure.x - 11, y: lure.y - 10, z: 16, r: 74, c: [0.18, 0.95, 0.75].map((v) => v * (0.4 + deep)) } : null,
    burstLight > 0.01 ? { x: view.w / 2, y: view.h * 0.45, z: 60, r: 260, c: [2.1, 1.5, 0.7].map((v) => v * burstLight) } : null,
    bite ? { x: view.w / 2, y: bite.y - 40, z: 70, r: 210, c: [1.5, 0.55, 0.35] } : null,
  ].map((item) => item ?? { x: 0, y: 0, z: 1, r: 1, c: [0, 0, 0] });
  const dark = bite ? 0.62 : 1;
  lights = {
    ambient: [mix(1.02, 0.2, deep) * dark, mix(1.04, 0.24, deep) * dark, mix(1.06, 0.42, deep) * dark],
    lamps: list.flatMap(({ x, y, z, r }) => [x, y, z, r]), glow: list.flatMap(({ c }) => c),
    torch: [lamp.x, lamp.y, Math.cos(direction), Math.sin(direction)], power: diver.hurt || bite ? 0 : 0.35 + deep * 0.95, lit, deep,
  };
}
function sendLights(at) {
  gl.uniform3fv(at.ambient, lights.ambient);
  gl.uniform4fv(at.lamps, lights.lamps);
  gl.uniform3fv(at.glow, lights.glow);
  gl.uniform4fv(at.torch, lights.torch);
  gl.uniform1f(at.torchPower, lights.power);
  gl.uniform1f(at.relit, lights.lit);
}

/** Dibuja una pieza del arte, centrada en (x, y), en unidades. */
function sprite(name, x, y, w, h, { turn = 0, flip = 1, wobble = 0, opacity = 1, emission = 0.12, dim = 1, crop = [0, 0, 1, 1], mist = [0, 0, 0, 0], relit } = {}) {
  const at = use('sprite');
  const { skin, relief } = arts[style.art][name];
  if (style.pixel) { x = Math.round(x); y = Math.round(y); }
  bind(0, skin, at.skin); bind(1, relief, at.relief);
  gl.uniform4f(at.rect, x, y, w, h);
  gl.uniform2f(at.view, view.w, view.h);
  gl.uniform4fv(at.crop, crop);
  gl.uniform4fv(at.mist, mist);
  sendLights(at);
  if (relit !== undefined) gl.uniform1f(at.relit, relit);
  for (const [key, value] of Object.entries({ turn, flip, wobble: style.pixel ? 0 : wobble, time, opacity, emission: style.polish ? emission : 0, dim })) gl.uniform1f(at[key], value);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function fill(x, y, w, h, color, alpha) {
  const at = use('fill');
  gl.uniform4f(at.rect, x + w / 2, y + h / 2, w, h);
  gl.uniform2f(at.view, view.w, view.h);
  gl.uniform4f(at.crop, 0, 0, 1, 1); gl.uniform1f(at.turn, 0); gl.uniform1f(at.flip, 1);
  gl.uniform4f(at.paint, ...color, alpha);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

function drawScene() {
  const { scene } = buffers;
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f);
  gl.viewport(0, 0, scene.w, scene.h);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(quad);
  setLights();
  const jolt = shake > 0 ? Math.sin(time * 71) * shake * 5 : 0;

  const at = use('sea');
  gl.uniform4f(at.rect, view.w / 2, view.h / 2, view.w, view.h);
  gl.uniform2f(at.view, view.w, view.h);
  gl.uniform4f(at.crop, 0, 0, 1, 1); gl.uniform1f(at.turn, 0); gl.uniform1f(at.flip, 1);
  bind(0, arts.px?.sea?.skin ?? null, at.skin);
  gl.uniform1f(at.painted, style.pixel ? 1 : 0);
  gl.uniform1f(at.camera, style.pixel ? Math.round(cam.y) : cam.y);
  gl.uniform1f(at.time, time);
  sendLights(at);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (dives >= 2 && !bite) drawLurker();
  sprite('reef', view.w / 2 + jolt, REEF.h / 2 - cam.y, REEF.w, REEF.h, { emission: 0.35 });
  const ring = loot.map((item) => item);
  for (const item of ring) if (!item.front) drawLoot(item, jolt);
  drawDiver(jolt);
  for (const item of ring) if (item.front) drawLoot(item, jolt);
  drawDots();
  if (bite) drawBite();
}

function drawLurker() {
  const size = [0, 0, 0.5, 0.68, 0.86, 0.9][Math.min(dives, 5)];
  const x = view.w / 2 + Math.sin(time * 0.45) * 26, y = view.h * 0.42 + Math.sin(time * 0.7) * 8;
  const look = { relit: 0, dim: style.polish ? 0.3 : 0.5, emission: 2.4, opacity: 0.85, mist: [x, y + 22 * size, 122 * size, 122 * size] };
  gl.bindVertexArray(quad);
  sprite('jaw-low', x, y + 88 * size, 240 * size, 120 * size, look);
  sprite('jaw-top', x, y - 6 * size, 240 * size, 170 * size, look);
}

function drawLoot(item, jolt) {
  const beat = Math.sin(time * 5 + item.x) * 0.06;
  const [w, h] = style.pixel ? [33, 31] : [32.9, 31];
  sprite(`loot-${item.key}`, item.x + jolt, item.y, w * (1 - beat * 0.5), h * (1 + beat * 0.5), {
    flip: item.front ? -1 : 1, wobble: 0.035, turn: item.free ? time * 5 : Math.sin(time * 2 + item.y) * 0.08, emission: item.key === '10' ? 0.9 : 0.12,
  });
}

function drawDiver(jolt) {
  const y = diver.y + Math.sin(time * 1.8) * 4;
  if (style.pixel) {
    const frame = Math.floor(time * (diver.dash > 0.1 ? 16 : 9)) % 8;
    sprite('diver', diver.x + jolt, y, 114, 114, { turn: diver.turn, crop: [frame / 8, 0, 1 / 8, 1] });
  } else {
    sprite('diver', diver.x + jolt, y, 114, 114, { turn: diver.turn, wobble: 0.028 + diver.dash * 0.03, emission: 0.2 });
  }
}

let dotCount = 0;
function dot(x, y, size, kind, r, g, b, a) {
  if (dotCount >= MAX_DOTS) return;
  dotData.set([x, y, size, kind, r, g, b, a], dotCount++ * 8);
}
function drawDots() {
  dotCount = 0;
  const deep = clamp((cam.y - 260) / 560);
  for (const { x, y, z } of dust) {
    const px = (x * view.w + Math.sin(time * 0.5 + x * 40) * 5 + view.w) % view.w;
    const py = (((y * view.h - cam.y * z + time * 5 * z) % view.h) + view.h) % view.h;
    const alive = style.polish && deep > 0.45 && x > 0.55;
    if (alive) dot(px, py, style.pixel ? 2 : 7, 0, 0.5, 1.9, 1.6, (0.3 + 0.3 * Math.sin(time * 2 + y * 30)) * deep);
    else dot(px, py, style.pixel ? 1 : 2.2 * z, 0, 0.85, 1, 0.97, 0.32 * z);
  }
  for (const b of bubbles) dot(b.x + Math.sin(time * 4 + b.p) * 2, b.y, b.r * 2, b.r > 1.2 ? 1 : 0, 0.8, 1, 0.96, 0.85);
  for (const s of sparks) dot(s.x, s.y, s.size * (style.pixel ? 0.7 : 2.2), 0, ...s.tint, clamp(s.life * 3));
  const at = use('dots');
  gl.bindVertexArray(dots);
  gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, dotData, 0, dotCount * 8);
  gl.uniform2f(at.view, view.w, view.h);
  gl.uniform1f(at.unit, buffers.scene.w / view.w);
  gl.uniform1f(at.square, style.pixel ? 1 : 0);
  gl.drawArrays(gl.POINTS, 0, dotCount);
  gl.bindVertexArray(quad);
}

function drawBite() {
  const { y, shut } = bite;
  fill(0, 0, view.w, view.h, [0.012, 0.006, 0.04], bite.gloom);
  const tremble = shut > 0.98 ? random(-1.5, 1.5) : 0;
  const top = mix(-90, y - 12 - 132 + 85, shut) + tremble;
  const low = mix(view.h + 70, y + 12 - 60 + 60, shut) + tremble;
  const look = { emission: 0.55 };
  // La garganta continúa la última fila del dibujo.
  const rest = view.h - low - 58;
  if (rest > 0) sprite('jaw-low', view.w / 2, low + 58 + rest / 2, 240, rest + 2, { ...look, crop: [0, 0.975, 1, 0.01] });
  sprite('jaw-low', view.w / 2, low, 240, 120, look);
  sprite('jaw-top', view.w / 2, top, 240, 170, look);
}

function pass(name, to, source, extra) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null);
  gl.viewport(0, 0, to?.w ?? canvas.width, to?.h ?? canvas.height);
  const at = use(name);
  bind(0, source.t, at.scene);
  extra?.(at);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function finish() {
  gl.disable(gl.BLEND);
  gl.bindVertexArray(quad);
  const { scene, a, a2, b, b2 } = buffers;
  if (style.polish) {
    const blur = (to, from, x, y) => pass('blur', to, from, (at) => gl.uniform2f(at.step_, x / from.w, y / from.h));
    pass('bright', a, scene);
    blur(a2, a, 1, 0); blur(a, a2, 0, 1);
    blur(b, a, 1, 0); blur(b2, b, 0, 1); blur(b, b2, 1.6, 0); blur(b2, b, 0, 1.6);
  }
  pass('finish', null, scene, (at) => {
    bind(1, a.t, at.bloomA); bind(2, b2.t, at.bloomB);
    gl.uniform2f(at.view, view.w, view.h);
    gl.uniform3fv(at.flashTint, flashTint);
    const values = { time, camera: cam.y, polish: style.polish, flash, gray, sun: 0.55 * clamp(1 - (cam.y - 220) / 420) };
    for (const [key, value] of Object.entries(values)) if (at[key]) gl.uniform1f(at[key], value);
  });
}

// --- Movimiento ---
function update(dt) {
  const before = cam.y;
  cam.y += (Math.min(cam.to, REEF.h - view.h) - cam.y) * (1 - Math.exp(-dt * 2.4));
  cam.v = mix(cam.v, (cam.y - before) / dt, 0.3);
  diver.dash = Math.max(0, diver.dash - dt * 1.1);
  const homeY = view.h * 0.45 + (diver.dash > 0.3 ? 22 : 0);
  if (diver.hurt) { diver.turn += dt * 5.5; diver.y += 26 * dt; } else {
    diver.turnTo = -diver.dash * 0.45;
    diver.turn += (diver.turnTo - diver.turn) * (1 - Math.exp(-dt * 7));
    diver.y += (homeY - diver.y) * (1 - Math.exp(-dt * 4));
    diver.x += (view.w * 0.53 - diver.x) * (1 - Math.exp(-dt * 4));
  }
  const ring = loot.filter((item) => !item.free);
  ring.forEach((item, i) => {
    const angle = time * 0.75 + (i / ring.length) * Math.PI * 2;
    item.front = Math.sin(angle) > 0;
    const tx = diver.x + 2 + Math.cos(angle) * 66, ty = diver.y - 4 + Math.sin(angle) * 34 - clamp(cam.v * 0.09, -40, 40);
    const ease = 1 - Math.exp(-dt * 3.4);
    item.x += (tx - item.x) * ease; item.y += (ty - item.y) * ease;
  });
  for (const item of loot) if (item.free) { item.x += item.vx * dt; item.y += item.vy * dt; }
  loot = loot.filter((item) => !item.free || Math.hypot(item.x - 97, item.y - 200) < 420);

  if (Math.random() < dt * (diver.dash > 0.2 ? 60 : 2.4)) bubbles.push({ x: diver.x + random(-22, 26), y: diver.y + random(-24, 26), r: random(0.8, 3.6), v: random(26, 80), p: random(0, 6) });
  for (const b of bubbles) b.y -= b.v * dt + cam.v * dt * 0.8;
  bubbles = bubbles.filter((b) => b.y > -8 && b.y < view.h + 40);
  for (const s of sparks) { s.life -= dt; s.vx *= Math.exp(-dt * 2); s.vy = s.vy * Math.exp(-dt * 2) + 90 * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
  sparks = sparks.filter((s) => s.life > 0);

  flash = Math.max(0, flash - dt * 2.6);
  burstLight = Math.max(0, burstLight - dt * 0.9);
  shake = Math.max(0, shake - dt * 2.2);
  gray += (grayTo - gray) * (1 - Math.exp(-dt * 7));
  if (bite) {
    bite.age += dt;
    const { age } = bite;
    bite.shut = age < 0.3 ? (age / 0.3) ** 2.4 : 1 - clamp((age - 1.25) / 0.6) ** 2;
    bite.gloom = age < 0.3 ? 0.93 : bite.shut * 0.93;
    if (age > 1.85) bite = null;
  }
}

let frames = 0, counted = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = now - last;
  last = now;
  if (document.hidden || !arts[style.art]) return;
  const dt = clamp(real / 1000, 0.001, 0.05);
  time += dt;
  update(dt);
  drawScene();
  finish();
  frames += 1; counted += real;
  if (counted > 900) {
    const fps = Math.round(frames * 1000 / counted);
    frames = counted = 0;
    if (!style.pixel && fps < 48 && quality > 0.5) { quality -= 0.17; resize(); }
    $('#fps').textContent = `${fps} cuadros por segundo`;
  }
}

// --- La carta ---
const stage = $('.stage'), go = $('#go'), say = $('#say'), gain = $('#gain');
const file = (name) => `assets/${style.art}/${name}.${style.art === 'hd' ? 'webp' : 'png'}`;
const image = (name) => Object.assign(new Image(), { src: file(name), alt: '', draggable: false });
function makeCard(key) {
  const card = document.createElement('div'), back = document.createElement('div'), front = document.createElement('div');
  card.className = 'card'; front.className = 'front';
  back.append(image('back')); front.append(image(`card-${key}`));
  card.append(back, front);
  card.dataset.key = key;
  const fly = document.createElement('div');
  fly.className = 'fly';
  fly.append(card);
  return card;
}
const fade = (card, from, to, duration) => card.parentElement.animate([{ opacity: from }, { opacity: to }], { duration, fill: 'forwards' });
const move = (el, frames_, duration, easing = 'ease-out') => el.animate(frames_, { duration, easing, fill: 'forwards' }).finished;
const NAME = { 5: 'Tortuga', 9: 'Tiburón', 10: 'Pez farol', 3: 'Pez globo' };

function burst(count, colors, force) {
  for (let i = 0; i < count; i++) {
    const angle = random(0, Math.PI * 2), speed = random(force * 0.2, force);
    sparks.push({ x: view.w / 2, y: view.h * 0.45, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: random(0.5, 1.3), size: random(1.4, 3.4), tint: colors[i % colors.length] });
  }
}

async function dive() {
  go.disabled = true;
  const key = SEQUENCE[step++];
  const twin = loot.some((item) => item.key === key);
  say.textContent = '';
  dives += 1;
  cam.to = START + dives * 150;
  diver.dash = 1;
  await wait(260);
  const card = makeCard(key);
  stage.replaceChildren(card.parentElement);
  stage.hidden = false;
  fade(card, 0, 1, 260);
  await move(card, [
    { transform: 'translate3d(34%, 95%, -500px) rotateX(35deg) rotateZ(16deg) scale(.3)' },
    { transform: 'translate3d(0, -4%, 40px) rotateX(-8deg)', offset: 0.8 }, { transform: 'none' }], 620);
  const tremor = Array.from({ length: 14 }, (_, i) => ({ transform: `rotateZ(${(i % 2 ? 1 : -1) * i * 0.16 * dives}deg) rotateY(${(i % 2 ? 1 : -1) * i * 0.4}deg)` }));
  await move(card, [...tremor, { transform: 'none' }], 380 + dives * 130, 'linear');
  await move(card, [{ transform: 'none' }, { transform: 'rotateY(38deg)', offset: 0.45 }, { transform: 'rotateY(-6deg)' }], 420, 'ease-in-out');
  await move(card, [{ transform: 'rotateY(-6deg)' }, { transform: 'translateZ(140px) rotateY(100deg) rotateX(8deg)', offset: 0.5 }, { transform: 'rotateY(180deg)' }], 460, 'ease-in-out');
  if (twin) return lose(card, key);

  flashTint = [1, 0.92, 0.6]; flash = 0.5; burstLight = 1; shake = 0.6;
  burst(110, [[3, 2.2, 0.9], [2.6, 1.5, 0.4], [2.8, 2.8, 2.2]], 260);
  gain.textContent = `+${key}`;
  gain.hidden = false;
  gain.animate([{ transform: 'translateY(60px) scale(0)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'none' }], { duration: 340, easing: 'ease-out' });
  const front = card.querySelector('.front');
  front.animate([{ '--shine': '130%' }, { '--shine': '-60%' }], { duration: 900 });
  const start = performance.now();
  const shine = (now) => { const t = clamp((now - start) / 900); front.style.setProperty('--shine', `${mix(130, -40, t)}%`); if (t < 1) requestAnimationFrame(shine); };
  requestAnimationFrame(shine);
  await move(card, [{ transform: 'rotateY(180deg) scale(1.14)' }, { transform: 'rotateY(166deg) rotateX(7deg)', offset: 0.35 }, { transform: 'rotateY(193deg) rotateX(-6deg)', offset: 0.75 }, { transform: 'rotateY(180deg)' }], 1500, 'ease-in-out');
  loot.push({ key, x: diver.x, y: diver.y, front: true });
  gain.hidden = true;
  fade(card, 1, 0, 380);
  await move(card, [{ transform: 'rotateY(180deg)' }, { transform: 'translate3d(0, 10%, -900px) rotateY(320deg)' }], 380, 'ease-in');
  stage.hidden = true;
  say.textContent = step === SEQUENCE.length - 1 ? '¿Una más?' : `¡${NAME[key]}!`;
  go.disabled = false;
}

async function lose(card, key) {
  grayTo = 1;
  const other = makeCard(key);
  stage.prepend(other.parentElement);
  fade(other, 0, 1, 300);
  other.style.transform = 'rotateY(180deg)';
  move(card, [{ transform: 'rotateY(180deg)' }, { transform: 'translateX(38%) rotateY(180deg) rotateZ(-6deg) scale(.68)' }], 700, 'ease-in-out');
  await move(other, [{ transform: 'translate(-20%, 90%) rotateY(180deg) scale(.2)' }, { transform: 'translateX(-38%) rotateY(180deg) rotateZ(6deg) scale(.68)' }], 700, 'ease-in-out');
  say.textContent = `¿¡Un par de ${key}!?`;
  await wait(1500);
  say.textContent = '';
  for (const el of [card, other]) fade(el, 1, 0, 620);
  for (const [el, side] of [[card, 1], [other, -1]]) move(el, [{ transform: el === card ? 'translateX(38%) rotateY(180deg) rotateZ(-6deg) scale(.68)' : 'translateX(-38%) rotateY(180deg) rotateZ(6deg) scale(.68)' },
    { transform: `translate3d(${side * 130}%, 120%, 200px) rotateY(${180 + side * 200}deg) rotateZ(${side * 160}deg) scale(.5)` }], 650, 'ease-in');
  burst(120, [[2.6, 0.3, 0.3], [2.2, 0.9, 0.5]], 300);
  await wait(420);
  stage.hidden = true;
  bite = { age: 0, y: view.h * 0.47, shut: 0, gloom: 0 };
  await wait(290);
  shake = 1.6; grayTo = 0; flashTint = [0.9, 0.1, 0.12]; flash = 0.45;
  diver.hurt = 1;
  for (const item of loot) { const a = random(0, 6.3); Object.assign(item, { free: true, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170 }); }
  await wait(3000);
  Object.assign(diver, { hurt: 0, turn: 0, y: -60 });
  dives = step = 0; loot = [];
  cam.y = cam.to = START;
  say.textContent = 'Otra vez, en otro estilo';
  go.disabled = false;
}

// --- Estilos ---
async function choose(name) {
  styleName = name; style = STYLES[name];
  $('#app').className = name;
  for (const b of document.querySelectorAll('[data-style]')) b.setAttribute('aria-checked', b.dataset.style === name);
  arts[style.art] ??= await loadArt(style.art);
  if (styleName !== name) return;
  resize();
  for (const card of stage.querySelectorAll('.card')) { card.children[0].replaceChildren(image('back')); card.children[1].replaceChildren(image(`card-${card.dataset.key}`)); }
  try { history.replaceState(null, '', `#${name}`); } catch { /* vista incrustada */ }
}
for (const b of document.querySelectorAll('[data-style]')) b.onclick = () => choose(b.dataset.style);
go.onclick = () => dive().catch((error) => { console.error(error); go.disabled = false; });
addEventListener('resize', resize);
canvas.addEventListener('webglcontextlost', () => location.reload());

const first = location.hash.slice(1);
choose(STYLES[first] ? first : 'ilustrado').then(() => {
  say.textContent = 'Toca Bajar';
  go.disabled = false;
  requestAnimationFrame((now) => { last = now; frame(now); });
  loadArt('px').then((art) => { arts.px ??= art; });
}).catch((error) => { console.error(error); say.textContent = 'No se pudo cargar la muestra.'; });
