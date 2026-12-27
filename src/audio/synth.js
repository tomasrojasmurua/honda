/** Sonido 100 % sintetizado: efectos breves y una música ambiental que se oscurece al bajar. */
import { store } from '../store.js';

const note = (semitones) => 220 * 2 ** (semitones / 12);
const CHORDS = [[0, 7, 12, 15, 19], [-4, 3, 8, 12, 15], [-7, 5, 8, 12, 17], [-2, 5, 10, 14, 17]];
const PATTERN = [0, 2, 3, 1, 4, 2, 3, 1];
const BEAT = 0.34;

let context, master, musicBus, filter, noise;
let nextBeat = 0, beat = 0, scheduler = 0;

/** Los navegadores solo permiten audio tras un toque: llamar desde un gesto. */
export function unlock() {
  if (!context) {
    const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2200;
    musicBus = context.createGain();
    musicBus.gain.value = 0;
    filter.connect(musicBus).connect(master);
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state !== 'running') context.resume(); // iOS usa también «interrupted»
  updateMusic();
}

function tone(freq, { at = 0, time = 0.12, type = 'square', gain = 0.12, slide = 0, out = master } = {}) {
  const start = context.currentTime + at;
  const osc = context.createOscillator();
  const env = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, start + time);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, start + time);
  osc.connect(env).connect(out);
  osc.start(start);
  osc.stop(start + time + 0.02);
}

function hiss({ at = 0, time = 0.2, from = 800, to = 800, gain = 0.15 } = {}) {
  const start = context.currentTime + at;
  const source = context.createBufferSource();
  const band = context.createBiquadFilter();
  const env = context.createGain();
  source.buffer = noise;
  source.loop = true;
  band.type = 'bandpass';
  band.frequency.setValueAtTime(from, start);
  band.frequency.exponentialRampToValueAtTime(to, start + time);
  env.gain.setValueAtTime(gain, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + time);
  source.connect(band).connect(env).connect(master);
  source.start(start);
  source.stop(start + time);
}

/** Arpegio: una nota cada `step` segundos, desde `at0`. */
const run = (notes, step, { at0 = 0, ...options } = {}) =>
  notes.forEach((n, i) => tone(note(n), { at: at0 + i * step, ...options }));

