/**
 * El océano: un lienzo de baja resolución detrás de toda la interfaz.
 * La cámara baja con cada especie que capturas.
 */
const WATERLINE = 176;
const SEA_W = 320, SEA_H = 1100;
const PARALLAX = 0.93;
const DIVER = { w: 56, h: 62, fps: 7 };
const DEPTHS = 8;
const IMAGES = ['sea-back', 'sea-front', 'boat', 'divers'];

const load = (name) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve([name, image]);
  image.onerror = () => reject(new Error(`No cargó ${name}`));
  image.src = new URL(`../../assets/${name}.png`, import.meta.url).href;
});
const random = (min, max) => min + Math.random() * (max - min);

export class Scene {
  #canvas; #ctx; #images;
  #w = 0; #h = 0;
  #time = 0; #last = 0;
  #camera = 0; #target = 0;
  #bubbles = []; #snow = []; #fish = []; #streaks = 0; #ink = 0; #shake = 0; #flash = 0;
  #diver = { avatar: 0, mode: 'hidden', x: 0.78, y: -80, vy: 0 };
  #calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  static async create(canvas) {
    const scene = new Scene();
    scene.#canvas = canvas;
    scene.#ctx = canvas.getContext('2d', { alpha: false });
    scene.#images = Object.fromEntries(await Promise.all(IMAGES.map(load)));
    for (let i = 0; i < 46; i++) scene.#snow.push({ x: random(0, 1), y: random(0, 1), z: random(0.3, 1) });
    for (let i = 0; i < 5; i++) scene.#fish.push(scene.#school(i));
    requestAnimationFrame((now) => { scene.#last = now; scene.#frame(now); });
    return scene;
  }

  resize(w, h) {
    this.#w = this.#canvas.width = w;
    this.#h = this.#canvas.height = h;
    this.#ctx.imageSmoothingEnabled = false;
  }

  /** depth: null = superficie; 0–8 = especies capturadas. */
  setDepth(depth, instant = false) {
    const bottom = SEA_H - this.#h;
    this.#target = depth === null ? 0 : Math.min(bottom, 150 + (bottom - 150) * (depth / DEPTHS));
    if (instant || this.#calm) this.#camera = this.#target;
  }

  /** mode: hidden | diving | safe | lost */
  setDiver(mode, avatar = this.#diver.avatar) {
    const diver = this.#diver;
    if (mode === diver.mode && avatar === diver.avatar) return;
    if (mode === 'diving' && diver.mode !== 'diving') diver.y = -70;
    if (mode === 'safe' || mode === 'lost') this.burst(mode === 'lost' ? 40 : 16);
    Object.assign(diver, { mode, avatar, vy: 0 });
  }

  burst(count = 14) {
    const { x, y } = this.#diver;
    for (let i = 0; i < count; i++) {
      this.#bubbles.push({ x: x * this.#w + random(-14, 14), y: y + random(8, 40), r: random(1, 3.6), v: random(26, 70), p: random(0, 6) });
    }
  }

  streaks() { this.#streaks = 1; }
  ink() { this.#ink = 1; }
  hit() { this.#shake = this.#calm ? 0 : 1; this.#flash = 1; }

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
    this.#camera += (this.#target - this.#camera) * (1 - Math.exp(-dt * 1.7));
    this.#streaks = Math.max(0, this.#streaks - dt);
    this.#ink = Math.max(0, this.#ink - dt * 0.7);
    this.#shake = Math.max(0, this.#shake - dt * 2.4);
    this.#flash = Math.max(0, this.#flash - dt * 2.8);

    const diver = this.#diver;
    if (diver.mode === 'diving') {
      const rest = this.#h * 0.5 - 34;
      diver.y += (rest - diver.y) * (1 - Math.exp(-dt * 2));
      if (Math.random() < dt * 1.6) this.burst(1 + Math.floor(random(0, 2)));
    } else {
      diver.vy -= dt * (diver.mode === 'lost' ? 60 : 90);
      diver.y = Math.max(-120, diver.y + diver.vy * dt);
    }
    for (const bubble of this.#bubbles) bubble.y -= bubble.v * dt;
    this.#bubbles = this.#bubbles.filter((bubble) => bubble.y > -8);
    for (const school of this.#fish) {
      school.x += school.speed * school.direction * dt;
      if (school.x > SEA_W + 40) school.x = -40;
      if (school.x < -40) school.x = SEA_W + 40;
    }
  }

  #draw() {
    const ctx = this.#ctx;
    const { 'sea-back': back, 'sea-front': front } = this.#images;
    const [w, h, t] = [this.#w, this.#h, this.#time];
    const left = Math.round((SEA_W - w) / 2);
    const jolt = this.#shake ? Math.round(Math.sin(t * 70) * this.#shake * 4) : 0;
    const farY = Math.min(SEA_H - h, Math.round(this.#camera * PARALLAX));
    const nearY = Math.min(SEA_H - h, Math.round(this.#camera));

    ctx.setTransform(1, 0, 0, 1, jolt, 0);
    ctx.drawImage(back, left, farY, w, h, 0, 0, w, h);
    this.#drawSurface(ctx, w, farY, t);
    this.#drawFish(ctx, left, farY, t);
    ctx.drawImage(front, left, nearY, w, h, 0, 0, w, h);
    this.#drawSnow(ctx, w, h, nearY, t);
    this.#drawDiver(ctx, w, nearY, t);
    this.#drawBubbles(ctx, t, farY);
    this.#drawEffects(ctx, w, h, t);
  }

  #drawSurface(ctx, w, camera, t) {
    const y = WATERLINE - camera;
    if (y < -20) return;
    const { boat } = this.#images;
    const bob = Math.round(Math.sin(t * 1.4) * 1.6);
    ctx.drawImage(boat, Math.round(w * 0.5 - 37), y - 42 + bob);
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
        ctx.fillRect(fx, fy, 4, 2);
        ctx.fillRect(fx - direction * 2 + (direction < 0 ? 2 : 0), fy - tail, 2, 1);
        ctx.fillRect(fx - direction * 2 + (direction < 0 ? 2 : 0), fy + 1 + tail, 2, 1);
      }
    }
  }

  #drawSnow(ctx, w, h, camera, t) {
    if (camera < 90) return;
    for (const { x, y, z } of this.#snow) {
      const sx = Math.round((x * w + Math.sin(t * 0.5 + x * 40) * 5 + w) % w);
      const sy = Math.round((((y * h - camera * z + t * 5 * z) % h) + h) % h);
      ctx.fillStyle = z > 0.75 ? '#dff8f2aa' : '#a8d8e055';
      ctx.fillRect(sx, sy, z > 0.9 ? 2 : 1, z > 0.9 ? 2 : 1);
    }
  }

  #drawDiver(ctx, w, camera, t) {
    const { avatar, mode, x, y } = this.#diver;
    if (mode === 'hidden' || y < -70) return;
    const px = Math.round(x * w - DIVER.w / 2);
    const py = Math.round(y + (mode === 'diving' ? Math.sin(t * 1.8) * 3 : 0));
    const dark = Math.max(0, Math.min(1, (camera - 380) / 300));
    if (mode === 'diving' && dark > 0) this.#drawLight(ctx, px + 6, py + 57, dark, t);
    const frame = Math.floor(t * DIVER.fps) % 4;
    ctx.save();
    if (mode !== 'diving') { ctx.translate(0, py * 2 + DIVER.h); ctx.scale(1, -1); }
    if (mode === 'lost') ctx.globalAlpha = 0.75;
    ctx.drawImage(this.#images.divers, frame * DIVER.w, avatar * DIVER.h, DIVER.w, DIVER.h, px, py, DIVER.w, DIVER.h);
    ctx.restore();
  }

  /** Haz de la linterna, por filas de píxeles que se van tramando. */
  #drawLight(ctx, x, y, strength, t) {
    ctx.globalCompositeOperation = 'lighter';
    const reach = 78 + Math.round(Math.sin(t * 3) * 2);
    for (let i = 0; i < reach; i++) {
      const fade = 1 - i / reach;
      if (fade < 0.45 && i % 2) continue;
      ctx.fillStyle = `rgba(255, 226, 140, ${(0.3 * fade * strength).toFixed(3)})`;
      const half = Math.round(2 + i * 0.4);
      ctx.fillRect(Math.round(x - i * 0.75) - half, y + Math.round(i * 0.62), half * 2, 1);
    }
    ctx.globalCompositeOperation = 'source-over';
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
        ctx.fillRect(Math.round(x), y, 20 + (i * 7) % 34, 1 + (i % 4 === 0 ? 1 : 0));
      }
    }
    if (this.#ink > 0) {
      ctx.fillStyle = `rgba(28, 10, 44, ${Math.min(0.62, this.#ink).toFixed(2)})`;
      for (let i = 0; i < 9; i++) {
        const r = Math.round((14 + (i * 11) % 22) * Math.min(1, (1 - this.#ink) * 4));
        const cx = Math.round(w * (0.15 + (i * 0.37) % 0.75)), cy = Math.round(h * (0.25 + (i * 0.23) % 0.4));
        for (let dy = -r; dy <= r; dy += 2) {
          const half = Math.round(Math.sqrt(r * r - dy * dy));
          ctx.fillRect(cx - half, cy + dy, half * 2, 2);
        }
      }
    }
    if (this.#flash > 0) {
      ctx.fillStyle = `rgba(240, 70, 70, ${(this.#flash * 0.4).toFixed(2)})`;
      ctx.fillRect(-8, 0, w + 16, h);
    }
  }
}
