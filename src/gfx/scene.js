/**
 * El océano: un lienzo de baja resolución detrás de la interfaz. La cámara sigue al buzo
 * de turno, su botín nada alrededor y, cuanto más baja, más cerca está lo que acecha.
 */
import { calm, clamp, loadImages, random } from './images.js';

const WATERLINE = 176;
const SEA_W = 320, SEA_H = 1100;
const PARALLAX = 0.93;
/** Cartas con las que la cámara llega al fondo. */
const DEEPEST = 10;
const FRAME = 114, HALF = FRAME / 2;
const POSES = {
  swim: { from: 0, frames: 8, fps: 9 }, dash: { from: 8, frames: 4, fps: 16 },
  rise: { from: 12, frames: 4, fps: 14 }, hurt: { from: 16, frames: 8, fps: 13 },
};
const POSE_COLUMNS = 24;
/** De la mitad del buzo a la punta de su linterna. */
const LAMP = { x: -28, y: 37 };
const LOOT = { w: 33, h: 31, frames: 4 };
const IMAGES = ['sea-back', 'sea-front', 'boat', 'divers', 'loot', 'lurker-0', 'lurker-1', 'lurker-2'];

export class Scene {
  #canvas; #ctx; #images;
  #night = document.createElement('canvas');
  #w = 0; #h = 0;
  #time = 0; #last = 0;
  #camera = 0; #target = 0; #speed = 2; #lastCamera = 0; #velocity = 0;
  #focus = { x: 0.56, y: 0.45 };
  #depth = null;
  #bubbles = []; #drops = []; #snow = []; #fish = []; #loot = [];
  #streaks = 0; #ink = 0; #rush = 0;
  #diver = { mode: 'hidden', avatar: 0, x: 0, y: 0, since: 0 };

  static async create(canvas) {
    const scene = new Scene();
    scene.#canvas = canvas;
    scene.#ctx = canvas.getContext('2d', { alpha: false });
    scene.#images = await loadImages(IMAGES);
    for (let i = 0; i < 60; i++) scene.#snow.push({ x: random(0, 1), y: random(0, 1), z: random(0.3, 1.4) });
    for (let i = 0; i < 5; i++) scene.#fish.push(scene.#school(i));
    requestAnimationFrame((now) => { scene.#last = now; scene.#frame(now); });
    return scene;
  }

  resize(w, h) {
    this.#w = this.#canvas.width = this.#night.width = w;
    this.#h = this.#canvas.height = this.#night.height = h;
    this.#ctx.imageSmoothingEnabled = false;
  }

  /** Centro de la acción, como fracción de la pantalla. */
  focus(x, y) {
    this.#focus = { x, y };
  }

  // --- Escenas ---
  /** Portada: superficie, sin buzo. */
  rest() {
    this.#depth = null;
    this.#diver.mode = 'hidden';
    this.#loot = [];
    this.#aim(0, 2);
  }

  /** Coloca la escena sin animar (al entrar a una partida en curso). */
  place(avatar, dives, loot) {
    this.#depth = dives;
    Object.assign(this.#diver, { mode: 'swim', avatar, since: this.#time, ...this.#home() });
    this.setLoot(loot);
    this.#aim(this.#cameraAt(dives), 3, true);
  }

  /** Salta desde el bote: empieza un turno. */
  jump(avatar) {
    this.#depth = 0;
    this.#loot = [];
    this.#bubbles = [];
    this.#aim(this.#cameraAt(0), 3, true);
    Object.assign(this.#diver, { mode: 'jump', avatar, since: this.#time, splashed: false });
  }

  /** Se lanza a buscar otra carta. */
  dive(dives) {
    this.#depth = dives;
    this.#aim(this.#cameraAt(dives), 2.6);
    this.#set('dash');
    this.#rush = 1;
    this.burst(16);
  }

  /** Sube a salvo con todo lo que capturó. */
  surface() {
    this.#set('rise');
    this.#diver.splashed = false;
    this.#rush = 1;
    this.#depth = 0;
    this.#aim(this.#cameraAt(0), 3.4);
    this.burst(24);
  }

  /** Lo mordieron: suelta la linterna. El botín huye o, si fue cruel, se lo tragan entero. */
  hurt(devoured = false) {
    this.#set('hurt');
    this.burst(50);
    for (const item of this.#loot) {
      const angle = random(0, Math.PI * 2);
      if (devoured) Object.assign(item, { free: true, eaten: true, vx: 0, vy: 0 });
      else Object.assign(item, { free: true, vx: Math.cos(angle) * random(90, 190), vy: Math.sin(angle) * random(90, 190) });
    }
  }

  /** @param {number[]} loot Índices de criatura en la hoja de sprites. */
  setLoot(loot) {
    const kept = this.#loot.filter((item) => !item.free && loot.includes(item.index));
    const fresh = loot.filter((index) => !kept.some((item) => item.index === index));
    this.#loot = [...kept, ...fresh.map((index) => ({
      index, x: this.#diver.x + random(-90, 90), y: this.#diver.y + 130, born: this.#time,
    }))];
  }

