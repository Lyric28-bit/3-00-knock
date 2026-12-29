// The bag held open in front of you, and whatever you have in your hand. The things in it are the
// real things, in the same light as everything else.
import * as THREE from 'three';
import { Geo, kit, meshOf } from './gfx.js';
import { itemMesh } from './items.js';
import { sizeOf } from '../sim/goods.js';
import { clamp, lerp } from '../rng.js';

// Things that lie flat are stood up so you can see what they are: [tip towards you, turn].
const POSE = { 'pocket watch': [1.25, 0], 'silver spoons': [1.2, 0], 'war medal': [1.3, 0], 'pearl string': [1.2, 0], 'brass compass': [0.95, 0], 'fountain pen': [1.1, 0.5], 'opera glasses': [0.2, 0.5], 'wedding ring': [0.25, 0], 'black rock': [0.3, 0.6] };
const AWAKE = new Set(['porcelain doll', 'black rock', 'warm egg']);      // they look different when they are about to do something
const SPACE = 0.235, DEEP = 0.105, SCALE = 0.36, RIM = -0.03;
const CANVAS = 0x6d5a3c, LINING = 0x7a6748, LEATHER = 0x3b2415;

const curve = (w, n = 5) => (Math.abs(Math.cos(w)) ** n + Math.abs(Math.sin(w)) ** n) ** (-1 / n);
// An open satchel with soft walls between the spaces. `walls`: where they stand, measured from the left in spaces.
function satchel(room, walls) {
  const g = new Geo(), a = room * SPACE / 2 + 0.02, b = DEEP, N = 36, sq = (i, k) => curve((k % N) / N * 6.2832) * (1 + 0.012 * Math.sin(k * 5.1 + i * 2.3));
  g.mat('cloth', CANVAS, { wet: 0.1, scale: 3 }).tube([{ p: [0, -0.3, 0], rx: a * 0.93, ry: b * 0.85, k: 0.5 }, { p: [0, -0.2, 0], rx: a * 1.03, ry: b * 1.2, k: 0.8 }, { p: [0, -0.08, 0], rx: a * 1.025, ry: b * 1.12 }, { p: [0, 0, 0], rx: a, ry: b }], N, { caps: false, squash: sq });
  g.mat('cloth', LINING, { scale: 3 }).tube([{ p: [0, -0.27, 0], rx: a * 0.93, ry: b * 0.85, k: 0.1 }, { p: [0, -0.16, 0], rx: a * 0.99, ry: b * 1.05, k: 0.3 }, { p: [0, 0, 0], rx: a * 0.99, ry: b * 0.97, k: 0.8 }], N, { caps: false, inside: true, squash: sq });
  g.mat('cloth', 0x1c1610).box(0, -0.27, 0, a * 1.9, 0.01, b * 1.8);
  // A leather edge all the way round, with stitches
  const edge = []; for (let i = 0; i <= N; i++) { const w = i / N * 6.2832, c = curve(w); edge.push({ p: [Math.cos(w) * a * c, 0.004 + 0.006 * Math.sin(i * 1.9), Math.sin(w) * b * c], r: 0.013 }); }
  g.mat('cloth', LEATHER, { wet: 0.45 }).tube(edge, 6, { caps: false });
  for (const x of walls) { const X = (x - room / 2) * SPACE; g.mat('cloth', LINING, { scale: 3 }); g.push(); g.at(X, 0, 0, 0, 0, 0.04 * Math.sin(x * 9)); g.box(0, -0.14, 0, 0.012, 0.25, b * 1.9); g.mat('cloth', LEATHER, { wet: 0.3 }).box(0, -0.014, 0, 0.018, 0.012, b * 1.9); g.pop(); }
  // Front: two straps with buckles, undone
  for (const s of [-1, 1]) { const X = s * a * 0.6; g.mat('cloth', LEATHER, { wet: 0.4 }).box(X, -0.12, b * 1.17, 0.045, 0.2, 0.012); g.mat('rust', 0x96743a, { wet: 1 }).box(X, -0.06, b * 1.2 + 0.004, 0.062, 0.012, 0.008).box(X, -0.105, b * 1.2 + 0.004, 0.062, 0.012, 0.008).box(X - 0.027, -0.082, b * 1.2 + 0.004, 0.01, 0.05, 0.008).box(X + 0.027, -0.082, b * 1.2 + 0.004, 0.01, 0.05, 0.008); }
  return meshOf(g, kit.solid, { cast: false, receive: false });
}

