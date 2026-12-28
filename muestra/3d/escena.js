/** Muestra 3D de HONDO: la inmersión, la carta y el monstruo. */
import { FACES, makeCard } from './carta.js';
import { FINISH, backdrop, beam, bubbleMaterial, dotMaterial, rays, sea, studio, wet } from './materiales.js';
import { sculpture } from './modelos.js';
import * as T from './vendor/three.min.js';

const SEQUENCE = ['5', '9', '10', '3', '3'];
const STEP = 6.4;
const TEST = location.hash === '#prueba';
const $ = (selector) => document.querySelector(selector);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const random = (a, b) => a + Math.random() * (b - a);
const follow = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-dt * rate));
const EASE = { out: (t) => 1 - (1 - t) ** 3, in: (t) => t ** 3, both: (t) => t * t * (3 - 2 * t), back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, line: (t) => t };

const canvas = $('canvas'), go = $('#go'), say = $('#say'), gain = $('#gain');
let renderer;
try { renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: TEST }); } catch { say.textContent = 'Este navegador no permite gráficos 3D.'; throw new Error('sin webgl'); }
renderer.toneMapping = T.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;

// --- Escena y cámara ---
const scene = new T.Scene(), world = new T.Group(), camera = new T.PerspectiveCamera(40, 0.5, 0.5, 90);
scene.add(world, camera);
const metal = studio(renderer);
scene.environment = metal;
scene.fog = new T.FogExp2('#155', 0.035);
const sky = backdrop(), shafts = rays();
for (const [mesh, order] of [[sky, -10], [shafts, 50]]) { mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh); }

