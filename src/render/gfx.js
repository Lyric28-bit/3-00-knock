// The drawing kit: a mesh builder, the one material nearly everything shares,
// small jointed figures, and the soft puffs used for glows, breath and smoke.
import * as THREE from 'three';
import { LAYER, SIZE, WORDS, makeTextures } from './textures.js';

export const LIGHTS = 10;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GRAINY = new Set(['wood', 'bark', 'wool']);

// --- numbers every shader reads --------------------------------------------
export const U = {
  uTex: { value: null }, uTime: { value: 0 },
  uLP: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) },   // place, reach
  uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) },   // colour, wrap
  uLD: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) },   // direction, cone (-2: all round)
  uLA: { value: Array.from({ length: LIGHTS }, () => v3()) },                  // the box it stays inside
  uLB: { value: Array.from({ length: LIGHTS }, () => v3()) },
  uAmbHi: { value: new THREE.Color() }, uAmbLo: { value: new THREE.Color() }, uAmbIn: { value: 0.4 },
  uFog: { value: new THREE.Vector2(2, 35) }, uFogCol: { value: new THREE.Color() },
  uTorchP: { value: v3() }, uTorchD: { value: v3(0, 0, -1) }, uTorchC: { value: v3() },   // your own torch
  uBeaconD: { value: v3(0, 0, -1) }, uBeaconC: { value: v3() },
  uBox0: { value: v3(1e5, 1e5, 1e5) }, uBox1: { value: v3(1e5, 1e5, 1e5) },    // the building the camera is in
  uGlow: { value: Array.from({ length: 28 }, () => new THREE.Color(0, 0, 0)) }
};
export const GLOW = { window: 1, underdoor: 2, underdoorAll: 3, fire: 4, bulb: 5, lamp: 6, cabinWin: 7, beacon: 8, fake: 9, torch: 10, flare: 11, redLamp: 12, porch: 13,
  tube: 14, tubeRed: 15, glass: 16, blink: 17, drowned: 18, eye: 19, lantern: 20, candle: 21, booth: 22, dome: 23, flood: 24, park: 25, telly: 26, fridge: 27 };

const FOG = `
uniform vec2 uFog; uniform vec3 uFogCol, uTorchP, uTorchD, uTorchC, uBeaconD, uBeaconC, uBox0, uBox1;
vec3 fogColour(vec3 ray){
  float up = smoothstep(-0.15, 0.75, ray.y);
  vec3 c = uFogCol * (0.75 + 0.75 * up);
  float t = max(dot(ray, uTorchD), 0.0);
  c += uTorchC * (0.011 * pow(t, 7.0) + 0.013 * pow(t, 26.0));
  float b = max(dot(ray, uBeaconD), 0.0);
  c += uBeaconC * (0.16 * pow(b, 14.0) + 0.5 * pow(b, 160.0));
  return c;
}
float fogDistance(vec3 ray, float d){
  if (all(greaterThan(cameraPosition, uBox0)) && all(lessThan(cameraPosition, uBox1))) {
    vec3 inv = 1.0 / (ray + vec3(1e-5)), a = (uBox0 - cameraPosition) * inv, b = (uBox1 - cameraPosition) * inv, m = max(a, b);
    d = max(0.0, d - min(m.x, min(m.y, m.z)));
  }
  return d;
}
float fogAmount(float d){ float f = clamp((d - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0); return 1.0 - (1.0 - f) * (1.0 - f) * (1.0 - 0.35 * f); }
`;
const LIGHTING = `
uniform vec4 uLP[${LIGHTS}], uLC[${LIGHTS}], uLD[${LIGHTS}]; uniform vec3 uLA[${LIGHTS}], uLB[${LIGHTS}];
uniform vec3 uAmbHi, uAmbLo; uniform float uAmbIn;
vec3 lampLight(vec3 p, vec3 n){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 l = uLP[i].xyz - p; float d2 = dot(l, l), r = uLP[i].w;
    if (d2 > r * r) continue;
    if (any(lessThan(p, uLA[i])) || any(greaterThan(p, uLB[i]))) continue;
    float d = sqrt(d2); l /= max(d, 0.001);
    float k = 1.0 - d / r; k = k * k / (0.35 + 0.35 * d);
    if (uLD[i].w > -1.5) k *= smoothstep(uLD[i].w, uLD[i].w + 0.09, dot(-l, uLD[i].xyz));
    float w = uLC[i].w; k *= max(0.0, (dot(n, l) + w) / (1.0 + w));
    sum += uLC[i].rgb * k;
  }
  return sum;
}
vec3 ambient(vec3 p, vec3 n){
  vec3 a = mix(uAmbLo, uAmbHi, n.y * 0.5 + 0.5);
  if (all(greaterThan(p, uBox0)) && all(lessThan(p, uBox1))) a *= uAmbIn;
  return a;
}`;

