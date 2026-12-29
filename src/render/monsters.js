// The things in the fog. Built for the outline first.
import * as THREE from 'three';
import { Geo, Rig, boneIndex, kit, meshOf } from './gfx.js';
import { itemMesh } from './items.js';
import { hood, coat } from './people.js';
import { lerp, clamp } from '../rng.js';

class Mover {
  start(s, dt) {
    if (this.last) { const d = Math.hypot(s.x - this.last[0], s.z - this.last[1]); if (d < 4 && dt > 0) { this.speed = lerp(this.speed, d / dt, Math.min(1, dt * 7)); this.walked = d; } else this.walked = 0; } else { this.speed = 0; this.walked = 0; }
    this.last = [s.x, s.z]; this.t += dt; this.root.position.set(s.x, s.l < 0 ? -3 : 0, s.z); this.root.rotation.y = s.y;
    for (const k in this.bone) { this.bone[k].rotation.set(0, 0, 0); this.bone[k].position.copy(this.bone[k].userData.home); }
    this.act = this.act || [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 6; i++) this.act[i] = lerp(this.act[i], (s.a || 0) === i ? 1 : 0, Math.min(1, dt * 6));
  }
}

// --- The Listener: long, low, no eyes ---------------------------------------
const LB = [['pelvis', null, 0, 0.74, 0.85], ['mid', 'pelvis', 0, 0.86, 0.35], ['ribs', 'mid', 0, 0.82, -0.2], ['neck', 'ribs', 0, 0.74, -0.62], ['head', 'neck', 0, 0.6, -0.98], ['jaw', 'head', 0, 0.56, -1.04],
  ...[['L', -1], ['R', 1]].flatMap(([k, s]) => [['up' + k, 'ribs', s * 0.2, 0.8, -0.36], ['lo' + k, 'up' + k, s * 0.56, 1.2, -0.2], ['ha' + k, 'lo' + k, s * 0.5, 0.12, -0.78],
    ['th' + k, 'pelvis', s * 0.14, 0.74, 0.86], ['sh' + k, 'th' + k, s * 0.46, 1.02, 0.5], ['ft' + k, 'sh' + k, s * 0.42, 0.1, 1.12]])];