const sun = new T.DirectionalLight('#eafff4', 3);
sun.position.set(-3, 11, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 1, far: 34 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
const fillLight = new T.HemisphereLight('#8fe0ff', '#1a1450', 0.8);
const torch = new T.SpotLight('#ffdf9c', 0, 30, 0.33, 0.7, 1.1);
const burstLight = new T.PointLight('#ffc25a', 0, 16, 1.2), dread = new T.PointLight('#ff4a2a', 0, 22, 1.2), cardLight = new T.PointLight('#fff2da', 0, 9.5, 0.8), lure = new T.PointLight('#5affd0', 0, 9, 1.4);
cardLight.position.set(-1.6, 3, 10.5); burstLight.position.set(0, 0.4, 3.4);
scene.add(sun, sun.target, fillLight, torch, torch.target, burstLight, dread, cardLight, lure);

/** Acabado de cada pieza según lo que es. */
const dressFor = ({ swim = null, caustic = 0.6, rim = 0.4, fog = true, shine = null, glow = 1, tint = null } = {}) => (material, look) => {
  if (tint) material.color = new T.Color(tint);
  if (shine !== null) { material.envMap = metal; material.envMapIntensity = shine; }
  if (look.glow) { material.emissive = new T.Color('#ffffff'); material.emissiveIntensity = 0; material.userData.glow = look.glow * glow; }
  material.fog = fog;
  wet(material, { swim, caustic, rim });
  if (look.glow) {
    // El brillo propio toma el color pintado de la pieza.
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => { before(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * ${(look.glow * glow).toFixed(2)};\n#include <opaque_fragment>`); };
    material.customProgramCacheKey = () => `agua${look.glow * glow}`;
    material.emissive.set('#000');
  }
};
const SWIM = { tortuga: [0.05, 0.42, 3.4], tiburon: [0.34, 0.03, 4.6], farol: [0.2, 0.1, 5], globo: [0.16, 0.22, 8] };

const dots = (() => {
  const max = 420, g = new T.BufferGeometry();
  const at = new Float32Array(max * 3), tint = new Float32Array(max * 4), size = new Float32Array(max);
  g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('tint', new T.BufferAttribute(tint, 4)); g.setAttribute('size', new T.BufferAttribute(size, 1));
  const points = new T.Points(g, dotMaterial());
  points.frustumCulled = false; points.renderOrder = 40; scene.add(points);
  const dust = Array.from({ length: 130 }, () => ({ x: random(-5, 5), y: random(0, 16), z: random(-9, 6), p: random(0, 6.3), live: Math.random() < 0.4 }));
  let sparks = [];
  return {
    points,
    burst(count, colors, force, z = 5) { for (let i = 0; i < count; i++) { const a = random(0, 6.283), v = random(0.15, 1) * force; sparks.push({ x: Math.cos(a) * 0.6, y: 0.4 + Math.sin(a) * 0.8, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: random(-2, 3), life: random(0.5, 1.4), size: random(0.05, 0.17), c: colors[i % colors.length] }); } },
    update(dt, deep) {
      let n = 0;
      const put = (x, y, z, s, r, gr, b, a) => { if (n < max) { at.set([x, y, z], n * 3); tint.set([r, gr, b, a], n * 4); size[n++] = s; } };
      for (const d of dust) {
        const y = ((d.y + sea.depth.value + time * 0.12) % 16 + 16) % 16 - 8, x = d.x + Math.sin(time * 0.4 + d.p) * 0.3;
        if (d.live && deep > 0.35) put(x, y, d.z, 0.13, 0.25, 1.5, 1.25, (0.45 + 0.4 * Math.sin(time * 2 + d.p)) * deep); else put(x, y, d.z, 0.045, 0.7, 0.95, 1, 0.4);
      }
      for (const s of sparks) { s.life -= dt; const k = Math.exp(-dt * 2.2); s.vx *= k; s.vy = s.vy * k - 1.6 * dt; s.vz *= k; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; put(s.x, s.y, s.z, s.size, ...s.c, clamp(s.life * 2.4)); }
      sparks = sparks.filter((s) => s.life > 0);
      g.setDrawRange(0, n);
      for (const name of ['position', 'tint', 'size']) g.attributes[name].needsUpdate = true;
    },
  };
})();

const bubbles = (() => {
  const max = 70, mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 3), bubbleMaterial(), max), m = new T.Matrix4();
  mesh.frustumCulled = false; mesh.renderOrder = 30; scene.add(mesh);
  let list = [];
  return {
    add(x, y, z, spread = 0.3) { if (list.length < max) list.push({ x: x + random(-spread, spread), y: y + random(-spread, spread), z: z + random(-spread, spread), r: random(0.03, 0.15) * random(0.6, 1.2), v: random(1.2, 3), p: random(0, 6) }); },
    update(dt, drift) {
      for (const b of list) { b.y += (b.v + drift) * dt; b.x += Math.sin(time * 5 + b.p) * dt * 0.35; }
      list = list.filter((b) => b.y < 8);
      list.forEach((b, i) => { const s = 1 + Math.sin(time * 9 + b.p) * 0.08; mesh.setMatrixAt(i, m.makeScale(b.r * s, b.r / s, b.r * s).setPosition(b.x, b.y, b.z)); });
      mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true;
    },
  };
})();

// --- Pase final ---
const composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }));
const bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), 0.34, 0.5, 1.15), setBloom = bloom.setSize.bind(bloom);
bloom.setSize = (w, h) => setBloom(w / 2, h / 2);
const finish = new T.ShaderPass(FINISH);
composer.addPass(new T.RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(finish);

/** Escalones de calidad; bajan solos si el teléfono no da abasto. */
const LEVELS = [{ ratio: 2, samples: 4, shadow: true }, { ratio: 1.6, samples: 4, shadow: true }, { ratio: 1.35, samples: 2, shadow: true }, { ratio: 1.1, samples: 2, shadow: false }, { ratio: 0.85, samples: 0, shadow: false }];
let level = 0;
function resize() {
  const { width, height } = canvas.getBoundingClientRect(), { ratio, samples, shadow } = LEVELS[level];
  camera.aspect = width / height;
  camera.position.set(0, 0, 15);
  camera.updateProjectionMatrix();
  for (const target of [composer.renderTarget1, composer.renderTarget2]) if (target.samples !== samples) { target.samples = samples; target.dispose(); }
  sun.castShadow = shadow;
  const dpr = Math.min(devicePixelRatio || 1, ratio);
  renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr);
  renderer.setSize(width, height, false); composer.setSize(width, height);
  dots.points.material.uniforms.uScale.value = height * dpr / (2 * Math.tan(Math.PI / 9));
  sky.material.uniforms.uAspect.value = shafts.material.uniforms.uAspect.value = camera.aspect;
  cardScale = Math.min(1, 2 * Math.tan(Math.PI / 9) * 9.4 * camera.aspect * 0.66 / 3.2);
}
let cardScale = 1;

