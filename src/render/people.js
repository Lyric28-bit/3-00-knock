// Raincoats. Everybody is the same jointed figure; only colour, number and what
// they do with their hands tell them apart.
import * as THREE from 'three';
import { Geo, Rig, boneIndex, kit, meshOf } from './gfx.js';
import { itemMesh } from './items.js';
import { COATS } from '../tuning.js';
import { lerp, clamp, angleDiff } from '../rng.js';

const BONES = [['hips', null, 0, 0.92, 0], ['chest', 'hips', 0, 1.12, 0], ['head', 'chest', 0, 1.47, 0], ['hem', 'hips', 0, 0.86, 0],
  ['armL', 'chest', -0.235, 1.37, 0], ['foreL', 'armL', -0.262, 1.09, 0], ['armR', 'chest', 0.235, 1.37, 0], ['foreR', 'armR', 0.262, 1.09, 0],
  ['legL', 'hips', -0.1, 0.88, 0], ['shinL', 'legL', -0.105, 0.47, 0], ['legR', 'hips', 0.1, 0.88, 0], ['shinR', 'legR', 0.105, 0.47, 0]];
const B = boneIndex(BONES);
const BLANK = 0x0b0b0c;

export function hood(g, colour, o = {}) {     // opening towards -z, middle of the face at the origin
  const wet = o.wet ?? 0.22, fold = (i, a) => (i ? 1 + 0.035 * Math.sin(a * 2.6 + i * 1.7) : 1);
  g.mat('cloth', colour, { wet });
  // Loose cloth: slack at the back, a peak over the brow, hanging into the shoulders.
  g.tube([{ p: [0, 0.02, 0.235], r: 0.012 }, { p: [0, 0.018, 0.195], rx: 0.075, ry: 0.085 }, { p: [0, 0.012, 0.12], rx: 0.128, ry: 0.15 }, { p: [0, 0.018, 0.03], rx: 0.15, ry: 0.186 }, { p: [0, 0.02, -0.06], rx: 0.15, ry: 0.196 }, { p: [0, 0.008, -0.14], rx: 0.136, ry: 0.196 }, { p: [0, -0.004, -0.192], rx: 0.118, ry: 0.186 }], 14, { caps: false, squash: fold });
  g.tube([{ p: [0, -0.004, -0.192], rx: 0.118, ry: 0.186, k: 0.55 }, { p: [0, -0.004, -0.17], rx: 0.106, ry: 0.17, k: 0.22 }, { p: [0, 0, -0.1], rx: 0.112, ry: 0.166, k: 0.07 }, { p: [0, 0, 0.0], rx: 0.112, ry: 0.156, k: 0.015 }], 14, { caps: false, inside: true });
  g.mat('plain', 0x010101).at0(0, 0, o.face ? 0 : -0.15, 0.112, 0.176);   // nobody's face, ever
  if (o.cowl !== false) g.mat('cloth', colour, { wet }).tube([{ p: [0, -0.245, 0.015], rx: 0.178, ry: 0.142, k: 0.72 }, { p: [0, -0.19, 0.012], rx: 0.158, ry: 0.142, k: 0.9 }, { p: [0, -0.15, 0.03], rx: 0.13, ry: 0.13, k: 0.7 }], 14, { caps: false, squash: (i, a) => 1 + 0.06 * Math.sin(a * 2.7 + i) });
}
// Coats that have seen some weather: the bright colours are only a memory.
export const coat = n => { const c = new THREE.Color(COATS[(n - 1) % 4]), l = (c.r + c.g + c.b) / 3; c.setRGB(lerp(c.r, l, 0.24) * 0.52, lerp(c.g, l, 0.24) * 0.52, lerp(c.b, l, 0.24) * 0.52); return c.getHex(); };
const coatGeo = new Map();
function geometry(n) {
  if (coatGeo.has(n)) return coatGeo.get(n);
  const g = new Geo(), c = n ? coat(n) : BLANK, wet = n ? 0.2 : 0.1, dark = n ? 0x17171a : 0x070708;
  g.shade = (x, y, z) => (y < 0.85 ? lerp(0.32, 1, clamp((y - 0.36) / 0.5, 0, 1)) : 1) * (0.86 + 0.14 * Math.sin(Math.atan2(z, x) * 9 + y * 7)) * (Math.abs(x) > 0.17 && y > 1.0 && y < 1.32 ? 0.8 : 1);   // mud up the hem
  const fold = (i, a) => (i < 3 ? 0.94 + 0.12 * ((a * 7 + i) % 3) / 2 : 1);
  g.mat('cloth', c, { wet }).tube([{ p: [0, 0.4, 0], rx: 0.285, ry: 0.235, b: B.hem }, { p: [0, 0.62, 0], rx: 0.258, ry: 0.205, b: [B.hem, B.hips, 0.4] }, { p: [0, 0.92, 0], rx: 0.222, ry: 0.166, b: B.hips }, { p: [0, 1.1, 0], rx: 0.22, ry: 0.156, b: [B.hips, B.chest, 0.6] },
    { p: [0, 1.28, 0], rx: 0.236, ry: 0.155, b: B.chest }, { p: [0, 1.37, 0], rx: 0.238, ry: 0.142, b: B.chest }, { p: [0, 1.425, 0], rx: 0.19, ry: 0.128, b: B.chest }, { p: [0, 1.47, 0], rx: 0.12, ry: 0.09, b: B.chest, k: 0.3 }], 12, { squash: fold });
  g.mat('cloth', 0x050505).tube([{ p: [0, 0.6, 0], rx: 0.2, ry: 0.16, b: B.hem }, { p: [0, 0.402, 0], rx: 0.275, ry: 0.225, b: B.hem }], 10, { caps: false });
  // Front opening and buttons
  g.bone = B.chest; g.mat('cloth', c, { wet }).box(0.02, 1.2, -0.156, 0.05, 0.36, 0.02); g.mat('plain', dark, { wet: 0.5 }); for (let i = 0; i < 3; i++) g.box(0.02, 1.1 + i * 0.11, -0.168, 0.02, 0.02, 0.01);
  g.bone = B.head; g.at(0, 1.635, 0.005); hood(g, c, { wet });
  g.at(0, 0, 0);
  for (const [s, a, f] of [[-1, B.armL, B.foreL], [1, B.armR, B.foreR]]) {
    g.mat('cloth', c, { wet }).tube([{ p: [s * 0.12, 1.385, 0], r: 0.06, b: B.chest }, { p: [s * 0.2, 1.355, 0], r: 0.084, b: [B.chest, a, 0.6] }, { p: [s * 0.246, 1.29, 0], r: 0.082, b: a }, { p: [s * 0.255, 1.18, 0], r: 0.073, b: a }, { p: [s * 0.262, 1.09, 0], r: 0.07, b: [a, f, 0.5] }, { p: [s * 0.265, 0.98, 0], r: 0.066, b: f }, { p: [s * 0.268, 0.86, 0], r: 0.075, b: f }], 8);
    g.bone = f; g.mat('cloth', dark).tube([{ p: [s * 0.268, 0.87, 0], r: 0.038 }, { p: [s * 0.268, 0.82, -0.005], rx: 0.034, ry: 0.05 }, { p: [s * 0.268, 0.765, -0.012], rx: 0.028, ry: 0.046 }, { p: [s * 0.268, 0.735, -0.02], rx: 0.018, ry: 0.03 }], 7).tube([{ p: [s * 0.262, 0.83, -0.04], r: 0.017 }, { p: [s * 0.256, 0.78, -0.07], r: 0.013 }], 5);
  }
  for (const [s, l, k] of [[-1, B.legL, B.shinL], [1, B.legR, B.shinR]]) {
    g.mat('cloth', n ? 0x23211f : 0x08080a).tube([{ p: [s * 0.1, 0.9, 0], r: 0.095, b: l }, { p: [s * 0.105, 0.55, 0], r: 0.075, b: l }, { p: [s * 0.105, 0.47, 0], r: 0.07, b: [l, k, 0.5] }, { p: [s * 0.105, 0.3, 0], r: 0.064, b: k }], 7);
    g.bone = k; g.mat('plain', n ? 0x191613 : 0x050505, { wet: 0.7 }).tube([{ p: [s * 0.105, 0.36, 0], r: 0.083 }, { p: [s * 0.105, 0.12, 0.005], r: 0.066 }, { p: [s * 0.105, 0.05, 0.005], r: 0.07 }], 8).tube([{ p: [s * 0.105, 0.045, 0.075], rx: 0.05, ry: 0.045 }, { p: [s * 0.105, 0.055, -0.06], rx: 0.058, ry: 0.055 }, { p: [s * 0.105, 0.04, -0.17], rx: 0.045, ry: 0.035 }], 7);
  }
  const out = g.build(); coatGeo.set(n, out); return out;
}
const numberGeo = new Map();
function numberCard(n) {
  if (!numberGeo.has(n)) { const g = new Geo(); g.at(0, 0.03, 0.166, 0, 0.0).word(String(n), 0, 0, 0.27, 0xa39e8c, 1.0); for (let i = 0; i < g.m.length; i += 4) g.m[i + 2] = 0.8; numberGeo.set(n, g.build()); }
  return meshOf(numberGeo.get(n), kit.decal, { cast: false });
}
const beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 1 } },
  vertexShader: 'varying float vA; varying vec3 vN, vV; void main(){ vA = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vV = normalize(-p.xyz); vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform float k; varying float vA; varying vec3 vN, vV; void main(){ float e = abs(dot(normalize(vN), vV)); gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * k * 0.11 * vA * vA * pow(e, 1.6), 1.0); }' });
