/** Programas de luz de la muestra. Coordenadas del mundo en «unidades de arte», con y hacia abajo. */
const HEAD = `#version 300 es
precision highp float;`;

export const QUAD = `${HEAD}
layout(location = 0) in vec2 corner;
uniform vec4 rect;      // centro y tamaño
uniform vec2 view;      // tamaño visible
uniform float turn, flip;
uniform vec4 crop;      // origen y tamaño dentro de la textura
out vec2 uv; out vec2 world; out vec2 local;
void main() {
  vec2 p = (corner - .5) * rect.zw;
  local = corner;
  p.x *= flip;
  float c = cos(turn), s = sin(turn);
  world = rect.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  uv = crop.xy + corner * crop.zw;
  gl_Position = vec4(world.x / view.x * 2. - 1., 1. - world.y / view.y * 2., 0, 1);
}`;

const LIGHTS = `
uniform vec3 ambient;
uniform vec4 lamps[4];     // x, y, altura, alcance
uniform vec3 glow[4];
uniform vec4 torch;        // x, y, dirección
uniform float torchPower;
float beam(vec2 p) {
  vec2 d = p - torch.xy;
  float along = dot(d, torch.zw), side = abs(d.x * torch.w - d.y * torch.z);
  float open = 3. + max(along, 0.) * .5;
  return smoothstep(open, open * .25, side) * smoothstep(-4., 6., along) * exp(-max(along, 0.) / 95.) * torchPower;
}`;

export const SPRITE = `${HEAD}
in vec2 uv; in vec2 world; in vec2 local;
uniform sampler2D skin, relief;
uniform float turn, flip, wobble, time, opacity, emission, dim, relit;
uniform vec4 mist;        // elipse fuera de la cual la pieza se pierde en la oscuridad (radio 0: sin límite)
${LIGHTS}
out vec4 color;
void main() {
  vec2 at = uv;
  // La cola ondula y la cabeza queda firme.
  at.y += sin(local.x * 5. - time * 7.) * wobble * smoothstep(.35, 1., local.x);
  vec4 t = texture(skin, at);
  if (t.a < .004) discard;
  vec3 base = t.rgb / t.a;
  vec3 n = texture(relief, at).xyz * 2. - 1.;
  n.x *= flip;
  float c = cos(turn), s = sin(turn);
  n = normalize(vec3(n.x * c - n.y * s, n.x * s + n.y * c, max(n.z, .05)));
  vec3 light = ambient;
  for (int i = 0; i < 4; i++) {
    vec3 d = vec3(lamps[i].xy - world, lamps[i].z);
    float reach = 1. - clamp(length(d.xy) / lamps[i].w, 0., 1.);
    light += glow[i] * max(dot(n, normalize(d)), 0.) * reach * reach;
  }
  vec3 back = normalize(vec3(torch.xy - world, 26.));
  light += vec3(1., .84, .5) * beam(world) * (.35 + 1.5 * max(dot(n, back), 0.));
  vec3 lit = mix(base, base * light, relit);
  float hot = smoothstep(.62, .98, max(base.r, max(base.g, base.b)));
  lit += base * hot * emission;
  float seen = mist.z > 0. ? smoothstep(1., .62, length((world - mist.xy) / mist.zw)) : 1.;
  color = vec4(lit * dim, 1.) * t.a * opacity * seen;
}`;

export const FILL = `${HEAD}
uniform vec4 paint; out vec4 color;
void main() { color = vec4(paint.rgb, 1.) * paint.a; }`;

export const SEA = `${HEAD}
in vec2 world;
uniform sampler2D skin;
uniform float camera, time, painted, relit;
uniform vec2 view;
${LIGHTS}
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1) * .28 + noise(p * 4.3) * .17; }
vec3 water(float y) {
  vec3 c = mix(vec3(.16, .72, .74), vec3(.07, .50, .68), smoothstep(200., 330., y));
  c = mix(c, vec3(.08, .32, .58), smoothstep(330., 480., y));
  c = mix(c, vec3(.10, .19, .45), smoothstep(480., 660., y));
  c = mix(c, vec3(.09, .08, .27), smoothstep(660., 860., y));
  return mix(c, vec3(.045, .02, .13), smoothstep(860., 1040., y));
}
void main() {
  float y = world.y + camera;
  vec3 c;
  if (painted > .5) {
    c = texture(skin, vec2((world.x - view.x * .5 + 160.) / 320., (world.y + camera * .93) / 1100.)).rgb;
  } else {
    c = water(y);
    // Tres cordilleras en la bruma, cada una más lejos y más lenta.
    for (int i = 0; i < 3; i++) {
      float k = float(i), far = .35 + k * .2;
      vec2 p = vec2(world.x + k * 91., world.y + camera * far);
      float cell = 250., id = floor(p.y / cell);
      float side = mod(id + k, 2.) < 1. ? p.x : 195. + k * 182. - p.x;
      float crest = 70. + fbm(vec2(side * .03, id + k * 7.)) * 95.;
      float rock = smoothstep(crest, crest + 5., mod(p.y, cell) + side * .16 - 20.) * smoothstep(cell, cell - 70., mod(p.y, cell) + fbm(p * .05) * 40.);
      c = mix(c, water(y) * (.80 - k * .11), rock * .75);
    }
    float web = abs(sin(fbm(world * .035 + vec2(time * .06, camera * .035)) * 13. + time * .5));
    c += vec3(.5, 1., .85) * pow(1. - web, 7.) * .16 * smoothstep(520., 230., y);
  }
  vec3 light = ambient * 1.06;
  for (int i = 0; i < 4; i++) {
    float reach = 1. - clamp(length(lamps[i].xy - world) / lamps[i].w, 0., 1.);
    light += glow[i] * reach * reach * .55;
  }
  c = mix(c, c * light, relit);
  float dust = .75 + .5 * fbm(world * .09 + vec2(time * .15, camera * .09));
  c += vec3(1., .80, .42) * beam(world) * .5 * dust * relit;
  color = vec4(c, 1.);
}`;