// A paper tag on a bit of string, written on by hand.
class Tag {
  constructor() {
    this.root = new THREE.Group(); const c = this.c = document.createElement('canvas'); c.width = 256; c.height = 128; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), this.mat); this.card.position.set(0.1, 0, 0); this.root.add(this.card); this.t = 0;
    const g = new Geo(); g.mat('cloth', 0x9a8c6c).tube([{ p: [0.022, 0, 0], r: 0.0022 }, { p: [-0.03, 0.035, 0], r: 0.0022 }, { p: [-0.075, 0.05, 0], r: 0.0022 }], 4); this.root.add(meshOf(g, kit.solid, { cast: false, receive: false }));
  }
  write(name, worth) {
    const key = name + worth; if (key === this.key) return; this.key = key; const q = this.c.getContext('2d'); q.clearRect(0, 0, 256, 128);
    q.fillStyle = '#c9b78d'; q.beginPath(); q.moveTo(34, 6); q.lineTo(250, 10); q.lineTo(247, 121); q.lineTo(32, 118); q.lineTo(6, 88); q.lineTo(8, 34); q.closePath(); q.fill();
    for (let i = 0; i < 60; i++) { q.fillStyle = `rgba(${i % 2 ? '70,48,20' : '235,220,180'},.07)`; q.fillRect((i * 67) % 250, (i * 41) % 120, 3 + (i * 7) % 40, 1 + i % 3); }
    q.fillStyle = '#3a2a18'; q.beginPath(); q.arc(24, 61, 7, 0, 7); q.fill();
    q.fillStyle = '#241a12'; q.textAlign = 'center'; q.textBaseline = 'middle'; const f = "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive";
    q.save(); q.translate(142, 0); q.rotate(-0.025); q.font = '30px ' + f; q.fillText(name, 0, 38, 196); q.font = 'bold 46px ' + f; q.fillText(worth, 0, 88, 196); q.restore(); this.tex.needsUpdate = true;
  }
  update(dt, light, sway) { this.t += dt; this.root.rotation.z = -0.1 + Math.sin(this.t * 1.7) * 0.05 + sway; this.root.rotation.y = Math.sin(this.t * 1.1) * 0.12; this.mat.color.setScalar(light); }
}