// --- Tiempo propio: pausas y animaciones siguen el reloj de la escena ---
let time = 0, jobs = [];
const run = (ms, step, ease = EASE.both) => new Promise((done) => { jobs.push({ from: time, length: ms / 1000, step, ease, done }); });
const wait = (ms) => run(ms, () => {});

// --- Actores ---
const diver = new T.Group(), hero = new T.Group();
const state = { depth: 0, to: 0, speed: 0, dash: 0, hurt: 0, shake: 0, burst: 0, deep: 0, dives: 0, step: 0 };
let loot = [], head, body, cone, monster = null;

const TOP = [new T.Color('#2fb4c8'), new T.Color('#1a55a8'), new T.Color('#141a5c')], LOW = [new T.Color('#0d5a96'), new T.Color('#0f2470'), new T.Color('#05051e')];
const three = (list, t, out) => (t < 0.5 ? out.lerpColors(list[0], list[1], t * 2) : out.lerpColors(list[1], list[2], t * 2 - 1));

async function build() {
  const suit = dressFor({ caustic: 0.8, rim: 0.45, shine: 0.55 });
  [head, body] = await Promise.all([sculpture('buzo', suit), sculpture('cuerpo', suit)]);
  hero.add(head, body); hero.position.set(-0.75, -0.6, 0); diver.add(hero); diver.scale.setScalar(0.52);
  const lamp = new T.Vector3(-1.98, -2.3, 0.75);
  cone = beam();
  cone.position.copy(lamp); cone.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), new T.Vector3(-0.6, -0.76, -0.24).normalize());
  body.add(cone, torch, torch.target);
  torch.position.copy(lamp); torch.target.position.set(-7, -8.8, -1.2);
  scene.add(diver);

  const place = async (name, x, y, z, size, turn = 0, options = {}) => {
    const piece = await sculpture(name, dressFor({ caustic: 1.5, rim: 0.12, ...options }));
    piece.position.set(x, y, z); piece.scale.setScalar(size); piece.rotation.y = turn;
    piece.traverse((o) => { o.castShadow = false; });
    world.add(piece);
    return piece;
  };
  const pink = { tint: '#ff6f9a' }, violet = { tint: '#b06cff' }, sun_ = { tint: '#ffb347' }, teal = { tint: '#35d6b4' };
  await Promise.all([
    place('arrecife', -4.5, -3.4, -4, 1.05), place('coral', -3.1, -3.75, -2.7, 0.62, 0.4, pink), place('esponja', -4.2, -3.7, -2.6, 0.6, 0, sun_), place('coral', -2.2, -4.0, -3.3, 0.4, 1.5, teal),
    place('arrecife', 5.6, -0.6, -8, 1.35, 2.6), place('barco', 4.6, 1.3, -7.6, 0.92, -0.42), place('coral', 2.3, -0.9, -6.5, 0.6, 0.9, violet), place('esponja', 3.1, -1.0, -5.9, 0.55, 1, pink),
    place('repisa', 4.7, -9.4, -4.2, 1.1, 2.9), ...[2.5, 3.8, 5.1].map((x, i) => place('columna', x, -9.6, -4.6 - i * 0.5, 0.78, i, { caustic: 1 })), place('coral', 2.0, -9.7, -3.2, 0.42, 2, pink),
    place('repisa', -4.9, -14.6, -4.4, 1.1, 0.3), place('columna', -3.4, -14.9, -4.6, 0.7, 0), place('coral', -2.7, -15, -3.1, 0.62, 0.2, violet), place('esponja', -3.7, -15, -3, 0.55, 2, teal),
    ...[[4.7, -20.2], [-4.8, -25.4], [4.8, -30.6], [-4.7, -35.6]].flatMap(([x, y], i) => {
      const side = Math.sign(x);
      return [place('abismo', x, y, -4.2, 1.1, side > 0 ? 2.9 : 0.3), glowing('coral', x - side * 1.5, y - 0.35, -2.9, 0.6, i, ['#1fffc8', '#ff4fd0'][i % 2]), glowing('esponja', x - side * 0.6, y - 0.3, -2.8, 0.55, i * 2, ['#ff8a3c', '#4fb4ff'][i % 2])];
    }),
    ...[[-9, -6, 2.4], [9, -13, 2.6], [-9, -21, 2.6], [9, -28, 2.6]].map(([x, y, s]) => place('abismo', x, y, -15, s, x)),
  ]);
  async function glowing(name, x, y, z, size, turn, color) {
    const piece = await place(name, x, y, z, size, turn, { tint: color });
    piece.traverse((o) => { if (o.material) { o.material.emissive = new T.Color(color); o.material.emissiveIntensity = 0.75; } });
    return piece;
  }

  const hide = dressFor({ caustic: 0, rim: 1.1, shine: 0.55 });
  const [skull, jaw] = await Promise.all([sculpture('monstruo', hide), sculpture('mandibula', hide)]);
  const upper = new T.Group(), lower = new T.Group();
  skull.position.z = jaw.position.z = 2.6; upper.add(skull); lower.add(jaw);
  monster = Object.assign(new T.Group(), { upper, lower, bite: 0, near: 0, skull });
  monster.add(upper, lower); monster.visible = false;
  monster.traverse((o) => { o.castShadow = false; });
  scene.add(monster);
}

