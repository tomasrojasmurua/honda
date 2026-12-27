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
  if (context.state === 'suspended') context.resume();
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

const run = (notes, step, options) => notes.forEach((n, i) => tone(note(n), { at: i * step, ...options }));

const EFFECTS = {
  tap: () => tone(note(12), { time: 0.05, gain: 0.07 }),
  flip: () => hiss({ time: 0.09, from: 2600, to: 900, gain: 0.16 }),
  /** Cada especie nueva suena más arriba: se oye crecer la tensión. */
  catch: (depth = 1) => run([[0, 3, 5, 7, 10, 12, 15, 17, 19][depth] + 12, [0, 3, 5, 7, 10, 12, 15, 17, 19][depth] + 19], 0.07, { gain: 0.1 }),
  rival: () => tone(note(7), { time: 0.05, type: 'triangle', gain: 0.1 }),
  pearl: () => run([24, 28, 31, 36], 0.05, { type: 'triangle', time: 0.16, gain: 0.14 }),
  bubble: () => run([12, 17, 24], 0.06, { type: 'sine', time: 0.1, slide: 1.5, gain: 0.2 }),
  current: () => hiss({ time: 0.7, from: 300, to: 1900, gain: 0.3 }),
  octopus: () => run([10, 6, 2, -2], 0.08, { time: 0.13, slide: 0.8, gain: 0.1 }),
  lost: () => { run([7, 3, -2, -9], 0.12, { type: 'sawtooth', time: 0.24, slide: 0.7, gain: 0.12 }); hiss({ time: 0.6, from: 900, to: 120, gain: 0.35 }); },
  safe: () => run([12, 16, 19, 24], 0.07, { time: 0.14, gain: 0.1 }),
  chest: () => run([12, 19, 24, 28, 31, 36], 0.07, { time: 0.2, gain: 0.1 }),
  sonar: () => { tone(note(26), { type: 'sine', time: 0.7, gain: 0.2 }); tone(note(26), { at: 0.35, type: 'sine', time: 0.6, gain: 0.07 }); },
  dive: () => { hiss({ time: 0.8, from: 2400, to: 200, gain: 0.3 }); run([12, 7, 3], 0.1, { type: 'triangle', time: 0.2 }); },
  tick: () => tone(note(24), { time: 0.03, gain: 0.05 }),
  win: () => run([12, 16, 19, 24, 19, 24, 28, 31], 0.11, { time: 0.22, gain: 0.11 }),
  emote: () => run([19, 24], 0.06, { type: 'triangle', gain: 0.12 }),
};

export function play(name, value) {
  if (store.sound && context?.state === 'running') EFFECTS[name](value);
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
