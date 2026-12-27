/** Relevo MQTT de juguete para desarrollar sin internet: `npm run relay`. */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { packet, parsePublish, splitPackets } from '../src/net/mqtt.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(data) {
  const length = data.length;
  const head = length < 126 ? [0x82, length]
    : length < 65536 ? [0x82, 126, length >> 8, length & 255]
      : [0x82, 127, 0, 0, 0, 0, (length >>> 24) & 255, (length >> 16) & 255, (length >> 8) & 255, length & 255];
  return Buffer.concat([Buffer.from(head), Buffer.from(data)]);
}

/** Devuelve los mensajes completos y el resto sin leer. */
function unframe(buffer) {
  const messages = [];
  let at = 0;
  while (buffer.length - at >= 6) {
    let length = buffer[at + 1] & 127, head = 2;
    if (length === 126) { length = buffer.readUInt16BE(at + 2); head = 4; }
    else if (length === 127) { length = Number(buffer.readBigUInt64BE(at + 2)); head = 10; }
    if (buffer.length - at < head + 4 + length) break;
    const mask = buffer.subarray(at + head, at + head + 4);
    const data = Buffer.from(buffer.subarray(at + head + 4, at + head + 4 + length));
    for (let i = 0; i < length; i++) data[i] ^= mask[i % 4];
    messages.push({ op: buffer[at] & 15, data });
    at += head + 4 + length;
  }
  return { messages, rest: buffer.subarray(at) };
}

export function startRelay(port) {
  const clients = new Set();
  const retained = new Map();
  const server = createServer();
  server.on('upgrade', (request, socket) => {
    const accept = createHash('sha1').update(request.headers['sec-websocket-key'] + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: mqtt\r\n\r\n`);
    const client = { socket, topics: new Set() };
    clients.add(client);
    let raw = Buffer.alloc(0);
    let stream = new Uint8Array();
    socket.on('data', (chunk) => {
      const { messages, rest } = unframe(Buffer.concat([raw, chunk]));
      raw = rest;
      for (const { op, data } of messages) {
        if (op === 8) return socket.end();
        const split = splitPackets(Buffer.concat([stream, data]));
        stream = split.rest;
        for (const { header, body } of split.packets) handle(client, header, body);
      }
    });
    const drop = () => clients.delete(client);
    socket.on('close', drop).on('error', drop);
  });

  const send = (client, bytes) => client.socket.write(frame(bytes));
  function handle(client, header, body) {
    const kind = header >> 4;
    if (kind === 1) send(client, [0x20, 2, 0, 0]);
    if (kind === 12) send(client, [0xd0, 0]);
    if (kind === 8) {
      const topic = Buffer.from(body.slice(4, 4 + ((body[2] << 8) | body[3]))).toString();
      client.topics.add(topic);
      send(client, [0x90, 3, body[0], body[1], 0]);
      if (retained.has(topic)) send(client, packet(0x31, retained.get(topic)));
    }
    if (kind === 3) {
      const { topic, payload } = parsePublish(header, body);
      if (header & 1) payload ? retained.set(topic, body) : retained.delete(topic);
      for (const other of clients) if (other.topics.has(topic)) send(other, packet(0x30, body));
    }
  }
  server.listen(port);
  return { close: () => { for (const { socket } of clients) socket.destroy(); server.close(); } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const port of [9001, 9002]) startRelay(port);
  console.log('Relevos locales en 9001 y 9002');
}