const shared = (shader, extra) => { for (const k in U) shader.uniforms[k] = U[k]; if (extra) Object.assign(shader.uniforms, extra); };

// kind: 'solid', 'cut' (leaves, paint) or 'ground'.
export function worldMaterial(kind = 'solid', opts = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: kind === 'cut' || opts.double ? THREE.DoubleSide : THREE.FrontSide, fog: false });
  if (opts.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  const cap = (opts.fogCap ?? 1).toFixed(3), own = { uFlat: { value: opts.flat ?? 0 }, ...(opts.uniforms || {}) };
  m.userData.own = own;
  m.customProgramCacheKey = () => kind + cap + (opts.key || '');
  m.onBeforeCompile = s => {
    shared(s, own);
    s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 aMat; varying vec4 vM; varying vec3 vW; varying vec2 vT; uniform float uTime;\nvoid main() {`)
      .replace('#include <project_vertex>', `
        vM = aMat; vT = uv;
        if (aMat.w > 0.0) {
          float ph = 0.0;
          #ifdef USE_INSTANCING
            ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
          #endif
          transformed.x += aMat.w * (sin(uTime * 1.1 + ph + position.y) * 0.6 + sin(uTime * 2.7 + ph * 2.0 + position.x * 3.0) * 0.25);
          transformed.z += aMat.w * sin(uTime * 1.4 + ph * 1.3 + position.y * 1.5) * 0.4;
        }
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz;
        #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `
      precision highp sampler2DArray;
      uniform sampler2DArray uTex; uniform float uTime, uFlat; uniform vec3 uGlow[28];
      varying vec4 vM; varying vec3 vW; varying vec2 vT;
      ${FOG}${LIGHTING}
      ${kind === 'ground' ? 'uniform sampler2D uMask; uniform float uHalf;' : ''}
      vec3 roughen(vec3 sp, vec3 n, float h){
        vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
        vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
        return normalize(abs(det) * n - g);
      }
      void main() {`)
      .replace('#include <map_fragment>', kind === 'ground' ? `
        vec2 gp = vW.xz; vec4 mk = texture2D(uMask, (gp + uHalf) / (2.0 * uHalf));
        vec4 ga = texture(uTex, vec3(gp / 3.1, ${LAYER.grass}.0)), da = texture(uTex, vec3(gp / 3.7, ${LAYER.dirt}.0)), big = texture(uTex, vec3(gp / 41.0, ${LAYER.plain}.0)), mid = texture(uTex, vec3(gp / 11.0, ${LAYER.plain}.0));
        float path = smoothstep(0.32, 0.62, mk.r + (ga.g - 0.5) * 0.7 + (mid.r - 0.5) * 0.9);
        vec3 grassC = vec3(0.060, 0.066, 0.036) * ga.rgb * 2.0 * (0.35 + big.r * 1.3), dirtC = vec3(0.090, 0.068, 0.047) * da.rgb * 2.0 * (0.5 + mid.r);
        float rut = mk.g * path;
        dirtC *= 1.0 - 0.45 * rut;
        vec4 tx = vec4(mix(grassC, dirtC, path), 1.0); float hgt = mix(ga.g, da.g * 0.8 - rut * 0.4, path) * 0.05;
        float wet = path * smoothstep(0.42, 0.62, mid.r * 0.7 + mk.g * 0.42) * 0.8;
        diffuseColor.rgb = tx.rgb * (1.0 - 0.4 * wet);` : `
        vec4 tx = texture(uTex, vec3(vT, floor(vM.x + 0.5))); float wet = vM.z; float hgt = dot(tx.rgb, vec3(0.33)) * 0.018;
        ${kind === 'cut' ? 'if (tx.a < 0.38) discard;' : ''}
        diffuseColor.rgb *= tx.rgb * 2.0;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${kind === 'cut' ? '' : 'normal = roughen(-vViewPosition, normal, hgt * (1.0 - uFlat));'}
        vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 lamps = lampLight(vW, wn), amb = ambient(vW, wn);
        reflectedLight.directDiffuse += diffuseColor.rgb * lamps;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * amb;`)
      .replace('#include <opaque_fragment>', `
        vec3 ray = vW - cameraPosition; float dist = length(ray); ray /= dist;
        if (wet > 0.01) {
          float fres = pow(1.0 - max(dot(wn, -ray), 0.0), 3.0);
          vec3 tl = uTorchP - vW; float td = length(tl); tl /= td;
          vec3 hv = normalize(tl - ray); float sp = pow(max(dot(wn, hv), 0.0), 46.0);
          float cone = smoothstep(0.80, 0.97, dot(-tl, uTorchD)) / (1.0 + 0.10 * td * td);
          outgoingLight += wet * (sp * cone * uTorchC * 0.5 + fres * (uFogCol * 0.9 + amb * 0.12) + lamps * fres * 0.10);
        }
        int gi = int(vM.y + 0.5); if (gi > 0) outgoingLight += uGlow[gi] * vColor.rgb * (0.4 + tx.g * 1.2);
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColour(ray), min(fogAmount(fogDistance(ray, dist)), ${opts.fogCap ? `mix(${cap}, 1.0, smoothstep(40.0, 57.0, dist))` : '1.0'}));`);
    if (kind === 'ground') s.fragmentShader = s.fragmentShader.replace('int gi = int(vM.y + 0.5); if (gi > 0) outgoingLight += uGlow[gi] * vColor.rgb * (0.4 + tx.g * 1.2);', '');
  };
  return m;
}

// Shadows of leaves need their holes.
export function cutDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'cutdepth';
  m.onBeforeCompile = s => {
    s.uniforms.uTex = U.uTex;
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 aMat; varying vec3 vL;\nvoid main() {').replace('#include <project_vertex>', 'vL = vec3(uv, aMat.x);\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'precision highp sampler2DArray; uniform sampler2DArray uTex; varying vec3 vL;\nvoid main() {')
      .replace('#include <map_fragment>', 'if (texture(uTex, vec3(vL.xy, floor(vL.z + 0.5))).a < 0.38) discard;');
  };
  return m;
}

export function skyMesh() {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vR; void main(){ vR = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 50.0, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vR; ${FOG} void main(){ gl_FragColor = vec4(fogColour(normalize(vR)), 1.0); }` });
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), mat);
  m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

