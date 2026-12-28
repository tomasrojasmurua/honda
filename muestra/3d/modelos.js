/** Carga las esculturas generadas por tools/art/models.py. */
import * as T from './vendor/three.min.js';

const buffers = new Map();
const fetchModel = (name) => {
  if (!buffers.has(name)) buffers.set(name, fetch(new URL(`modelos/${name}.bin`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then(read));
  return buffers.get(name);
};

function read(buffer) {
  const size = new DataView(buffer).getUint32(0, true);
  const parts = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const base = 4 + size;
  return parts.map(({ at, center, half, count, ...part }) => {
    const packed = new Int16Array(buffer, base + at[0][0], at[0][1]), tint = new Uint8Array(buffer, base + at[2][0], at[2][1]);
    const position = new Float32Array(count * 3), color = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = packed[i * 4 + k] / 32767 * half + center[k];
      color[i * 3 + k] = (tint[i * 4 + k] / 255) ** 2.2222;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(new Int8Array(buffer, base + at[1][0], at[1][1]), 4, true));
    geometry.setAttribute('color', new T.BufferAttribute(color, 3));
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(buffer, base + at[3][0], at[3][1]), 1));
    return { ...part, geometry };
  });
}

/** Devuelve un grupo con una pieza por malla, accesible por nombre en `parts`. */
export async function sculpture(name, dress) {
  const group = new T.Group();
  group.name = name;
  group.parts = {};
  for (const { name: key, geometry, look, hinge } of await fetchModel(name)) {
    const material = new T.MeshPhysicalMaterial({
      vertexColors: true, roughness: look.rough, metalness: look.metal, clearcoat: look.coat, clearcoatRoughness: 0.25,
    });
    dress?.(material, look, key);
    const mesh = new T.Mesh(geometry, material);
    mesh.name = key;
    mesh.castShadow = mesh.receiveShadow = !look.glow;
    if (hinge && key.match(/^(pierna|aleta)[LR]$/)) {
      const joint = new T.Group();
      joint.position.fromArray(hinge);
      mesh.position.fromArray(hinge).negate();
      joint.add(mesh); group.add(joint); group.parts[key] = joint;
    } else { group.add(mesh); group.parts[key] = mesh; }
  }
  return group;
}