const lb = boneIndex(LB);
let listenerGeo;
function listener() {
  if (listenerGeo) return listenerGeo;
  const g = new Geo(), SKIN = 0x5b534c, w = 0.5; g.jitter = 0;
  g.shade = (x, y) => clamp(0.35 + y * 0.8, 0.4, 1);
  g.mat('skin', SKIN, { wet: w }).tube([{ p: [0, 0.7, 1.08], rx: 0.05, ry: 0.05, b: lb.pelvis }, { p: [0, 0.74, 0.96], rx: 0.13, ry: 0.11, b: lb.pelvis }, { p: [0, 0.77, 0.78], rx: 0.14, ry: 0.12, b: lb.pelvis }, { p: [0, 0.82, 0.56], rx: 0.09, ry: 0.085, b: [lb.pelvis, lb.mid, 0.5] },
    { p: [0, 0.86, 0.32], rx: 0.085, ry: 0.08, b: lb.mid }, { p: [0, 0.82, 0.12], rx: 0.15, ry: 0.15, b: [lb.mid, lb.ribs, 0.5] }, { p: [0, 0.77, -0.08], rx: 0.2, ry: 0.21, b: lb.ribs }, { p: [0, 0.77, -0.28], rx: 0.21, ry: 0.2, b: lb.ribs }, { p: [0, 0.8, -0.44], rx: 0.15, ry: 0.13, b: lb.ribs },
    { p: [0, 0.77, -0.6], rx: 0.075, ry: 0.08, b: [lb.ribs, lb.neck, 0.6] }, { p: [0, 0.7, -0.78], rx: 0.06, ry: 0.065, b: lb.neck }, { p: [0, 0.64, -0.92], rx: 0.07, ry: 0.075, b: [lb.neck, lb.head, 0.6] }], 11);
  // Ribs and backbone under the skin
  g.bone = lb.ribs; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.mat('skin', 0x665d54, { wet: w }).tube([{ p: [s * 0.03, 0.97 - i * 0.008, 0.12 - i * 0.09], r: 0.012 }, { p: [s * 0.18, 0.88, 0.1 - i * 0.09], r: 0.017 }, { p: [s * 0.2, 0.72, 0.05 - i * 0.09], r: 0.016 }, { p: [s * 0.09, 0.59, 0.0 - i * 0.085], r: 0.009 }], 5);
  for (let i = 0; i < 15; i++) { const z = 0.95 - i * 0.105; g.bone = z > 0.6 ? lb.pelvis : z > 0.2 ? lb.mid : z > -0.5 ? lb.ribs : lb.neck; const y = z > 0.6 ? 0.86 : z > 0.2 ? 0.93 : z > -0.35 ? 0.98 : 0.9; g.tube([{ p: [0, y - 0.03, z], rx: 0.024, ry: 0.034 }, { p: [0, y + 0.045, z + 0.03], r: 0.005 }], 5); }
  // Head: a long blank skull, split to the back by the mouth
  g.mat('skin', 0x716a60, { wet: 0.7 }).tube([{ p: [0, 0.68, -0.86], rx: 0.06, ry: 0.06, b: lb.head }, { p: [0, 0.71, -0.95], rx: 0.11, ry: 0.105, b: lb.head }, { p: [0, 0.69, -1.08], rx: 0.115, ry: 0.1, b: lb.head }, { p: [0, 0.63, -1.24], rx: 0.085, ry: 0.07, b: lb.head }, { p: [0, 0.575, -1.38], rx: 0.055, ry: 0.045, b: lb.head }, { p: [0, 0.545, -1.45], rx: 0.02, ry: 0.02, b: lb.head }], 11);
  g.mat('skin', 0x594c43, { wet: 0.7 }).tube([{ p: [0, 0.58, -0.92], rx: 0.07, ry: 0.05, b: lb.jaw }, { p: [0, 0.53, -1.08], rx: 0.085, ry: 0.032, b: lb.jaw }, { p: [0, 0.47, -1.26], rx: 0.06, ry: 0.024, b: lb.jaw }, { p: [0, 0.44, -1.4], rx: 0.03, ry: 0.018, b: lb.jaw }], 9);
  g.mat('plain', 0x140505, { wet: 1 }).tube([{ p: [0, 0.6, -0.95], rx: 0.07, ry: 0.05, b: lb.head }, { p: [0, 0.55, -1.2], rx: 0.055, ry: 0.03, b: lb.jaw }], 8);
  g.mat('plain', 0xb8ab8c, { wet: 0.9 });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const q = i / 8, z = -1.08 - q * 0.33, h = 0.05 + 0.035 * ((i * 5) % 3); g.bone = lb.head; g.tube([{ p: [s * (0.085 - q * 0.05), 0.64 - q * 0.085, z], r: 0.007 }, { p: [s * (0.08 - q * 0.05), 0.64 - q * 0.085 - h, z - 0.01], r: 0.001 }], 4); g.bone = lb.jaw; g.tube([{ p: [s * (0.072 - q * 0.05), 0.53 - q * 0.075, z], r: 0.007 }, { p: [s * (0.074 - q * 0.05), 0.53 - q * 0.075 + h * 0.9, z], r: 0.001 }], 4); }
  // Where ears should be: ridged pits
  g.bone = lb.head; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { g.mat('plain', 0x120808, { wet: 1 }).ball(s * (0.1 - k * 0.004), 0.725 - k * 0.035, -0.93 - k * 0.06, 0.016, 0.02, 0.026); g.mat('skin', 0x8f8175, { wet: 0.7 }).tube([{ p: [s * 0.105, 0.76 - k * 0.035, -0.89 - k * 0.06], r: 0.006 }, { p: [s * 0.135, 0.74 - k * 0.035, -0.9 - k * 0.06], r: 0.014 }, { p: [s * 0.115, 0.69 - k * 0.035, -0.92 - k * 0.06], r: 0.006 }], 4); }
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    g.mat('skin', SKIN, { wet: w }).tube([{ p: [s * 0.12, 0.82, -0.34], r: 0.07, b: lb.ribs }, { p: [s * 0.26, 0.9, -0.33], r: 0.052, b: lb['up' + k] }, { p: [s * 0.48, 1.12, -0.24], r: 0.036, b: lb['up' + k] }, { p: [s * 0.57, 1.21, -0.2], r: 0.042, b: [lb['up' + k], lb['lo' + k], 0.5] }, { p: [s * 0.57, 1.08, -0.3], r: 0.036, b: lb['lo' + k] }, { p: [s * 0.53, 0.55, -0.6], r: 0.024, b: lb['lo' + k] }, { p: [s * 0.5, 0.14, -0.78], r: 0.028, b: [lb['lo' + k], lb['ha' + k], 0.6] }], 7);
    g.bone = lb['ha' + k]; for (let f = 0; f < 4; f++) { const a = (f - 1.5) * 0.36 - s * 0.1; g.tube([{ p: [s * 0.5, 0.12, -0.78], r: 0.018 }, { p: [s * 0.5 + Math.sin(a) * 0.14, 0.13, -0.78 - Math.cos(a) * 0.14], r: 0.013 }, { p: [s * 0.5 + Math.sin(a) * 0.27, 0.015, -0.78 - Math.cos(a) * 0.27], r: 0.004 }], 5); }
    g.tube([{ p: [s * 0.09, 0.76, 0.86], r: 0.075, b: lb.pelvis }, { p: [s * 0.22, 0.84, 0.76], r: 0.06, b: lb['th' + k] }, { p: [s * 0.46, 1.03, 0.5], r: 0.04, b: [lb['th' + k], lb['sh' + k], 0.5] }, { p: [s * 0.45, 0.7, 0.75], r: 0.032, b: lb['sh' + k] }, { p: [s * 0.42, 0.12, 1.1], r: 0.026, b: [lb['sh' + k], lb['ft' + k], 0.6] }], 7);
    g.bone = lb['ft' + k]; for (let f = 0; f < 3; f++) { const a = (f - 1) * 0.4; g.tube([{ p: [s * 0.42, 0.09, 1.12], r: 0.02 }, { p: [s * 0.42 + Math.sin(a) * 0.2, 0.012, 1.12 - Math.cos(a) * 0.2], r: 0.005 }], 5); }
  }
  return listenerGeo = g.build();
}
export class Listener extends Mover {
  constructor() { super(); const r = new Rig(LB, listener(), kit.solid); this.root = r.root; this.bone = r.bone; this.t = Math.random() * 9; this.phase = 0; this.tick = 0; this.tilt = [0, 0, 0]; this.root.scale.setScalar(1.12); }
  update(dt, s) {
    this.start(s, dt); const b = this.bone, t = this.t, [idle, hunt, hit, flee, hark, sniff] = this.act, fast = clamp(this.speed / 5, 0, 1), go = clamp(this.speed / 0.6, 0, 1);
    this.phase += this.walked * lerp(4.4, 2.3, fast); const p = this.phase;
    // It listens in jerks: the head snaps to a new angle, then is perfectly still.
    this.tick -= dt; if (this.tick <= 0) { this.tick = 0.25 + Math.random() * (fast > 0.4 ? 0.5 : 1.6); this.tilt = [(Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.1]; this.snap = 1; }
    this.now = this.now || [0, 0, 0]; for (let i = 0; i < 3; i++) this.now[i] = lerp(this.now[i], this.tilt[i] * (1 - 0.75 * hunt - 0.8 * hit), Math.min(1, dt * 26));
    b.head.rotation.set(this.now[0] * 0.5 - 0.1 + 0.25 * hunt, this.now[1] * 0.6, this.now[2]); b.neck.rotation.set(0.1 + 0.2 * hunt + Math.sin(p * 2) * 0.06 * go, this.now[1] * 0.4, 0);
    b.jaw.rotation.x = -0.1 - 0.5 * hunt - 0.9 * hit - Math.max(0, Math.sin(t * 2.1)) * 0.06; 
    b.mid.rotation.y = Math.sin(p) * 0.16 * go; b.ribs.rotation.y = -Math.sin(p) * 0.2 * go; b.ribs.rotation.x = Math.sin(p * 2) * 0.05 * go; b.pelvis.position.y += Math.sin(p * 2) * 0.03 * go - 0.1 * hunt * (1 - fast); b.pelvis.rotation.z = Math.sin(p) * 0.08 * go;
    const A = (0.42 + 0.3 * fast) * go;
    const limb = (u, l, h, ph, k) => { const q = Math.sin(p + ph), up = Math.max(0, Math.cos(p + ph)); b[u].rotation.x = q * A * k; b[u].rotation.z = (u.endsWith('L') ? -1 : 1) * up * 0.22 * go; b[l].rotation.x = q * A * 0.55 * k + up * 0.45 * go; b[h].rotation.x = -q * A * 1.2 * k - up * 0.5 * go; };
    limb('upL', 'loL', 'haL', 0, 1); limb('upR', 'loR', 'haR', Math.PI, 1); limb('thL', 'shL', 'ftL', Math.PI + 0.4, 0.9); limb('thR', 'shR', 'ftR', 0.4, 0.9);
    if (hit > 0.02) { b.mid.rotation.x += 0.42 * hit; b.ribs.rotation.x += 0.5 * hit; b.neck.rotation.x -= 0.5 * hit; b.head.rotation.x -= 0.3 * hit; for (const [k, s] of [['L', -1], ['R', 1]]) { b['up' + k].rotation.x += 0.15 * hit; b['up' + k].rotation.z += s * 0.35 * hit; b['lo' + k].rotation.x += (0.75 + 0.12 * Math.sin(t * 17 + s)) * hit; b['ha' + k].rotation.x += 0.5 * hit; } }
    if (flee > 0.02) { b.head.rotation.x -= 0.6 * flee; b.pelvis.position.y -= 0.12 * flee; }
    // Listening: everything stops, the head comes up and turns one ear. Sniffing: the neck stretches out to you and the jaw hangs.
    if (hark > 0.02) { b.head.rotation.x = lerp(b.head.rotation.x, 0.35, hark); b.head.rotation.y = lerp(b.head.rotation.y, 0.5, hark); b.head.rotation.z = lerp(b.head.rotation.z, 0.75, hark); b.jaw.rotation.x = lerp(b.jaw.rotation.x, -0.02, hark); b.neck.rotation.x += 0.3 * hark; }
    if (sniff > 0.02) { const h = Math.sin(t * 5.5) * 0.05; b.mid.rotation.x += 0.36 * sniff; b.ribs.rotation.x += 0.42 * sniff; b.neck.rotation.x += (-0.3 + h) * sniff; b.head.rotation.set(lerp(b.head.rotation.x, -0.42 + h, sniff), lerp(b.head.rotation.y, Math.sin(t * 1.3) * 0.18, sniff), lerp(b.head.rotation.z, Math.sin(t * 0.9) * 0.35, sniff)); b.jaw.rotation.x = lerp(b.jaw.rotation.x, -0.5 - h, sniff); }
    if (idle > 0.5 && go < 0.1) b.ribs.position.y += Math.sin(t * 1.7) * 0.012;
  }
}

// --- The Tall One: legs, mostly -------------------------------------------------
const TB = [['hips', null, 0, 6.5, 0], ['mid', 'hips', 0, 7.4, 0.12], ['chest', 'mid', 0, 8.35, -0.1], ['neck', 'chest', 0, 8.95, -0.55], ['head', 'neck', 0, 9.15, -1.05],
  ...[['L', -1], ['R', 1]].flatMap(([k, s]) => [['th' + k, 'hips', s * 0.24, 6.45, 0], ['sh' + k, 'th' + k, s * 0.42, 3.5, -0.42], ['ft' + k, 'sh' + k, s * 0.42, 0.22, 0.1],
    ['up' + k, 'chest', s * 0.5, 8.65, -0.2], ['lo' + k, 'up' + k, s * 0.92, 6.1, 0.25], ['ha' + k, 'lo' + k, s * 0.8, 3.5, -0.3]])];
const tb = boneIndex(TB);
let tallGeo;
function tall() {
  if (tallGeo) return tallGeo;
  const g = new Geo(), C = 0x1d1a17; g.jitter = 0;
  g.mat('bark', C, { wet: 0.12 }).tube([{ p: [0, 6.25, 0], rx: 0.22, ry: 0.16, b: tb.hips }, { p: [0, 6.6, 0.02], rx: 0.25, ry: 0.17, b: tb.hips }, { p: [0, 7.1, 0.12], rx: 0.15, ry: 0.13, b: [tb.hips, tb.mid, 0.5] }, { p: [0, 7.6, 0.12], rx: 0.2, ry: 0.17, b: tb.mid }, { p: [0, 8.2, -0.02], rx: 0.36, ry: 0.25, b: tb.chest }, { p: [0, 8.6, -0.2], rx: 0.44, ry: 0.22, b: tb.chest }, { p: [0, 8.85, -0.42], rx: 0.17, ry: 0.15, b: [tb.chest, tb.neck, 0.5] }, { p: [0, 8.98, -0.72], rx: 0.075, ry: 0.08, b: tb.neck }, { p: [0, 9.08, -0.98], rx: 0.07, ry: 0.075, b: [tb.neck, tb.head, 0.6] }], 10);
  g.bone = tb.head; g.mat('skin', 0x4a443d, { wet: 0.3 }).tube([{ p: [0, 9.42, -1.0], rx: 0.07, ry: 0.07 }, { p: [0, 9.34, -1.05], rx: 0.15, ry: 0.17 }, { p: [0, 9.15, -1.12], rx: 0.16, ry: 0.18 }, { p: [0, 8.92, -1.18], rx: 0.11, ry: 0.13 }, { p: [0, 8.6, -1.2], rx: 0.07, ry: 0.07 }, { p: [0, 8.5, -1.2], rx: 0.03, ry: 0.03 }], 9);
  g.mat('plain', 0x010101).ball(-0.065, 9.2, -1.27, 0.042, 0.06, 0.04).ball(0.065, 9.2, -1.27, 0.042, 0.06, 0.04).ball(0, 8.84, -1.27, 0.05, 0.17, 0.05);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    g.mat('bark', C, { wet: 0.12 }).tube([{ p: [s * 0.16, 6.55, 0], r: 0.17, b: tb.hips }, { p: [s * 0.27, 6.1, -0.06], r: 0.17, b: tb['th' + k] }, { p: [s * 0.36, 4.8, -0.25], r: 0.125, b: tb['th' + k] }, { p: [s * 0.41, 3.7, -0.4], r: 0.115, b: tb['th' + k] }, { p: [s * 0.42, 3.5, -0.42], r: 0.15, b: [tb['th' + k], tb['sh' + k], 0.5] }, { p: [s * 0.42, 3.25, -0.38], r: 0.115, b: tb['sh' + k] }, { p: [s * 0.42, 1.8, -0.12], r: 0.095, b: tb['sh' + k] }, { p: [s * 0.42, 0.3, 0.09], r: 0.075, b: [tb['sh' + k], tb['ft' + k], 0.5] }, { p: [s * 0.42, 0.06, 0.12], r: 0.1, b: tb['ft' + k] }], 9);
    g.bone = tb['ft' + k]; for (let f = 0; f < 4; f++) { const a = f < 3 ? (f - 1) * 0.5 : Math.PI; g.tube([{ p: [s * 0.42, 0.12, 0.08], r: 0.07 }, { p: [s * 0.42 + Math.sin(a) * 0.3, 0.1, 0.08 - Math.cos(a) * 0.3], r: 0.045 }, { p: [s * 0.42 + Math.sin(a) * 0.62, 0.02, 0.08 - Math.cos(a) * 0.62], r: 0.012 }], 6); }
    g.tube([{ p: [s * 0.34, 8.6, -0.2], r: 0.13, b: tb.chest }, { p: [s * 0.54, 8.45, -0.18], r: 0.1, b: tb['up' + k] }, { p: [s * 0.8, 7.0, 0.1], r: 0.07, b: tb['up' + k] }, { p: [s * 0.92, 6.1, 0.25], r: 0.088, b: [tb['up' + k], tb['lo' + k], 0.5] }, { p: [s * 0.87, 5.0, 0.02], r: 0.062, b: tb['lo' + k] }, { p: [s * 0.8, 3.6, -0.28], r: 0.05, b: [tb['lo' + k], tb['ha' + k], 0.6] }, { p: [s * 0.8, 3.4, -0.32], rx: 0.1, ry: 0.05, b: tb['ha' + k] }], 7);
    g.bone = tb['ha' + k]; for (let f = 0; f < 4; f++) { const x = s * 0.8 + (f - 1.5) * 0.055; g.tube([{ p: [x, 3.42, -0.32], r: 0.026 }, { p: [x + (f - 1.5) * 0.07, 2.9, -0.44], r: 0.02 }, { p: [x + (f - 1.5) * 0.05, 2.35, -0.34], r: 0.006 }], 5); }
  }
  // Rags of something it once wore
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r0 = 0.33, x = Math.cos(a) * r0, z = Math.sin(a) * 0.23, h = 1.2 + 1.5 * Math.abs(Math.sin(i * 4.7)), w = 0.09; g.bone = tb.mid; g.mat('cloth', 0x15130f); const tx = -Math.sin(a) * w, tz = Math.cos(a) * w, y = 8.05;
    for (const q of [1, -1]) g.quad([x - tx * q, y - h, z - tz * q], [x + tx * 0.4 * q, y - h - 0.2, z + tz * 0.4 * q], [x * 0.9 + tx * q, y, z * 0.9 + tz * q], [x * 0.9 - tx * q, y, z * 0.9 - tz * q]); }
  return tallGeo = g.build();
}
export class TallOne extends Mover {
  constructor() { super(); const r = new Rig(TB, tall(), kit.tall); this.root = r.root; this.bone = r.bone; this.t = Math.random() * 9; this.phase = Math.random() * 6; this.step = 0; }
  // Returns true on the frame a foot lands.
  update(dt, s) {
    this.start(s, dt); const b = this.bone, t = this.t, [, hunt, hit] = this.act, go = clamp(this.speed / 0.8, 0, 1); this.phase += this.walked * 0.82; const p = this.phase;
    const leg = (k, ph) => { const q = Math.sin(p + ph), up = Math.max(0, Math.cos(p + ph)); b['th' + k].rotation.x = (q * 0.33 + up * 0.22) * go; b['sh' + k].rotation.x = -up * 0.8 * go - 0.05 * q * go; b['ft' + k].rotation.x = -(q * 0.28 - up * 0.45) * go; };
    leg('L', 0); leg('R', Math.PI);
    b.hips.position.y -= (0.28 * Math.sin(p) * Math.sin(p)) * go; b.hips.rotation.z = Math.sin(p) * 0.045 * go; b.hips.rotation.y = Math.sin(p) * 0.1 * go;
    b.mid.rotation.x = -0.1 - 0.06 * go + Math.sin(t * 0.5) * 0.02; b.chest.rotation.x = -0.12 - 0.12 * hunt; b.chest.rotation.y = -Math.sin(p) * 0.16 * go; b.neck.rotation.x = -0.2 * hunt; b.head.rotation.set(-0.15 * hunt + 0.15 * Math.sin(t * 0.31), Math.sin(t * 0.37) * 0.6 * (1 - hunt), 0.35 * Math.sin(t * 0.23));
    b.upL.rotation.set(-Math.sin(p) * 0.2 * go, 0, -0.04 - 0.02 * Math.sin(t)); b.upR.rotation.set(Math.sin(p) * 0.2 * go, 0, 0.04); b.loL.rotation.x = 0.15 + 0.1 * Math.max(0, -Math.sin(p)) * go; b.loR.rotation.x = 0.15 + 0.1 * Math.max(0, Math.sin(p)) * go; b.haL.rotation.x = -0.1 + Math.sin(t * 0.8) * 0.08; b.haR.rotation.x = -0.1 + Math.sin(t * 0.7 + 1) * 0.08;
    if (hit > 0.01) { b.hips.position.y -= 1.0 * hit; b.thL.rotation.x += 0.55 * hit; b.thR.rotation.x += 0.35 * hit; b.shL.rotation.x -= 1.0 * hit; b.shR.rotation.x -= 0.75 * hit; b.ftL.rotation.x += 0.45 * hit; b.ftR.rotation.x += 0.4 * hit; b.mid.rotation.x -= 0.75 * hit; b.chest.rotation.x -= 0.7 * hit; b.neck.rotation.x -= 0.3 * hit; b.upR.rotation.x += 1.15 * hit; b.loR.rotation.x += 0.3 * hit; b.upL.rotation.x += 0.7 * hit; }
    const n = Math.floor(p / Math.PI + 0.5), land = n !== this.step && go > 0.3; this.step = n; return land;
  }
}

