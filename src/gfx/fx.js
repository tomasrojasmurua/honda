/** Efectos por delante de toda la interfaz: monedas, destellos y la mordida. */
import { calm, clamp, loadImages, random } from './images.js';

const GOLD = ['#fff6bf', '#ffdf6a', '#efb53a', '#cc8426'];
const BITE = { close: 0.28, open: 0.55 };
const CARD = { w: 64, h: 88, tile: 8 };
/** Franja de los ojos dentro de la mandíbula superior. */
const EYES = { x: 22, y: 34, w: 196, h: 62 };
/** Altura de la encía dentro de cada imagen. */
const GUM = { top: 132, low: 60 };
const JAW_W = 240;

export class Effects {
  #canvas; #ctx; #images;
  #w = 0; #h = 0;
  #last = 0; #running = false;
  #sparks = [];
  #flash = null;
  #bite = null;
  #stare = null;
  #glass = null;
  #shards = [];
  #rain = 0;

  static async create(canvas) {
    const effects = new Effects();
    effects.#canvas = canvas;
    effects.#ctx = canvas.getContext('2d');
    effects.#images = await loadImages(['jaw-top', 'jaw-low', 'cards']);
    return effects;
  }

  /** Lo que tarda la mandíbula en cerrarse (ms). */
  static BITE_CLOSE = BITE.close * 1000;

  resize(w, h) {
    this.#w = this.#canvas.width = w;
    this.#h = this.#canvas.height = h;
    this.#ctx.imageSmoothingEnabled = false;
  }