let beamGeo;

export class Person {
  constructor(n) {
    this.n = n; const rig = new Rig(BONES, geometry(n), kit.solid); Object.assign(this, { root: rig.root, bone: rig.bone, mesh: rig.mesh });
    this.dark = new Rig(BONES, geometry(0), kit.solid); this.root.add(this.dark.root); this.dark.root.visible = false;
    if (n) { this.number = numberCard(n); this.bone.chest.add(this.number); }
    this.torch = itemMesh('torch'); this.torch.castShadow = false;
    if (!beamGeo) { beamGeo = new THREE.CylinderGeometry(0.03, 1.25, 5, 18, 1, true); beamGeo.translate(0, -2.5, 0); beamGeo.rotateX(Math.PI / 2); beamGeo.scale(1, 1, 1); }
    this.beam = new THREE.Mesh(beamGeo, beamMat()); this.beam.position.z = -0.13; this.beam.renderOrder = 9; this.torch.add(this.beam);
    this.phase = Math.random() * 6; this.speed = 0; this.crouch = 0; this.breathT = Math.random() * 4; this.carried = null; this.t = Math.random() * 9; this.turn = 0;
    this.muzzle = new THREE.Vector3();
  }
  carry(name) {
    if (this.carrying === name) return; this.carrying = name; if (this.carried) this.carried.removeFromParent(); this.carried = null;
    if (!name || name === 'end' || name === 'body') return;
    const m = this.carried = itemMesh(name);
    if (name === 'bag') { this.bagHand = true; m.position.set(0, -0.86, 0); } else { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, w = b.max.x - b.min.x; m.position.set(0, -0.12 - Math.min(0.45, (b.max.y - b.min.y) * 0.4), -0.36 - (b.max.z - b.min.z) / 2); if (w > 1.2) m.scale.setScalar(0.9); this.bone.chest.add(m); }
  }
  // Something small in the hand that has no torch in it.
  hold(name) {
    if (this.holding === name) return; this.holding = name; this.item?.removeFromParent(); this.item = null; if (!name) return;
    const m = this.item = itemMesh(name), b = m.geometry.boundingBox; this.itemAt = [-0.02 - b.min.y, -0.05 - (b.max.z - b.min.z) * 0.3]; this.bone.chest.add(m);
  }
  // dt, what the server says, and whether we are looking through the peephole.
  update(dt, s, peep) {
    const b = this.bone, root = this.root, x = s.x, z = s.z, base = s.l < 0 ? -3 : 0;
    if (this.last) { const d = Math.hypot(x - this.last[0], z - this.last[1]); if (d < 3 && dt > 0) { this.speed = lerp(this.speed, d / dt, Math.min(1, dt * 9)); const back = (x - this.last[0]) * -Math.sin(s.y) + (z - this.last[1]) * -Math.cos(s.y) < -0.001; this.phase += d * (back ? -1 : 1) * (this.speed > 4 ? 2.0 : 2.55); } }
    this.last = [x, z]; this.t += dt;
    this.crouch = lerp(this.crouch, s.c ? 1 : 0, Math.min(1, dt * 8));
    const v = this.speed, go = clamp(v / 1.2, 0, 1), run = clamp((v - 3.4) / 2, 0, 1), sw = Math.sin(this.phase), cw = Math.cos(this.phase), c = this.crouch, po = s.po || 0, t = this.t;
    root.position.set(x, base, z); root.rotation.set(0, s.y, 0);
    for (const k in b) { b[k].rotation.set(0, 0, 0); b[k].position.copy(b[k].userData.home); }
    const stride = (0.38 + 0.34 * run) * go;
    b.hips.position.y += -0.42 * c + Math.abs(cw) * 0.035 * go - 0.02 * go; b.hips.rotation.y = -sw * 0.09 * go;
    b.chest.rotation.x = -0.05 - 0.55 * c - 0.2 * run + Math.sin(t * 1.5) * 0.012; b.chest.rotation.y = sw * 0.14 * go; b.chest.rotation.z = Math.sin(t * 0.6) * 0.012;
    b.head.rotation.x = 0.03 + 0.5 * c + 0.12 * run + clamp(s.p || 0, -0.9, 0.7) * 0.7; b.head.rotation.y = Math.sin(t * 0.43 + this.n) * 0.05;
    const leg = (L, S, q, cq) => { b[L].rotation.x = q * stride + c * 1.35; b[S].rotation.x = -(0.12 + Math.max(0, cq) * (0.75 + 0.7 * run)) * go - c * 1.75; };
    leg('legL', 'shinL', sw, cw); leg('legR', 'shinR', -sw, -cw);
    b.hem.rotation.x = c * 0.5 + sw * 0.03 * go; b.hem.rotation.z = sw * 0.05 * go; b.hem.rotation.y = sw * 0.06 * go;
    // Arms
    const right = !!(s.lk & 4), two = s.ca && s.ca !== 'bag', torchOn = !!s.t && !two;
    b.armL.rotation.x = -sw * 0.45 * go * (1 - 0.3 * c) + 0.06; b.armR.rotation.x = sw * 0.45 * go * (1 - 0.3 * c) + 0.06;
    b.armL.rotation.z = -0.07; b.armR.rotation.z = 0.07; b.foreL.rotation.x = 0.22 + 0.5 * run + 0.4 * c; b.foreR.rotation.x = 0.22 + 0.5 * run + 0.4 * c;
    const T = right ? 'R' : 'L', O = right ? 'L' : 'R';
    this.torch.removeFromParent();
    if (torchOn) {
      b['arm' + T].rotation.x = 0.35 + sw * 0.05 * go; b['fore' + T].rotation.x = 1.2 + clamp(s.p || 0, -0.8, 0.7) + 0.55 * c + 0.2 * run;
      b['arm' + T].rotation.z = right ? 0.04 : -0.04; b['fore' + T].add(this.torch); this.torch.position.set(right ? 0.006 : -0.006, -0.32, -0.03); this.torch.rotation.x = -Math.PI / 2;
    }
    this.carry(s.ca || 0);
    if (two) { for (const S of ['L', 'R']) { b['arm' + S].rotation.x = 0.55 + 0.03 * sw; b['fore' + S].rotation.x = 0.95; b['arm' + S].rotation.z = S === 'L' ? 0.16 : -0.16; } b.chest.rotation.x += 0.12; }
    else if (s.ca === 'bag' && this.carried) { b['arm' + O].rotation.x = 0.05 + sw * 0.08 * go; b['fore' + O].rotation.x = 0.1; b['arm' + O].rotation.z = O === 'L' ? -0.2 : 0.2; if (this.carried.parent !== b['fore' + O]) b['fore' + O].add(this.carried); this.carried.position.set(O === 'L' ? -0.05 : 0.05, -0.72, 0); }
    this.hold(two ? 0 : s.hd || 0);
    if (this.item) {        // held up in front, the bag slung on that hip
      const q = O === 'L' ? -1 : 1; b['arm' + O].rotation.set(0.5 + sw * 0.03 * go, 0, q * 0.02); b['fore' + O].rotation.x = 1.12; this.item.position.set(q * 0.2, -0.12 + this.itemAt[0], -0.42 + this.itemAt[1]); this.item.rotation.y = q * 0.25;
      if (this.carried) { if (this.carried.parent !== b.hips) b.hips.add(this.carried); this.carried.position.set(q * 0.36, -0.42, 0.04); }
    }
    if (po === 1) {         // upside down on a rope
      const sway = Math.sin(t * 1.3) * 0.12; root.position.y = base + 3.05; root.rotation.set(sway, s.y + Math.sin(t * 0.5) * 0.7, Math.PI + sway * 0.6, 'YXZ');
      const w = Math.sin(t * 7) * 0.25; b.legR.rotation.x = 0; b.legL.rotation.x = 0.9 + w; b.shinL.rotation.x = -1.3; b.shinR.rotation.x = 0; b.armL.rotation.set(2.7 + w, 0, -0.35); b.armR.rotation.set(2.9 - w, 0, 0.4); b.foreL.rotation.x = b.foreR.rotation.x = 0.3; b.hem.rotation.x = 0;
    } else if (po === 2) {  // sitting on the ground
      b.hips.position.y = 0.2; b.legL.rotation.x = b.legR.rotation.x = 1.9; b.shinL.rotation.x = b.shinR.rotation.x = -2.1; b.hem.rotation.x = 1.0; b.chest.rotation.x = -0.35; b.head.rotation.x = -0.45; b.armL.rotation.x = b.armR.rotation.x = 1.0; b.foreL.rotation.x = b.foreR.rotation.x = 0.7;
    } else if (po === 3) { b['arm' + O].rotation.set(2.75, 0, (O === 'L' ? -1 : 1) * (0.25 + Math.sin(t * 7) * 0.3)); b['fore' + O].rotation.x = 0.2; }
    else if (po === 4) {    // it has stopped pretending
      const j = () => (Math.random() - 0.5) * 0.35; b.chest.rotation.set(-0.5 + j(), j(), j()); b.head.rotation.set(1.1 + j(), j() * 2, 0.5 + j()); b.armL.rotation.set(-1.1 + j(), 0, -0.9); b.armR.rotation.set(-1.0 + j(), 0, 0.9); b.foreL.rotation.x = b.foreR.rotation.x = -0.5; b.chest.scale.set(1, 1.12, 1); b.foreL.scale.y = b.foreR.scale.y = 1.6;
    }
    if (po !== 4 && b.foreL.scale.y !== 1) { b.chest.scale.set(1, 1, 1); b.foreL.scale.y = b.foreR.scale.y = 1; }
    if (this.number) this.number.visible = !!(s.lk & 2) && !peep;
    this.mesh.castShadow = !!(s.lk & 8); for (const m of [this.carried, this.item]) if (m) m.castShadow = this.mesh.castShadow;
    this.lit = torchOn && !peep;
    this.beam.material.uniforms.k.value = 1; this.torch.visible = !peep;
    // At the peephole everyone is the same dark shape, standing the same way.
    this.dark.root.visible = !!peep; this.mesh.visible = !peep; for (const m of [this.carried, this.item]) if (m) m.visible = !peep;
    if (peep) { const q = this.dark.bone; q.chest.rotation.x = -0.05 + Math.sin(t * 1.1) * 0.01; q.head.rotation.x = -0.12; q.head.rotation.y = Math.sin(t * 0.3) * 0.08; for (const k of ['armL', 'armR']) q[k].rotation.x = 0.06; for (const L of ['legL', 'legR']) q[L].rotation.x = b[L].rotation.x; for (const L of ['shinL', 'shinR']) q[L].rotation.x = b[L].rotation.x; }
  }
  mouth(v) { root(this); return this.bone.head.localToWorld(v.set(0, 0.1, -0.24)); }
  torchAt(v) { return this.torch.localToWorld(v.set(0, 0, -0.14)); }
}
const root = p => p.root.updateMatrixWorld(true);