// --- The Undertaker: patient, busy, never looks at you ------------------------
const UB = [['hips', null, 0, 1.1, 0], ['chest', 'hips', 0, 1.45, 0.02], ['head', 'chest', 0, 1.82, -0.2], ['hem', 'hips', 0, 0.9, 0],
  ['upL', 'chest', -0.3, 1.74, -0.06], ['loL', 'upL', -0.36, 1.26, -0.02], ['upR', 'chest', 0.3, 1.74, -0.06], ['loR', 'upR', 0.36, 1.26, -0.02]];
const ub = boneIndex(UB);
let underGeo;
function undertaker() {
  if (underGeo) return underGeo;
  const g = new Geo(), C = 0x131214; g.jitter = 0.02;
  g.shade = (x, y) => (y < 0.5 ? 1.5 - y : 1);
  g.mat('cloth', C, { wet: 0.2 }).tube([{ p: [0, 0.02, 0.2], rx: 0.5, ry: 0.56, b: ub.hem }, { p: [0, 0.3, 0.08], rx: 0.38, ry: 0.4, b: ub.hem }, { p: [0, 0.8, 0.02], rx: 0.27, ry: 0.25, b: [ub.hem, ub.hips, 0.6] }, { p: [0, 1.12, 0], rx: 0.215, ry: 0.18, b: ub.hips }, { p: [0, 1.42, 0.03], rx: 0.25, ry: 0.19, b: ub.chest }, { p: [0, 1.7, 0.02], rx: 0.33, ry: 0.2, b: ub.chest }, { p: [0, 1.84, -0.04], rx: 0.26, ry: 0.16, b: ub.chest }, { p: [0, 1.92, -0.12], rx: 0.1, ry: 0.1, b: [ub.chest, ub.head, 0.5] }], 14, { squash: (i, a) => (i < 3 ? 0.88 + 0.2 * ((a * 5 + i * 3) % 4) / 3 : 1) });
  g.bone = ub.chest; g.mat('cloth', 0x0c0b0d).tube([{ p: [0, 1.62, 0.02], rx: 0.4, ry: 0.27 }, { p: [0, 1.78, 0.0], rx: 0.35, ry: 0.22 }, { p: [0, 1.88, -0.05], rx: 0.2, ry: 0.15 }], 12, { caps: false });
  g.bone = ub.head; // grey cloth wound round and round, under a wide flat hat
  g.mat('cloth', 0x6b6455).tube([{ p: [0, 1.76, -0.25], rx: 0.05, ry: 0.05 }, { p: [0, 1.82, -0.24], rx: 0.085, ry: 0.1 }, { p: [0, 1.94, -0.22], rx: 0.1, ry: 0.125 }, { p: [0, 2.05, -0.2], rx: 0.1, ry: 0.12 }], 10, { squash: (i, a) => 0.94 + 0.12 * ((a * 3 + i) % 2) });
  for (let i = 0; i < 4; i++) g.mat('cloth', 0x5a5345).at(0, 1.81 + i * 0.05, -0.232, 0, 0.25 - i * 0.12, (i % 2 ? 1 : -1) * 0.2).tube([{ p: [0, -0.016, 0], rx: 0.093 + i * 0.004, ry: 0.113 + i * 0.004 }, { p: [0, 0.016, 0], rx: 0.095 + i * 0.004, ry: 0.115 + i * 0.004 }], 10, { caps: false });
  g.at(0, 2.05, -0.2, 0, -0.16).mat('cloth', 0x0a090a, { wet: 0.2 }).tube([{ p: [0, -0.012, 0], rx: 0.36, ry: 0.38 }, { p: [0, 0.012, 0], rx: 0.355, ry: 0.375 }], 16).tube([{ p: [0, 0, 0], r: 0.135 }, { p: [0, 0.15, 0], r: 0.115 }, { p: [0, 0.17, 0], r: 0.09 }], 12); g.at(0, 0, 0);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    g.mat('cloth', C, { wet: 0.2 }).tube([{ p: [s * 0.2, 1.75, -0.03], r: 0.09, b: ub.chest }, { p: [s * 0.31, 1.72, -0.06], r: 0.09, b: ub['up' + k] }, { p: [s * 0.36, 1.28, -0.02], r: 0.07, b: [ub['up' + k], ub['lo' + k], 0.5] }, { p: [s * 0.37, 0.86, -0.05], r: 0.085, b: ub['lo' + k] }], 8);
    g.bone = ub['lo' + k]; g.mat('skin', 0x5e554a, { wet: 0.3 }).tube([{ p: [s * 0.37, 0.88, -0.05], r: 0.028 }, { p: [s * 0.37, 0.76, -0.06], rx: 0.045, ry: 0.028 }], 6); for (let f = 0; f < 4; f++) g.tube([{ p: [s * 0.37 + (f - 1.5) * 0.024, 0.77, -0.06], r: 0.012 }, { p: [s * 0.37 + (f - 1.5) * 0.034, 0.66, -0.085], r: 0.01 }, { p: [s * 0.37 + (f - 1.5) * 0.03, 0.56, -0.06], r: 0.005 }], 5);
  }
  // A spade across its back
  g.bone = ub.chest; g.mat('wood', 0x3b2c1e).tube([{ p: [-0.42, 0.78, 0.27], r: 0.018 }, { p: [0.36, 2.1, 0.24], r: 0.018 }], 6); g.at(0.4, 2.17, 0.24, 0, 0, -0.53).mat('rust', 0x4a4a48, { wet: 0.6 }).box(0, 0.16, 0, 0.21, 0.32, 0.02).at(0, 0, 0);
  return underGeo = g.build();
}
export class Undertaker extends Mover {
  constructor() { super(); const r = new Rig(UB, undertaker(), kit.solid); this.root = r.root; this.bone = r.bone; this.t = Math.random() * 9; this.phase = 0; }
  update(dt, s, load) {
    this.start(s, dt); const b = this.bone, t = this.t, go = clamp(this.speed / 0.8, 0, 1), [, , , flee] = this.act; this.phase += this.walked * 2.3; const p = this.phase;
    this.pull = lerp(this.pull || 0, load ? 1 : 0, Math.min(1, dt * 4)); const k = this.pull, tug = Math.max(0, Math.sin(p)) * go;
    b.hips.position.y += -Math.abs(Math.sin(p)) * 0.04 * go; b.hips.rotation.z = Math.sin(p) * 0.05 * go; b.chest.rotation.x = -0.2 - 0.35 * k - 0.08 * tug - 0.3 * flee; b.chest.rotation.y = -0.35 * k; b.head.rotation.set(-0.28 + 0.2 * k, Math.sin(t * 0.4) * 0.12, 0.09); b.hem.rotation.z = Math.sin(p) * 0.06 * go; b.hem.rotation.x = -0.05 * go;
    b.upL.rotation.set(0.12 - Math.sin(p) * 0.16 * go, 0, -0.08); b.loL.rotation.x = 0.25; b.upR.rotation.set(0.12 + Math.sin(p) * 0.16 * go - 1.15 * k, 0, 0.1); b.loR.rotation.x = 0.25 * (1 - k);
  }
}