const swims = new Map();
const cardFor = (key) => {
  const swim = swims.get(key) ?? { value: new T.Vector3(...SWIM[FACES[key].model]) };
  swims.set(key, swim);
  return makeCard(key, dressFor({ swim, caustic: 0, rim: 0.3, fog: false, shine: 0.6 }), metal);
};

// --- Cuadro a cuadro ---
const holder = new T.Group(); // agita la cámara sin mover la escena
scene.add(holder);
const spare = new T.Vector3();
function update(dt) {
  time += dt; sea.time.value = time;
  const now = jobs; jobs = [];
  for (const job of now) { const t = clamp((time - job.from) / job.length); job.step(job.ease(t)); if (t < 1) jobs.push(job); else job.done(); }

  const before = state.depth;
  state.depth = follow(state.depth, state.to, 2.3, dt);
  state.speed = mix(state.speed, (state.depth - before) / dt, 0.25);
  sea.depth.value = world.position.y = state.depth;
  const deep = state.deep = clamp(state.depth / (STEP * 4.4)), light = 1 - deep;
  sea.sun.value = light ** 1.5;
  state.dash = Math.max(0, state.dash - dt * 0.95);
  state.burst = Math.max(0, state.burst - dt * 1.1);
  state.shake = Math.max(0, state.shake - dt * 2);

  three(TOP, deep, sky.material.uniforms.uTop.value); three(LOW, deep, sky.material.uniforms.uLow.value);
  scene.fog.color.lerpColors(sky.material.uniforms.uLow.value, sky.material.uniforms.uTop.value, 0.42);
  scene.fog.density = mix(0.028, 0.046, deep);
  const gloom = monster.bite > 0 ? 0.55 : 1;
  sun.intensity = mix(2.7, 0.7, deep) * gloom; fillLight.intensity = mix(0.75, 0.45, deep) * gloom; scene.environmentIntensity = mix(0.75, 0.3, deep) * gloom;
  sun.color.set('#eafff4').lerp(spare2.set('#7f9cff'), deep);
  torch.intensity = state.hurt ? 0 : mix(4, 95, deep); cone.material.uniforms.uPower.value = state.hurt ? 0 : mix(0.12, 1.5, deep);
  burstLight.intensity = state.burst * 9;

  // Buzo: aletea, se inclina al bajar y rueda si lo muerden.
  const kick = time * (5 + state.dash * 11), reach = 0.2 + state.dash * 0.2;
  for (const [side, phase] of [['L', 0], ['R', Math.PI]]) {
    const swing = Math.sin(kick + phase) * reach;
    body.parts[`pierna${side}`].rotation.set(0, 0, swing); body.parts[`aleta${side}`].rotation.set(0, 0, swing);
  }
  body.rotation.z = Math.sin(time * 1.3) * 0.05;
  head.rotation.set(0.05 + Math.sin(time * 1.1) * 0.06, -0.16 + Math.sin(time * 0.7) * 0.12, Math.sin(time * 1.7) * 0.05);
  const blink = Math.sin(time * 1.9) > 0.995 || state.hurt ? 0.12 : 1;
  head.parts.ojos.scale.y = follow(head.parts.ojos.scale.y, blink, 30, dt);
  if (state.hurt) { diver.rotation.z += dt * 4.4; diver.rotation.y += dt * 1.6; } else {
    diver.rotation.z = follow(diver.rotation.z, state.dash * 0.42, 6, dt);
    diver.rotation.y = follow(diver.rotation.y, 0.1 + Math.sin(time * 0.6) * 0.12, 5, dt);
    diver.position.y = follow(diver.position.y, 0.15 + Math.sin(time * 1.4) * 0.14 - (state.dash > 0.35 ? 0.9 : 0), 3.4, dt);
    diver.position.x = follow(diver.position.x, -0.1, 3, dt);
    diver.position.z = follow(diver.position.z, 0, 3, dt);
  }
  if (Math.random() < dt * (state.dash > 0.2 ? 34 : 3)) bubbles.add(diver.position.x + 0.1, diver.position.y + 0.5, 0.4, 0.5);

  // Animales: giran alrededor del buzo.
  let lit = false;
  const ring = loot.filter((item) => !item.free);
  ring.forEach((item, i) => {
    const angle = time * 0.62 + (i / ring.length) * Math.PI * 2, { node } = item;
    spare.set(diver.position.x + Math.cos(angle) * 1.95, diver.position.y + 0.15 + Math.sin(angle * 2) * 0.35 - clamp(state.speed * 0.08, -1, 1), Math.sin(angle) * 1.9);
    node.position.lerp(spare, 1 - Math.exp(-dt * 3));
    // De perfil, hacia donde nadan.
    node.rotation.y = follow(node.rotation.y, Math.sin(angle) > 0 ? 0.5 : Math.PI - 0.5, 5, dt); node.rotation.z = Math.sin(time * 2 + i) * 0.08;
    node.scale.setScalar(follow(node.scale.x, item.size, 4, dt));
  });
  for (const item of loot) {
    if (item.free) { item.node.position.addScaledVector(item.v, dt); item.node.rotation.z += dt * item.spin; }
    if (item.key === '10') { lit = true; lure.position.copy(item.node.localToWorld(spare.set(-2.1, 1.4, 0.3))); }
  }
  lure.intensity = lit ? mix(3, 11, deep) : 0;

  // Monstruo: acecha a lo lejos y aparece del todo solo para morder.
  if (monster.bite === 0) {
    const want = [0, 0, 0.35, 0.65, 0.9, 1][Math.min(5, state.dives)];
    monster.near = follow(monster.near, want, 1.2, dt);
    monster.visible = monster.near > 0.05;
    monster.position.set(Math.sin(time * 0.45) * 1.1, 1.6 + Math.sin(time * 0.6) * 0.35, mix(-34, -17, monster.near));
    monster.scale.setScalar(0.95); monster.rotation.set(0.08, Math.sin(time * 0.3) * 0.18, 0);
    monster.upper.rotation.x = -0.12 - Math.sin(time * 0.8) * 0.05; monster.lower.rotation.x = 0.16 + Math.sin(time * 0.8) * 0.07;
  }

  bubbles.update(dt, state.speed); dots.update(dt, deep);
  const jolt = state.shake * 0.09;
  camera.position.set(Math.sin(time * 0.37) * 0.25 + Math.sin(time * 67) * jolt, Math.sin(time * 0.5) * 0.12 + Math.sin(time * 83) * jolt, 15 - state.dash * 0.7);
  camera.lookAt(0, 0, 0);
}
const spare2 = new T.Color();