const EFFECTS = {
  tap: () => tone(note(12), { time: 0.05, gain: 0.07 }),
  flip: () => hiss({ time: 0.09, from: 2600, to: 900, gain: 0.16 }),
  /** Cada especie nueva suena más arriba y con más cuerpo: se oye crecer la racha. */
  catch: (depth = 0) => {
    const root = [0, 2, 4, 5, 7, 9, 11, 12][Math.min(depth, 7)] + 7;
    run([root, root + 4, root + 7, root + 12], 0.045, { gain: 0.1, time: 0.16 });
    tone(note(root + 12), { at: 0.18, time: 0.6, type: 'triangle', gain: 0.18 });
    tone(note(root - 12), { time: 0.35, type: 'triangle', gain: 0.24, slide: 0.6 });
    if (depth > 2) run([root + 16, root + 19, root + 24], 0.05, { at0: 0.24, time: 0.2, gain: 0.07 });
    hiss({ time: 0.3, from: 5000, to: 9000, gain: 0.07 });
  },
  tier: () => {
    run([12, 16, 19, 24, 28, 31, 36], 0.05, { time: 0.3, gain: 0.1 });
    [12, 19, 24].forEach((n) => tone(note(n), { at: 0.36, time: 0.8, type: 'triangle', gain: 0.14 }));
    tone(note(-24), { time: 0.5, type: 'triangle', gain: 0.4, slide: 0.5 });
  },
  coin: () => tone(note(31 + Math.random() * 3), { time: 0.05, gain: 0.045 }),
  feint: () => { hiss({ time: 0.12, from: 1800, to: 600, gain: 0.12 }); tone(note(-5), { time: 0.3, type: 'triangle', gain: 0.2, slide: 0.7 }); },
  /** El instante antes del desastre: casi nada, muy grave. */
  dread: () => {
    tone(note(-24), { time: 1.1, type: 'sawtooth', gain: 0.16, slide: 0.8 });
    tone(note(-23), { time: 1.1, type: 'sawtooth', gain: 0.12, slide: 0.78 });
    tone(note(25), { time: 0.9, type: 'sine', gain: 0.05 });
  },
  /** Las dos iguales se reconocen. Más cruel, más grave y disonante. */
  meet: (cruel = 0) => {
    [0, 1, 6].slice(0, 2 + (cruel > 0)).forEach((n) => tone(note(-12 - cruel * 5 + n), { time: 0.7 + cruel * 0.5, type: 'sawtooth', gain: 0.1 }));
    hiss({ time: 0.4, from: 200, to: 1600, gain: 0.16 });
  },
  /** El corazón se detiene. */
  flatline: () => {
    [0, 0.34, 0.78].forEach((at) => tone(note(-26), { at, time: 0.2, type: 'sine', gain: 0.55, slide: 0.6 }));
    tone(note(19), { at: 1.05, time: 1.5, type: 'sine', gain: 0.085 });
  },
  shatter: () => {
    hiss({ time: 0.5, from: 7000, to: 1500, gain: 0.5 });
    for (let i = 0; i < 9; i++) tone(note(30 + Math.random() * 18), { at: i * 0.045, time: 0.12, type: 'triangle', gain: 0.08 });
    tone(note(-20), { time: 0.4, type: 'triangle', gain: 0.4, slide: 0.4 });
  },
  stare: () => { tone(note(-31), { time: 1.3, type: 'sawtooth', gain: 0.3, slide: 1.5 }); hiss({ time: 1, from: 90, to: 300, gain: 0.4 }); },
  grief: () => run([12, 11, 7, 3, 0], 0.32, { type: 'triangle', time: 0.7, gain: 0.13 }),
  /** Golpe extra para las cartas grandes. */
  jackpot: () => { tone(note(-19), { time: 0.55, type: 'triangle', gain: 0.5, slide: 0.5 }); run([19, 24, 28, 31], 0.05, { at0: 0.1, time: 0.24, gain: 0.08 }); },
  legend: () => { run([12, 16, 19, 24, 28, 31, 36, 40], 0.09, { time: 0.4, gain: 0.1 }); [0, 7, 12, 16].forEach((n) => tone(note(n), { at: 0.75, time: 1.4, type: 'triangle', gain: 0.12 })); },
  chomp: () => {
    hiss({ time: 0.5, from: 1400, to: 70, gain: 0.8 });
    tone(note(-14), { time: 0.7, type: 'sawtooth', gain: 0.35, slide: 0.25 });
    tone(note(-26), { time: 0.9, type: 'triangle', gain: 0.6, slide: 0.4 });
    run([1, -2, -6, -11], 0.17, { at0: 0.55, type: 'sawtooth', time: 0.3, slide: 0.8, gain: 0.09 });
  },
  plunge: () => { hiss({ time: 0.7, from: 1500, to: 160, gain: 0.32 }); tone(note(-5), { time: 0.6, type: 'triangle', gain: 0.22, slide: 0.45 }); },
  rise: () => { hiss({ time: 1.1, from: 250, to: 2600, gain: 0.26 }); run([0, 4, 7, 12, 16, 19, 24], 0.12, { type: 'triangle', time: 0.24, gain: 0.13 }); },
  thump: () => { tone(note(-26), { time: 0.16, type: 'sine', gain: 0.55, slide: 0.6 }); tone(note(-27), { at: 0.17, time: 0.18, type: 'sine', gain: 0.38, slide: 0.6 }); },
  pearl: () => run([24, 28, 31, 36], 0.05, { type: 'triangle', time: 0.16, gain: 0.14 }),
  bubble: () => run([12, 17, 24], 0.06, { type: 'sine', time: 0.1, slide: 1.5, gain: 0.2 }),
  current: () => hiss({ time: 0.7, from: 300, to: 1900, gain: 0.3 }),
  octopus: () => run([10, 6, 2, -2], 0.08, { time: 0.13, slide: 0.8, gain: 0.1 }),
  safe: () => run([12, 16, 19, 24], 0.07, { time: 0.14, gain: 0.1 }),
  chest: () => run([12, 19, 24, 28, 31, 36], 0.07, { time: 0.2, gain: 0.1 }),
  shuffle: () => { for (let i = 0; i < 9; i++) hiss({ at: i * 0.1, time: 0.08, from: 2800 - i * 120, to: 1200, gain: 0.2 }); },
  dive: () => { hiss({ time: 0.8, from: 2400, to: 200, gain: 0.3 }); run([12, 7, 3], 0.1, { type: 'triangle', time: 0.2 }); },
  win: () => run([12, 16, 19, 24, 19, 24, 28, 31], 0.11, { time: 0.22, gain: 0.11 }),
  emote: () => run([19, 24], 0.06, { type: 'triangle', gain: 0.12 }),
};