export class Body {
  constructor(n) {
    this.n = n; const rig = new Rig(BONES, geometry(n), kit.solid); this.root = new THREE.Group(); this.inner = rig.root; this.root.add(rig.root); this.bone = rig.bone; this.yaw = n * 1.7;
    if (n) this.bone.chest.add(numberCard(n));
    const b = this.bone; b.armL.rotation.set(2.5, 0, -0.5); b.foreL.rotation.x = 0.7; b.armR.rotation.set(0.3, 0, 0.5); b.foreR.rotation.x = 0.5; b.legL.rotation.set(0.35, 0, -0.16); b.shinL.rotation.x = -0.8; b.legR.rotation.set(-0.02, 0, 0.12); b.head.rotation.set(-0.1, 0.5, 0.25); b.hem.scale.set(1.05, 1, 0.75);
  }
  update(dt, s, puller) {
    const base = s.l < 0 ? -3 : 0; let y = 0.13, lift = 0;
    if (this.last) { const dx = s.x - this.last[0], dz = s.z - this.last[1]; if (Math.hypot(dx, dz) > 0.004) this.yaw += angleDiff(Math.atan2(-dx, -dz), this.yaw) * Math.min(1, dt * 4); }
    this.last = [s.x, s.z];
    if (puller) { this.yaw += angleDiff(Math.atan2(-(puller.x - s.x), -(puller.z - s.z)), this.yaw) * Math.min(1, dt * 5); lift = 0.12; this.bone.armL.rotation.set(2.95, 0, -0.1); this.bone.armR.rotation.set(2.95, 0, 0.1); this.bone.foreL.rotation.x = this.bone.foreR.rotation.x = 0; }
    else if (s.c) { y = 0.82; lift = -0.05; this.bone.chest.rotation.x = 0.3; this.bone.legL.rotation.x = this.bone.legR.rotation.x = 0.5; } else this.bone.chest.rotation.x = 0;
    this.root.position.set(s.x, base + y, s.z); this.root.rotation.y = this.yaw; this.inner.rotation.x = -Math.PI / 2 + lift; this.inner.position.set(0, 0, 0.9);
  }
}

