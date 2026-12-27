/** Carga de imágenes de `assets/`. */
const load = (name) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => image.decode().catch(() => {}).then(() => resolve([name, image]));
  image.onerror = () => reject(new Error(`No cargó ${name}`));
  image.src = new URL(`../../assets/${name}.png`, import.meta.url).href;
});

export const loadImages = async (names) => Object.fromEntries(await Promise.all(names.map(load)));
export const random = (min, max) => min + Math.random() * (max - min);
export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
