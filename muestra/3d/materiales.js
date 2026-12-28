/** Luces, agua y acabados compartidos por la escena 3D. */
import * as T from './vendor/three.min.js';

export const sea = { time: { value: 0 }, depth: { value: 0 }, sun: { value: 1 }, rim: { value: new T.Color('#5fd8ff') } };

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;

/** Suma a un material las cáusticas, el contraluz azul y, si nada, el vaivén del cuerpo. */
export function wet(material, { swim = null, caustic = 1, rim = 0.35 } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: sea.time, uDepth: sea.depth, uSun: sea.sun, uRim: sea.rim, uSwim: swim ?? { value: new T.Vector3() }, uCaustic: { value: caustic }, uRimPower: { value: rim } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uSwim; varying vec3 vPlace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.z += sin(uTime * uSwim.z - position.x * 1.2) * uSwim.x * smoothstep(-.8, 2.6, position.x);
        transformed.y += sin(uTime * uSwim.z * .6 - abs(position.z) * .5) * uSwim.y * max(abs(position.z) - .7, 0.);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uDepth, uSun, uCaustic, uRimPower; uniform vec3 uRim; varying vec3 vPlace;
        float web(vec2 p) { vec2 q = p; float c = 0.;
          for (int i = 0; i < 3; i++) { float t = uTime * .55 + float(i) * 2.1; q = p + vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x)); c += 1. / length(vec2(p.x / sin(q.x + t), p.y / cos(q.y + t)) * 110.); }
          return clamp(pow(abs(1.18 - pow(abs(1.3 - c * 1.6), 1.4)), 7.), 0., 1.4); }`)
      .replace('#include <opaque_fragment>', `
        vec2 spot = mod(vec2(vPlace.x + vPlace.y * .35 - uDepth * .35, vPlace.z * 1.2 + (vPlace.y - uDepth) * .3) * 1.5, 6.28318) - 250.;
        float up = smoothstep(-.1, .8, normal.y);
        outgoingLight += diffuseColor.rgb * vec3(.75, 1., .95) * web(spot) * up * uSun * uCaustic * 1.5;
        float edge = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
        outgoingLight += uRim * edge * uRimPower * (.35 + .65 * smoothstep(-.4, .9, normal.y));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'agua';
  return material;
}

/** Cielo submarino: degradado por profundidad, sol y cerros lejanos. */
export const backdrop = () => new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
  uniforms: { uTime: sea.time, uDepth: sea.depth, uSun: sea.sun, uTop: { value: new T.Color() }, uLow: { value: new T.Color() }, uAspect: { value: 0.5 } },
  vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, .99999, 1.); }',
  fragmentShader: `uniform float uTime, uDepth, uSun, uAspect; uniform vec3 uTop, uLow; varying vec2 vAt; ${NOISE}
    void main() {
      vec2 p = vec2(vAt.x * uAspect, vAt.y);
      vec3 c = mix(uLow, uTop, smoothstep(-1.1, 1.15, p.y));
      for (int i = 0; i < 3; i++) { // cerros: pasan lento al bajar
        float k = float(i), y = p.y - uDepth * (.035 + k * .03) + .95 + k * .5;
        float hill = noise(vec2(p.x * (2.4 + k) + k * 9., k)) * .7 + noise(vec2(p.x * 8. + k * 3., k)) * .12;
        c = mix(c, uLow * (1.25 - k * .2), smoothstep(.09, -.09, y - hill) * .4 * smoothstep(-2.6, -.2, y));
      }
      float sun = length((p - vec2(-.12, 1.25)) * vec2(1., .8));
      c += vec3(.75, 1., .85) * uSun * (exp(-sun * 3.2) * .6 + exp(-sun * 9.) * 1.);
      gl_FragColor = vec4(c, 1.);
    }`,
  depthWrite: false, depthTest: false,
}));