export class Decoy extends Mover {
  constructor() { super(); this.root = new THREE.Group(); this.bone = {}; this.t = 0; this.toy = itemMesh('decoy'); this.root.add(this.toy); const g = new Geo(); g.mat('rust', 0x9a8a5a, { wet: 0.8 }).cyl(0, 0, 0.03, 0.006, 0.006, 0.07, 5, 'z').box(0, 0.03, 0.07, 0.03, 0.045, 0.008).box(0, -0.03, 0.07, 0.03, 0.045, 0.008); this.key = meshOf(g); this.key.position.set(0, 0.22, 0.07); this.toy.add(this.key); }
  update(dt, s) { this.start(s, dt); const q = Math.floor(this.t * 5); this.toy.rotation.z = (q % 2 ? 1 : -1) * 0.09; this.toy.position.y = (q % 2) * 0.012; this.key.rotation.z = -this.t * 3.2; }
}

// The face in the hood, for the one moment you see it.
export function wrongFace(n) {
  const g = new Geo(), root = new THREE.Group(); hood(g, n ? coat(n) : 0x1a1a1c, { cowl: false, face: true });
  // Skin pulled long over nothing much. Holes where the eyes go, and a mouth that has come undone.
  const E = [[-0.037, 0.036, 0.03, 0.042], [0.04, 0.042, 0.027, 0.047]], near = (x, y, cx, cy, rx, ry) => Math.hypot((x - cx) / rx, (y - cy) / ry);
  const f = new Geo(); f.shade = (x, y) => { let k = 1 - 0.55 * clamp(Math.abs(x) / 0.085, 0, 1) ** 2; for (const [a, b, c, d] of E) k *= clamp((near(x, y, a, b, c, d) - 0.7) / 1.1, 0.03, 1); k *= clamp((near(x, y, 0, -0.095, 0.036, 0.085) - 0.75) / 0.8, 0.03, 1); k *= 1 - 0.45 * clamp(1 - near(x, y, -0.055, -0.04, 0.022, 0.05), 0, 1) - 0.45 * clamp(1 - near(x, y, 0.056, -0.04, 0.022, 0.05), 0, 1); return k * (0.93 + 0.07 * Math.sin(y * 190 + Math.sin(x * 60) * 2)); };
  f.mat('plain', 0x8f8371, { wet: 0.45 }); const rows = []; for (let q = 0; q <= 34; q++) { const y = -0.2 + q * 0.35 / 34, u = (y + 0.02) / 0.19; rows.push({ p: [0, y, -0.095], rx: Math.max(0.004, 0.086 * Math.sqrt(Math.max(0, 1 - u * u * 0.95)) * (1 - 0.16 * clamp(-u, 0, 1))), ry: Math.max(0.004, 0.07 * Math.sqrt(Math.max(0, 1 - u * u * 0.95))) }); } f.at(0, 0, 0).tube(rows, 56);
  f.shade = null; for (const [a, b, c, d] of E) { f.mat('plain', 0x010101).ball(a, b, -0.146, c * 0.62, d * 0.66, 0.018, 14, 10); f.mat('plain', 0x6f6a60, { wet: 1 }).ball(a + 0.002, b - 0.004, -0.1635, 0.0032); }
  f.mat('plain', 0x020000).ball(0, -0.094, -0.146, 0.031, 0.062, 0.0235, 18, 16);
  g.mat('plain', 0x6e6248, { wet: 0.9 }); for (let q = -4; q <= 4; q++) { const w = Math.abs(q), r = 0.0026 + 0.0008 * ((q * 7 + 28) % 3); g.tube([{ p: [q * 0.0052, -0.045 - w * w * 0.0016, -0.167], r }, { p: [q * 0.005 + 0.001, -0.061 - w * w * 0.0013 - 0.007 * ((q + 9) % 2), -0.176], r: 0.0008 }], 5); }
  // The lower teeth, rooted inside the bottom lip and pointing up into the mouth.
  f.mat('plain', 0x5d523d, { wet: 0.9 }); for (let q = -3; q <= 3; q++) { const w = Math.abs(q), h = 0.012 + 0.006 * ((q + 9) % 2), y = -0.1375 + w * w * 0.0019; f.tube([{ p: [q * 0.0054, y, -0.1605], r: 0.0026 + 0.0006 * ((q * 5 + 30) % 3) }, { p: [q * 0.0051 + 0.0008, y + h, -0.169], r: 0.0007 }], 5); }
  const quiet = { cast: false, receive: false }, m = meshOf(f, kit.solid, quiet), at = m.geometry.attributes.position, rest = at.array.slice(); root.add(meshOf(g, kit.solid, quiet), m);
  // The whole lower face hangs off one hinge: chin, lip, hole and teeth. open: 0 shut, 1 as far as it goes.
  root.userData.jaw = open => { const up = 0.05 * (1 - open); for (let i = 1; i < rest.length; i += 3) { const k = clamp((-0.058 - rest[i]) / 0.08, 0, 1); at.array[i] = rest[i] + up * k * k * (3 - 2 * k); } at.needsUpdate = true; };
  return root;
}