// --- mesh builder -----------------------------------------------------------
const tmpC = new THREE.Color(), va = v3(), vb = v3(), vc = v3(), vn = v3();
export class Geo {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.u = []; this.m = []; this.si = []; this.sw = [];
    this.M = new THREE.Matrix4(); this.stack = []; this.bone = 0; this.boned = false; this.count = 0; this.shade = null; this.jitter = 0.06;
    this.mat('plain', 0x808080);
  }
  mat(layer, colour, o = {}) {
    this.layer = layer; this.L = LAYER[layer]; this.size = SIZE[layer] * (o.scale || 1); tmpC.set(colour); this.col = [tmpC.r, tmpC.g, tmpC.b];
    this.glow = o.glow ? GLOW[o.glow] : 0; this.wet = o.wet || 0; this.sway = o.sway || 0; return this;
  }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), v3(s, s, s));
    this.M = this.stack.length ? this.stack[this.stack.length - 1].clone().multiply(m) : m; return this;
  }
  push() { this.stack.push(this.M.clone()); return this; }
  pop() { this.stack.pop(); this.M = this.stack.length ? this.stack[this.stack.length - 1].clone() : new THREE.Matrix4(); return this; }
  vert(p, n, u, v, k = 1, bone = this.bone) {
    va.copy(p).applyMatrix4(this.M); vn.copy(n).transformDirection(this.M);
    const s = k * (this.shade ? this.shade(va.x, va.y, va.z) : 1);
    this.p.push(va.x, va.y, va.z); this.n.push(vn.x, vn.y, vn.z); this.c.push(this.col[0] * s, this.col[1] * s, this.col[2] * s);
    this.u.push(u, v); this.m.push(this.L, this.glow, this.wet, this.sway);
    if (Array.isArray(bone)) { this.boned = true; this.si.push(bone[0], bone[1], 0, 0); this.sw.push(1 - bone[2], bone[2], 0, 0); }
    else { if (bone) this.boned = true; this.si.push(bone, 0, 0, 0); this.sw.push(1, 0, 0, 0); }
  }
  // Corners anticlockwise seen from the front. uv: [[u,v] x4].
  quad(a, b, c, d, uv, k = 1, normal) {
    const A = v3(...a), B = v3(...b), C = v3(...c), D = v3(...d);
    const n = normal || vb.subVectors(C, A).cross(vc.subVectors(D, B)).normalize().clone();
    if (!uv) { const w = A.distanceTo(B) / this.size, h = B.distanceTo(C) / this.size; uv = [[0, 0], [w, 0], [w, h], [0, h]]; }
    const V = [A, B, C, D]; for (const i of [0, 1, 2, 0, 2, 3]) this.vert(V[i], n, uv[i][0], uv[i][1], k);
    return this;
  }
  tri(a, b, c, uv) {
    const A = v3(...a), B = v3(...b), C = v3(...c), n = vb.subVectors(B, A).cross(vc.subVectors(C, A)).normalize().clone(), V = [A, B, C];
    for (let i = 0; i < 3; i++) { const q = uv ? uv[i] : [(V[i].x + V[i].z) / this.size, V[i].y / this.size]; this.vert(V[i], n, q[0], q[1]); }
    return this;
  }
  rnd() { this.count++; const x = Math.sin(this.count * 12.9898) * 43758.5453; return x - Math.floor(x); }
  // A box by its middle and size. skip: letters of faces to leave out (x X y Y z Z, capitals are the plus side).
  box(x, y, z, w, h, d, skip = '') {
    const X0 = x - w / 2, X1 = x + w / 2, Y0 = y - h / 2, Y1 = y + h / 2, Z0 = z - d / 2, Z1 = z + d / 2, s = this.size, k = 1 + (this.rnd() - 0.5) * 2 * this.jitter;
    const loose = GRAINY.has(this.layer), ou = loose ? this.rnd() : 0, ov = loose ? this.rnd() : 0;
    const face = (a, b, c, e, u0, u1, v0, v1, lu, lv) => {
      const uv = loose && lv > lu ? [[v0, u0], [v0, u1], [v1, u1], [v1, u0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      for (const q of uv) { q[0] = q[0] / s + ou; q[1] = q[1] / s + ov; }
      this.quad(a, b, c, e, uv, k);
    };
    if (!skip.includes('Z')) face([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], X0, X1, Y0, Y1, w, h);
    if (!skip.includes('z')) face([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], -X1, -X0, Y0, Y1, w, h);
    if (!skip.includes('X')) face([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], -Z1, -Z0, Y0, Y1, d, h);
    if (!skip.includes('x')) face([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], Z0, Z1, Y0, Y1, d, h);
    if (!skip.includes('Y')) face([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], X0, X1, -Z1, -Z0, w, d);
    if (!skip.includes('y')) face([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], X0, X1, Z0, Z1, w, d);
    return this;
  }
  // A skin over a line of rings. Points: { p:[x,y,z], r | rx, ry, b: bone, k: shade }.
  tube(pts, sides = 6, { caps = true, flat = false, squash, inside = false } = {}) {
    const P = pts.map(q => v3(...q.p)), rings = [], s = this.size;
    let along = 0;
    for (let i = 0; i < P.length; i++) {
      const t = v3().subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize();
      const ref = Math.abs(t.x) < 0.88 ? v3(1, 0, 0) : v3(0, 0, 1), side = ref.addScaledVector(t, -ref.dot(t)).normalize(), other = v3().crossVectors(t, side);
      if (i) along += P[i].distanceTo(P[i - 1]);
      const q = pts[i], rx = q.rx ?? q.r, ry = q.ry ?? q.r, ring = [];
      for (let a = 0; a <= sides; a++) {
        const w = (a % sides) / sides * Math.PI * 2 + (q.turn || 0), c = Math.cos(w), n = Math.sin(w), bump = squash ? squash(i, a % sides) : 1;
        ring.push({ p: P[i].clone().addScaledVector(side, c * rx * bump).addScaledVector(other, n * ry * bump), n: side.clone().multiplyScalar(c / Math.max(rx, 0.001)).addScaledVector(other, n / Math.max(ry, 0.001)).normalize(), u: a / sides * Math.max(1, Math.round(2 * Math.PI * Math.max(rx, ry) / s)), v: along / s });
      }
      ring.b = q.b ?? this.bone; ring.k = q.k ?? 1; ring.t = t; rings.push(ring);
    }
    const uvOf = q => (GRAINY.has(this.layer) && this.layer !== 'bark' ? [q.v, q.u] : [q.u, q.v]);
    for (let i = 0; i + 1 < rings.length; i++) for (let a = 0; a < sides; a++) {
      const A = rings[i][a], B = rings[i][a + 1], C = rings[i + 1][a + 1], D = rings[i + 1][a], bi = rings[i].b, bj = rings[i + 1].b, k0 = rings[i].k, k1 = rings[i + 1].k;
      const fn = flat ? vb.subVectors(C.p, A.p).cross(vc.subVectors(D.p, B.p)).normalize().clone() : null;
      const list = [[A, bi, k0], [B, bi, k0], [C, bj, k1], [A, bi, k0], [C, bj, k1], [D, bj, k1]]; if (inside) list.reverse(); for (const [q, b, k] of list) { const w = uvOf(q); this.vert(q.p, inside ? q.n.clone().negate() : fn || q.n, w[0], w[1], k, b); }
    }
    if (caps) for (const [ring, sign] of [[rings[0], -1], [rings[rings.length - 1], 1]]) {
      const n = ring.t.clone().multiplyScalar(sign), mid = v3(); for (let a = 0; a < sides; a++) mid.addScaledVector(ring[a].p, 1 / sides);
      if (ring[0].p.distanceTo(mid) < 0.004) continue;
      for (let a = 0; a < sides; a++) { const V = sign > 0 ? [mid, ring[a].p, ring[a + 1].p] : [mid, ring[a + 1].p, ring[a].p]; for (const q of V) this.vert(q, n, (q.x + q.z) / s, (q.y + q.z) / s, ring.k, ring.b); }
    }
    return this;
  }
  cyl(x, y, z, r0, r1, h, sides = 8, axis = 'y', opts) {
    const e = axis === 'y' ? [0, h, 0] : axis === 'x' ? [h, 0, 0] : [0, 0, h];
    return this.tube([{ p: [x - e[0] / 2, y - e[1] / 2, z - e[2] / 2], r: r0 }, { p: [x + e[0] / 2, y + e[1] / 2, z + e[2] / 2], r: r1 }], sides, opts);
  }
  ball(x, y, z, rx, ry = rx, rz = rx, sides = 7, rows = 5, b = this.bone) {
    const pts = []; for (let i = 0; i <= rows; i++) { const a = -Math.PI / 2 + Math.PI * i / rows; pts.push({ p: [x, y + Math.sin(a) * ry, z], rx: Math.max(0.001, Math.cos(a) * rx), ry: Math.max(0.001, Math.cos(a) * rz), b }); }
    return this.tube(pts, sides, { caps: false });
  }
  // A plain oval facing -z.
  at0(x, y, z, rx, ry, n = 12) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; this.tri([x, y, z], [x + Math.cos(b) * rx, y + Math.sin(b) * ry, z], [x + Math.cos(a) * rx, y + Math.sin(a) * ry, z]); } return this; }
  // A flat picture facing +z in local space, or lying down with rx = -PI/2.
  card(x, y, w, h, { u0 = 0, v0 = 0, u1 = 1, v1 = 1 } = {}) { return this.quad([x - w / 2, y, 0], [x + w / 2, y, 0], [x + w / 2, y + h, 0], [x - w / 2, y + h, 0], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]); }
  // A painted word: use with the cut-out material.
  word(text, x, y, h, colour, wide = 1) {
    const w = WORDS[text]; if (!w) return this;
    this.mat(w.layer, colour); const width = h * (w.w / w.h) * wide;
    return this.card(x, y, width, h, { u0: w.x + 0.004, v0: w.y + 0.004, u1: w.x + w.w - 0.004, v1: w.y + w.h - 0.004 });
  }
  add(geo) {   // take another builder's shape, through the current matrix
    const N = new THREE.Matrix3().getNormalMatrix(this.M);
    for (let i = 0; i < geo.p.length; i += 3) { va.set(geo.p[i], geo.p[i + 1], geo.p[i + 2]).applyMatrix4(this.M); this.p.push(va.x, va.y, va.z); vn.set(geo.n[i], geo.n[i + 1], geo.n[i + 2]).applyMatrix3(N).normalize(); this.n.push(vn.x, vn.y, vn.z);
      const s = this.shade ? this.shade(va.x, va.y, va.z) : 1; this.c.push(geo.c[i] * s, geo.c[i + 1] * s, geo.c[i + 2] * s); }
    for (const v of geo.u) this.u.push(v); for (const v of geo.m) this.m.push(v);
    for (let i = 0; i < geo.p.length / 3; i++) { this.si.push(this.bone, 0, 0, 0); this.sw.push(1, 0, 0, 0); }
    if (this.bone) this.boned = true;
    return this;
  }
  get empty() { return !this.p.length; }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('aMat', f(this.m, 4));
    if (this.boned) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); g.setAttribute('skinWeight', f(this.sw, 4)); }
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// --- things there are many of ------------------------------------------------
// Keeps a long list and hands the graphics card only what is near the camera.
export class Near {
  constructor(parts, max, { cast = true, reach = 0, depth } = {}) {
    this.reach = reach; this.list = []; this.max = max;
    this.meshes = parts.map(([geo, mat, casts = cast]) => { const m = new THREE.InstancedMesh(geo, mat, max); m.frustumCulled = false; m.castShadow = casts; m.receiveShadow = true; m.count = 0; if (depth && casts) m.customDepthMaterial = depth; return m; });
  }
  add(x, z, yaw = 0, s = 1, y = 0, sy = s) {
    const m = new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), yaw), v3(s, sy, s)); this.list.push({ x, z, m }); return this;
  }
  refresh(cx, cz, r) {
    const R = r + this.reach; let n = 0;
    for (const o of this.list) { const dx = o.x - cx, dz = o.z - cz; if (dx * dx + dz * dz > R * R) continue; if (n >= this.max) break; for (const m of this.meshes) m.setMatrixAt(n, o.m); n++; }
    for (const m of this.meshes) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  }
}

