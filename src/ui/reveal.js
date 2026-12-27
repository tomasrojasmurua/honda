/**
 * El momento del juego: sacar una carta. Sube desde lo profundo, tiembla, amaga y se da vuelta.
 * Si sirve, la criatura salta fuera en un estallido de oro. Si se repite, las dos iguales
 * se encuentran: cuanto más improbable era, más largo y cruel es el momento.
 */
import { buzz, duck, play, riser } from '../audio/synth.js';
import { DRAW, LOSS, hasFeint, suspense } from '../core/timing.js';
import { calm } from '../gfx/images.js';
import { app } from './app.js';
import { bigCard, cardIndex, fill, h, heroOf, wait } from './dom.js';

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
    delete this.#host.dataset.cruel;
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
    else await this.#celebrate(card, outcome, depth, purse);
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

  /** La figura salta fuera de la carta y se va con el buzo. Cuanto más vale, más grande el estallido. */
  async #celebrate(card, outcome, depth, purse) {
    const { flash, colors } = TONES[outcome];
    const center = app.locate(this.#host);
    const quick = this.#rate < 0.3;
    const worth = Math.min(1, (typeof card === 'number' ? card : outcome === 'good' ? 9 : 5) / 12);
    const power = quick ? 0.2 : 0.35 + worth * 0.7 + depth * 0.12;
    const big = outcome === 'good' && worth >= 0.75;
    this.#host.dataset.tone = outcome;
    this.tag.hidden = false;
    this.tag.classList.toggle('huge', big);
    const hero = heroOf(card);
    this.lift.after(hero);
    app.fx.flash(flash, 0.25 + worth * 0.3 + depth * 0.04);
    app.fx.sparks(center.x, center.y, Math.round(50 * power), colors, 180 + depth * 24 + worth * 80);
    if (outcome === 'good') app.fx.coins(center.x, center.y, Math.round(4 + 20 * power * worth), purse());
    play(outcome === 'good' ? 'catch' : outcome === 'saved' ? 'bubble' : 'pearl', depth);
    if (big && !quick) { play('jackpot'); app.shake(0.5 + depth * 0.1); }
    buzz(big ? [30, 30, 60] : [18, 30, 26 + depth * 4]);
    this.#animate(this.shiver, [{ transform: 'scale(1.28)' }, { transform: 'scale(.96)', offset: 0.5 }, { transform: 'none' }], 320);
    const leap = 1.22 + worth * 0.4;
    this.#animate(hero, [
      { transform: 'none' }, { transform: `translateY(-16%) scale(${leap + 0.2}) rotate(-5deg)`, offset: 0.3 },
      { transform: `translateY(-7%) scale(${leap}) rotate(3deg)`, offset: 0.55 }, { transform: `translateY(-9%) scale(${leap})` },
    ], DRAW.show * 0.8);
    await this.#time(DRAW.show);
    this.tag.hidden = true;
    delete this.#host.dataset.tone;
    this.#animate(hero, [{ transform: `translateY(-9%) scale(${leap})`, opacity: 1 }, { transform: 'translateY(12%) scale(.3)', opacity: 0.2 }], DRAW.fly, 'ease-in');
    await this.#animate(this.lift, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(75%) scale(.2)', opacity: 0 }], DRAW.fly, 'ease-in');
    this.clear();
  }

  /** Silencio. Todos ya lo vieron. */
  async #dread() {
    this.#host.dataset.tone = 'bust';
    play('dread');
    duck(2);
    buzz(140);
    await this.#animate(this.shiver, [{ transform: 'none' }, { transform: 'scale(1.12)' }], DRAW.show + DRAW.fly, 'linear');
  }

  /**
   * Las dos iguales se encuentran frente a frente, y se quiebran.
   * @param {{card: number, cruel: 0 | 1 | 2, copies: number, of: number, twin: {x: number, y: number}, rate: number}} loss
   */
  async doom({ card, cruel, copies, of, twin, rate }) {
    this.#rate = rate;
    const { meet, hold, shatter } = LOSS[cruel];
    const center = app.locate(this.#host);
    const mate = h('div.mate', {}, bigCard(card));
    const title = h('b', {}, cruel === 2 ? `¿¡Un par de ${card}!?` : `Par de ${card}`);
    const odds = cruel > 0 && h('span', {}, `${copies === 1 ? 'Quedaba 1' : `Quedaban ${copies}`} entre ${of}`);
    const verdict = h('div.verdict', { hidden: true }, title, odds);
    this.#host.append(mate, verdict);
    this.#host.dataset.tone = 'doom';
    this.#host.dataset.cruel = cruel;
    play('meet', cruel);
    const start = `translate(${(twin.x - center.x) * app.unit}px, ${(twin.y - center.y) * app.unit}px) scale(.22)`;
    this.#animate(this.lift, [{ transform: 'none' }, { transform: 'translate(36%, -9%) scale(.62) rotate(5deg)' }], meet, 'ease-in-out');
    await this.#animate(mate, [{ transform: start }, { transform: 'translate(-36%, -9%) scale(.62) rotate(-5deg)' }], meet, 'ease-in-out');

    verdict.hidden = false;
    app.shake(0.4 + cruel * 0.5);
    app.fx.flash('#ff2030', 0.35 + cruel * 0.12);
    buzz([60, 40, 60]);
    if (cruel === 2 && rate > 0.3) play('flatline');
    // Se acercan muy lento mientras todos entienden lo que pasó.
    const creep = (side) => [{ transform: `translate(${side * 36}%, -9%) scale(.62) rotate(${side * 5}deg)` },
      { transform: `translate(${side * 31}%, -9%) scale(${0.66 + cruel * 0.04}) rotate(${side * 2}deg)` }];
    this.#animate(this.lift, creep(1), hold, 'linear');
    await this.#animate(mate, creep(-1), hold, 'linear');

    play('shatter');
    if (cruel > 0) app.shake(1.2);
    buzz([90, 30, 40]);
    if (rate > 0.3) {
      const scale = 0.66 * app.bigUnit / app.unit;
      const reach = 0.31 * 64 * app.bigUnit / app.unit;
      for (const side of [-1, 1]) app.fx.shatter(cardIndex(card), center.x + side * reach, center.y - 8, scale, 0.8 + cruel * 0.4);
    }
    this.lift.remove();
    mate.remove();
    await this.#time(shatter);
  }

  /** Golpe de texto a pantalla: ×2, +84… con un nombre debajo. */
  async slam(text, ms, rate, caption = '') {
    this.#rate = rate;
    const word = h(`b.slam${text.length > 2 ? '.wide' : ''}`, {}, text);
    fill(this.#host, h('div.rays'), word, caption && h('span.zone', {}, caption));
    this.#host.dataset.tone = 'good';
    const center = app.locate(this.#host);
    app.fx.flash('#ffe48f', 0.5);
    app.fx.sparks(center.x, center.y, rate < 0.3 ? 10 : 90, TONES.good.colors, 340);
    app.shake(rate < 0.3 ? 0 : 1);
    this.#animate(word, [{ transform: 'scale(4)', opacity: 0 }, { transform: 'scale(.86)', opacity: 1, offset: 0.35 }, { transform: 'none' }], 380);
    await this.#time(ms);
    this.clear();
  }
}