export const DOTS = `${HEAD}
layout(location = 0) in vec4 place;   // x, y, tamaño, tipo
layout(location = 1) in vec4 tint;
uniform vec2 view; uniform float unit;
out vec4 ink; flat out float kind;
void main() {
  gl_Position = vec4(place.x / view.x * 2. - 1., 1. - place.y / view.y * 2., 0, 1);
  gl_PointSize = max(1., place.z * unit); ink = tint; kind = place.w;
}`;

export const DOT = `${HEAD}
in vec4 ink; flat in float kind;
uniform float square;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float r = length(p), a;
  if (square > .5) a = kind > .5 ? step(.55, max(abs(p.x), abs(p.y))) * step(abs(p.x) + abs(p.y), 1.6) : 1.;
  else if (kind > .5) a = smoothstep(1., .9, r) * (.16 + smoothstep(.62, .94, r) * .75) + smoothstep(.26, .1, length(p + vec2(.38, .4)));
  else a = pow(max(0., 1. - r), 1.4);
  color = vec4(ink.rgb, 1.) * ink.a * a;
}`;

export const SCREEN = `${HEAD}
layout(location = 0) in vec2 corner; out vec2 uv;
void main() { uv = corner; gl_Position = vec4(corner * 2. - 1., 0, 1); }`;

export const BRIGHT = `${HEAD}
in vec2 uv; uniform sampler2D scene; out vec4 color;
void main() { vec3 c = texture(scene, uv).rgb; float m = max(c.r, max(c.g, c.b)); color = vec4(c * smoothstep(.82, 1.5, m), 1.); }`;

export const BLUR = `${HEAD}
in vec2 uv; uniform sampler2D scene; uniform vec2 step_; out vec4 color;
void main() {
  vec3 c = texture(scene, uv).rgb * .227;
  c += (texture(scene, uv + step_ * 1.385).rgb + texture(scene, uv - step_ * 1.385).rgb) * .316;
  c += (texture(scene, uv + step_ * 3.231).rgb + texture(scene, uv - step_ * 3.231).rgb) * .0703;
  color = vec4(c, 1.);
}`;

export const FINISH = `${HEAD}
in vec2 uv;
uniform sampler2D scene, bloomA, bloomB;
uniform vec2 view;
uniform float time, camera, polish, flash, gray, sun;
uniform vec3 flashTint;
out vec4 color;
float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
float wave(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
void main() {
  vec2 at = uv;
  at.x += sin(uv.y * 26. + time * 1.5) * .0016 * polish;
  at.y += cos(uv.x * 19. + time * 1.2) * .0011 * polish;
  vec3 c = texture(scene, at).rgb;
  if (polish > .5) {
    c += texture(bloomA, at).rgb * .55 + texture(bloomB, at).rgb * .75;
    // Rayos de sol: abanico desde arriba, fuera de la pantalla.
    vec2 p = vec2(uv.x * view.x, (1. - uv.y) * view.y) - vec2(view.x * .28, -90.);
    float a = atan(p.x, p.y);
    float shaft = wave(a * 17. + time * .13) * wave(a * 39. - time * .19 + 7.);
    c += vec3(.75, 1., .88) * smoothstep(.18, .85, shaft) * sun * exp(-length(p) / 330.);
    float v = length((uv - vec2(.5, .54)) * vec2(1., 1.1));
    c *= 1. - smoothstep(.38, .86, v) * .55;
    c = c / (1. + max(vec3(0.), c - .85) * .55); // comprime los brillos sin lavarlos
  }
  c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * .8, gray);
  c = mix(c, flashTint, flash);
  color = vec4(c, 1.);
}`;
