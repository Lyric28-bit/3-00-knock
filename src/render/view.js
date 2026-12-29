// Draws one frame of what one player can see. It is only ever told what that
// player is allowed to know.
import * as THREE from 'three';
import { visibility } from '../config.js';
import { TUNE, COATS } from '../tuning.js';
import { clamp, lerp } from '../rng.js';
import { buildTown, inCabin, houseAt, CABIN, CAMERAS } from '../sim/town.js';
import { U, GLOW, Geo, Puffs, Lamps, startKit, kit, skyMesh, meshOf } from './gfx.js';
import { Town } from './town.js';
import { Cabin } from './cabin.js';
import { Person, Body, Hands } from './people.js';
import { Listener, TallOne, Undertaker, Decoy, wrongFace } from './monsters.js';
import { itemMesh } from './items.js';
import { BagView } from './bag.js';
import { Post } from './post.js';

const KINDS = { L: Listener, T: TallOne, U: Undertaker, D: Decoy };
const WARM = [1.0, 0.86, 0.64], v = new THREE.Vector3(), v2 = new THREE.Vector3();
const EMPTY = { on: {}, lit: 1, tank: 1, cans: 5, prob: [], bulb: null, weak: [], atk: [], dots: null, pile: 0 };

export class View {
  constructor(canvas, settings = {}) {
    this.canvas = canvas; this.settings = settings; this.hideTrapSigns = false; this.stats = { fps: 60, calls: 0 };
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    startKit(r); this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(74, 1, 0.05, 420); this.camera.rotation.order = 'YXZ'; this.scene.add(this.camera);
    this.puffs = new Puffs(260); this.lamps = new Lamps(); this.scene.add(this.puffs.mesh, skyMesh());
    this.torch = new THREE.SpotLight(0xffffff, 0, 24, 0.52, 0.85, 0.72); this.torch.castShadow = true; this.torch.shadow.mapSize.set(1024, 1024); this.torch.shadow.bias = -0.0006; this.torch.shadow.normalBias = 0.025; this.torch.shadow.camera.near = 0.12; this.torch.color.setRGB(...WARM); this.torch.map = cookie(); this.scene.add(this.torch, this.torch.target);
    this.world = new Town(); this.cabin = new Cabin(); this.scene.add(this.world.root, this.cabin.root); this.hands = new Hands(); this.bag = new BagView(this.hands); this.camera.add(this.hands.root, this.bag.root);
    this.people = new Map(); this.bodies = new Map(); this.monsters = new Map(); this.things = new Map(); this.shots = []; this.fx = { flash: 0, col: [1, 1, 1], len: 1 }; this.lights = 0; this.time = 0; this.scale = 1; this.slow = 0; this.eye = new THREE.PerspectiveCamera(80, 288 / 224, 0.1, 200); this.eye.rotation.order = 'YXZ';
    this.post = new Post(); this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }); this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, p = Math.min(devicePixelRatio || 1, 1.5); this.renderer.setPixelRatio(p); this.renderer.setSize(w, h, false);
    const W = Math.max(2, Math.round(w * p * this.scale)), H = Math.max(2, Math.round(h * p * this.scale)); this.target.setSize(W, H); this.post.u.res.value.set(W, H); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // --- what there is to draw ---------------------------------------------------
  setTown(town, o = {}) {
    this.town = town; this.day = !!o.day; this.names = o.names || {}; this.titleTown = false; this.world.set(town, this.day); this.cabin.build(town, o.upgrades || {});
    for (const t of this.things.values()) t.root.removeFromParent(); this.things.clear(); for (const m of [this.people, this.bodies, this.monsters]) { for (const p of m.values()) p.root.removeFromParent(); m.clear(); }
    this.endScares(); this.doorOpen = false; this.warm();
  }
  // Have every kind of surface ready now, so nothing stutters the first time it walks out of the fog.
  warm() {
    if (this.warmed) return; this.warmed = true; const p = new Person(1), t = new TallOne(), m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshLambertMaterial({ map: new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), side: THREE.DoubleSide }));
    const g = new THREE.Group(), was = this.camera.position.clone(); p.bone.foreL.add(p.torch); g.add(p.root, t.root, m); for (const o of [p.root, t.root, m]) o.traverse(q => { q.frustumCulled = false; }); this.scene.add(g); this.camera.position.set(0, 60, 0); this.renderer.setRenderTarget(this.target); this.renderer.render(this.scene, this.camera); this.renderer.setRenderTarget(this.cabin.monitor.target); this.renderer.render(this.scene, this.camera); this.renderer.setRenderTarget(null); g.removeFromParent(); this.camera.position.copy(was);
  }
  // Something was bought: put the cabin together again with it in.
  upgrade(town, up) { this.town = town; this.cabin.build(town, up); }
  shift(town, changes) { this.world.shift(town, changes); this.cabin.map.redraw = true; }
  thing(t) {
    const old = this.things.get(t.id), id = +String(t.id).replace(/^\D+/, '');
    if (t.k === 'door' || t.k === 'gap' || t.k === 'trap') { if (t.k === 'door' && this.town && id === this.town.cabinDoor) this.doorOpen = !!t.o; else if (t.x !== null) this.world.thing(t, id); return; }
    const gone = t.x === null || t.x === undefined || t.st === 1 || t.st === 2;
    if (gone) { if (old) { old.root.removeFromParent(); this.things.delete(t.id); } return; }
    let o = old; if (!o) { const root = new THREE.Group(), m = itemMesh(t.k === 'flare' ? 'flare' : t.n); root.add(m); this.scene.add(root); o = { root, k: t.k, turn: (id * 2.4) % 6.28 }; this.things.set(t.id, o); }
    o.x = t.x; o.z = t.z; o.l = t.l || 0; o.h = t.h; o.seed = id || 1;
    let y = o.l < 0 ? -3 : 0.024, z = t.z; if (t.st === 3) y += 0.32; else if (t.k === 'gear' && t.x > 4.2 && t.z > 5 && inCabin(t.x, t.z)) { y = 1.165; z = 5.48; o.turn = 0.4; } else if (inCabin(t.x, t.z)) y = 0.03; else if (t.y) y = t.y;
    o.y = y; o.root.position.set(t.x, y, z); o.root.rotation.y = t.pi || t.ha ? (id % 4) * Math.PI / 2 : o.turn;
  }

  // --- scares ----------------------------------------------------------------------
  endScares() { for (const k of ['fake', 'figure', 'own', 'table', 'face']) if (this[k]) { this[k].root.removeFromParent(); this[k] = null; } this.shots.forEach(q => q.root?.removeFromParent()); this.shots = []; this.lights = 0; }
  scare(kind, d = {}) {
    const drop = k => { if (this[k]) { this[k].root.removeFromParent(); this[k] = null; } }, soft = !!this.settings.noFlash;
    if (kind === 'fakeCabin') {
      drop('fake'); if (!d.on) return; const root = new THREE.Group(), g = this.cabin.solid.geometry.clone(), m = g.attributes.aMat; for (let i = 0; i < m.count; i++) { const q = m.getY(i); if (q === GLOW.beacon) m.setY(i, GLOW.fake); else if (q === GLOW.fire || q === GLOW.lamp) m.setY(i, 0); }
      root.add(meshOf(g)); const door = meshOf(this.cabin.door.geometry); door.position.set(-1, 0.02, 6); root.add(door); root.position.set(d.x, 0, d.z); this.scene.add(root); this.fake = { root, x: d.x, z: d.z };
    } else if (kind === 'figure') {
      if (!d.on) return drop('figure'); if (!this.figure) { this.figure = new Person(0); this.scene.add(this.figure.root); } this.figure.at = d;
    } else if (kind === 'ownBody') { drop('own'); if (!d.on) return; this.own = new Body(d.number || 0); this.own.at = d; this.scene.add(this.own.root); }
    else if (kind === 'table') { drop('table'); this.setTable(d); }
    else if (kind === 'lights') this.lights = 2.5;
    else if (kind === 'moved') this.cabin.moved();
    else if (kind === 'flash') { const [len, a, col] = d.k === 'shock' ? [0.5, 0.75, [0.75, 0.85, 1]] : d.k === 'hurt' ? [0.7, 0.6, [0.34, 0.02, 0.01]] : [2.1, 0.98, [1, 0.97, 0.88]]; this.fx = { kind: d.k, flash: 1, a: soft ? Math.min(a, d.k === 'blind' ? 0.8 : 0.35) : a, col: soft && d.k !== 'hurt' ? col.map(c => c * 0.55) : col, len: soft ? len * 1.8 : len, soft }; }
    else if (kind === 'face') { drop('face'); const root = wrongFace(d.n || 0); root.position.set(0, 0, -2); this.camera.add(root); this.face = { root, t: 0, soft }; }
    else if (kind === 'shot') { const root = itemMesh('flare'); this.scene.add(root); this.shots.push({ root, t: 0, x: d.x, z: d.z, yaw: d.yaw, len: TUNE.flareGun.range / 38, gun: 1 }); }
    else if (kind === 'throw') { const root = itemMesh('flare'); this.scene.add(root); this.shots.push({ root, t: 0, x: d.x, z: d.z, tx: d.tx, tz: d.tz, len: 0.25 + Math.hypot(d.tx - d.x, d.tz - d.z) / 15 }); }
  }
  setTable({ house, names = [] }) {
    const h = this.town?.houses[house]; if (!h) return; const f = h.furniture.find(q => q.kind === 'table') || { x: h.cx, z: h.cz, yaw: 0 }, root = new THREE.Group(), g = new Geo(), n = names.length || 1; root.position.set(f.x, 0.8, f.z);
    g.mat('cloth', 0x8d8671).box(0, -0.008, 0, 1.02, 0.012, 0.94).box(0, -0.12, 0.475, 1.02, 0.22, 0.01).box(0, -0.12, -0.475, 1.02, 0.22, 0.01).box(0.515, -0.12, 0, 0.01, 0.22, 0.94).box(-0.515, -0.12, 0, 0.01, 0.22, 0.94);
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.4, x = Math.sin(a) * 0.31, z = Math.cos(a) * 0.29; g.at(x, 0, z, a).mat('plain', 0xb9b4a6, { wet: 0.7 }).tube([{ p: [0, 0, 0], r: 0.06 }, { p: [0, 0.014, 0], r: 0.115 }], 14).mat('plain', 0x9aa0a2, { wet: 1 }).box(-0.15, 0.003, 0, 0.012, 0.005, 0.17).box(0.15, 0.003, 0, 0.014, 0.005, 0.18).at(0, 0, 0);
      const c = document.createElement('canvas'); c.width = 192; c.height = 80; const q = c.getContext('2d'); q.fillStyle = '#cfc6ae'; q.fillRect(0, 0, 192, 80); q.fillStyle = '#23180f'; q.font = 'italic 42px Georgia, serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(String(names[i] ?? ''), 96, 42, 176); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.083), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0x2a1c0c })); m.position.set(Math.sin(a) * 0.14, 0.045, Math.cos(a) * 0.13); m.rotation.set(-0.35, a, 0, 'YXZ'); root.add(m); }
    g.mat('plain', 0xcfc4a4).cyl(0, 0.09, 0, 0.022, 0.024, 0.18, 7); root.add(meshOf(g)); this.scene.add(root); this.table = { root, x: f.x, z: f.z };
  }

  // --- a frame -----------------------------------------------------------------------
  frame(dt, s) {
    if (s.mode === 'title' && !this.town) { this.setTown(buildTown(11, 1, {}), {}); this.titleTown = true; }
    if (!this.town) return;
    const now = performance.now(), real = Math.min(0.5, (now - (this.lastAt || now)) / 1000); this.lastAt = now; if (real > 0) this.stats.fps = lerp(this.stats.fps, 1 / real, 0.05); this.pace(real);
    this.time += dt; U.uTime.value = this.time; this.renderer.info.reset();
    const cam = this.camera, peep = s.mode === 'peephole', title = s.mode === 'title', day = !!s.day && !title, me = title ? this.titleMe() : s.me, cab = s.cab || EMPTY, q = { ...s, me, cab, day, hour: title ? 1.5 : s.hour || 0 };
    if (title && !this.titleGuy) this.titleGuy = { n: 0, x: -0.5, z: 7.42, l: 0, h: -1, y: 0, p: -0.12, lk: 8, po: 0 };
    const ppl = title ? [this.titleGuy] : s.ppl || [];
    const blend = clamp(dt * 3, 0, 1);
    // Where the eye is
    if (peep) { cam.position.set(-0.5, 1.6, 6.14); cam.rotation.set(-0.06, Math.PI, 0); } else { cam.position.set(me.x, me.y, me.z); cam.rotation.set(me.pitch || 0, me.yaw || 0, me.roll || 0); }
    // Reading the order screen, you lean in.
    this.lean = lerp(this.lean || 0, s.lean && !peep && !title ? 1 : 0, clamp(dt * 7, 0, 1)); const fov = peep ? 112 : title ? 52 : 74 - (this.lean > 0.002 ? this.lean : 0) * 38; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true);
    const P = cam.position, under = P.y < -0.1, home = !under && P.y < 2.62 && inCabin(P.x, P.z), house = under ? this.town.houses[me.h] : home ? null : P.y < 2.62 ? houseAt(this.town, P.x, P.z) : null, near = this.near = { inside: home, z: P.z, room: !home ? '' : P.z > 0 ? 'main' : P.x < 0 ? 'map' : 'plant', doorOpen: this.doorOpen };
    // Weather and light
    let vis = title ? 27 : day ? 44 : visibility(q.hour); if (me.nightEyes) vis *= 1.4; if (me.ghost) vis = Math.max(20, vis * 1.8); if (peep) vis = Math.max(vis, 9); this.vis = this.vis && Math.abs(this.vis - vis) < 25 ? lerp(this.vis, vis, blend) : vis; vis = this.vis;
    const late = clamp(q.hour / 3, 0, 1), dawn = day ? 0 : clamp((q.hour - 5.2) / 0.8, 0, 1); U.uFog.value.set(day ? 3 : vis * 0.1, vis);
    if (day) { U.uFogCol.value.setRGB(0.205, 0.215, 0.212); U.uAmbHi.value.setRGB(0.86, 0.90, 0.92); U.uAmbLo.value.setRGB(0.32, 0.31, 0.28); U.uAmbIn.value = 0.17; }
    else { const k = lerp(1, 0.72, late) + dawn * 3.5; U.uFogCol.value.setRGB(0.0118 * k, 0.0140 * k, 0.0165 * k); U.uAmbHi.value.setRGB(0.085 * k, 0.105 * k, 0.128 * k); U.uAmbLo.value.setRGB(0.026 * k, 0.029 * k, 0.034 * k); U.uAmbIn.value = 0.32; }
    if (me.ghost) { U.uAmbHi.value.multiplyScalar(5); U.uAmbLo.value.multiplyScalar(7); U.uAmbIn.value = 0.8; U.uFogCol.value.multiplyScalar(1.7); }
    const b0 = U.uBox0.value, b1 = U.uBox1.value; if (home) { b0.set(CABIN.x0, -0.2, CABIN.z0); b1.set(CABIN.x1, 2.7, CABIN.z1); } else if (house) { b0.set(house.x0, under ? -3.2 : -0.2, house.z0); b1.set(house.x1, under ? -0.1 : 2.7, house.z1); } else { b0.set(1e5, 1e5, 1e5); b1.copy(b0); }
    const G = U.uGlow.value; G[GLOW.underdoor].setRGB(6.5, 3.9, 1.5); if (this.hideTrapSigns) G[GLOW.underdoorAll].copy(G[GLOW.underdoor]); else G[GLOW.underdoorAll].setRGB(0, 0, 0); G[GLOW.torch].setRGB(5, 4.3, 3.2); G[GLOW.flare].setRGB(9, 2.2, 1.0);
    this.lights = Math.max(0, this.lights - dt); const L = this.lights > 0 ? (this.lights > 2.42 || (this.lights < 0.35 && Math.sin(this.lights * 70) > 0) ? 0.25 : 1) : 0; G[GLOW.window].setRGB(2.6 * L, 1.7 * L, 0.72 * L);
    this.lamps.start(); this.puffs.start();
    // The town, the cabin and what lies about
    this.world.hideSigns = !!this.hideTrapSigns; this.world.frame(dt, P, vis, q); this.world.light(dt, this.lamps, this.puffs, P, vis, day);
    const cd = Math.hypot(P.x, P.z); this.cabin.root.visible = !under && cd < vis + 19; if (this.cabin.root.visible) { this.cabin.update(dt, cab, q, near); this.cabin.light(dt, this.lamps, this.puffs, cab, near); }
    if (L) for (const w of this.town.windows) { const d = Math.hypot(w.x - P.x, w.z - P.z); if (d < 75) { const k = Math.min(1, vis * 0.85 / d), e = 0.5 * (d < vis ? 1 : 0.5); this.puffs.glow(P.x + (w.x - P.x) * k, P.y + (1.5 - P.y) * k, P.z + (w.z - P.z) * k, 1.3 * Math.max(k, 0.35), 0.34 * e, 0.22 * e, 0.09 * e); } }
    if (this.lights && house) this.lamps.add(house.cx, 2.2, house.cz, 12, 2 * L, 1.4 * L, 0.7 * L);
    for (const o of this.things.values()) {
      const same = under ? o.l < 0 && o.h === me.h : o.l >= 0, d = Math.hypot(o.x - P.x, o.z - P.z); o.root.visible = same && d < vis + 4; if (o.k !== 'flare' || !same || d > vis + 30) continue;
      this.burn(o.x, o.y + 0.03, o.z, o.seed, Math.min(1, (vis + 30 - d) / 22), d);
    }
    this.creatures(dt, q, ppl, peep, vis, under, day);
    this.scares(dt, me, vis);
    this.beacon(s.bc, home, under, title);
    this.air(me, home || !!house || under, vis, day, peep || title);
    // Your own torch
    const on = me.torch && !me.ghost && !peep, T = this.torch, reach = me.torchReach || 16; this.torchNow = lerp(this.torchNow || 0, on ? 1 : 0, Math.min(1, dt * 22)); const k = this.torchNow * (0.97 + 0.03 * Math.sin(this.time * 17));
    v.set(0.16, -0.15, this.bag.root.visible ? -0.42 : 0.02).applyMatrix4(cam.matrixWorld); T.position.copy(v); v2.set(0.02, -0.02, -8).applyMatrix4(cam.matrixWorld); this.aim = this.aim ? this.aim.lerp(v2, Math.min(1, dt * 16)) : v2.clone(); if (this.aim.distanceTo(v2) > 5) this.aim.copy(v2); T.target.position.copy(this.aim); T.target.updateMatrixWorld();
    T.intensity = 14 * k; T.distance = reach * 1.55; T.shadow.camera.far = reach * 1.3; T.shadow.autoUpdate = k > 0.01; U.uTorchP.value.copy(v); U.uTorchD.value.subVectors(this.aim, v).normalize(); const fogK = k * (home || house || under ? 0.35 : 1); U.uTorchC.value.set(WARM[0] * fogK, WARM[1] * fogK, WARM[2] * fogK);
    if (home && !on) this.lamps.add(P.x, P.y, P.z, 0.9, 0.05, 0.045, 0.04);
    const show = !peep && !title && !me.ghost && !this.face; const g = this.bag; g.update(dt, show ? s.bag : null, me, on ? 0.62 : home ? 0.5 : 0.3); if (g.root.visible) { v2.set(0.02, 0.06, -0.12).applyMatrix4(cam.matrixWorld); const q = g.up ? 1 : 0.7; this.lamps.add(v2.x, v2.y, v2.z, 0.75, 0.5 * q, 0.42 * q, 0.31 * q, { wrap: 0.35, keep: 1 }); }
    this.hands.root.visible = show && !g.up && (on || !!me.carry); if (this.hands.root.visible) { this.hands.set(me.number || 0, g.root.visible && me.carry === 'bag' ? 0 : me.carry || 0, on ? 1 : 0); const dy = (me.yaw || 0) - (this.wasYaw || 0), dp = (me.pitch || 0) - (this.wasPitch || 0); this.hands.update(dt, me.moving || 0, Math.abs(dy) < 1 ? -dy : 0, -dp, me.crouch); } this.wasYaw = me.yaw || 0; this.wasPitch = me.pitch || 0;
    if (on) { v2.set(0.08, -0.06, 0.1).applyMatrix4(cam.matrixWorld); this.lamps.add(v2.x, v2.y, v2.z, 1.1, 0.10, 0.085, 0.06, { wrap: 0.6 }); }
    this.puffs.end(); this.watch(q, cab, near); this.lamps.end(P);
    this.renderer.setRenderTarget(this.target); this.renderer.render(this.scene, cam);
    // Finish
    const u = this.post.u, S = this.settings; u.time.value = this.time; u.bright.value = clamp(S.brightness ?? 1, 0.5, 2); u.ghost.value = lerp(u.ghost.value, me.ghost ? 1 : 0, blend); u.hurt.value = lerp(u.hurt.value, me.hurt && !me.ghost ? 1 : 0, blend); u.peep.value = peep ? 1 : 0; u.day.value = day ? 1 : 0;
    const f = this.fx; if (f.flash > 0) { f.flash = Math.max(0, f.flash - dt / f.len); const e = f.soft ? Math.sin(Math.min(1, (1 - f.flash) * 1.6 + 0.02) * 1.57) * Math.min(1, f.flash * 1.6) : f.kind === 'shock' ? (Math.sin(f.flash * 40) > -0.2 ? f.flash : 0.05) : f.kind === 'blind' ? Math.min(1, f.flash * 1.5) : f.flash * f.flash; u.flash.value.set(...f.col, f.a * e); } else u.flash.value.w = 0;
    this.post.draw(this.renderer, this.target.texture); this.stats.calls = this.renderer.info.render.calls; this.stats.triangles = this.renderer.info.render.triangles;
  }
  titleMe() { const t = this.time; return { x: -3.3 + Math.sin(t * 0.07) * 0.35, y: 1.5 + Math.sin(t * 0.11) * 0.05, z: 15.6 + Math.cos(t * 0.05) * 0.3, l: 0, h: -1, yaw: 0.13 + Math.sin(t * 0.06) * 0.012, pitch: 0.045, torch: false }; }
  // Drop the picture's sharpness before the frame rate drops.
  pace(real) {
    if (real <= 0 || real > 0.3) return; this.slow = lerp(this.slow || real, real, 0.04); this.held = (this.held || 0) + real; if (this.held < 2.5) return;
    const want = this.slow > 0.0215 ? Math.max(0.6, this.scale - 0.1) : this.slow < 0.0172 && this.scale < 1 && this.held > 12 ? Math.min(1, this.scale + 0.1) : this.scale; if (want !== this.scale) { this.scale = want; this.held = 0; this.resize(); }
  }
  burn(x, y, z, seed, k, d) {
    const t = this.time, f = 0.82 + 0.14 * Math.sin(t * 19 + seed) + 0.1 * Math.sin(t * 31 + seed * 2); this.lamps.add(x, y + 0.75, z, 11, 4.2 * f * k, 0.55 * f * k, 0.25 * f * k, { wrap: 0.6 });
    this.puffs.glow(x, y + 0.05, z, 0.24, 2.4 * f * k, 0.8 * f * k, 0.4 * k, 0.2); this.puffs.glow(x, y + 0.3, z, 2.6, 0.2 * f * k, 0.022 * f * k, 0.01 * k, 2.4); if (d < 26) for (let i = 0; i < 4; i++) { const q = (t * 0.32 + i / 4 + seed * 0.13) % 1; this.puffs.smoke(x + Math.sin(i * 4 + seed) * 0.12 + q * 0.5, y + 0.15 + q * 1.7, z, 0.16 + q * 0.55, 0.2 * k * (1 - q) + 0.01, 0.03 * k * (1 - q) + 0.01, 0.02 * k * (1 - q) + 0.01, 0.42 * (1 - q), i + q); }
  }
  creatures(dt, s, ppl, peep, vis, under, day) {
    const P = this.camera.position, seen = new Set(), count = {}, me = s.me; let fog = 0; const br = this.post.breath; br[0].z = br[1].z = 0;
    for (const p of ppl) {
      const c = count[p.n] = (count[p.n] || 0) + 1, key = p.n + '#' + c; seen.add(key); let o = this.people.get(key); if (!o) { o = new Person(p.n); this.people.set(key, o); this.scene.add(o.root); }
      const d = Math.hypot(p.x - P.x, p.z - P.z), same = under ? p.l < 0 && p.h === me.h : !(p.l < 0); o.root.visible = same && d < vis + 6; o.update(dt, p, peep); if (!same || d > vis + 22) continue;
      if (o.lit && o.root.visible) { o.root.updateMatrixWorld(true); o.torchAt(v); const a = p.y, e = p.p || 0, dir = [-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; this.lamps.add(v.x, v.y, v.z, 13.5, 1.9, 1.62, 1.2, { dir, cone: 0.84, wrap: 0.2 }); const face = clamp((dir[0] * (P.x - v.x) + dir[1] * (P.y - v.y) + dir[2] * (P.z - v.z)) / Math.max(0.1, v.distanceTo(P)), 0, 1), g = 0.12 + 1.7 * Math.pow(face, 6); this.puffs.glow(v.x, v.y, v.z, 0.14 + 0.5 * Math.pow(face, 5), g, g * 0.86, g * 0.62); this.lamps.add(v.x, v.y, v.z, 1.3, 0.16, 0.14, 0.1, { wrap: 0.5 }); }
      const cold = !(inCabin(p.x, p.z) && !(p.l < 0));
      if (peep) { if (p.lk & 1 && p.po !== 4 && Math.hypot(p.x + 0.5, p.z - 6.2) < 2.6 && fog < 2) { const T = 3.5, q = ((this.time + p.n * 1.37 + c) % T) / T, a = q < 0.16 ? q / 0.16 : Math.pow(1 - (q - 0.16) / 0.84, 1.7); br[fog++].set(clamp(-(p.x + 0.5) * 0.36, -0.55, 0.55), -0.1 + 0.02 * Math.sin(p.n), a, 0.5); } }
      else if (p.lk & 1 && cold && p.po !== 4 && d < 14 && !day) { o.root.updateMatrixWorld(true); o.mouth(v); const T = o.speed > 3.5 ? 1.5 : 3.1, w = ((this.time + p.n * 0.9) % T) / 1.7; if (w < 1) for (let i = 0; i < 4; i++) { const q = clamp(w - i * 0.07, 0, 1); if (q > 0) { const l = this.lum(v, 0.05); this.puffs.smoke(v.x - Math.sin(p.y) * q * 0.55, v.y + q * 0.16 + i * 0.02, v.z - Math.cos(p.y) * q * 0.55, 0.05 + q * 0.21, l, l, l * 1.03, 0.3 * (1 - q) * Math.min(1, q * 8), i * 1.7 + q); } } }
    }
    for (const [k, o] of this.people) if (!seen.has(k)) { o.root.visible = false; o.last = null; }
    const bods = s.bod || [], under1 = (s.mon || []).filter(m => m.k === 'U'), bs = new Set();
    for (const b of bods) { let o = this.bodies.get(b.n); if (!o) { o = new Body(b.n); this.bodies.set(b.n, o); this.scene.add(o.root); } bs.add(b.n); const same = under ? b.l < 0 && b.h === me.h : !(b.l < 0); o.root.visible = same && Math.hypot(b.x - P.x, b.z - P.z) < vis + 4; o.update(dt, b, under1.find(u => Math.hypot(u.x - b.x, u.z - b.z) < 2.6)); }
    for (const [k, o] of this.bodies) if (!bs.has(k)) o.root.visible = false;
    const ms = new Set();
    for (const m of s.mon || []) { let o = this.monsters.get(m.i); if (o && o.kind !== m.k) { o.root.removeFromParent(); o = null; } if (!o) { o = new (KINDS[m.k] || Listener)(); o.kind = m.k; this.monsters.set(m.i, o); this.scene.add(o.root); } ms.add(m.i); o.root.visible = !under && Math.hypot(m.x - P.x, m.z - P.z) < (m.k === 'T' ? Math.max(58, vis + 8) : vis + 5); o.update(dt, m, bods.some(b => Math.hypot(b.x - m.x, b.z - m.z) < 2.6)); }
    for (const [k, o] of this.monsters) if (!ms.has(k)) { o.root.removeFromParent(); this.monsters.delete(k); }
  }
  // Roughly how lit a scrap of mist is, so breath shows in a beam and hardly at all in the dark.
  lum(p, base) { const c = U.uTorchC.value.x, P = U.uTorchP.value, D = U.uTorchD.value, d = P.distanceTo(p), a = ((p.x - P.x) * D.x + (p.y - P.y) * D.y + (p.z - P.z) * D.z) / Math.max(d, 0.1); return base * 0.7 + 0.2 * c * clamp((a - 0.86) / 0.1, 0, 1) / (1 + d * 0.14); }
  scares(dt, me, vis) {
    const P = this.camera.position;
    if (this.fake) { const d = Math.hypot(this.fake.x - P.x, this.fake.z - P.z); this.fake.root.visible = d < vis + 19; U.uGlow.value[GLOW.fake].setRGB(5, 5.2, 5.6); this.halo(this.fake.x, 7, this.fake.z, [0.8, 0.86, 0.95], 0.9); this.lamps.add(this.fake.x - 0.5, 2.3, this.fake.z + 6.4, 8, 1.3, 0.96, 0.55, { box: [this.fake.x - 6, -0.2, this.fake.z + 6, this.fake.x + 5, 3, this.fake.z + 15] }); }
    if (this.figure) { const f = this.figure.at; this.figure.root.visible = Math.hypot(f.x - P.x, f.z - P.z) < vis + 6; this.figure.update(dt, { n: 0, x: f.x, z: f.z, l: 0, y: f.yaw, p: -0.1, lk: 8, po: 0 }, false); this.figure.speed = 0; }
    if (this.own) { this.own.update(0, { x: this.own.at.x, z: this.own.at.z, l: 0 }); this.own.root.visible = Math.hypot(this.own.at.x - P.x, this.own.at.z - P.z) < vis + 4; }
    if (this.table) { const { x, z } = this.table, d = Math.hypot(x - P.x, z - P.z), f = 0.85 + 0.1 * Math.sin(this.time * 11) + 0.08 * Math.sin(this.time * 17.3); this.table.root.visible = d < vis + 6; if (d < vis + 9) { this.lamps.add(x, 1.5, z, 5.5, 0.9 * f, 0.5 * f, 0.2 * f, { wrap: 0.4 }); this.puffs.glow(x, 1.03, z, 0.07, 3 * f, 1.8 * f, 0.6 * f); this.puffs.glow(x, 1.04, z, 0.4, 0.24 * f, 0.13 * f, 0.04 * f); } }
    for (const q of [...this.shots]) {
      q.t += dt; const k = q.t / q.len; if (k >= 1) { q.root.removeFromParent(); this.shots.splice(this.shots.indexOf(q), 1); continue; }
      const x = q.gun ? q.x - Math.sin(q.yaw) * q.t * 38 : lerp(q.x, q.tx, k), z = q.gun ? q.z - Math.cos(q.yaw) * q.t * 38 : lerp(q.z, q.tz, k), y = q.gun ? 1.45 - q.t * 0.25 : 1.4 * (1 - k) + Math.sin(k * Math.PI) * 1.2 + 0.05; q.root.position.set(x, y, z); q.root.rotation.set(q.t * 14, q.t * 5, 0); this.lamps.add(x, y, z, 13, 3.2, 0.6, 0.3, { wrap: 0.5 }); this.puffs.glow(x, y, z, 0.32, 3, 1.1, 0.5); this.puffs.glow(x, y, z, 2.6, 0.3, 0.04, 0.02);
      if (q.gun) { for (let i = 1; i < 7; i++) this.puffs.smoke(x + Math.sin(q.yaw) * i * 0.8, y, z + Math.cos(q.yaw) * i * 0.8, 0.12 + i * 0.07, 0.16, 0.05, 0.04, 0.35 - i * 0.05, i); if (q.t < 0.09) this.lamps.add(q.x, 1.5, q.z, 9, 4, 2.4, 1.2); }
    }
    if (this.face) {
      const f = this.face; f.t += dt; const len = f.soft ? 0.95 : 0.8, k = f.t / len; if (k >= 1) { f.root.removeFromParent(); this.face = null; return; } f.root.userData.jaw(clamp(k * (f.soft ? 2.4 : 3.6), 0, 1) - 0.1 * Math.max(0, Math.sin(f.t * 41)) * (f.soft ? 0.3 : 1)); const e = Math.min(1, k * (f.soft ? 2 : 4.5)), j = (f.soft ? 0.004 : 0.018) * (this.settings.shake ?? 1), z = lerp(-1.1, -0.33, 1 - (1 - e) * (1 - e)); f.root.position.set((Math.random() - 0.5) * j, 0.03 + (Math.random() - 0.5) * j, z); f.root.rotation.set(0.06, Math.PI, 0.16 + (Math.random() - 0.5) * j * 4);
      v.set(0.12, -0.28, -0.02).applyMatrix4(this.camera.matrixWorld); const b = 1.15 * Math.min(1, (1 - k) * 5) * (f.soft ? Math.min(1, k * 4) : 1); this.lamps.add(v.x, v.y, v.z, 1.6, b, b * 0.92, b * 0.8, { keep: 1 });
    }
  }
  // A light too far off to see, but not its glow. Shows which way, never how far.
  halo(x, y, z, c, k) {
    const P = this.camera.position, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz), up = Math.max((y - P.y) / Math.max(d, 1), 0.085), m = Math.min(d, this.vis * 0.92), near = clamp((d - 6) / 20, 0.25, 1); const X = P.x + dx / d * m, Y = P.y + up * m, Z = P.z + dz / d * m, a = k * near;
    this.puffs.glow(X, Y, Z, m * 0.055, c[0] * a * 0.9, c[1] * a * 0.9, c[2] * a * 0.9); this.puffs.glow(X, Y, Z, m * 0.2, c[0] * a * 0.16, c[1] * a * 0.16, c[2] * a * 0.16); this.puffs.glow(X, Y, Z, m * 0.55, c[0] * a * 0.045, c[1] * a * 0.045, c[2] * a * 0.045);
  }
  beacon(bc, home, under, title) {
    const G = U.uGlow.value[GLOW.beacon], C = U.uBeaconC.value; if (!bc) { G.setRGB(0.02, 0.02, 0.02); C.set(0, 0, 0); return; }
    const c = new THREE.Color(bc), p = 0.9 + 0.1 * Math.sin(this.time * 1.9), P = this.camera.position; G.setRGB(c.r * 7 * p, c.g * 7 * p, c.b * 7 * p); if (home || under) { C.set(0, 0, 0); return; }
    v.set(-P.x, 7 - P.y, -P.z); const d = v.length(); v.y = Math.max(v.y, d * 0.085); U.uBeaconD.value.copy(v.normalize()); const k = (title ? 0.1 : 0.2) * p * clamp(d / 22, 0.3, 1); C.set(c.r * k, c.g * k, c.b * k); this.halo(0, 7, 0, [c.r, c.g, c.b], (title ? 0.4 : 0.85) * p);
  }
  // Mist drifting past, specks in the beam, and your own breath.
  air(me, indoors, vis, day, still) {
    const P = this.camera.position, t = this.time, f = U.uFogCol.value, cam = this.camera;
    if (!indoors) for (let i = 0; i < 9; i++) { const cell = 13, ox = i * 7.31 + t * 0.32, oz = i * 11.7 + t * 0.12, wrap = (a, c) => ((a - c) % cell + cell * 1.5) % cell - cell / 2, x = P.x + wrap(ox, P.x), z = P.z + wrap(oz, P.z), d = Math.hypot(x - P.x, z - P.z); v.set(x, 0.9 + (i % 3) * 0.5, z); const l = this.lum(v, 0), a = (day ? 0.09 : 0.13) * clamp((d - 1.6) / 2, 0, 1) * clamp((cell / 2 - d) / 1.5, 0, 1); if (a > 0) this.puffs.smoke(v.x, v.y, v.z, 2.1 + (i % 4) * 0.4, f.r * 1.7 + l * 0.17, f.g * 1.7 + l * 0.15, f.b * 1.7 + l * 0.12, a, i + t * 0.02); }
    if (me.torch && !still) for (let i = 0; i < 26; i++) { const c = 4.4, w = (a, q) => ((a - q) % c + c * 1.5) % c - c / 2, x = P.x + w(i * 1.93 + t * (0.05 + (i % 5) * 0.02), P.x), y = P.y + w(i * 2.71 - t * 0.04, P.y) * 0.5, z = P.z + w(i * 3.37 + t * 0.06, P.z); v.set(x, y, z); const l = this.lum(v, 0); if (l > 0.02) this.puffs.glow(x, y, z, 0.007 + (i % 3) * 0.003, l * 0.9, l * 0.8, l * 0.6); }
    if (!still && !me.ghost && !day && !inCabin(P.x, P.z)) { const T = (me.moving || 0) > 4 ? 1.4 : 3.3, w = (t % T) / 1.6; if (w < 1) for (let i = 0; i < 3; i++) { v.set((i - 1) * 0.03, -0.17 + w * 0.06, -0.3 - w * 0.5).applyMatrix4(cam.matrixWorld); const l = this.lum(v, 0.03) * 0.3; this.puffs.smoke(v.x, v.y, v.z, 0.08 + w * 0.3, l, l, l, 0.1 * (1 - w) * Math.min(1, w * 6), i * 2 + w); } }
  }
  // The monitor: one camera, a few frames a second.
  watch(s, cab, near) {
    const M = this.cabin.monitor; if (!near.inside || near.room !== 'map' || !M.live || M.wait > 0) return; M.wait = 0.24; const e = this.eye, i = s.cam ?? 0, C = CAMERAS[i];
    if (i === 5) { const m = s.me; v.set(m.x < -3.5 ? -0.5 : -6.5, 2.45, m.z < -3 ? -0.45 : -5.5); const back = Math.sin(m.yaw) * (v.x - m.x) + Math.cos(m.yaw) * (v.z - m.z); if (back < 0) { const w = [m.x + Math.sin(m.yaw) * 3, m.z + Math.cos(m.yaw) * 3]; v.set(w[0] < -3.5 ? -6.5 : -0.5, 2.45, w[1] < -3 ? -5.5 : -0.45); } e.position.copy(v); e.lookAt(m.x, 0.9, m.z); } else { e.position.set(C.x, C.y, C.z); e.rotation.set(-0.2, C.yaw, 0); }
    e.updateMatrixWorld(true); const keep = { t: U.uTorchC.value.clone(), b0: U.uBox0.value.clone(), hi: U.uAmbHi.value.clone(), lo: U.uAmbLo.value.clone(), list: this.lamps.list.slice(), k: this.torch.intensity }; U.uTorchC.value.set(0, 0, 0); if (i !== 5) { U.uBox0.value.set(1e5, 1e5, 1e5); U.uAmbHi.value.multiplyScalar(3); U.uAmbLo.value.multiplyScalar(3); v.set(0, 0, -1).applyQuaternion(e.quaternion); this.lamps.add(e.position.x, e.position.y, e.position.z, 16, 1.2, 1.2, 1.2, { dir: [v.x, v.y, v.z], cone: 0.4, keep: 1 }); }
    let twin = null; if (i === 5) { twin = this.twin || (this.twin = new Person(s.me.number || 0)); if (twin.n !== (s.me.number || 0)) twin = this.twin = new Person(s.me.number || 0); twin.update(0.1, { n: twin.n, x: s.me.x, z: s.me.z, l: 0, y: s.me.yaw, p: s.me.pitch, lk: 15, c: s.me.crouch, ca: s.me.carry, t: s.me.torch }, false); this.scene.add(twin.root); }
    const hands = this.hands.root.visible, puffs = this.puffs.mesh.visible, scr = M.mesh.visible, bag = this.bag.root.visible; this.hands.root.visible = this.bag.root.visible = false; M.mesh.visible = false; const auto = this.torch.shadow.autoUpdate; this.torch.shadow.autoUpdate = false; this.lamps.end(e.position); this.renderer.setRenderTarget(M.target); this.renderer.render(this.scene, e);
    this.torch.shadow.autoUpdate = auto; this.hands.root.visible = hands; this.bag.root.visible = bag; this.puffs.mesh.visible = puffs; M.mesh.visible = scr; if (twin) twin.root.removeFromParent(); U.uTorchC.value.copy(keep.t); U.uBox0.value.copy(keep.b0); U.uAmbHi.value.copy(keep.hi); U.uAmbLo.value.copy(keep.lo); this.lamps.list.length = 0; this.lamps.list.push(...keep.list);
  }
}
// What a cheap torch throws on a wall: a hot middle, a dark ring, a ragged edge.
function cookie() {
  const n = 128, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (x - 63.5) / 63.5, b = (y - 63.5) / 63.5, r = Math.hypot(a, b), k = clamp((0.42 + 0.75 * Math.exp(-r * r * 9) + 0.12 * Math.sin(r * 21 + 1) * (1 - r) + 0.05 * Math.sin(Math.atan2(b, a) * 5 + r * 8)) * clamp((1 - r) * 5, 0, 1), 0, 1) * 255, o = (y * n + x) * 4; d[o] = d[o + 1] = d[o + 2] = k; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export { COATS };
