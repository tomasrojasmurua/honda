import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('el modo sin conexión guarda todos los archivos del juego', () => {
  const listed = new Set([...readFileSync('sw.js', 'utf8').matchAll(/'((?:src|assets)\/[^']+)'/g)].map((match) => match[1]));
  const real = [...globSync('src/**/*.js'), ...globSync('assets/*')].map((path) => path.replaceAll('\\', '/'));
  assert.deepEqual([...listed].sort(), real.sort());
});