let last = 0, frames = 0, counted = 0, slow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = now - last; last = now;
  if (document.hidden) return;
  update(clamp(real / 1000, 0.001, 0.05));
  composer.render();
  if (real > 500) return;
  frames += 1; counted += real;
  if (counted > 1000) {
    const fps = Math.round(frames * 1000 / counted);
    frames = counted = 0;
    slow = fps < 45 ? slow + 1 : 0;
    if (slow >= 2 && level < LEVELS.length - 1) { level += 1; slow = 0; resize(); }
    $('#fps').textContent = `${fps} cuadros por segundo · calidad ${LEVELS.length - level} de ${LEVELS.length}`;
  }
}

// --- La jugada ---
const show = (text) => { gain.textContent = text; gain.hidden = false; gain.animate([{ transform: 'translateY(60px) scale(0)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); };
const settle = (card) => { const facing = Math.cos(card.rotation.y) * Math.cos(card.rotation.x) > 0; card.animal.visible = facing; card.crest.visible = !facing; };
const Z = 5.6;

async function dive() {
  go.disabled = true;
  const key = SEQUENCE[state.step++], twin = loot.some((item) => item.key === key);
  say.textContent = '';
  state.dives += 1; state.to = state.dives * STEP; state.dash = 1;
  const card = await cardFor(key);
  card.animal.scale.setScalar(0.001);
  await wait(240);
  scene.add(card);
  const back = Math.PI;
  await run(680, (t) => {
    card.position.set(mix(1.6, 0, t), mix(-6.5, 0.35, t), mix(-3, Z, t)); card.scale.setScalar(cardScale * mix(0.35, 1, t));
    card.rotation.set(mix(-0.9, 0, t), back + mix(1.6, 0, t), mix(-0.5, 0, t)); cardLight.intensity = t * 3.2; settle(card);
  }, EASE.out);
  const nerve = state.dives;
  await run(380 + nerve * 150, (t) => { card.rotation.z = Math.sin(t * 60) * 0.012 * nerve * t; card.rotation.y = back + Math.sin(t * 43) * 0.02 * nerve * t; card.position.z = Z + t * 0.35; }, EASE.line);
  await run(400, (t) => { card.rotation.y = back - Math.sin(t * Math.PI) * 0.6; card.rotation.z = 0; });
  await run(480, (t) => { card.rotation.y = back + t * Math.PI; card.rotation.x = Math.sin(t * Math.PI) * 0.22; card.position.z = Z + 0.35 + Math.sin(t * Math.PI) * 1.0; settle(card); });
  card.rotation.y = 0;
  if (twin) return lose(card, key);

  state.burst = 1; state.shake = 0.7; finish.uniforms.uTint.value.set('#ffe9a8');
  run(520, (t) => { finish.uniforms.uFlash.value = 0.3 * (1 - t) ** 2; }, EASE.line);
  dots.burst(120, [[2.6, 1.8, 0.5], [2.4, 1.1, 0.3], [2.2, 2.2, 1.6]], 9);
  show(`+${key}`);
  const { animal } = card, home = card.home, base = animal.position.clone();
  // El animal salta fuera del marco.
  run(620, (t) => { animal.scale.setScalar(Math.max(0.001, home * t)); animal.position.z = base.z * t; }, EASE.back);
  await run(1900, (t) => { card.rotation.y = Math.sin(t * Math.PI * 2) * 0.42; card.rotation.x = Math.sin(t * Math.PI * 3) * 0.13; card.position.z = Z + 0.35 * (1 - t); animal.rotation.y = 0.5 + Math.sin(t * 7) * 0.12; }, EASE.line);
  gain.hidden = true;
  const node = new T.Group();
  scene.attach(animal);
  node.position.copy(animal.position); node.quaternion.copy(animal.quaternion); node.scale.copy(animal.scale); node.rotation.order = 'YXZ';
  scene.remove(animal); animal.position.set(0, 0, 0); animal.rotation.set(0, 0, 0); animal.scale.setScalar(1); node.add(animal); scene.add(node);
  animal.traverse((o) => { o.castShadow = true; });
  loot.push({ key, node, size: 0.27 * card.home / 0.56 });
  await run(430, (t) => { card.position.set(mix(0, 1.4, t), mix(0.35, 7.5, t), mix(Z, 1, t)); card.rotation.y = t * 4; card.crest.visible = Math.cos(card.rotation.y) < 0; cardLight.intensity = 3.2 * (1 - t); }, EASE.in);
  scene.remove(card);
  say.textContent = state.step === SEQUENCE.length - 1 ? '¿Una más?' : `¡${FACES[key].name}!`;
  go.disabled = false;
}

async function lose(card, key) {
  const other = await cardFor(key);
  scene.add(other); settle(other);
  const gray = finish.uniforms.uGray;
  const small = cardScale * 0.58, far = 1.04 * cardScale;
  const { x, y, z } = card.position;
  run(260, (t) => { card.animal.scale.setScalar(Math.max(0.001, card.home * t)); });
  await run(720, (t) => {
    gray.value = t;
    card.position.set(mix(x, far, t), mix(y, 0.4, t), mix(z, Z, t)); card.scale.setScalar(mix(cardScale, small, t)); card.rotation.set(0, -0.28 * t, -0.08 * t);
    other.position.set(mix(-1, -far, t), mix(-6, 0.4, t), Z); other.scale.setScalar(small); other.rotation.set(0, 0.28 * t + (1 - t) * 5, 0.08 * t); settle(other);
  });
  say.textContent = `¿¡Un par de ${key}!?`;
  await run(1500, (t) => { card.position.z = other.position.z = Z + t * 0.5; card.rotation.z = -0.08 + Math.sin(t * 90) * 0.02 * t; other.rotation.z = 0.08 + Math.sin(t * 97) * 0.02 * t; }, EASE.line);
  say.textContent = '';
  dots.burst(90, [[2.4, 0.2, 0.2], [2, 0.7, 0.3]], 10);
  run(700, (t) => {
    for (const [c, side] of [[card, 1], [other, -1]]) { c.position.set(side * mix(far, 5, t), 0.4 + Math.sin(t * 2.4) * 1.6 - t * t * 8, Z + t * 2); c.rotation.set(t * 5, side * t * 4, -side * t * 6); }
    cardLight.intensity = 3.2 * (1 - t);
  }, EASE.line).then(() => scene.remove(card, other));
  await wait(330);

  // La mordida: sube desde el fondo con la boca abierta y se cierra alrededor del buzo.
  monster.bite = 1; monster.visible = true;
  const from = monster.position.clone(), open = (k) => { monster.upper.rotation.x = -0.62 * k; monster.lower.rotation.x = 0.66 * k; };
  await run(620, (t) => {
    gray.value = 1 - t; dread.intensity = t * 42; dread.position.set(0, 1, mix(-6, 5.5, t));
    monster.position.set(mix(from.x, 0, t), mix(from.y, 0.2, t), mix(from.z, -5.2, t)); monster.rotation.set(0.08 * (1 - t), monster.rotation.y * (1 - t), 0); open(EASE.out(t));
  }, EASE.in);
  await run(130, (t) => { open(1 - t * 0.93); monster.position.z = mix(-5.2, -4.1, t); }, EASE.in);
  state.shake = 2.2; state.hurt = 1;
  finish.uniforms.uTint.value.set('#c01828');
  run(420, (t) => { finish.uniforms.uFlash.value = 0.5 * (1 - t); }, EASE.line);
  dots.burst(70, [[2.4, 0.4, 0.3], [2.2, 2, 1.6]], 9, 2);
  for (let i = 0; i < 40; i++) bubbles.add(0, -0.4, 1.5, 1.8);
  for (const item of loot) { const a = random(0, 6.28); Object.assign(item, { free: true, v: new T.Vector3(Math.cos(a) * 7, Math.sin(a) * 6 + 2, 5), spin: random(-6, 6) }); }
  await run(950, (t) => { monster.rotation.z = Math.sin(t * 26) * 0.07 * (1 - t); open(0.07 + Math.abs(Math.sin(t * 14)) * 0.05 * (1 - t)); }, EASE.line);
  await run(800, (t) => { finish.uniforms.uDark.value = t; monster.position.y = 0.2 - t * 3; });
  dread.intensity = 0;
  for (const item of loot) scene.remove(item.node);
  loot = [];
  Object.assign(state, { hurt: 0, dives: 0, step: 0, to: 0, depth: 0, speed: 0, dash: 0 });
  Object.assign(monster, { bite: 0, near: 0, visible: false });
  diver.position.set(0, 5, 0); diver.rotation.set(0, 0, 0);
  await run(700, (t) => { finish.uniforms.uDark.value = 1 - t; });
  say.textContent = '¿Otra vez?';
  go.disabled = false;
}

// --- Arranque ---
addEventListener('resize', resize);
go.addEventListener('click', dive);
await build();
resize();
diver.position.y = 5;
update(0.016);
// Prepara los programas y las cartas antes de jugar, para que nada se trabe al darlas vuelta.
const warm = await Promise.all(['5', '9', '10', '3'].map(cardFor));
monster.visible = true; scene.add(...warm); composer.render(); scene.remove(...warm); monster.visible = false;
say.textContent = ''; go.disabled = false;
if (TEST) globalThis.paso = (dt) => { update(dt); }, globalThis.foto = () => composer.render(), globalThis.info = () => renderer.info; else requestAnimationFrame((now) => { last = now; frame(now); });