// --- jointed figures ----------------------------------------------------------
// bones: [name, parent, x, y, z] in the resting pose.
export class Rig {
  constructor(bones, geometry, material) {
    this.bone = {}; const list = [];
    for (const [name, parent, x, y, z] of bones) {
      const b = new THREE.Bone(); b.userData.rest = v3(x, y, z); this.bone[name] = b; list.push(b);
      if (parent) { b.position.copy(b.userData.rest).sub(this.bone[parent].userData.rest); this.bone[parent].add(b); } else b.position.set(x, y, z);
      b.userData.home = b.position.clone();
    }
    this.mesh = new THREE.SkinnedMesh(geometry, material); this.mesh.add(list[0]); this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list)); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.root = new THREE.Group(); this.root.add(this.mesh);
  }
}
export const boneIndex = bones => Object.fromEntries(bones.map((b, i) => [b[0], i]));

// --- glows, breath, smoke ------------------------------------------------------
// solid 0: adds light. solid 1: covers what is behind it.
export class Puffs {
  constructor(max = 160) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.k = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    g.setAttribute('aP', this.a); g.setAttribute('aC', this.b); g.setAttribute('aK', this.k);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: U,
      vertexShader: `attribute vec4 aP, aC; attribute vec2 aK; varying vec2 vQ; varying vec4 vC; varying float vS;
        void main(){ vQ = position.xy; vC = aC; vS = aK.x; vec4 p = viewMatrix * vec4(aP.xyz, 1.0); float t = aK.x > 0.5 ? aK.y : 0.0, c = cos(t), s = sin(t); vec2 q = mat2(c, s, -s, c) * position.xy; p.xy += q * aP.w; if (aK.x < 0.5 && aK.y > 0.0) p.xyz *= 1.0 - min(aK.y, -p.z * 0.6) / max(-p.z, 0.01); else p.z += min(aP.w * 0.25, 0.4); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uTex; varying vec2 vQ; varying vec4 vC; varying float vS;
        void main(){ float d = length(vQ); if (d > 1.0) discard; float g = pow(1.0 - d, 2.2); float n = texture(uTex, vec3(vQ * 0.18 + vC.a * 3.7 + 0.5, 0.0)).r; if (vS > 0.5) g *= smoothstep(0.42, 0.60, n + (1.0 - d) * 0.12) ; gl_FragColor = vec4(vC.rgb * g, vS > 0.5 ? vC.a * g : 0.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.geo = g;
  }
  start() { this.n = 0; }
  glow(x, y, z, size, r, g, b, pull = 0) { this.put(x, y, z, size, r, g, b, 0, 0, pull); }
  smoke(x, y, z, size, r, g, b, a, turn = 0) { this.put(x, y, z, size, r * a, g * a, b * a, a, 1, turn); }
  put(x, y, z, s, r, g, b, a, solid, turn) {
    if (this.n >= this.max || s <= 0) return; const i = this.n++;
    this.a.setXYZW(i, x, y, z, s); this.b.setXYZW(i, r, g, b, a); this.k.setXY(i, solid, turn);
  }
  end() { this.geo.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = this.k.needsUpdate = true; this.mesh.visible = this.n > 0; }
}

// --- lamps ---------------------------------------------------------------------
const BIG0 = v3(-1e4, -1e4, -1e4), BIG1 = v3(1e4, 1e4, 1e4);
export class Lamps {
  constructor() { this.list = []; }
  start() { this.list.length = 0; }
  // o: { dir:[x,y,z], cone, box:[x0,y0,z0,x1,y1,z1], wrap, keep }
  add(x, y, z, reach, r, g, b, o = {}) { if (r + g + b > 0.002) this.list.push({ x, y, z, reach, r, g, b, o }); }
  end(cam) {
    for (const l of this.list) l.score = (l.o.keep ? 100 : 0) + (l.r + l.g + l.b) * l.reach / (3 + Math.hypot(l.x - cam.x, l.y - cam.y, l.z - cam.z));
    this.list.sort((a, b) => b.score - a.score);
    for (let i = 0; i < LIGHTS; i++) {
      const l = this.list[i];
      if (!l) { U.uLP.value[i].set(0, -1e4, 0, 0.001); U.uLC.value[i].set(0, 0, 0, 0); continue; }
      U.uLP.value[i].set(l.x, l.y, l.z, l.reach); U.uLC.value[i].set(l.r, l.g, l.b, l.o.wrap ?? 0.25);
      if (l.o.dir) U.uLD.value[i].set(...l.o.dir, l.o.cone ?? 0.8); else U.uLD.value[i].set(0, 0, 0, -2);
      const b = l.o.box; if (b) { U.uLA.value[i].set(b[0], b[1], b[2]); U.uLB.value[i].set(b[3], b[4], b[5]); } else { U.uLA.value[i].copy(BIG0); U.uLB.value[i].copy(BIG1); }
    }
  }
}

export const kit = { solid: null, cut: null, decal: null, tall: null, hands: null, depth: null, far: null };
export function startKit(renderer) {
  U.uTex.value = makeTextures(renderer);
  kit.solid = worldMaterial('solid'); kit.cut = worldMaterial('cut'); kit.decal = worldMaterial('cut', { offset: true }); kit.tall = worldMaterial('solid', { fogCap: 0.6 }); kit.far = worldMaterial('solid', { fogCap: 0.94 });
  kit.depth = cutDepth();
  return kit;
}
export function meshOf(geo, mat = kit.solid, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo.build ? geo.build() : geo, mat); m.castShadow = cast; m.receiveShadow = receive;
  if (mat === kit.cut || mat === kit.decal) m.customDepthMaterial = kit.depth;
  return m;
}