/** Rayos de sol, en una lámina delante del fondo. */
export const rays = () => new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
  uniforms: { uTime: sea.time, uSun: sea.sun, uAspect: { value: 0.5 } }, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false,
  vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform float uTime, uSun, uAspect; varying vec2 vAt; ${NOISE}
    void main() {
      vec2 p = vec2(vAt.x * uAspect + .12, 1.55 - vAt.y);
      float a = p.x / p.y;
      float beam = pow(noise(vec2(a * 9. + uTime * .06, uTime * .1)), 2.6) + .6 * pow(noise(vec2(a * 21. - uTime * .09, uTime * .13 + 4.)), 3.);
      gl_FragColor = vec4(vec3(.62, .95, .9) * beam * uSun * .34 * smoothstep(2.7, .2, p.y), 1.);
    }`,
}));

/** Haz de la linterna. */
export function beam() {
  const shape = new T.CylinderGeometry(0.28, 3.1, 11, 40, 1, true);
  shape.translate(0, -5.5, 0);
  return new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { uPower: { value: 0 }, uTime: sea.time }, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'varying float vFar; varying vec3 vN, vV; void main() { vFar = -position.y / 11.; vec4 v = modelViewMatrix * vec4(position, 1.); vV = -v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform float uPower, uTime; varying float vFar; varying vec3 vN, vV;
      void main() { float face = abs(dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(vec3(1., .86, .55) * pow(face, 2.2) * pow(1. - vFar, 2.) * uPower * .3, 1.); }`,
  }));
}

export const bubbleMaterial = () => new T.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 vN, vV; void main() { vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.); vV = -v.xyz; vN = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * v; }',
  fragmentShader: `varying vec3 vN, vV;
    void main() { vec3 n = normalize(vN); float edge = pow(1. - abs(dot(n, normalize(vV))), 2.4);
      float spark = pow(max(dot(n, normalize(vec3(-.5, .7, .6))), 0.), 40.) + .5 * pow(max(dot(n, normalize(vec3(.5, -.6, .6))), 0.), 24.);
      gl_FragColor = vec4(vec3(.7, 1., 1.) * (.5 + edge) + spark * 1.6, .07 + edge * .75 + spark); }`,
});

/** Polvo, plancton y chispas: puntos redondos con brillo propio. */
export const dotMaterial = () => new T.ShaderMaterial({
  uniforms: { uScale: { value: 500 } }, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
  vertexShader: 'attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vTint; void main() { vTint = tint; vec4 v = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * uScale / -v.z; gl_Position = projectionMatrix * v; }',
  fragmentShader: 'varying vec4 vTint; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vTint.rgb * vTint.a * (pow(max(1. - d, 0.), 2.) + .8 * smoothstep(.4, .2, d)), 1.); }',
});

/** Pase final: tono de cine, viñeta, gris del susto y fogonazo. */
export const FINISH = {
  uniforms: { tDiffuse: { value: null }, uGray: { value: 0 }, uFlash: { value: 0 }, uTint: { value: new T.Color('#ffe9a8') }, uTime: sea.time, uDark: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uGray, uFlash, uTime, uDark; uniform vec3 uTint; varying vec2 vUv;
    vec3 film(vec3 x) { x *= .92; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() {
      vec2 p = vUv - .5;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = film(c * (1. - uDark) + uTint * uFlash);
      c = mix(pow(c, vec3(1. / 2.2)), vec3(dot(c, vec3(.3, .55, .15))), 0.);
      c = mix(c, vec3(dot(c, vec3(.35, .5, .15))) * vec3(.82, .84, .98), uGray * .88);
      c *= 1. - dot(p, p) * (.62 + uGray * .9);
      gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.);
    }`,
};

/** Estudio de luz para los reflejos de metal y barniz. */
export function studio(renderer) {
  const room = new T.Scene();
  room.background = new T.Color('#1f4a6c');
  const lamp = (x, y, z, size, color, power) => {
    const mesh = new T.Mesh(new T.SphereGeometry(size, 20, 14), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) }));
    mesh.position.set(x, y, z); room.add(mesh);
  };
  lamp(-2, 9, 3, 2.6, '#f4ffff', 9); lamp(-8, 2, 5, 2, '#7fd0ff', 5); lamp(8, 1, 4, 2.2, '#ffb070', 4); lamp(0, -9, 0, 5, '#0a1440', 0.6);
  const maker = new T.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.025);
  maker.dispose();
  return texture;
}