export class BagView {
  constructor(hands) {
    this.hands = hands; this.root = new THREE.Group(); this.root.scale.setScalar(SCALE); this.open = 0; this.list = new Map(); this.x = 0; this.t = 0; this.key = '';
    this.bag = new THREE.Group(); this.body = new THREE.Group(); this.left = new THREE.Group(); this.right = new THREE.Group(); this.held = new THREE.Group(); this.arm = new THREE.Group(); this.tag = new Tag(); this.bag.add(this.body, this.tag.root); this.root.add(this.bag, this.left, this.right, this.held, this.arm);
  }
  arms(n) {
    if (this.n === n) return; this.n = n;
    for (const [grp, s] of [[this.left, -1], [this.right, 1], [this.arm, -1]]) { grp.clear(); const g = new Geo(); this.hands.arm(n, s, g); g.mat('cloth', 0x141416); if (grp === this.arm) g.mat('cloth', 0x4d4438, { wet: 0.3 }).tube([{ p: [s * 0.236, -0.262, -0.3], r: 0.045 }, { p: [s * 0.228, -0.24, -0.38], rx: 0.058, ry: 0.038 }, { p: [s * 0.222, -0.23, -0.45], rx: 0.052, ry: 0.034 }], 8).tube([{ p: [s * 0.18, -0.235, -0.35], r: 0.017 }, { p: [s * 0.165, -0.2, -0.39], r: 0.015 }, { p: [s * 0.172, -0.175, -0.42], r: 0.011 }], 5); for (let i = 0; i < 4; i++) { const z = -0.385 - i * 0.022, x = s * (0.242 - i * 0.012); g.tube([{ p: [x, -0.236, z], r: 0.0135 }, { p: [x - s * 0.006, -0.222, z - 0.045], r: 0.0135 }, { p: [x - s * 0.012, -0.24, z - 0.085], r: 0.011 }], 5); } grp.add(meshOf(g, kit.solid, { cast: false, receive: false })); }
  }
  // One thing, stood up and sized to its space, turning about its own middle.
  model(id, name, space = sizeOf(name)) {
    let o = this.list.get(id); if (o && o.name === name) return o; if (o) o.root.removeFromParent();
    const m = itemMesh(name), root = new THREE.Group(), turn = new THREE.Group(), [tip, yaw] = POSE[name] || [0.08, 0.25]; m.castShadow = m.receiveShadow = false; m.rotation.set(tip, Math.PI + yaw, 0, 'XYZ'); turn.add(m); root.add(turn);
    const b = new THREE.Box3().setFromObject(m), s = Math.min(1.15, space * SPACE * 0.8 / (b.max.x - b.min.x), (space > 1 ? 0.3 : 0.24) / (b.max.y - b.min.y), 0.26 / (b.max.z - b.min.z)), c = b.getCenter(new THREE.Vector3()); m.position.sub(c); turn.scale.setScalar(s);
    o = { root, turn, mesh: m, name, high: (b.max.y - b.min.y) * s, wide: (b.max.x - b.min.x) * s, up: 0, spin: 0, x: null }; this.list.set(id, o); return o;
  }
  // o: { open, room, items:[{id,name,worth,mood}], pick: index or -1, held: id or 0, at: hand 0..room }, all from the client.
  update(dt, o, me, light) {
    const k = Math.min(1, dt * 11); this.t += dt; this.open = lerp(this.open, o?.open ? 1 : 0, k); this.arms(me.number || 0);
    const open = this.open > 0.02 && !!o; this.bag.visible = this.left.visible = this.right.visible = open; this.up = open;
    const items = o?.items || [], ids = new Set(items.map(i => i.id)); for (const [id, q] of this.list) if (!ids.has(id)) { q.root.removeFromParent(); this.list.delete(id); }
    const go = Math.min(1, (me.moving || 0) / 3), bob = Math.sin(this.t * 7) * 0.012 * go, shut = (1 - this.open) * -0.75, big = o ? Math.min(1, 5.1 / (o.room + 1.1)) : 1;
    let x = 0; const walls = []; for (const i of items) { i.x = x + sizeOf(i.name) / 2; x += sizeOf(i.name); if (x < (o?.room || 4)) walls.push(x); } for (let q = Math.ceil(x) + (Number.isInteger(x) && x ? 1 : 0) || 1; q < (o?.room || 4); q++) if (!walls.includes(q)) walls.push(q);
    if (open) {
      const key = o.room + '|' + walls.join(); if (key !== this.key) { this.key = key; this.body.clear(); this.body.add(satchel(o.room, walls)); }
      this.bag.scale.setScalar(big); this.bag.position.set(0, -0.3 + (1 - big) * 0.12 + bob + shut, -0.66); this.bag.rotation.set(0.42, 0, Math.sin(this.t * 3.5) * 0.008 * go);
      const half = o.room * SPACE / 2; this.left.position.set(-half * big + 0.2, -0.04 + bob + shut, -0.2);
      const at = (o.at - o.room / 2) * SPACE; this.x = lerp(this.x, at, Math.min(1, dt * 18)); const w = this.reach = lerp(this.reach || 0.1, o.pick >= 0 ? (this.list.get(items[o.pick].id)?.wide || 0.2) / 2 : 0.05, k); this.right.position.set((this.x + w) * big - 0.2, -0.1 + bob + shut + 0.01 * Math.sin(this.t * 2), -0.12); this.right.rotation.z = 0;
    }
    let tag = null;
    for (const [n, i] of items.entries()) {
      const inHand = !o.open && o.held === i.id, q = this.model(i.id, i.mood && AWAKE.has(i.name) ? i.name + ' awake' : i.name, sizeOf(i.name)), sel = o.open && o.pick === n; q.up = lerp(q.up, sel ? 1 : 0, k);
      const X = (i.x - o.room / 2) * SPACE; q.x = q.x === null ? X : lerp(q.x, X, k);
      const want = inHand ? this.held : this.bag; if (q.root.parent !== want) want.add(q.root); q.root.visible = inHand || open;
      if (inHand) { q.root.position.set(0, q.high / 2, 0); q.turn.rotation.set(0, Math.sin(this.t * 0.8) * 0.12, 0); tag = { i, q }; continue; }
      q.spin = sel ? q.spin + dt : lerp(q.spin, 0, k); q.root.position.set(q.x, RIM + 0.02 + q.high * 0.12 + q.up * (0.07 + q.high * 0.2), 0.0 + q.up * 0.05);
      q.turn.rotation.set(-0.16 - q.up * 0.1, Math.sin(q.spin * 1.6) * 0.45 * q.up, 0.05 * Math.sin(n * 7 + 1)); this.mood(q, i, dt); if (sel) tag = { i, q };
    }
    const inHand = !open || !o.open ? items.find(i => i.id === o?.held) : null; this.held.visible = this.arm.visible = !!inHand && !me.hidden;
    if (inHand) { const q = this.list.get(inHand.id), rise = 1 - this.open, y = -0.42 + rise * 0.1 + bob - (o.slap < 0.22 ? Math.sin(o.slap / 0.22 * 3.14) * 0.11 : 0); this.held.position.set(-0.32, y - 0.03, -0.66); this.arm.position.set(-0.09, y + 0.21, -0.2); this.mood(q, inHand, dt); }
    this.tag.root.visible = !!tag; if (tag) { const p = tag.i.id === o.held && !o.open ? this.held : this.bag; if (this.tag.root.parent !== p) p.add(this.tag.root); this.tag.write(tag.i.name, tag.i.worth); const q = tag.q, inBag = p === this.bag, s = inBag ? big ** -0.8 : 1;      // the same size to read however long the bag is
      this.tag.root.scale.setScalar(s); this.tag.root.position.set(inBag ? Math.min((q.root.position.x + q.wide * 0.4 + 0.07 * s) * 0.86, 0.43 / big) : q.wide * 0.36 + 0.075, q.root.position.y + (inBag ? 0.06 * s : 0.05), 0.09); this.tag.update(dt, light, (me.sway || 0)); }
    this.root.visible = open || !!inHand;
  }
  // It shakes, stares or glows before it does anything. That is the warning.
  mood(q, i) {
    const m = i.mood || 0, t = this.t, r = q.turn.rotation; if (!m) return;
    const a = [0, 0.03, 0.13][m]; r.z += Math.sin(t * 47) * a; r.x += Math.cos(t * 41) * a * 0.6;
  }
}
