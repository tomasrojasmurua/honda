/**
 * El momento del juego: sacar una carta. Sube desde lo profundo, tiembla, amaga y se da vuelta.
 * Si sirve, estalla en oro. Si se repite, todo se detiene… y se parte.
 */
import { buzz, play, riser } from '../audio/synth.js';
import { DRAW, hasFeint, suspense } from '../core/timing.js';
import { calm } from '../gfx/images.js';
import { app } from './app.js';
import { bigCard, h, wait } from './dom.js';

const TONES = {
  good: { flash: '#fff0a0', colors: ['#fff6bf', '#ffdf6a', '#efb53a', '#ff9a66'] },
  special: { flash: '#ffc0e0', colors: ['#ffffff', '#f58aa0', '#cf87e8', '#7be3c2'] },
  saved: { flash: '#c8fff0', colors: ['#ffffff', '#c8fff0', '#7be3c2', '#4fc3e8'] },
};

export class Reveal {
  #host; #rate = 1;

  /** @param {HTMLElement} host Contenedor centrado en la acción. */
  constructor(host) {
    this.#host = host;
  }

  clear() {
    this.#host.replaceChildren();
    delete this.#host.dataset.tone;
  }

  #time = (ms) => wait(ms * this.#rate);

  #animate(element, frames, ms, easing = 'ease-out') {
    const duration = Math.max(1, ms * this.#rate);
    const { finished } = element.animate(frames, { duration, easing, fill: 'forwards' });
    // Con la pantalla apagada el navegador congela las animaciones: el reloj manda.
    return Promise.race([finished.catch(() => {}), wait(duration + 250)]);
  }

  /**
   * @param {object} draw
   * @param {import('../core/cards.js').Card} draw.card
   * @param {'good' | 'special' | 'saved' | 'bust'} draw.outcome
   * @param {number} draw.depth Especies que ya tenía: marca el suspenso.
   * @param {string} draw.label Lo que gana, en grande.
   * @param {{x: number, y: number}} draw.from Dónde está el mazo, en píxeles de arte.
   * @param {number} draw.rate
   * @param {() => {x: number, y: number}} draw.purse Hacia dónde vuelan las monedas.
   * @param {() => void} draw.onshow Momento exacto en que se ve la carta.
   */
  async play({ card, outcome, depth, label, from, rate, purse, onshow }) {
    this.#rate = rate;
    const face = bigCard(card), cover = h('div.back');
    this.spin = h('div.spin', {}, cover);
    this.shiver = h('div.shiver', {}, this.spin);
    this.lift = h('div.lift', {}, this.shiver);
    this.tag = h('b.gain', { hidden: true }, label);
    this.#host.replaceChildren(h('div.rays'), this.lift, this.tag);
    this.#host.dataset.tone = 'tense';

    const center = app.locate(this.#host);
    const start = `translate(${(from.x - center.x) * app.unit}px, ${(from.y - center.y) * app.unit}px)`;
    await this.#animate(this.lift, [
      { transform: `${start} scale(.22)` }, { transform: `${start} translateY(-12%) scale(.26)`, offset: 0.2 },
      { transform: 'translateY(-6%) scale(1.04)', offset: 0.85 }, { transform: 'none' },
    ], DRAW.rise);
    await this.#suspense(depth, cover, face);