// What you see of yourself.
export class Hands {
  constructor() { this.root = new THREE.Group(); this.root.scale.setScalar(0.36); this.t = 0; this.sway = [0, 0]; this.kind = null; }
  arm(n, s, g) {
    const c = n ? coat(n) : 0x222222;
    g.mat('cloth', c, { wet: 0.35 }).tube([{ p: [s * 0.32, -0.42, 0.2], r: 0.085 }, { p: [s * 0.25, -0.3, -0.18], r: 0.066 }, { p: [s * 0.235, -0.265, -0.3], r: 0.072 }], 9);
    g.mat('cloth', 0x141416).tube([{ p: [s * 0.236, -0.266, -0.29], r: 0.04 }, { p: [s * 0.228, -0.246, -0.37], rx: 0.05, ry: 0.036 }, { p: [s * 0.222, -0.235, -0.43], rx: 0.045, ry: 0.034 }], 8);
  }
  set(n, carry, torch) {
    const key = n + '|' + carry + '|' + torch; if (key === this.kind) return; this.kind = key; this.root.clear();
    const g = new Geo(), two = carry && carry !== 'bag';
    if (two) { this.arm(n, -1, g); this.arm(n, 1, g); } else if (torch) this.arm(n, 1, g); 
    if (carry === 'bag') this.arm(n, -1, g);
    if (!g.empty) this.root.add(meshOf(g, kit.solid, { cast: false, receive: false }));
    if (torch && !two) { const t = itemMesh('torch'); t.castShadow = t.receiveShadow = false; t.position.set(0.222, -0.205, -0.44); t.scale.setScalar(1.25); this.root.add(t);
      const f = new Geo(); f.mat('cloth', 0x141416); for (let i = 0; i < 4; i++) f.tube([{ p: [0.27, -0.235, -0.36 - i * 0.026], r: 0.014 }, { p: [0.255, -0.178, -0.37 - i * 0.026], r: 0.014 }, { p: [0.21, -0.172, -0.37 - i * 0.026], r: 0.012 }], 5); this.root.add(meshOf(f, kit.solid, { cast: false, receive: false })); }
    if (carry === 'bag') { const b = itemMesh('bag'); b.castShadow = false; b.position.set(-0.26, -0.82, -0.52); this.root.add(b); }
    else if (two && carry !== 'end' && carry !== 'body') { const m = itemMesh(carry); m.castShadow = false; const b = m.geometry.boundingBox, h = b.max.y - b.min.y, w = b.max.x - b.min.x, s = Math.min(1, 0.62 / Math.max(w, h * 0.8)); m.scale.setScalar(s); m.position.set(0, -0.36 - Math.max(0, h * s - 0.34), -0.62); m.rotation.y = 0.12; this.root.add(m); }
    else if (carry === 'body') { const f = new Geo(); f.mat('cloth', 0x2a2926, { wet: 0.4 }).tube([{ p: [-0.55, -0.34, -0.66], rx: 0.17, ry: 0.14 }, { p: [-0.1, -0.36, -0.6], rx: 0.2, ry: 0.17 }, { p: [0.35, -0.36, -0.62], rx: 0.16, ry: 0.14 }, { p: [0.7, -0.44, -0.7], rx: 0.1, ry: 0.1 }], 9); this.root.add(meshOf(f, kit.solid, { cast: false, receive: false })); }
    else if (carry === 'end') { const f = new Geo(); f.mat('wood', 0x2b1b12, { wet: 0.5 }).box(0, -0.3, -0.62, 0.8, 0.14, 0.36); this.root.add(meshOf(f, kit.solid, { cast: false, receive: false })); }
  }
  update(dt, speed, turnX, turnY, crouch) {
    this.t += dt * (1.2 + speed * 2.3); const k = Math.min(1, dt * 9), go = Math.min(1, speed / 3);
    this.sway[0] = lerp(this.sway[0], clamp(turnX, -0.06, 0.06), k); this.sway[1] = lerp(this.sway[1], clamp(turnY, -0.06, 0.06), k);
    this.root.position.set(0.035 * (this.kind?.endsWith('1') ? 1 : 0) + Math.cos(this.t) * 0.006 * go + this.sway[0] * 0.35, -0.018 - Math.abs(Math.sin(this.t)) * 0.008 * go + this.sway[1] * 0.3 + Math.sin(this.t * 0.7) * 0.001, 0);
  }
}