  burst(count = 14) {
    const { x, y } = this.#diver;
    for (let i = 0; i < count; i++) {
      this.#bubbles.push({ x: x + random(-20, 24), y: y + random(-24, 24), r: random(1, 4), v: random(26, 80), p: random(0, 6) });
    }
  }

  streaks() { this.#streaks = 1; }
  ink() { this.#ink = 1; }

  // --- Interior ---
  #set(mode) {
    Object.assign(this.#diver, { mode, since: this.#time });
  }

  #home() {
    return { x: this.#w * this.#focus.x, y: this.#h * this.#focus.y };
  }

  #cameraAt(dives) {
    const shallow = clamp(WATERLINE - (this.#h * this.#focus.y - 62), 0, 400);
    const bottom = SEA_H - this.#h;
    return shallow + (bottom - shallow) * clamp(dives / DEEPEST) ** 0.85;
  }

  #aim(target, speed, instant = false) {
    this.#target = target;
    this.#speed = speed;
    if (instant || calm) this.#camera = this.#lastCamera = target;
  }

  #school(i) {
    const direction = i % 2 ? 1 : -1;
    return {
      y: 230 + i * 165 + random(-20, 20), x: random(0, SEA_W), direction, speed: random(7, 14),
      color: ['#ffd98a', '#ff9f7a', '#bff5de', '#8fb8f0', '#7dffd8'][i],
      members: Array.from({ length: 7 }, () => ({ x: random(-24, 24), y: random(-10, 10), p: random(0, 6) })),
    };
  }

  #frame(now) {
    requestAnimationFrame((next) => this.#frame(next));
    const dt = Math.min((now - this.#last) / 1000, 0.05);
    this.#last = now;
    if (!this.#w || document.hidden) return;
    this.#time += dt;
    this.#update(dt);
    this.#draw();
  }

  #update(dt) {
    this.#camera += (this.#target - this.#camera) * (1 - Math.exp(-dt * this.#speed));
    const velocity = dt ? (this.#camera - this.#lastCamera) / dt : 0;
    this.#velocity += (velocity - this.#velocity) * 0.3;
    this.#lastCamera = this.#camera;
    this.#streaks = Math.max(0, this.#streaks - dt);
    this.#ink = Math.max(0, this.#ink - dt * 0.7);
    this.#rush = Math.max(0, this.#rush - dt * 1.1);
    this.#moveDiver(dt);
    this.#moveLoot(dt);

    const lift = this.#velocity * dt;
    for (const bubble of this.#bubbles) bubble.y -= bubble.v * dt + lift * 0.8;
    this.#bubbles = this.#bubbles.filter((bubble) => bubble.y > -8 && bubble.y < this.#h + 60);
    for (const drop of this.#drops) { drop.vy += 420 * dt; drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.life -= dt; }
    this.#drops = this.#drops.filter((drop) => drop.life > 0);
    for (const school of this.#fish) {
      school.x += school.speed * school.direction * dt;
      if (school.x > SEA_W + 40) school.x = -40;
      if (school.x < -40) school.x = SEA_W + 40;
    }
  }

  #moveDiver(dt) {
    const diver = this.#diver;
    const age = this.#time - diver.since;
    const home = this.#home();
    const surfaceY = WATERLINE - this.#camera * PARALLAX;
    const ease = 1 - Math.exp(-dt * 4);
    switch (diver.mode) {
      case 'jump': { // arco desde el bote hasta el agua
        const t = clamp(age / 0.75);
        diver.x = this.#w * 0.5 + (home.x - this.#w * 0.5) * t;
        diver.y = surfaceY - 30 - Math.sin(t * Math.PI * 0.8) * 46 + t * t * 62;
        if (!diver.splashed && diver.y > surfaceY - 8 && t > 0.5) {
          diver.splashed = true;
          this.#splash(diver.x, surfaceY, 60);
        }
        if (t >= 1) { this.#set('swim'); this.burst(26); }
        break;
      }
      case 'dash':
        diver.x += (home.x - 6 - diver.x) * ease;
        diver.y += (home.y + 20 - diver.y) * ease;
        if (Math.random() < dt * 40) this.burst(1);
        if (age > 0.85) this.#set('swim');
        break;
      case 'rise': {
        const target = Math.max(home.y - 8, surfaceY + 2);
        const arriving = this.#camera - this.#target < 40;
        diver.x += (home.x - diver.x) * ease;
        diver.y += ((arriving ? surfaceY + 10 : target) - diver.y) * ease;
        if (Math.random() < dt * 40) this.burst(1);
        if (arriving && !diver.splashed && diver.y < surfaceY + 26) {
          diver.splashed = true;
          this.#splash(diver.x, surfaceY, 70);
        }
        break;
      }
      case 'hurt':
        diver.x += Math.sin(age * 5) * 18 * dt;
        diver.y += (age < 0.6 ? -20 : 46) * dt;
        break;
      default:
        diver.x += (home.x - diver.x) * ease * 0.6;
        diver.y += (home.y + Math.sin(this.#time * 1.8) * 4 - diver.y) * ease * 0.6;
        if (diver.mode === 'swim' && Math.random() < dt * 1.6) this.burst(1 + Math.floor(random(0, 2)));
    }
  }

  /** El botín gira en torno al buzo y se retrasa cuando él acelera. */
  #moveLoot(dt) {
    const diver = this.#diver;
    const ring = this.#loot.filter((item) => !item.free);
    ring.forEach((item, i) => {
      const angle = this.#time * 0.75 + (i / ring.length) * Math.PI * 2;
      item.front = Math.sin(angle) > 0;
      item.flip = Math.sin(angle) > 0;
      const tx = diver.x + 4 + Math.cos(angle) * Math.min(66, this.#w * 0.34);
      const ty = diver.y - 6 + Math.sin(angle) * 30 - clamp(this.#velocity * 0.09, -40, 40);
      const ease = 1 - Math.exp(-dt * (this.#time - item.born < 0.8 ? 5 : 3.4));
      item.x += (tx - item.x) * ease;
      item.y += (ty - item.y) * ease;
    });
    for (const item of this.#loot) {
      if (item.eaten) {
        item.vx += (diver.x - item.x) * 14 * dt;
        item.vy += (diver.y - item.y) * 14 * dt;
        if (Math.hypot(diver.x - item.x, diver.y - item.y) < 12) { item.gone = true; this.burst(5); }
      }
      if (item.free) { item.x += item.vx * dt; item.y += item.vy * dt; }
    }
    this.#loot = this.#loot.filter((item) => !item.gone).filter((item) => !item.free || (Math.abs(item.x - diver.x) < 320 && Math.abs(item.y - diver.y) < 420));
  }

  #splash(x, y, count) {
    for (let i = 0; i < count; i++) {
      this.#drops.push({ x: x + random(-18, 18), y: y - 1, vx: random(-80, 80), vy: random(-220, -50), life: random(0.4, 1.1), size: random(0, 1) > 0.6 ? 2 : 1 });
    }
  }

  #draw() {
    const ctx = this.#ctx;
    const { 'sea-back': back, 'sea-front': front } = this.#images;
    const [w, h, t] = [this.#w, this.#h, this.#time];
    const left = Math.round((SEA_W - w) / 2);
    const farY = clamp(Math.round(this.#camera * PARALLAX), 0, SEA_H - h);
    const nearY = clamp(Math.round(this.#camera), 0, SEA_H - h);
    const dark = clamp((this.#camera - 230) / 420);

    ctx.drawImage(back, left, farY, w, h, 0, 0, w, h);
    this.#drawFish(ctx, left, farY, t);
    this.#drawRays(ctx, w, h, t);
    this.#drawLurker(ctx, w, h, t);
    ctx.drawImage(front, left, nearY, w, h, 0, 0, w, h);
    this.#drawSurface(ctx, w, farY, t);
    this.#drawSnow(ctx, w, h, nearY, t);
    if (dark > 0) this.#drawNight(ctx, w, h, dark, t);
    this.#drawOrbs(ctx, w, h, nearY, dark, t);
    this.#drawRush(ctx, w, h, t);
    this.#drawLoot(ctx, false, t);
    this.#drawDiver(ctx, t);
    this.#drawLoot(ctx, true, t);
    this.#drawGlitter(ctx, t);
    this.#drawBubbles(ctx, t, farY);
    for (const { x, y, size } of this.#drops) { ctx.fillStyle = '#e8ffff'; ctx.fillRect(Math.round(x), Math.round(y), size, size); }
    this.#drawEffects(ctx, w, h, t);
  }

  #drawSurface(ctx, w, camera, t) {
    const y = WATERLINE - camera;
    if (y < -20) return;
    const bob = Math.round(Math.sin(t * 1.4) * 1.6);
    ctx.drawImage(this.#images.boat, Math.round(w * 0.5 - 37), y - 42 + bob);
    for (let x = 0; x < w; x++) {
      const crest = Math.round(Math.sin(x * 0.09 + t * 1.6) * 1.3 + Math.sin(x * 0.21 - t * 1.1) * 0.9);
      ctx.fillStyle = '#35b0a8';
      ctx.fillRect(x, y + crest, 1, 8 - crest);
      ctx.fillStyle = '#fff1c4';
      ctx.fillRect(x, y + crest, 1, 1);
      if ((x + Math.floor(t * 5)) % 17 < 6) { ctx.fillStyle = '#8be8cf'; ctx.fillRect(x, y + crest + 3, 1, 1); }
    }
  }

  #drawFish(ctx, left, camera, t) {
    for (const { x, y, direction, color, members } of this.#fish) {
      if (y - camera < -30 || y - camera > this.#h + 30) continue;
      ctx.fillStyle = color;
      for (const fish of members) {
        const fx = Math.round(x + fish.x - left);
        const fy = Math.round(y + fish.y + Math.sin(t * 2 + fish.p) * 2 - camera);
        const tail = Math.sin(t * 12 + fish.p) > 0 ? 1 : 0;
        const behind = fx + (direction < 0 ? 4 : -2);
        ctx.fillRect(fx, fy, 4, 2);
        ctx.fillRect(behind, fy - tail, 2, 1);
        ctx.fillRect(behind, fy + 1 + tail, 2, 1);
      }
    }
  }

  /** Haces de sol que se mecen cerca de la superficie. */
  #drawRays(ctx, w, h, t) {
    const strength = clamp(1 - this.#camera / 520);
    if (strength <= 0) return;
    const top = Math.max(0, Math.round(WATERLINE - this.#camera * PARALLAX));
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const base = w * (0.08 + i * 0.27) + Math.sin(t * 0.35 + i * 1.7) * 16;
      const glow = (0.5 + 0.5 * Math.sin(t * 0.6 + i * 2.1)) * 0.11 * strength;
      for (let y = top; y < h; y += 3) {
        const fade = 1 - (y - top) / h;
        ctx.fillStyle = `rgba(190, 255, 226, ${(glow * fade).toFixed(3)})`;
        ctx.fillRect(Math.round(base + (y - top) * 0.34), y, 10 + i * 3 + Math.round((y - top) * 0.07), 3);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Vida luminosa del fondo: aparece cuando ya no llega el sol. */
  #drawOrbs(ctx, w, h, camera, dark, t) {
    if (dark < 0.25) return;
    const colors = ['125, 255, 216', '207, 135, 232', '134, 201, 242'];
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const z = 0.5 + (i % 5) * 0.16;
      const x = (((i * 83 + Math.sin(t * 0.3 + i) * 22) % w) + w) % w;
      const y = (((i * 131 - camera * z - t * 4) % (h + 40)) + h + 40) % (h + 40) - 20;
      const beat = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.9);
      for (const [radius, alpha] of [[7, 0.1], [4, 0.2], [1, 0.9]]) {
        ctx.fillStyle = `rgba(${colors[i % 3]}, ${(alpha * beat * dark).toFixed(2)})`;
        ctx.fillRect(Math.round(x - radius), Math.round(y - radius / 2), radius * 2, radius);
        ctx.fillRect(Math.round(x - radius / 2), Math.round(y - radius), radius, radius * 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Con un buen botín, el agua alrededor brilla de oro. */
  #drawGlitter(ctx, t) {
    const count = this.#loot.filter((item) => !item.free).length;
    if (count < 4 || this.#diver.mode === 'hurt') return;
    const { x, y } = this.#diver;
    for (let i = 0; i < count * 4; i++) {
      const life = (t * 0.7 + i * 0.37) % 1;
      const angle = i * 2.4 + t * 0.4;
      const size = life < 0.5 ? life * 5 : (1 - life) * 5;
      const px = Math.round(x + Math.cos(angle) * (38 + (i * 13) % 44)), py = Math.round(y + Math.sin(angle) * (26 + (i * 7) % 30) - life * 16);
      ctx.fillStyle = i % 3 ? '#ffdf6a' : '#ffffff';
      ctx.fillRect(px - Math.round(size / 2), py, Math.max(1, Math.round(size)), 1);
      ctx.fillRect(px, py - Math.round(size / 2), 1, Math.max(1, Math.round(size)));
    }
  }

  /** Una sombra con ojos: aparece a la tercera carta y se acerca con cada una. */
  #drawLurker(ctx, w, h, t) {
    const dives = this.#depth;
    if (dives === null || dives < 3 || this.#diver.mode === 'rise') return;
    const image = this.#images[`lurker-${dives < 5 ? 0 : dives < 7 ? 1 : 2}`];
    const x = w * 0.5 + Math.sin(t * 0.45) * w * 0.2;
    const y = this.#h * this.#focus.y - image.height * 0.5 + Math.sin(t * 0.7) * 8 - 14;
    if (Math.sin(t * 0.9) > 0.96) return; // parpadea
    ctx.globalAlpha = clamp(0.35 + dives * 0.06, 0, 0.85) * clamp((this.#camera - 200) / 160);
    ctx.drawImage(image, Math.round(x - image.width / 2), Math.round(y));
    ctx.globalAlpha = 1;
  }

  #drawSnow(ctx, w, h, camera, t) {
    if (camera < 90) return;
    for (const { x, y, z } of this.#snow) {
      const sx = Math.round((x * w + Math.sin(t * 0.5 + x * 40) * 5 + w) % w);
      const sy = Math.round((((y * h - camera * z + t * 5 * z) % h) + h) % h);
      ctx.fillStyle = z > 0.9 ? '#dff8f2aa' : '#a8d8e055';
      ctx.fillRect(sx, sy, z > 1.2 ? 2 : 1, z > 1.2 ? 2 : 1);
    }
  }

  /** Oscuridad con recortes escalonados: un halo y el cono de la linterna. */
  #drawNight(ctx, w, h, dark, t) {
    const night = this.#night.getContext('2d');
    const { x, y, mode } = this.#diver;
    night.globalCompositeOperation = 'source-over';
    night.clearRect(0, 0, w, h);
    night.fillStyle = `rgba(5, 2, 20, ${(dark * 0.74).toFixed(2)})`;
    night.fillRect(0, 0, w, h);
    if (mode !== 'hidden') {
      night.globalCompositeOperation = 'destination-out';
      const flicker = Math.round(Math.sin(t * 9) * 1.5);
      for (const [radius, strength] of [[84, 0.28], [64, 0.36], [44, 0.5]]) this.#disc(night, x, y, radius + flicker, strength);
      if (mode === 'swim' || mode === 'dash') {
        for (const [spread, strength] of [[0.62, 0.35], [0.42, 0.5], [0.24, 0.6]]) this.#cone(night, x + LAMP.x, y + LAMP.y, spread, strength);
      }
    }
    ctx.drawImage(this.#night, 0, 0);
    if (mode === 'swim' || mode === 'dash') {
      ctx.globalCompositeOperation = 'lighter';
      for (const [spread, strength] of [[0.5, 0.07], [0.26, 0.12]]) this.#cone(ctx, x + LAMP.x, y + LAMP.y, spread, strength * dark, '255, 226, 140');
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  #disc(ctx, cx, cy, radius, strength) {
    ctx.fillStyle = `rgba(0, 0, 0, ${strength})`;
    for (let dy = -radius; dy <= radius; dy += 2) {
      const half = Math.round(Math.sqrt(radius * radius - dy * dy));
      ctx.fillRect(Math.round(cx) - half, Math.round(cy) + dy, half * 2, 2);
    }
  }

  /** Cono hacia abajo a la izquierda, por filas. */
  #cone(ctx, x, y, spread, strength, color = '0, 0, 0') {
    ctx.fillStyle = `rgba(${color}, ${strength})`;
    for (let i = 0; i < 130; i += 2) {
      const center = x - i * 0.62;
      const half = 2 + i * spread;
      ctx.fillRect(Math.round(center - half), Math.round(y + i), Math.round(half * 2), 2);
    }
  }

  /** Líneas de velocidad al lanzarse o al subir. */
  #drawRush(ctx, w, h, t) {
    if (this.#rush <= 0 || calm) return;
    const speed = Math.min(Math.abs(this.#velocity), 700);
    const direction = this.#velocity < 0 ? -1 : 1;
    for (let i = 0; i < 26; i++) {
      const x = (i * 61) % w;
      const length = Math.round((14 + (i * 13) % 40) * (speed / 420));
      const y = (((i * 97 - direction * t * 760) % (h + 80)) + h + 80) % (h + 80) - 40;
      ctx.fillStyle = `rgba(216, 251, 255, ${(this.#rush * (i % 3 ? 0.22 : 0.5)).toFixed(2)})`;
      ctx.fillRect(x, Math.round(y), i % 5 ? 1 : 2, length);
    }
  }

  #drawLoot(ctx, front, t) {
    for (const { index, x, y, front: near, flip, free } of this.#loot) {
      if (!!near !== front && !free) continue;
      const frame = Math.floor(t * 6 + index) % LOOT.frames;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(this.#images.loot, frame * LOOT.w, index * LOOT.h, LOOT.w, LOOT.h, -16, -15, LOOT.w, LOOT.h);
      ctx.restore();
    }
  }

  #drawDiver(ctx, t) {
    const { mode, avatar, x, y, since } = this.#diver;
    if (mode === 'hidden') return;
    const pose = POSES[mode === 'jump' ? 'dash' : mode];
    const frame = pose.from + Math.floor((t - since) * pose.fps) % pose.frames;
    ctx.drawImage(this.#images.divers, (frame % POSE_COLUMNS) * FRAME, avatar * FRAME, FRAME, FRAME,
      Math.round(x - HALF), Math.round(y - HALF), FRAME, FRAME);
  }

  #drawBubbles(ctx, t, camera) {
    for (const { x, y, r, p } of this.#bubbles) {
      if (y + camera < WATERLINE) continue;
      const bx = Math.round(x + Math.sin(t * 4 + p) * 2), by = Math.round(y), size = Math.round(r);
      ctx.fillStyle = '#c8fff0';
      if (size < 2) { ctx.fillRect(bx, by, 1, 1); continue; }
      ctx.fillRect(bx - size + 1, by - size, size * 2 - 1, 1);
      ctx.fillRect(bx - size + 1, by + size, size * 2 - 1, 1);
      ctx.fillRect(bx - size, by - size + 1, 1, size * 2 - 1);
      ctx.fillRect(bx + size, by - size + 1, 1, size * 2 - 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - size + 2, by - size + 2, 1, 1);
    }
  }

  #drawEffects(ctx, w, h, t) {
    if (this.#streaks > 0) {
      for (let i = 0; i < 26; i++) {
        const y = (i * 37) % h, x = ((i * 53 + t * 420) % (w + 80)) - 60;
        ctx.fillStyle = i % 3 ? '#d3f0ff88' : '#7be3c2aa';
        ctx.fillRect(Math.round(x), y, 20 + (i * 7) % 34, i % 4 ? 1 : 2);
      }
    }
    if (this.#ink > 0) {
      const strength = Math.min(0.62, this.#ink);
      for (let i = 0; i < 9; i++) {
        const radius = Math.round((14 + (i * 11) % 22) * Math.min(1, (1 - this.#ink) * 4));
        this.#disc(ctx, w * (0.15 + (i * 0.37) % 0.75), h * (0.25 + (i * 0.23) % 0.4), radius, strength);
      }
    }
  }
}