    onshow();
    if (outcome === 'bust') await this.#dread();
    else await this.#celebrate(outcome, depth, purse);
  }

  async #suspense(depth, cover, face) {
    const time = suspense(depth);
    const force = calm ? 0 : 0.6 + depth * 0.45;
    riser(time * this.#rate / 1000, depth);
    buzz(depth > 2 ? [10, 70, 14, 60, 18, 50, 24] : 10);
    const shakes = Array.from({ length: 12 }, (_, i) => {
      const reach = force * (i / 12) * (i % 2 ? 1 : -1);
      return { transform: `translate(${reach}%, ${reach * 0.5}%) rotate(${reach * 0.7}deg)` };
    });
    await this.#animate(this.shiver, [...shakes, { transform: 'none' }], time, 'linear');
    if (hasFeint(depth)) { // amaga: casi se ve, y no
      play('feint');
      await this.#animate(this.spin, [{ transform: 'none' }, { transform: 'scaleX(.18) skewY(4deg)', offset: 0.45 }, { transform: 'none' }], DRAW.feint, 'ease-in-out');
    }
    play('flip');
    await this.#animate(this.spin, [{ transform: 'none' }, { transform: 'scaleX(0) scaleY(1.06)' }], DRAW.flip / 2, 'ease-in');
    cover.replaceWith(face);
    await this.#animate(this.spin, [{ transform: 'scaleX(0) scaleY(1.06)' }, { transform: 'none' }], DRAW.flip / 2);
  }

  async #celebrate(outcome, depth, purse) {
    const { flash, colors } = TONES[outcome];
    const center = app.locate(this.#host);
    const power = this.#rate < 0.3 ? 0.2 : 0.6 + depth * 0.14;
    this.#host.dataset.tone = outcome;
    this.tag.hidden = false;
    app.fx.flash(flash, 0.35 + depth * 0.06);
    app.fx.sparks(center.x, center.y, Math.round(46 * power), colors, 190 + depth * 26);
    if (outcome === 'good') app.fx.coins(center.x, center.y, Math.round(14 * power), purse());
    play(outcome === 'good' ? 'catch' : outcome === 'saved' ? 'bubble' : 'pearl', depth);
    buzz([18, 30, 26 + depth * 4]);
    this.#animate(this.shiver, [{ transform: 'scale(1.28)' }, { transform: 'scale(.96)', offset: 0.5 }, { transform: 'none' }], 320);
    await this.#time(DRAW.show);
    this.tag.hidden = true;
    delete this.#host.dataset.tone;
    await this.#animate(this.lift, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(75%) scale(.2)', opacity: 0 }], DRAW.fly, 'ease-in');
    this.clear();
  }

  /** Silencio. Todos ya lo vieron. */
  async #dread() {
    this.#host.dataset.tone = 'bust';
    play('dread');
    buzz(140);
    await this.#animate(this.shiver, [{ transform: 'none' }, { transform: 'scale(1.12)' }], DRAW.show + DRAW.fly, 'linear');
  }

  /** La carta repetida se parte en dos y cae. */
  crack() {
    const card = this.spin?.firstElementChild;
    if (!card) return;
    play('crack');
    const halves = ['left', 'right'].map((side) => {
      const half = card.cloneNode();
      half.classList.add('half', side);
      return half;
    });
    this.spin.replaceChildren(...halves);
    halves.forEach((half, i) => {
      const side = i ? 1 : -1;
      this.#animate(half, [{ transform: 'none' }, { transform: `translate(${side * 6}%, -4%) rotate(${side * 4}deg)`, offset: 0.25 },
        { transform: `translate(${side * 60}%, 140%) rotate(${side * 70}deg)`, opacity: 0 }], 800, 'ease-in');
    });
  }

  /** Golpe de texto a pantalla: ×2, ×3, ×4. */
  async slam(text, ms, rate) {
    this.#rate = rate;
    const word = h('b.slam', {}, text);
    this.#host.replaceChildren(h('div.rays'), word);
    this.#host.dataset.tone = 'good';
    const center = app.locate(this.#host);
    app.fx.flash('#ffe48f', 0.6);
    app.fx.sparks(center.x, center.y, rate < 0.3 ? 10 : 90, TONES.good.colors, 340);
    app.shake(rate < 0.3 ? 0 : 1);
    this.#animate(word, [{ transform: 'scale(4)', opacity: 0 }, { transform: 'scale(.86)', opacity: 1, offset: 0.35 }, { transform: 'none' }], 380);
    await this.#time(ms);
    this.clear();
  }
}
