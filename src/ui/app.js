/** Marco de la aplicación: escala de píxel, pantallas, ventanas y avisos. */
import { unlock } from '../audio/synth.js';
import { Effects } from '../gfx/fx.js';
import { Scene } from '../gfx/scene.js';
import { h, iconButton, pulse } from './dom.js';

const MIN_W = 180, MIN_H = 300, MAX_W = 230;

class App {
  #screen = null;
  #modals = [];
  #toastTimer = 0;
  #awake = false;
  #lock = null;

  async start() {
    this.root = document.getElementById('app');
    this.stage = this.root.querySelector('main');
    this.layer = this.root.querySelector('.modals');
    this.toastBox = this.root.querySelector('.toast');
    [this.scene, this.fx] = await Promise.all([
      Scene.create(this.root.querySelector('.ocean')), Effects.create(this.root.querySelector('.fx'))]);
    this.#fit();
    addEventListener('resize', () => this.#fit());
    addEventListener('pointerdown', unlock, { passive: true });
    addEventListener('keydown', (event) => { if (event.key === 'Escape') this.back(); });
    document.addEventListener('visibilitychange', () => this.#renewLock());
    this.#trapBackButton();
  }

  /** Un píxel de arte = un número entero de píxeles reales: siempre nítido. */
  #fit() {
    const ratio = devicePixelRatio || 1;
    const real = Math.max(1, Math.floor(Math.min((innerWidth * ratio) / MIN_W, (innerHeight * ratio) / MIN_H)));
    const unit = real / ratio;
    const roomy = innerHeight / unit >= 370;
    const style = document.documentElement.style;
    style.setProperty('--p', `${unit}px`);
    // Escala del primer plano (la carta que se revela), también en píxeles enteros.
    style.setProperty('--big', `${Math.floor(real * (roomy ? 2 : 1.5)) / ratio}px`);
    this.unit = unit;
    this.bigUnit = Math.floor(real * (roomy ? 2 : 1.5)) / ratio;
    const width = Math.min(Math.ceil(innerWidth / unit), MAX_W);
    const height = Math.ceil(innerHeight / unit);
    this.root.style.width = innerWidth / unit <= MAX_W ? '100%' : `${width * unit}px`;
    this.scene.resize(width, height);
    this.fx.resize(width, height);
    this.#screen?.onresize?.();
  }

  /** Centro de un elemento en píxeles de arte. */
  locate(element) {
    const box = element.getBoundingClientRect(), frame = this.root.getBoundingClientRect();
    return { x: (box.left + box.width / 2 - frame.left) / this.unit, y: (box.top + box.height / 2 - frame.top) / this.unit };
  }

  /** Evita que el teléfono se apague mientras otros juegan. */
  keepAwake(on) {
    this.#awake = on;
    this.#renewLock();
  }

  async #renewLock() {
    if (this.#awake && !document.hidden) {
      try { this.#lock ??= await navigator.wakeLock?.request('screen'); } catch { /* batería baja o sin soporte */ }
      this.#lock?.addEventListener('release', () => { this.#lock = null; }, { once: true });
    }
    if (!this.#awake) { this.#lock?.release(); this.#lock = null; }
  }

  /** El mundo pierde el color (derrotas crueles). */
  numb(on) {
    this.root.classList.toggle('numb', on);
  }

  /** Sacude toda la pantalla. */
  shake(force = 1) {
    if (!force) return;
    this.stage.style.setProperty('--force', force);
    pulse(this.stage, 'quake');
  }

  /** El botón «atrás» del teléfono navega dentro del juego. */
  #trapBackButton() {
    const arm = () => { try { history.pushState({ hondo: true }, ''); } catch { /* vista incrustada */ } };
    arm();
    addEventListener('popstate', () => { this.back(); arm(); });
  }

  back() {
    const modal = this.#modals.at(-1);
    if (modal) { if (modal.dismissible) modal.close(); return; }
    this.#screen?.onback?.();
  }

  /** @param {{element: HTMLElement, onback?: () => void, onclose?: () => void, onresize?: () => void}} screen */
  show(screen) {
    for (const modal of [...this.#modals]) modal.close();
    this.#screen?.onclose?.();
    this.#screen = screen;
    this.stage.replaceChildren(screen.element);
    pulse(screen.element, 'enter');
  }

  /** Abre una ventana. Devuelve una función para cerrarla. */
  modal(title, content, { dismissible = true, onclose, className = '' } = {}) {
    const opener = document.activeElement;
    const close = () => {
      if (!this.#modals.includes(entry)) return;
      this.#modals = this.#modals.filter((other) => other !== entry);
      shade.remove();
      onclose?.();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
    const box = h(`section.panel.dialog${className && `.${className}`}`, { role: 'dialog', ariaModal: 'true', ariaLabel: title, tabIndex: -1 },
      h('header', {}, h('h2', {}, title), dismissible && iconButton('close', 'Cerrar', close)),
      content);
    const shade = h('div.shade', { onclick: (event) => { if (event.target === shade && dismissible) close(); } }, box);
    const entry = { close, dismissible };
    this.#modals.push(entry);
    this.layer.append(shade);
    box.focus({ preventScroll: true });
    return close;
  }

  toast(text) {
    clearTimeout(this.#toastTimer);
    this.toastBox.textContent = text;
    this.toastBox.hidden = false;
    pulse(this.toastBox, 'pop');
    this.#toastTimer = setTimeout(() => { this.toastBox.hidden = true; }, 2600);
  }
}

export const app = new App();
