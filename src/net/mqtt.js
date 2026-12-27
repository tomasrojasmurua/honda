/**
 * Cliente MQTT 3.1.1 mínimo sobre WebSocket: conectar, suscribir y publicar con QoS 0.
 * Se reconecta solo. Sin dependencias.
 */
const CONNECT = 0x10, CONNACK = 2, PUBLISH = 3, SUBSCRIBE = 0x82, PINGREQ = 0xc0;
const KEEP_ALIVE = 25;
const MAX_BACKOFF = 8000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function lengthBytes(length) {
  const out = [];
  do {
    const byte = length % 128;
    length = Math.floor(length / 128);
    out.push(length ? byte | 128 : byte);
  } while (length);
  return out;
}

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
};

const text = (value) => {
  const bytes = encoder.encode(value);
  return concat([bytes.length >> 8, bytes.length & 255], bytes);
};

export const packet = (header, ...body) => {
  const payload = concat(...body);
  return concat([header], lengthBytes(payload.length), payload);
};

/** Separa los paquetes completos de un flujo de bytes. */
export function splitPackets(buffer) {
  const packets = [];
  let start = 0;
  while (start + 2 <= buffer.length) {
    let length = 0, shift = 1, cursor = start + 1, byte;
    do {
      if (cursor >= buffer.length) return { packets, rest: buffer.slice(start) };
      byte = buffer[cursor++];
      length += (byte & 127) * shift;
      shift *= 128;
    } while (byte & 128);
    if (cursor + length > buffer.length) break;
    packets.push({ header: buffer[start], body: buffer.slice(cursor, cursor + length) });
    start = cursor + length;
  }
  return { packets, rest: buffer.slice(start) };
}

export function parsePublish(header, body) {
  const size = (body[0] << 8) | body[1];
  const offset = 2 + size + ((header & 6) ? 2 : 0);
  return { topic: decoder.decode(body.slice(2, 2 + size)), payload: decoder.decode(body.slice(offset)), retained: !!(header & 1) };
}

export class MqttClient {
  #url; #topic; #handlers;
  #socket = null;
  #pending = new Uint8Array();
  #ping = 0; #retry = 0;
  #backoff = 500;
  #closed = false;
  connected = false;

  /** @param {{onMessage: (payload: string, retained: boolean) => void, onStatus: () => void}} handlers */
  constructor(url, topic, handlers) {
    this.#url = url;
    this.#topic = topic;
    this.#handlers = handlers;
    this.#open();
  }

  publish(payload, retain = false) {
    if (!this.connected || this.#socket.readyState !== WebSocket.OPEN) return false;
    this.#socket.send(packet(0x30 | (retain ? 1 : 0), text(this.#topic), encoder.encode(payload)));
    return true;
  }

  /** Revisa la conexión ya, sin esperar el próximo reintento (al volver de segundo plano). */
  wake() {
    if (this.#closed || this.connected) return;
    this.#backoff = 500;
    this.#open();
  }

  close() {
    this.#closed = true;
    clearTimeout(this.#retry);
    const socket = this.#socket;
    // Da tiempo a que salga el último mensaje.
    setTimeout(() => socket?.close(), 300);
  }

  #open() {
    clearTimeout(this.#retry);
    this.#detach();
    let socket;
    try {
      socket = new WebSocket(this.#url, 'mqtt');
    } catch {
      return this.#scheduleRetry();
    }
    this.#socket = socket;
    this.#pending = new Uint8Array();
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      const id = `hondo${crypto.getRandomValues(new Uint32Array(2)).join('')}`.slice(0, 22);
      socket.send(packet(CONNECT, text('MQTT'), [4, 2, 0, KEEP_ALIVE * 2], text(id)));
    };
    socket.onmessage = ({ data }) => this.#receive(new Uint8Array(data));
    socket.onclose = () => { this.#detach(); this.#scheduleRetry(); };
  }

  #detach() {
    clearInterval(this.#ping);
    if (this.#socket) {
      this.#socket.onopen = this.#socket.onmessage = this.#socket.onclose = null;
      this.#socket.close();
      this.#socket = null;
    }
    this.#setConnected(false);
  }

  #scheduleRetry() {
    if (this.#closed) return;
    this.#retry = setTimeout(() => this.#open(), this.#backoff * (0.7 + Math.random() * 0.6));
    this.#backoff = Math.min(this.#backoff * 2, MAX_BACKOFF);
  }

  #setConnected(value) {
    if (this.connected === value) return;
    this.connected = value;
    this.#handlers.onStatus();
  }

  #receive(bytes) {
    const { packets, rest } = splitPackets(concat(this.#pending, bytes));
    this.#pending = rest;
    for (const { header, body } of packets) {
      const kind = header >> 4;
      if (kind === CONNACK && body[1] === 0) this.#subscribe();
      if (kind === PUBLISH) {
        const message = parsePublish(header, body);
        this.#handlers.onMessage(message.payload, message.retained);
      }
    }
  }

  #subscribe() {
    this.#backoff = 500;
    this.#socket.send(packet(SUBSCRIBE, [0, 1], text(this.#topic), [0]));
    this.#ping = setInterval(() => {
      if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(new Uint8Array([PINGREQ, 0]));
    }, KEEP_ALIVE * 1000);
    this.#setConnected(true);
  }
}
