/**
 * Canal de una sala: une varios relevos en uno solo, cifra con el código de la sala
 * y descarta los mensajes repetidos.
 */
import { relays } from '../config.js';
import { MqttClient } from './mqtt.js';

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin 0/O ni 1/I
export const CODE_LENGTH = 5;
const SEEN_MAX = 400;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const makeCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (byte) => ALPHABET[byte % ALPHABET.length]).join('');

/** Deja solo caracteres válidos, tolerando minúsculas y espacios. */
export const cleanCode = (input) =>
  [...String(input ?? '').toUpperCase()].filter((char) => ALPHABET.includes(char)).slice(0, CODE_LENGTH).join('');

const toBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
const fromBase64 = (value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

export async function roomSecrets(code) {
  const base = await crypto.subtle.importKey('raw', encoder.encode(code), 'PBKDF2', false, ['deriveKey', 'deriveBits']);
  const params = (salt) => ({ name: 'PBKDF2', hash: 'SHA-256', iterations: 60_000, salt: encoder.encode(salt) });
  const [key, bits] = await Promise.all([
    crypto.subtle.deriveKey(params('hondo-llave-1'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    crypto.subtle.deriveBits(params('hondo-tema-1'), base, 96),
  ]);
  const topic = Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { key, topic: `hondo/1/${topic}` };
}

/** @param {string} body JSON ya serializado. */
export async function seal(key, body) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(body));
  return `${toBase64(iv)}.${toBase64(new Uint8Array(data))}`;
}

export async function unseal(key, payload) {
  const [iv, data] = payload.split('.').map(fromBase64);
  return JSON.parse(decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)));
}

export class Channel extends EventTarget {
  #clients = [];
  #key;
  #seen = new Set();
  #outbox = Promise.resolve();

  static async open(code) {
    const channel = new Channel();
    const { key, topic } = await roomSecrets(code);
    channel.#key = key;
    channel.#clients = relays().map((url) => new MqttClient(url, topic, {
      onMessage: (payload, retained) => channel.#receive(payload, retained),
      onStatus: () => channel.dispatchEvent(new Event('status')),
    }));
    return channel;
  }

  get connected() {
    return this.#clients.some((client) => client.connected);
  }

  /** Envía a toda la sala. `retain` guarda el último estado para quien llegue después. */
  send(message, { retain = false } = {}) {
    const envelope = { ...message, mid: crypto.getRandomValues(new Uint32Array(2)).join('-') };
    this.#remember(envelope.mid);
    const body = JSON.stringify(envelope); // ahora: el objeto puede cambiar antes de cifrarse
    this.#outbox = this.#outbox.then(async () => {
      const payload = await seal(this.#key, body);
      for (const client of this.#clients) client.publish(payload, retain);
    });
    return this.#outbox;
  }

  /** Borra el estado guardado en los relevos. */
  forget() {
    this.#outbox = this.#outbox.then(() => {
      for (const client of this.#clients) client.publish('', true);
    });
  }

  wake() {
    for (const client of this.#clients) client.wake();
  }

  close() {
    this.#outbox.then(() => { for (const client of this.#clients) client.close(); });
  }

  #remember(id) {
    this.#seen.add(id);
    if (this.#seen.size > SEEN_MAX) this.#seen.delete(this.#seen.values().next().value);
  }

  async #receive(payload, retained) {
    if (!payload) return;
    let message;
    try {
      message = await unseal(this.#key, payload);
    } catch {
      return; // ajeno o dañado
    }
    if (this.#seen.has(message.mid)) return;
    this.#remember(message.mid);
    this.dispatchEvent(new CustomEvent('message', { detail: { message, retained } }));
  }
}