  /** Monedas que estallan en (x, y) y luego vuelan hasta `to`. */
  coins(x, y, count, to) {
    for (let i = 0; i < count; i++) {
      const angle = random(0, Math.PI * 2), speed = random(50, 210);
      this.#sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60, to,
        wait: random(0.35, 0.6), life: 1.3, spin: random(0, 6), coin: true,
      });
    }
    this.#run();
  }

  /** Chispas que salen en todas direcciones. */
  sparks(x, y, count, colors = GOLD, force = 260) {
    for (let i = 0; i < count; i++) {
      const angle = random(0, Math.PI * 2), speed = random(force * 0.25, force);
      this.#sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: random(0.3, 0.85), color: colors[i % colors.length], size: random(0, 1) > 0.6 ? 3 : 2,
      });
    }
    this.#run();
  }

  flash(color, strength = 0.8) {
    this.#flash = { color, strength: calm ? strength * 0.3 : strength, life: 1 };
    this.#run();
  }

  /** La carta estalla en los mismos cuadritos con que está dibujada. */
  shatter(index, x, y, scale, force = 1) {
    const { w, h, tile } = CARD;
    for (let ty = 0; ty < h; ty += tile) {
      for (let tx = 0; tx < w; tx += tile) {
        const dx = tx + tile / 2 - w / 2, dy = ty + tile / 2 - h / 2;
        this.#shards.push({
          sx: tx, sy: index * h + ty, size: tile * scale, x: x + dx * scale, y: y + dy * scale,
          vx: dx * random(1.2, 4) * force + random(-30, 30), vy: dy * random(0.8, 2.6) * force - random(20, 110), life: random(0.7, 1.5),
        });
      }
    }
    this.#run();
  }

  /** Todo se apaga y dos ojos se abren en la oscuridad. */
  stare(y, seconds) {
    this.#stare = { age: 0, y, seconds };
    this.#run();
  }

  /** El visor se triza desde (x, y). */
  glass(x, y) {
    const lines = [];
    for (let i = 0; i < 11; i++) {
      let angle = (i / 11) * Math.PI * 2 + random(-0.2, 0.2), px = x, py = y;
      for (let step = 0; step < 7; step++) {
        const length = random(12, 34);
        angle += random(-0.45, 0.45);
        const nx = px + Math.cos(angle) * length, ny = py + Math.sin(angle) * length;
        lines.push([px, py, nx, ny]);
        if (Math.random() < 0.4) {
          const fork = angle + random(-1.1, 1.1);
          lines.push([nx, ny, nx + Math.cos(fork) * 14, ny + Math.sin(fork) * 14]);
        }
        px = nx; py = ny;
      }
    }
    this.#glass = { image: this.#etch(lines), life: 2.4 };
    this.#run();
  }

  /** Dibuja las grietas una sola vez, píxel a píxel. */
  #etch(lines) {
    const image = document.createElement('canvas');
    image.width = this.#w;
    image.height = this.#h;
    const ctx = image.getContext('2d');
    for (const [ax, ay, bx, by] of lines) {
      const steps = Math.max(1, Math.abs(bx - ax), Math.abs(by - ay));
      for (let i = 0; i <= steps; i++) {
        const x = Math.round(ax + (bx - ax) * i / steps), y = Math.round(ay + (by - ay) * i / steps);
        ctx.fillStyle = 'rgba(120, 190, 220, .5)';
        ctx.fillRect(x + 1, y + 1, 1, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return image;
  }

  /** Lluvia de monedas sobre toda la pantalla. */
  rain(seconds) {
    this.#rain = calm ? 0 : seconds;
    this.#run();
  }

  /** La mandíbula se cierra a la altura `y`, aprieta `hold` segundos y vuelve a abrirse. */
  bite(y, hold = 0.5) {
    // Si venía de la mirada, sigue todo a oscuras hasta que cierra.
    this.#bite = { age: 0, y, hold, dark: !!this.#stare };
    this.#stare = null;
    this.#run();
  }

  #run() {
    if (this.#running) return;
    this.#running = true;
    requestAnimationFrame((now) => { this.#last = now; this.#frame(now); });
  }

  #frame(now) {
    const dt = Math.min((now - this.#last) / 1000, 0.05);
    this.#last = now;
    this.#ctx.clearRect(0, 0, this.#w, this.#h);
    this.#drawStare(dt);
    this.#drawBite(dt);
    this.#drawShards(dt);
    this.#drawGlass(dt);
    this.#drawFlash(dt);
    this.#pour(dt);
    this.#drawSparks(dt);
    this.#running = this.#sparks.length > 0 || this.#shards.length > 0 || this.#rain > 0
      || !!(this.#flash || this.#bite || this.#stare || this.#glass);
    if (this.#running) requestAnimationFrame((next) => this.#frame(next));
  }

  #pour(dt) {
    if (this.#rain <= 0) return;
    this.#rain -= dt;
    if (Math.random() < dt * 46) {
      this.#sparks.push({ x: random(0, this.#w), y: -6, vx: random(-12, 12), vy: random(60, 150), life: 3, spin: random(0, 6), coin: true });
    }
  }

  #drawShards(dt) {
    const { cards } = this.#images;
    for (const shard of this.#shards) {
      shard.life -= dt;
      shard.vy += 420 * dt;
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      const size = Math.max(1, Math.round(shard.size * Math.min(1, shard.life * 2.4)));
      this.#ctx.drawImage(cards, shard.sx, shard.sy, CARD.tile, CARD.tile, Math.round(shard.x - size / 2), Math.round(shard.y - size / 2), size, size);
    }
    this.#shards = this.#shards.filter((shard) => shard.life > 0);
  }

  #drawStare(dt) {
    const stare = this.#stare;
    if (!stare) return;
    stare.age += dt;
    const t = clamp(stare.age / stare.seconds);
    const ctx = this.#ctx;
    ctx.fillStyle = `rgba(4, 2, 12, ${(clamp(t * 4) * 0.93).toFixed(2)})`;
    ctx.fillRect(0, 0, this.#w, this.#h);
    // Los párpados se abren: la franja crece desde el centro.
    const open = clamp((t - 0.25) * 2.6);
    const height = Math.round(EYES.h * open);
    if (height > 1) {
      const x = Math.round((this.#w - EYES.w) / 2), y = Math.round(stare.y - 40);
      ctx.drawImage(this.#images['jaw-top'], EYES.x, EYES.y + (EYES.h - height) / 2, EYES.w, height, x, Math.round(y - height / 2), EYES.w, height);
    }
    if (stare.age > stare.seconds + 1) this.#stare = null;
  }

  #drawGlass(dt) {
    const glass = this.#glass;
    if (!glass) return;
    glass.life -= dt;
    const ctx = this.#ctx;
    ctx.globalAlpha = clamp(glass.life);
    ctx.drawImage(glass.image, 0, 0);
    ctx.globalAlpha = 1;
    if (glass.life <= 0) this.#glass = null;
  }

  #drawSparks(dt) {
    const ctx = this.#ctx;
    for (const spark of this.#sparks) {
      spark.life -= dt;
      if (spark.to && (spark.wait -= dt) < 0) {
        const pull = 1 - Math.exp(-dt * 11);
        spark.x += (spark.to.x - spark.x) * pull;
        spark.y += (spark.to.y - spark.y) * pull;
        if (Math.hypot(spark.to.x - spark.x, spark.to.y - spark.y) < 5) spark.life = 0;
      } else {
        const drag = Math.exp(-dt * 2.6);
        spark.vx *= drag;
        spark.vy = spark.vy * drag + 160 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
      }
      const x = Math.round(spark.x), y = Math.round(spark.y);
      if (spark.coin) {
        const width = [6, 4, 2, 4][Math.floor((spark.spin += dt * 16)) % 4];
        ctx.fillStyle = '#5a2d22';
        ctx.fillRect(x - width / 2 - 1, y - 4, width + 2, 8);
        ctx.fillStyle = GOLD[2];
        ctx.fillRect(x - width / 2, y - 3, width, 6);
        ctx.fillStyle = GOLD[0];
        ctx.fillRect(x - width / 2, y - 3, Math.max(1, width / 3), 4);
      } else {
        ctx.fillStyle = spark.color;
        ctx.fillRect(x, y, spark.life < 0.2 ? 1 : spark.size, spark.life < 0.2 ? 1 : spark.size);
      }
    }
    this.#sparks = this.#sparks.filter((spark) => spark.life > 0);
  }

  #drawFlash(dt) {
    if (!this.#flash) return;
    this.#ctx.globalAlpha = clamp(this.#flash.life * this.#flash.strength);
    this.#ctx.fillStyle = this.#flash.color;
    this.#ctx.fillRect(0, 0, this.#w, this.#h);
    this.#ctx.globalAlpha = 1;
    this.#flash.life -= dt * 3.4;
    if (this.#flash.life <= 0) this.#flash = null;
  }

  #drawBite(dt) {
    const bite = this.#bite;
    if (!bite) return;
    bite.age += dt;
    const { close, open } = BITE;
    const { hold } = bite;
    const shut = bite.age < close ? (bite.age / close) ** 2.4 : 1 - clamp((bite.age - close - hold) / open) ** 2;
    if (bite.age > close + hold + open) { this.#bite = null; return; }

    const ctx = this.#ctx;
    const { 'jaw-top': top, 'jaw-low': low } = this.#images;
    const x = Math.round((this.#w - JAW_W) / 2);
    const tremble = shut === 1 && !calm ? Math.round(random(-2, 2)) : 0;
    const topY = Math.round(-top.height + (bite.y - 12 - GUM.top + top.height) * shut) + tremble;
    const lowY = Math.round(this.#h + (bite.y + 12 - GUM.low - this.#h) * shut) + tremble;
    const gloom = bite.dark && bite.age < close ? 1 : shut;
    ctx.fillStyle = `rgba(4, 2, 12, ${(gloom * 0.93).toFixed(2)})`;
    ctx.fillRect(0, 0, this.#w, this.#h);
    ctx.drawImage(low, x, lowY);
    ctx.drawImage(low, 0, low.height - 1, JAW_W, 1, x, lowY + low.height, JAW_W, this.#h);
    ctx.drawImage(top, x, topY);
  }
}