export function play(name, value) {
  if (store.sound && context?.state === 'running') EFFECTS[name](value);
}

/** Redoble que sube mientras tiembla la carta; la música se aparta. */
export function riser(seconds, depth) {
  if (!store.sound || context?.state !== 'running') return;
  const beats = Math.max(3, Math.round(seconds * (7 + depth)));
  for (let i = 0; i < beats; i++) {
    const at = seconds * (1 - (1 - i / beats) ** 1.5);
    tone(note(-22 + i * 0.4), { at, time: 0.09, type: 'triangle', gain: 0.14 + 0.2 * (i / beats) });
  }
  tone(note(-12 + depth), { time: seconds, type: 'sawtooth', gain: 0.03 + depth * 0.006, slide: 2 });
  duck(seconds + 0.5);
}

/** Baja la música por unos segundos. */
export function duck(seconds) {
  if (!store.music || !context) return;
  const now = context.currentTime;
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setTargetAtTime(0.1, now, 0.08);
  musicBus.gain.setTargetAtTime(0.55, now + seconds, 0.5);
}

let pulseTimer = 0;
/** Latido mientras decides. level 0 lo apaga; más alto, más rápido. */
export function heartbeat(level) {
  clearInterval(pulseTimer);
  if (level < 1) return;
  const beat = () => { if (!document.hidden) { play('thump'); if (level > 1) buzz(9); } };
  beat();
  pulseTimer = setInterval(beat, [1150, 900, 680][Math.min(level, 3) - 1]);
}

export function buzz(pattern) {
  if (store.buzz) navigator.vibrate?.(pattern);
}

/** 0 = superficie, 1 = fondo. */
export function setDepth(depth) {
  filter?.frequency.setTargetAtTime(2200 - depth * 1500, context.currentTime, 0.8);
}

export function updateMusic() {
  if (!context) return;
  const on = store.music && !document.hidden;
  musicBus.gain.setTargetAtTime(on ? 0.55 : 0, context.currentTime, 0.3);
  if (on && !scheduler) {
    nextBeat = context.currentTime + 0.1;
    scheduler = setInterval(schedule, 120);
  } else if (!on && scheduler) {
    clearInterval(scheduler);
    scheduler = 0;
  }
}

function schedule() {
  while (nextBeat < context.currentTime + 0.4) {
    const chord = CHORDS[Math.floor(beat / 16) % CHORDS.length];
    const at = nextBeat - context.currentTime;
    if (at >= 0) {
      const voice = chord[PATTERN[beat % 8]];
      if (beat % 16 < 13) tone(note(voice + 12), { at, time: 0.5, type: 'triangle', gain: 0.075, out: filter });
      if (beat % 8 === 0) tone(note(chord[0] - 12), { at, time: 2.2, type: 'triangle', gain: 0.15, out: filter });
      if (beat % 16 === 6) tone(note(chord[4] + 12), { at, time: 1.4, type: 'sine', gain: 0.06, out: filter });
    }
    nextBeat += BEAT;
    beat += 1;
  }
}

document.addEventListener('visibilitychange', updateMusic);
