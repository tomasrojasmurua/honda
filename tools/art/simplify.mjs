/**
 * Afina las mallas densas de models.py para que un teléfono las mueva sin esfuerzo.
 * Uso: node tools/art/simplify.mjs <carpeta del repositorio three.js>
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { MeshoptSimplifier: tool } = await import(resolve(process.argv[2], 'examples/jsm/libs/meshopt_simplifier.module.js'));
await tool.ready;
const FROM = '/tmp/modelos', TO = new URL('../../muestra/3d/modelos/', import.meta.url).pathname;
/** Triángulos máximos por modelo. */
const BUDGET = { globo: 15e3, tiburon: 13e3, tortuga: 16e3, farol: 15e3, buzo: 20e3, cuerpo: 20e3, monstruo: 24e3, mandibula: 13e3, arrecife: 5e3, repisa: 5e3, abismo: 5e3, coral: 4e3, esponja: 3e3, columna: 4e3, barco: 9e3 };
mkdirSync(TO, { recursive: true });

let sum = 0;
for (const file of readdirSync(FROM)) {
  const name = file.replace('.bin', ''), raw = readFileSync(`${FROM}/${file}`);
  const size = raw.readUInt32LE(0), parts = JSON.parse(raw.subarray(4, 4 + size));
  const data = raw.buffer.slice(raw.byteOffset + 4 + size, raw.byteOffset + raw.length);
  const total = parts.reduce((n, part) => n + part.at[3][1] / 3, 0);
  const blobs = [], header = [];
  let offset = 0, left = 0;
  const push = (array) => { const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad = Buffer.alloc(-b.length & 3); const at = [offset, array.length]; blobs.push(b, pad); offset += b.length + pad.length; return at; };
  for (const { at, wide, ...part } of parts) {
    const P = new Int16Array(data, ...at[0]), N = new Int8Array(data, ...at[1]), C = new Uint16Array(data, ...at[2]);
    const I = Uint32Array.from(wide ? new Uint32Array(data, ...at[3]) : new Uint16Array(data, ...at[3]));
    const count = P.length / 3, position = Float32Array.from(P, (v) => v / 32767), extra = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { extra[i * 6 + k] = N[i * 3 + k] / 127; extra[i * 6 + 3 + k] = (C[i * 3 + k] / 65535) ** 0.45; }
    const goal = Math.max(240, Math.round(I.length / 3 * Math.min(1, BUDGET[name] / total))) * 3;
    const [thin] = tool.simplifyWithAttributes(I, position, 3, extra, 6, [0.25, 0.25, 0.25, 0.5, 0.5, 0.5], null, Math.min(goal, I.length), 0.02);
    const [remap, unique] = tool.compactMesh(thin);
    const p = new Int16Array(unique * 4), n = new Int8Array(unique * 4), c = new Uint8Array(unique * 4);
    remap.forEach((to, from) => {
      if (to === 0xffffffff) return;
      for (let k = 0; k < 3; k++) { p[to * 4 + k] = P[from * 3 + k]; n[to * 4 + k] = N[from * 3 + k]; c[to * 4 + k] = Math.round(extra[from * 6 + 3 + k] * 255); }
    });
    header.push({ ...part, count: unique, at: [push(p), push(n), push(c), push(Uint16Array.from(thin))] });
    left += thin.length / 3;
    if (unique > 65535) throw new Error(`${name}/${part.name}: demasiados vértices`);
  }
  let text = JSON.stringify(header); text += ' '.repeat(-Buffer.byteLength(text) & 3);
  const head = Buffer.alloc(4); head.writeUInt32LE(Buffer.byteLength(text));
  const out = Buffer.concat([head, Buffer.from(text), ...blobs]);
  writeFileSync(`${TO}${file}`, out);
  sum += out.length;
  console.log(`${name}: ${total} → ${left} triángulos, ${Math.round(out.length / 1024)} KB`);
}
console.log(`total ${Math.round(sum / 1024)} KB`);
