/** Efectos por delante de toda la interfaz: monedas, destellos y la mordida. */
import { calm, clamp, loadImages, random } from './images.js';

const GOLD = ['#fff6bf', '#ffdf6a', '#efb53a', '#cc8426'];
const BITE = { close: 0.28, hold: 0.55, open: 0.55 };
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

  static async create(canvas) {
    const effects = new Effects();
    effects.#canvas = canvas;
    effects.#ctx = canvas.getContext('2d');
    effects.#images = await loadImages(['jaw-top', 'jaw-low']);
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

  /** La mandíbula se cierra a la altura `y` y vuelve a abrirse. */
  bite(y) {
    this.#bite = { age: 0, y };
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
    this.#drawBite(dt);
    this.#drawFlash(dt);
    this.#drawSparks(dt);
    this.#running = this.#sparks.length > 0 || !!this.#flash || !!this.#bite;
    if (this.#running) requestAnimationFrame((next) => this.#frame(next));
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
    const { close, hold, open } = BITE;
    const shut = bite.age < close ? (bite.age / close) ** 2.4 : 1 - clamp((bite.age - close - hold) / open) ** 2;
    if (bite.age > close + hold + open) { this.#bite = null; return; }

    const ctx = this.#ctx;
    const { 'jaw-top': top, 'jaw-low': low } = this.#images;
    const x = Math.round((this.#w - JAW_W) / 2);
    const tremble = shut === 1 && !calm ? Math.round(random(-2, 2)) : 0;
    const topY = Math.round(-top.height + (bite.y - 12 - GUM.top + top.height) * shut) + tremble;
    const lowY = Math.round(this.#h + (bite.y + 12 - GUM.low - this.#h) * shut) + tremble;
    ctx.fillStyle = `rgba(4, 2, 12, ${(shut * 0.92).toFixed(2)})`;
    ctx.fillRect(0, 0, this.#w, this.#h);
    ctx.drawImage(low, x, lowY);
    ctx.drawImage(low, 0, low.height - 1, JAW_W, 1, x, lowY + low.height, JAW_W, this.#h);
    ctx.drawImage(top, x, topY);
  }
}
