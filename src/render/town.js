// The town outside: ground, tracks, hedges, trees, houses and what is in them.
import * as THREE from 'three';
import { rng, clamp } from '../rng.js';
import { hedgeInfo, L, K, HALF, N, SOLID, forward } from '../sim/town.js';
import { TUNE } from '../tuning.js';
import { Geo, GLOW, Near, U, kit, meshOf, worldMaterial } from './gfx.js';
import { painted, brush } from './written.js';
import { HAUL_TIME } from '../signs.js';
import { furniture, barricadeGeo, chairGeo } from './furniture.js';
import { itemMesh } from './items.js';
import { Places, BARE, roadside, roadLight } from './places.js';
import { placePoint } from '../sim/places.js';
import { STYLE, PIECES, dress, dummyGeo } from './stories.js';

const EXT = [0x6b6a5e, 0x5a4b3c, 0x59605a, 0x6f5f4a, 0x4b4f54, 0x5f3f34], TRIM = [0x4a463c, 0x39322a, 0x7a7566], PAPER = [0x6a6244, 0x4f5a4c, 0x6b4a40, 0x55526a, 0x6b6352, 0x5a4a34];
const TOP = 2.6, HEAD = 2.12, GRID = new Set(['car', 'bath', 'lounge', 'letters', 'phonebox', 'fridge']);   // these fill the ground they were given

// --- parts used by every town, built once ------------------------------------
let P;
function parts() {
  if (P) return P;
  P = {}; const r = rng(4242);
  // Hedge: a dark lumpy core with leaves standing off it. 16 m along x.
  { const core = new Geo(), leaf = new Geo(); core.jitter = 0; core.shade = (x, y) => 0.25 + 0.5 * clamp(y / 2.2, 0, 1); core.mat('leaf', 0x2a3018);
    const pts = []; for (let i = 0; i <= 20; i++) { const x = -8.2 + i * 0.82; pts.push({ p: [x, 1.02 + (r() - 0.5) * 0.12, (r() - 0.5) * 0.12], rx: 0.36 + r() * 0.1, ry: 1.02 + (r() - 0.5) * 0.24 }); } core.tube(pts, 8, { flat: true, squash: (i, a) => 0.92 + 0.16 * Math.abs(Math.sin(i * 3.1 + a * 5.7)) });
    leaf.jitter = 0;
    for (let i = 0; i < 560; i++) { const x = r.range(-8.3, 8.3), side = r.chance(0.5) ? 1 : -1, y = r.range(0.0, 2.25), top = y > 2.0, z = top ? r.range(-0.4, 0.4) : side * r.range(0.3, 0.52) * (y < 0.4 ? 0.85 : 1), s = r.range(0.45, 0.85), k = 0.35 + 0.75 * y / 2.2; leaf.mat('leaf', new THREE.Color(0x3c4420).multiplyScalar(k * r.range(0.8, 1.2)).getHex(), { sway: 0.012 * y });
      leaf.at(x, y, z, (side > 0 ? 0 : Math.PI) + r.range(-0.7, 0.7), top ? -1.3 + r.range(-0.3, 0.3) : r.range(-0.5, 0.35), r.range(-3, 3)); const u = r(), v = r(); leaf.card(0, -s / 2, s, s, { u0: u, v0: v, u1: u + s * 0.75, v1: v + s * 0.75 }); }
    for (let i = 0; i < 26; i++) { leaf.mat('twig', 0x4a4030, { sway: 0.03 }).at(r.range(-8, 8), 1.9, r.range(-0.2, 0.2), r.range(0, 6), r.range(-0.3, 0.3)).card(0, 0, 0.7, 0.9); }
    P.hedge = [core.build(), leaf.build()]; }
  // Fence: leaning palings, some gone.
  { const g = new Geo(); for (let i = 0; i <= 8; i++) g.mat('wood', 0x4d4538).at(-8 + i * 2, 0, 0, r.range(-0.1, 0.1), r.range(-0.06, 0.06), r.range(-0.05, 0.05)).box(0, 0.85, 0, 0.12, 1.9, 0.12, 'y'); g.at(0, 0, 0);
    for (let i = 0; i < 8; i++) for (const y of [0.5, 1.35]) g.at(-7 + i * 2, y + r.range(-0.05, 0.05), 0.07, 0, 0, r.range(-0.03, 0.03)).mat('wood', 0x453d31).box(0, 0, 0, 2.05, 0.1, 0.045);
    for (let i = 0; i < 88; i++) { if (r.chance(0.09)) continue; const h = r.range(1.45, 1.78); g.at(-7.92 + i * 0.182, h / 2 + 0.05, 0.115, 0, r.range(-0.02, 0.05), r.chance(0.07) ? r.range(-0.3, 0.3) : r.range(-0.03, 0.03)).mat('wood', r.pick([0x5a5346, 0x4f493d, 0x635946])).box(0, 0, 0, 0.145, h, 0.022, 'y'); }
    P.fence = [g.build()]; }
  const tree = (seed, tall) => { const r = rng(seed), g = new Geo(), c = new Geo(), hang = []; g.jitter = 0; g.mat('bark', 0x40382f, { wet: 0.12 });
    const grow = (x, y, z, dx, dy, dz, len, rad, depth) => { const pts = [{ p: [x, y, z], r: rad * (depth === 3 ? 1.5 : 1) }], n = depth === 3 ? 6 : 4, kids = [];
      for (let i = 1; i <= n; i++) { dx += r.range(-0.2, 0.2); dz += r.range(-0.2, 0.2); dy += depth === 3 ? 0.1 : r.range(-0.12, 0.2); const l = Math.hypot(dx, dy, dz), s = len / n; x += dx / l * s; y += dy / l * s; z += dz / l * s; const q = rad * (1 - 0.68 * i / n); pts.push({ p: [x, y, z], r: q }); if (depth === 2 && i > 1) hang.push([x, y, z]); if (depth > 0 && i > (depth === 3 ? 1 : 0)) kids.push([x, y, z, q, i / n]); }
      g.tube(pts, depth === 3 ? 8 : depth === 2 ? 5 : 4, { caps: false });
      for (const [a, b, e, q, t] of kids) for (let k = 0; k < (depth === 3 ? 2 : 1); k++) { const w = r.range(0, 6.283), up = depth === 3 ? r.range(0.15, 0.8) : r.range(-0.25, 0.6); if (depth > 1) grow(a, b, e, Math.cos(w), up, Math.sin(w), len * r.range(0.3, 0.52) * (1.15 - t * 0.4), Math.max(0.018, q * 0.62), depth - 1); else c.mat('twig', 0x40382f, { sway: 0.02 }).at(a, b, e, w, r.range(-0.7, 0.7), r.range(-0.6, 0.6)).card(0, 0, 1.1, 1.3); }
      if (depth === 1) c.mat('twig', 0x40382f, { sway: 0.03 }).at(x, y, z, r.range(0, 6), r.range(-0.7, 0.7), r.range(-0.7, 0.7)).card(0, -0.2, 1.2, 1.4); };
    grow(0, -0.1, 0, 0, 1, 0, tall, 0.24, 3); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; g.tube([{ p: [Math.cos(a) * 0.18, 0.35, Math.sin(a) * 0.18], r: 0.12 }, { p: [Math.cos(a) * 0.5, 0.08, Math.sin(a) * 0.5], r: 0.09 }, { p: [Math.cos(a) * 0.85, -0.06, Math.sin(a) * 0.85], r: 0.03 }], 5, { caps: false }); }
    const o = [g.build(), c.build()]; o.hang = hang.filter(([x, y, z]) => y > 2.7 && y < 4.4 && Math.hypot(x, z) > 0.7).sort((a, b) => a[1] - b[1])[0]; return o; };
  P.dead = [tree(11, 6.6), tree(29, 7.6)];
  { const g = new Geo(), c = new Geo(); g.jitter = 0; g.mat('bark', 0x352c25).tube([{ p: [0, -0.1, 0], r: 0.3 }, { p: [0.05, 0.6, 0], r: 0.19 }, { p: [0, 4, 0.05], r: 0.12 }, { p: [0, 9, 0], r: 0.03 }], 8, { caps: false });
    for (let t = 0; t < 14; t++) { const y = 1.5 + t * 0.56, len = 2.5 * (1 - t / 15.5) + 0.3; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + t * 1.1 + r.range(-0.2, 0.2), k = (0.5 + 0.5 * t / 14) * r.range(0.8, 1.15); if (t < 3 && r.chance(0.5)) continue; c.mat('pine', new THREE.Color(0x36402c).multiplyScalar(k).getHex(), { sway: 0.02 }).at(0, y, 0, a, -1.95 + r.range(-0.18, 0.12) + t * 0.02).card(0, 0, len * 0.95, len, { v0: 1, v1: 0 }); } }
    for (let i = 0; i < 9; i++) g.at(0, 0.7 + i * 0.2, 0, i * 2.4, 0, 1.3 + r.range(-0.3, 0.3)).mat('bark', 0x352c25).cyl(0, 0.35, 0, 0.022, 0.006, 0.7, 4); g.at(0, 0, 0);
    P.pine = [g.build(), c.build()]; }
  { const g = new Geo(); g.jitter = 0; const N0 = new THREE.Vector3(0, 1, 0); for (let i = 0; i < 3; i++) { g.mat('blade', 0x5b5c34, { sway: 0 }).at(0, 0, 0, i * 1.05); const s = 0.9, h = 0.42; for (const q of [[[-s / 2, 0, 0], [s / 2, 0, 0], [s / 2, h, 0.05], [-s / 2, h, 0.05]]]) g.quad(...q, [[0, 1], [1, 1], [1, 0.05], [0, 0.05]], 1, N0); }
    for (let i = 0; i < g.p.length / 3; i++) { const y = g.p[i * 3 + 1]; g.m[i * 4 + 3] = y > 0.1 ? 0.05 : 0; const k = y > 0.1 ? 1.15 : 0.35; for (let c = 0; c < 3; c++) g.c[i * 3 + c] *= k; } P.grass = g.build();
    const l = new Geo(); l.mat('litter', 0x5b4a33).at(0, 0.018, 0, 0, -Math.PI / 2).card(0, -0.7, 1.4, 1.4); P.litter = l.build(); }
  // Props
  { const lamp = new Geo(); lamp.mat('rust', 0x2a2c2c, { wet: 0.4 }).tube([{ p: [0, 0, 0], r: 0.13 }, { p: [0, 0.4, 0], r: 0.09 }, { p: [0, 0.5, 0], r: 0.05 }, { p: [0, 3.2, 0], r: 0.04 }, { p: [0.12, 3.6, 0], r: 0.035 }, { p: [0.5, 3.75, 0], r: 0.03 }], 7).tube([{ p: [0.5, 3.75, 0], r: 0.05 }, { p: [0.5, 3.62, 0], r: 0.2 }], 8); lamp.mat('plain', 0x4a5250, { wet: 1 }).ball(0.5, 3.58, 0, 0.12, 0.1, 0.12);
    const well = new Geo(); well.mat('stone', 0x67655d).tube([{ p: [0, 0, 0], r: 0.52 }, { p: [0, 0.78, 0], r: 0.48 }, { p: [0, 0.8, 0], r: 0.36 }, { p: [0, 0.3, 0], r: 0.36, k: 0.1 }], 12, { caps: false }).mat('plain', 0x020303, { wet: 1 }).cyl(0, 0.3, 0, 0.36, 0.36, 0.02, 12).mat('wood', 0x3f3427).box(-0.46, 1.0, 0, 0.1, 1.9, 0.1).box(0.46, 1.0, 0, 0.1, 1.9, 0.1).cyl(0, 1.5, 0, 0.06, 0.06, 0.9, 7, 'x'); well.mat('shingle', 0x4a443c); well.quad([-0.65, 1.75, 0.55], [0.65, 1.75, 0.55], [0.65, 2.25, 0], [-0.65, 2.25, 0]).quad([0.65, 1.75, -0.55], [-0.65, 1.75, -0.55], [-0.65, 2.25, 0], [0.65, 2.25, 0]).quad([-0.65, 2.23, 0], [0.65, 2.23, 0], [0.65, 1.73, 0.55], [-0.65, 1.73, 0.55]).quad([0.65, 2.23, 0], [-0.65, 2.23, 0], [-0.65, 1.73, -0.55], [0.65, 1.73, -0.55]); well.mat('cloth', 0x6a5c44).cyl(0, 1.15, 0, 0.012, 0.012, 0.7, 4);
    const grave = new Geo(); grave.at(0, 0, 0.1, 0.06, -0.09, 0.05).mat('stone', 0x6a6b66, { wet: 0.2 }).box(0, 0.4, 0, 0.56, 0.84, 0.13).tube([{ p: [0, 0.82, 0.065], rx: 0.28, ry: 0.2 }, { p: [0, 0.82, -0.065], rx: 0.28, ry: 0.2 }], 14); grave.mat('plain', 0x2a2a28).box(0, 0.72, -0.067, 0.28, 0.02, 0.006).box(0, 0.64, -0.067, 0.34, 0.02, 0.006).box(0, 0.54, -0.067, 0.2, 0.02, 0.006); grave.at(0, 0, 0).mat('dirt', 0x3a2f22).tube([{ p: [0, -0.05, -0.2], rx: 0.3, ry: 0.12 }, { p: [0, 0, -0.6], rx: 0.36, ry: 0.17 }], 8).at(0, 0, 0);
    const post = new Geo(); post.mat('wood', 0x4a4236).at(0, 0, 0, 0, 0.1, 0.07).box(0, 0.7, 0, 0.15, 1.5, 0.15, 'y').at(0, 0, 0); post.mat('rust', 0x5a5048).tube([{ p: [0, 1.2, 0.05], r: 0.008 }, { p: [0.3, 0.7, 0.2], r: 0.008 }, { p: [0.5, 0.05, 0.1], r: 0.008 }, { p: [0.15, 0.03, 0.4], r: 0.008 }], 4);
    P.props = { lamp: lamp.build(), well: well.build(), grave: grave.build(), post: post.build(), ...roadside(rng(909)) }; }
  { const g = new Geo(), t = new Geo(); g.mat('wood', 0x4a4234).box(0, 1.05, 0, 0.12, 2.2, 0.12, 'y'); g.mat('wood', 0x6a5f4b); const y = 1.82, h = 0.17, x = 0.075; // board along -z with a point
    const tip = -0.92, neck = -0.68, back = 0.5; for (const s of [1, -1]) { const X = s * x + (s > 0 ? 0.015 : -0.015); const f = [[X, y - h, back], [X, y - h, neck], [X, y, tip], [X, y + h, neck], [X, y + h, back]]; const uv = f.map(q => [q[2], q[1]]); if (s > 0) { g.quad(f[0], f[1], f[3], f[4], [uv[0], uv[1], uv[3], uv[4]]); g.tri(f[1], f[2], f[3], [uv[1], uv[2], uv[3]]); } else { g.quad(f[1], f[0], f[4], f[3], [uv[1], uv[0], uv[4], uv[3]]); g.tri(f[2], f[1], f[3], [uv[2], uv[1], uv[3]]); } }
    const X = 0.09; g.quad([-X, y + h, back], [X, y + h, back], [X, y + h, neck], [-X, y + h, neck]).quad([-X, y + h, neck], [X, y + h, neck], [X, y, tip], [-X, y, tip]).quad([X, y - h, back], [-X, y - h, back], [-X, y - h, neck], [X, y - h, neck]).quad([-X, y - h, back], [X, y - h, back], [X, y + h, back], [-X, y + h, back]);
    for (const s of [1, -1]) t.at(s * 0.093, 0, -0.06, s * Math.PI / 2).word('CABIN', 0, y - 0.13, 0.26, 0xd2c8a8, 0.98); P.sign = [g.build(), t.build()]; }
  P.doors = [0x4d3b2b, 0x3d463c, 0x5a3027].map(c => { const g = new Geo(); g.mat('wood', c).box(0.49, 1.05, 0, 0.94, 2.08, 0.05); for (const z of [0.03, -0.03]) for (const [y, h] of [[0.55, 0.7], [1.5, 0.85]]) for (const x of [0.28, 0.7]) g.mat('wood', c).box(x, y, z, 0.3, h, 0.02); g.mat('rust', 0x8a6f3c, { wet: 0.9 }).ball(0.87, 1.0, 0.07, 0.034).ball(0.87, 1.0, -0.07, 0.034).box(0.87, 1.0, 0, 0.05, 0.14, 0.07); return g.build(); });
  { const g = new Geo(); for (const [y, a] of [[0.6, 0.1], [1.2, -0.13], [1.75, 0.05]]) g.at(0, y, 0.16, 0, 0, a).mat('wood', 0x5a4e3c).box(0, 0, 0, 1.3, 0.17, 0.04); g.at(0, 0, 0).mat('rust', 0x5c5a55, { wet: 0.8 }); for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { const t = (i + 0.5) / 17; g.at(s * (-0.6 + 1.2 * t), 0.45 + 1.4 * t, 0.2, 0, 0, s * 0.86 + (i % 2) * 0).box(0, 0, 0, i % 2 ? 0.1 : 0.09, i % 2 ? 0.018 : 0.045, i % 2 ? 0.045 : 0.018); } g.at(0, 1.13, 0.235).mat('rust', 0x7a6a40, { wet: 0.9 }).box(0, 0, 0, 0.15, 0.13, 0.06).at(0, 0, 0);
    // Wide boards over the lot, with when it opens slapped across them.
    for (const [y, a] of [[1.41, 0.02], [1.68, -0.015], [1.94, 0.012]]) { g.at(0, y, 0.265, 0, 0, a).mat('wood', 0x4a3f30).box(0, 0, 0, 1.36, 0.26, 0.04).mat('rust', 0x8a8a84, { wet: 1 }); for (const s of [-1, 1]) g.cyl(s * 0.63, 0.06, 0.02, 0.013, 0.013, 0.014, 5, 'z').cyl(s * 0.62, -0.07, 0.02, 0.013, 0.013, 0.014, 5, 'z'); } g.at(0, 0, 0); P.sealed = g.build();
    P.opens = painted(1.2, 0.76, 420, (q, w, h) => { brush(q, 'OPENS', w / 2, h * 0.17, h * 0.32, w * 0.9); brush(q, HAUL_TIME, w / 2, h * 0.68, h * 0.7, w * 0.96); }, { colour: 0xe2b33c, age: 0.35, seed: 8 }); P.opens.position.set(0, 1.67, 0.292); }
  P.barricade = barricadeGeo(r).build();
  // Traps
  { const s = new Geo(); s.mat('scratch', 0x4e412f).at(0, 0.03, 0, 0, -Math.PI / 2).card(0, -1.5, 1.25, 1.6).at(0, 0.031, 0, Math.PI + 0.1, -Math.PI / 2).card(0, -1.3, 1.1, 1.5); P.scrape = s.build();
    const b = new Geo(); b.jitter = 0.25; b.shade = (x, y, z) => 0.3 + 0.95 * Math.min(1, (x * x + z * z) / 0.27);   // black in the middle, where it gives
    for (let i = 0; i < 6; i++) { const z = -0.44 + i * 0.176, a = r.range(-0.025, 0.025), cut = r.range(-0.2, 0.2); for (const [x0, x1] of [[-0.56, cut - 0.012], [cut + 0.012, 0.56]]) for (let k = 0; k < 3; k++) { const p = x0 + (x1 - x0) * k / 3, q = x0 + (x1 - x0) * (k + 1) / 3; b.at(0, 0.03, z, a).mat('floor', 0x33271b, { wet: 0.4 }).box((p + q) / 2, 0, 0, q - p, 0.014, 0.158, 'y'); } }
    b.shade = null; b.jitter = 0; b.mat('plain', 0x020101); for (let i = 0; i < 7; i++) { let x = r.range(-0.4, 0), z = r.range(-0.42, 0.42); for (let k = 0; k < 4; k++) { const l = r.range(0.06, 0.16), a = r.range(-0.35, 0.35); b.at(x + Math.cos(a) * l / 2, 0.038, z - Math.sin(a) * l / 2, a).box(0, 0, 0, l * 1.08, 0.002, r.range(0.004, 0.012)); x += Math.cos(a) * l; z -= Math.sin(a) * l; } } b.at(0, 0, 0); P.rotten = b.build();
    const h = new Geo(); h.mat('plain', 0x010101).at(0, 0.034, 0).box(0, 0, 0, 0.94, 0.004, 0.92).at(0, 0, 0); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, l = r.range(0.18, 0.42); h.at(Math.cos(a) * 0.46, 0.04, Math.sin(a) * 0.46, -a, 0, r.range(-0.1, 0.35)).mat('wood', 0x33281c).box(-l / 2, 0, 0, l, 0.02, 0.13); } P.hole = h.build();
    const loop = new Geo(), ring = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * 6.283; ring.push({ p: [Math.cos(a) * 0.46, 0.035 + 0.02 * Math.sin(a * 5), Math.sin(a) * 0.4], r: 0.016 }); } loop.mat('cloth', 0xa08c62).tube(ring, 5, { caps: false }).tube([{ p: [0.46, 0.04, 0], r: 0.016 }, { p: [0.8, 0.03, 0.1], r: 0.016 }, { p: [1.3, 0.1, 0.1], r: 0.016 }, { p: [1.45, 1.4, 0.1], r: 0.014 }, { p: [0.9, 5.4, 0.05], r: 0.012 }], 5).cyl(0.46, 0.05, 0, 0.03, 0.03, 0.08, 6, 'x'); P.snare = loop.build();
    const lv = new Geo(); for (let i = 0; i < 4; i++) lv.mat('litter', [0x6a5436, 0x574630][i % 2]).at(Math.cos(i * 1.7) * 0.3, 0.05 + i * 0.006, Math.sin(i * 1.7) * 0.28, i * 1.3, -Math.PI / 2).card(0, -0.45, 0.9, 0.9); P.snareLeaf = lv.build();
    const up = new Geo(); up.mat('cloth', 0xa08c62).cyl(0, 4.2, 0, 0.014, 0.014, 2.4, 5); P.rope = up.build();
    const bog = new Geo(), R = TUNE.traps.bogRadius; bog.jitter = 0; const n = 26; for (let q = 0; q < 4; q++) for (let i = 0; i < n; i++) { const pt = (q, i) => { const a = i / n * 6.283, w = q === 4 ? 0.92 + 0.1 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7) : 1; return [Math.cos(a) * R * w * q / 4, q === 4 ? 0.004 : 0.014, Math.sin(a) * R * w * q / 4]; }; bog.mat('dirt', q === 3 ? 0x1e1811 : 0x120f0b, { wet: q === 3 ? 0.7 : 1.5, scale: 1.3 }); const up = new THREE.Vector3(0, 1, 0), uv = p => [p[0] / 3, p[2] / 3], A = pt(q, i + 1), B = pt(q, i), C = pt(q + 1, i), D = pt(q + 1, i + 1); bog.quad(D, C, B, A, [uv(D), uv(C), uv(B), uv(A)], 1, up); }
    P.bog = bog.build(); const reeds = new Geo(); for (let i = 0; i < 26; i++) { const a = r.range(0, 6.283), q = R * r.range(0.8, 1.05); reeds.mat('blade', 0x4a4a28, { sway: 0.03 }).at(Math.cos(a) * q, 0, Math.sin(a) * q, r.range(0, 3)).card(0, 0, 0.6, r.range(0.6, 1.1)); } P.reeds = reeds.build();
    const m = new Geo(); m.mat('wood', 0x5a2f20, { wet: 0.5 }).box(0, 0.075, 0, 0.26, 0.15, 0.19); m.at(0, 0.15, 0.095, 0, 0.9).box(0, 0.095, 0.01, 0.26, 0.19, 0.03).at(0, 0, 0); m.mat('plain', 0x7a1f24).box(0, 0.152, 0, 0.23, 0.006, 0.16); m.mat('rust', 0xb08a3e, { wet: 1 }).cyl(0.05, 0.17, 0, 0.026, 0.026, 0.13, 9, 'x').cyl(-0.16, 0.08, 0, 0.007, 0.007, 0.07, 5, 'x').box(-0.195, 0.06, 0, 0.01, 0.055, 0.012).box(0, 0.075, -0.096, 0.05, 0.05, 0.004); m.mat('plain', 0xd8c8bc, { wet: 0.6 }).tube([{ p: [-0.07, 0.155, 0], r: 0.028 }, { p: [-0.07, 0.19, 0], r: 0.01 }, { p: [-0.07, 0.225, 0], r: 0.013 }], 7).ball(-0.07, 0.24, 0, 0.012); P.music = m.build();
    const sm = new Geo(); for (let i = 0; i < 9; i++) sm.at(r.range(-0.25, 0.25), 0.02, r.range(-0.25, 0.25), r.range(0, 6), 0, r.range(-0.3, 0.3)).mat(i % 3 ? 'wood' : 'rust', i % 3 ? 0x5a2f20 : 0xb08a3e, { wet: 0.6 }).box(0, 0, 0, r.range(0.05, 0.16), 0.02, r.range(0.03, 0.1)); P.musicBroken = sm.build(); }
  return P;
}

// --- one house ------------------------------------------------------------------
function houseGeo(h, r, trapGap) {
  const Y = STYLE[h.story] || {}, g = new Geo(), t = new Geo(), ext = Y.ext ?? r.pick(EXT), trim = Y.trim ?? r.pick(TRIM), papers = Y.papers || r.shuffle(PAPER).slice(0, 3), inX = (x, z) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1;
  const roomAt = (x, z) => { let u, v; if (h.rot === 0) { u = x - h.x0; v = z - h.z0; } else if (h.rot === 1) { u = z - h.z0; v = h.D - (x - h.x0); } else if (h.rot === 2) { u = h.W - (x - h.x0); v = h.D - (z - h.z0); } else { u = h.W - (z - h.z0); v = x - h.x0; } if (h.flip) u = h.W - u; return h.roomOf(u, v); };
  const grime = (x, y) => (y < 0.3 ? 0.55 : y > 2.3 ? 0.62 : 1);
  g.jitter = 0;
  // A stretch of wall one metre long, skinned on both sides to suit what is there.
  const panel = (q, y0, y1) => { const cuts = [y0, ...[0.4, 2.15].filter(y => y > y0 + 0.02 && y < y1 - 0.02), y1];
    for (const s of [1, -1]) { const px = q.axis === 'x' ? q.x : q.x + s * 0.5, pz = q.axis === 'x' ? q.z + s * 0.5 : q.z, inside = inX(px, pz); if (inside) g.mat(Y.burnt ? 'char' : 'paper', papers[roomAt(px, pz)]); else g.mat(Y.burnt ? 'char' : 'clap', ext, { wet: 0.08 });
      g.shade = grime; for (let i = 0; i + 1 < cuts.length; i++) { const a = cuts[i], b = cuts[i + 1], sz = g.size; let A, B; if (q.axis === 'x') { const z = q.z + s * 0.1; A = [s > 0 ? q.ex : q.ex + 1, 0, z]; B = [s > 0 ? q.ex + 1 : q.ex, 0, z]; } else { const x = q.x + s * 0.1; A = [x, 0, s > 0 ? q.ez + 1 : q.ez]; B = [x, 0, s > 0 ? q.ez : q.ez + 1]; }
        const ua = (q.axis === 'x' ? A[0] : -A[2]) * s / sz, ub = (q.axis === 'x' ? B[0] : -B[2]) * s / sz; g.quad([A[0], a, A[2]], [B[0], a, B[2]], [B[0], b, B[2]], [A[0], b, A[2]], [[ua, a / sz], [ub, a / sz], [ub, b / sz], [ua, b / sz]]); } g.shade = null;
      if (inside && y0 < 0.05) { g.mat('wood', trim); if (q.axis === 'x') g.box(q.x, 0.09, q.z + s * 0.112, 1, 0.16, 0.025); else g.box(q.x + s * 0.112, 0.09, q.z, 0.025, 0.16, 1); } } };
  // Along: a box given in the wall's own direction.
  const along = (q, u, y, n, lu, ly, ln) => (q.axis === 'x' ? g.box(q.x + u, y, q.z + n, lu, ly, ln) : g.box(q.x + n, y, q.z + u, ln, ly, lu));
  for (const w of h.walls) panel(w, 0, TOP);
  for (const o of h.openings) {
    const out = (o.axis === 'x' ? inX(o.x, o.z + 0.5) : inX(o.x + 0.5, o.z)) ? -1 : 1;
    if (o.kind === 'window') {
      panel(o, 0, 0.92); panel(o, 2.05, TOP); g.mat('wood', trim); along(o, 0, 0.93, 0, 1.0, 0.06, 0.32); along(o, 0, 2.05, 0, 1.0, 0.07, 0.26); along(o, -0.47, 1.49, 0, 0.07, 1.1, 0.26); along(o, 0.47, 1.49, 0, 0.07, 1.1, 0.26);
      if (o.boarded) { along(o, 0, 1.48, 0, 0.9, 0.03, 0.04); along(o, 0, 1.48, 0, 0.03, 1.1, 0.04); g.mat('plain', 0x1a1e1e, { wet: 0.7, glow: 'window' }); along(o, 0, 1.49, 0, 0.88, 1.08, 0.012);
        for (let i = 0; i < 4; i++) { g.mat('wood', r.pick([0x5c5140, 0x4c4335, 0x6a5c46])); const y = 1.08 + i * 0.27 + r.range(-0.03, 0.03), a = r.range(-0.11, 0.11), M = o.axis === 'x' ? [o.x, y, o.z + out * 0.15, 0, 0, a] : [o.x + out * 0.15, y, o.z, Math.PI / 2, 0, a]; g.at(...M).box(0, 0, 0, 1.14, 0.185, 0.03).at(0, 0, 0); } }
      else { along(o, 0, 1.52, 0.02, 0.9, 0.05, 0.05); along(o, 0, 1.79, 0.02, 0.03, 0.5, 0.04); g.mat('plain', 0x222a2a, { wet: 1, glow: 'window' }); along(o, 0, 1.79, 0.02, 0.86, 0.48, 0.012);   // sash pushed up: a way out
        t.mat('lace', 0x6a6454, { sway: 0.03 }); for (const s of [-1, 1]) { const n = -out * 0.16, u = s * 0.33; const M = o.axis === 'x' ? [o.x + u, 0, o.z + n] : [o.x + n, 0, o.z + u, Math.PI / 2]; t.at(...M).card(0, 1.0, 0.3, 1.1, { u1: 0.6, v1: 2.2 }).at(0, 0, 0); } }
    } else {
      panel(o, HEAD, TOP); g.mat('wood', trim); along(o, -0.475, HEAD / 2, 0, 0.05, HEAD, 0.27); along(o, 0.475, HEAD / 2, 0, 0.05, HEAD, 0.27); along(o, 0, HEAD, 0, 1.0, 0.06, 0.27);
      for (const s of [-1, 1]) { along(o, -0.54, HEAD / 2, s * 0.12, 0.09, HEAD, 0.03); along(o, 0.54, HEAD / 2, s * 0.12, 0.09, HEAD, 0.03); along(o, 0, HEAD + 0.07, s * 0.12, 1.2, 0.1, 0.035); }
      if (o.kind === 'gap') { g.mat('wood', 0x2c2219); along(o, 0, 0.026, 0, 0.92, 0.02, 0.2); // Light from nowhere under the doorway: a thin seam, and what it spills on the boards either side.
        const glow = o.id === trapGap ? 'underdoorAll' : 'underdoor'; g.mat('plain', 0x2a2014, { glow }); along(o, 0, 0.0375, 0, 0.88, 0.003, 0.009);
        const at = (u, n) => (o.axis === 'x' ? [o.x + u, 0.0385, o.z + n] : [o.x + n, 0.0385, o.z - u]); g.mat('floor', 0x2a2014, { glow });
        for (const s of [1, -1]) for (const [a, b, ka, kb] of [[0.0, 0.03, 0.42, 0.2], [0.03, 0.098, 0.2, 0]]) { const first = g.p.length / 3; if (s > 0) g.quad(at(-0.43, b), at(0.43, b), at(0.43, a), at(-0.43, a)); else g.quad(at(0.43, -b), at(-0.43, -b), at(-0.43, -a), at(0.43, -a)); [kb, kb, ka, kb, ka, ka].forEach((k, i) => { for (let c = 0; c < 3; c++) g.c[(first + i) * 3 + c] *= k; }); } }
      else { g.mat('stone', 0x66645c, { wet: 0.2 }); along(o, 0, 0.05, out * 0.42, 1.3, 0.1, 0.6);
        if (o.kind === 'front') { // the number, painted straight on the boards
          const s = r.chance(0.5) ? 1 : -1, M = o.axis === 'x' ? [o.x + s * 0.92, 0, o.z + out * 0.118, out > 0 ? 0 : Math.PI] : [o.x + out * 0.118, 0, o.z + s * 0.92, out > 0 ? Math.PI / 2 : -Math.PI / 2]; t.at(...M).word(String(h.number), 0, 1.42, 0.52, 0x8d8875, 1.0).at(0, 0, 0);
          g.mat('wood', trim); along(o, 0, 2.42, out * 0.42, 1.5, 0.05, 0.75); along(o, -0.6, 2.24, out * 0.3, 0.05, 0.34, 0.45); along(o, 0.6, 2.24, out * 0.3, 0.05, 0.34, 0.45); } }
    }
  }
  g.mat('wood', trim); for (const x of [h.x0, h.x1]) for (const z of [h.z0, h.z1]) g.box(x, TOP / 2, z, 0.25, TOP, 0.25, 'yY');
  // Floor and ceiling in metre squares, dark where they meet a wall.
  const wallAt = new Set(); for (const w of [...h.walls, ...h.openings]) { wallAt.add(w.ex + ',' + w.ez); wallAt.add((w.axis === 'x' ? w.ex + 1 : w.ex) + ',' + (w.axis === 'x' ? w.ez : w.ez + 1)); }
  g.shade = (x, y, z) => (wallAt.has(Math.round(x) + ',' + Math.round(z)) ? 0.5 : 1); const fl = Y.burnt ? 0x2a2420 : r.pick([0x5a4531, 0x4c3a29, 0x5d5040]);
  for (let x = h.x0; x < h.x1; x++) for (let z = h.z0; z < h.z1; z++) { g.mat('floor', fl, { wet: 0.12 }); const s = g.size; g.quad([x, 0.022, z + 1], [x + 1, 0.022, z + 1], [x + 1, 0.022, z], [x, 0.022, z], [[x / s, -(z + 1) / s], [(x + 1) / s, -(z + 1) / s], [(x + 1) / s, -z / s], [x / s, -z / s]]); const up = h.story === 'tree' && h.mid && Math.hypot(x + 0.5 - h.mid.x, z + 0.5 - h.mid.z) < 1.1; if (up || (Y.burnt && ((x * 7 + z * 13) % 11 + 11) % 11 < 6)) continue; g.mat('plaster', Y.burnt ? 0x2a2623 : 0x6d675a); const q = g.size; g.quad([x, TOP, z], [x + 1, TOP, z], [x + 1, TOP, z + 1], [x, TOP, z + 1], [[x / q, z / q], [(x + 1) / q, z / q], [(x + 1) / q, (z + 1) / q], [x / q, (z + 1) / q]]); }
  g.shade = null;
  { const f = h.furniture.find(f => f.kind === 'table' || f.kind === 'shrine'), a = r.range(-0.2, 0.2); if (f) { g.mat('wool', 0x4a2c26).at(f.x, 0.03, f.z, a).box(0, 0, 0, 1.9, 0.008, 1.5).mat('wool', 0x6a5a40).box(0, 0.002, 0, 1.7, 0.008, 1.3).mat('wool', 0x4a2c26).box(0, 0.004, 0, 1.5, 0.008, 1.1).at(0, 0, 0); } }
  // Roof: ridge along the longer side.
  { const lx = h.x1 - h.x0, lz = h.z1 - h.z0, alongX = lx >= lz, len = (alongX ? lx : lz) / 2 + 0.45, half = (alongX ? lz : lx) / 2 + 0.5, rise = half * 0.78, y = TOP - 0.06, th = 0.09; g.at(h.cx, y, h.cz, alongX ? 0 : Math.PI / 2);
    const sag = r.range(0.05, 0.22), S = 4; g.mat('shingle', Y.roof ?? r.pick([0x3b3833, 0x453a31, 0x36393b]), { wet: 0.2 }); const z = g.size, H = i => rise - sag * Math.sin(i / S * 3.1416), X = i => -len + 2 * len * i / S, sl = Math.hypot(half, rise);
    const gone = (i, s) => Y.burnt && ((i * 3 + (s > 0 ? 1 : 0)) * 5 + h.id) % 8 < 5; for (let i = 0; i < S; i++) for (const s of [1, -1]) { if (gone(i, s)) continue; const a = s > 0 ? i : i + 1, b = s > 0 ? i + 1 : i; g.quad([X(a), -0.12 + th, s * half], [X(b), -0.12 + th, s * half], [X(b), H(b) + th, 0], [X(a), H(a) + th, 0], [[X(a) * s / z, 0], [X(b) * s / z, 0], [X(b) * s / z, sl / z], [X(a) * s / z, sl / z]]); }
    g.mat('wood', 0x2a241d); if (Y.burnt) { g.mat('char', 0x2c2622); for (let q = -len + 0.3; q < len; q += 0.8) for (const s of [1, -1]) g.push().at(q, (rise - 0.12) / 2 - 0.05, s * half / 2, 0, s * Math.atan2(rise + 0.12, half)).box(0, 0, 0, 0.08, 0.12, sl * (0.75 + 0.25 * Math.abs(Math.sin(q * 5 + s)))).pop(); g.at(h.cx, y, h.cz, alongX ? 0 : Math.PI / 2).box(0, rise - 0.14, 0, len * 2, 0.14, 0.08).mat('wood', 0x2a241d); } for (let i = 0; i < S; i++) for (const s of [1, -1]) { if (gone(i, s)) continue; const a = s > 0 ? i + 1 : i, b = s > 0 ? i : i + 1; g.quad([X(a), -0.12, s * half], [X(b), -0.12, s * half], [X(b), H(b), 0], [X(a), H(a), 0]); }
    g.mat('wood', trim); for (const e of [-len, len]) for (const s of [1, -1]) g.push().at(e, (rise - 0.12) / 2 + 0.03, s * half / 2, 0, s * Math.atan2(rise + 0.12, half)).box(0, 0, 0, 0.06, 0.2, sl + 0.05).pop(); for (const s of [1, -1]) g.at(h.cx, y, h.cz, alongX ? 0 : Math.PI / 2).box(0, -0.12, s * half, len * 2, 0.16, 0.05);
    g.at(h.cx, 0, h.cz, alongX ? 0 : Math.PI / 2).mat('clap', ext); const e = (alongX ? lx : lz) / 2 + 0.1, w = (alongX ? lz : lx) / 2, c = g.size, gy = TOP + w / half * rise * 0.99; for (const s of [1, -1]) g.tri([s * e, TOP, s * w], [s * e, TOP, -s * w], [s * e, gy, 0], [[w / c, TOP / c], [-w / c, TOP / c], [0, gy / c]]);
    g.mat('brick', 0x5c4038).box(len * 0.45, TOP + rise, half * 0.28, 0.55, 1.9, 0.55, 'y').mat('brick', 0x4a342e).box(len * 0.45, TOP + rise + 0.96, half * 0.28, 0.66, 0.12, 0.66).at(0, 0, 0); }
  for (const f of h.furniture) { g.jitter = 0.05; g.push().at(f.x, 0.024, f.z, f.yaw).push(); (PIECES[f.kind] || furniture[f.kind] || furniture.chair)(g, r); g.pop().pop().at(0, 0, 0); }
  const lights = dress(h, g, t, r);
  // The outside cellar doors, and the trapdoor
  if (h.hatch) { const dx = h.hatch.x < h.x0 ? -1 : h.hatch.x > h.x1 ? 1 : 0, dz = h.hatch.z < h.z0 ? -1 : h.hatch.z > h.z1 ? 1 : 0; g.at(h.hatch.x, 0, h.hatch.z, Math.atan2(-dx, -dz)); g.mat('stone', 0x5f5d55).box(-0.62, 0.22, 0.1, 0.16, 0.5, 1.5).box(0.62, 0.22, 0.1, 0.16, 0.5, 1.5).box(0, 0.12, -0.62, 1.3, 0.26, 0.14); for (const s of [-1, 1]) { g.push().at(s * 0.29, 0.36, 0.05, 0, 0.2).mat('wood', 0x54402c, { wet: 0.2 }).box(0, 0, 0, 0.55, 0.05, 1.46).mat('rust', 0x4a4742, { wet: 0.5 }).box(0, 0.035, -0.45, 0.5, 0.015, 0.06).box(0, 0.035, 0.45, 0.5, 0.015, 0.06).tube([{ p: [-s * 0.2, 0.03, -0.12], r: 0.012 }, { p: [-s * 0.2, 0.08, -0.06], r: 0.012 }, { p: [-s * 0.2, 0.08, 0.06], r: 0.012 }, { p: [-s * 0.2, 0.03, 0.12], r: 0.012 }], 5).pop(); } g.at(0, 0, 0); }
  if (h.trapdoor) { g.at(h.trapdoor.x, 0.035, h.trapdoor.z).mat('floor', 0x3a2c1e).box(0, 0, 0, 0.86, 0.03, 0.86).mat('plain', 0x050403).box(0, -0.003, 0, 0.92, 0.03, 0.92).mat('rust', 0x6a6458, { wet: 0.8 }).box(-0.3, 0.02, 0.36, 0.1, 0.012, 0.1).box(0.3, 0.02, 0.36, 0.1, 0.012, 0.1).tube(Array.from({ length: 9 }, (_, i) => ({ p: [Math.cos(i / 8 * 6.283) * 0.06, 0.024, -0.3 + Math.sin(i / 8 * 6.283) * 0.06], r: 0.009 })), 4, { caps: false }).at(0, 0, 0); }
  return [g, t, lights];
}
function cellarGeo(h, r) {
  const g = new Geo(), y0 = -3, y1 = -0.25; g.jitter = 0.05; g.shade = (x, y) => (y < -2.7 ? 0.5 : y > -0.6 ? 0.45 : 1); g.mat('stone', 0x57544b, { wet: 0.35 });
  const W = [[h.x0, h.z0, h.x1, h.z0], [h.x1, h.z0, h.x1, h.z1], [h.x1, h.z1, h.x0, h.z1], [h.x0, h.z1, h.x0, h.z0]];
  for (const [ax, az, bx, bz] of W) { const l = Math.hypot(bx - ax, bz - az); for (const [a, b] of [[y0, -2.6], [-2.6, -0.7], [-0.7, y1]]) g.quad([ax, a, az], [bx, a, bz], [bx, b, bz], [ax, b, az], [[0, a / 1.6], [l / 1.6, a / 1.6], [l / 1.6, b / 1.6], [0, b / 1.6]]); }
  g.shade = null; const s = 3; g.mat('dirt', 0x3d3226, { wet: 0.4 }).quad([h.x0, y0, h.z1], [h.x1, y0, h.z1], [h.x1, y0, h.z0], [h.x0, y0, h.z0], [[0, 0], [(h.x1 - h.x0) / s, 0], [(h.x1 - h.x0) / s, (h.z1 - h.z0) / s], [0, (h.z1 - h.z0) / s]]);
  g.mat('floor', 0x2c2219).quad([h.x0, y1, h.z0], [h.x1, y1, h.z0], [h.x1, y1, h.z1], [h.x0, y1, h.z1]); g.mat('wood', 0x2f251b); for (let x = h.x0 + 0.5; x < h.x1; x += 1) g.box(x, y1 - 0.09, h.cz, 0.1, 0.18, h.z1 - h.z0); g.box(h.cx, y1 - 0.24, h.cz, h.x1 - h.x0, 0.18, 0.16); for (const x of [h.x0 + 2.4, h.x1 - 2.4]) g.box(x, -1.75, h.cz, 0.15, 2.6, 0.15);
  // The way up, set against the nearest wall, with a grey line of night at the top.
  { const { x, z } = h.hatchIn, d = [[x - h.x0, -1, 0], [h.x1 - x, 1, 0], [z - h.z0, 0, -1], [h.z1 - z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; const wx = d[1] ? (d[1] < 0 ? h.x0 : h.x1) : x, wz = d[2] ? (d[2] < 0 ? h.z0 : h.z1) : z; g.at(wx, y0, wz, Math.atan2(d[1], d[2])); g.mat('wood', 0x5b4a34); for (const q of [-0.27, 0.27]) g.push().at(q, 1.35, -0.42, 0, 0.2).box(0, 0, 0, 0.07, 2.8, 0.06).pop(); for (let i = 0; i < 9; i++) g.box(0, 0.25 + i * 0.29, -0.68 + i * 0.058, 0.5, 0.045, 0.06); g.mat('plain', 0x9ab0b8, { glow: 'underdoor' }).box(0, 2.735, -0.32, 0.6, 0.01, 0.03); g.at(0, 0, 0); }
  for (let i = 0; i < 9; i++) { const side = r.int(4), x = side === 0 ? h.x0 + 0.45 : side === 1 ? h.x1 - 0.45 : r.range(h.x0 + 1, h.x1 - 1), z = side === 2 ? h.z0 + 0.45 : side === 3 ? h.z1 - 0.45 : r.range(h.z0 + 1, h.z1 - 1); if (Math.hypot(x - h.hatchIn.x, z - h.hatchIn.z) < 1.7) continue; const w = r.range(0.4, 0.7); g.at(x, y0, z, r.range(-0.3, 0.3)); if (r.chance(0.6)) g.mat('wood', 0x4a3b2a).box(0, w * 0.4, 0, w, w * 0.8, w); else g.mat('wood', 0x3f2f20).tube([{ p: [0, 0, 0], r: 0.24 }, { p: [0, 0.42, 0], r: 0.3 }, { p: [0, 0.84, 0], r: 0.24 }], 10); g.at(0, 0, 0); }
  return g;
}

// --- the whole town ----------------------------------------------------------------
export class Town {
  constructor() {
    this.root = new THREE.Group(); this.live = []; this.at = [1e9, 1e9, 0]; this.mask = null; this.hideSigns = false;
    const px = 768; this.px = px; this.data = new Uint8Array(px * px * 4); this.mask = new THREE.DataTexture(this.data, px, px, THREE.RGBAFormat); this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter;
    this.groundMat = worldMaterial('ground', { uniforms: { uMask: { value: this.mask }, uHalf: { value: HALF } } });
    const R = HALF + 40, g = new THREE.BufferGeometry(), n = 12, p = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x0 = -R + 2 * R * i / n, x1 = -R + 2 * R * (i + 1) / n, z0 = -R + 2 * R * j / n, z1 = -R + 2 * R * (j + 1) / n; p.push(x0, 0, z1, x1, 0, z1, x1, 0, z0, x0, 0, z1, x1, 0, z0, x0, 0, z0); }
    const c = p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: c }, () => [0, 1, 0]).flat(), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(c * 3).fill(1), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(c * 2).fill(0), 2)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(new Array(c * 4).fill(0), 4));
    this.ground = new THREE.Mesh(g, this.groundMat); this.ground.receiveShadow = true; this.root.add(this.ground);
    const Q = parts(), pool = (geos, max, o) => { const n = new Near(geos, max, { depth: kit.depth, ...o }); for (const m of n.meshes) this.root.add(m); return n; }, two = ([a, b]) => [[a, kit.solid], [b, kit.cut]];
    this.hedges = pool(two(Q.hedge), 110, { reach: 9 }); this.fences = pool([[Q.fence[0], kit.solid]], 70, { reach: 9 }); this.pines = pool(two(Q.pine), 420, { reach: 3 }); this.dead = Q.dead.map(d => pool(two(d), 160, { reach: 3 }));
    this.places = new Places(this); { const g = new Geo(); dummyGeo(g); this.dummies = new THREE.InstancedMesh(g.build(), kit.solid, 12); this.dummies.frustumCulled = false; this.dummies.castShadow = this.dummies.receiveShadow = true; this.dummies.visible = false; this.root.add(this.dummies); }
    this.grass = pool([[Q.grass, kit.cut, false]], 1500); this.litter = pool([[Q.litter, kit.decal, false]], 260); this.props = {}; for (const k in Q.props) { const q = Q.props[k]; this.props[k] = pool(Array.isArray(q) ? [[q[0], kit.solid], ...(q[1] ? [[q[1], kit.cut, false]] : [])] : [[q, kit.solid]], 40); }
  }
  clear() { for (const o of this.live) { o.root.removeFromParent(); for (const g of o.own || []) g.dispose(); } this.live = []; for (const p of [this.hedges, this.fences, this.pines, ...this.dead, ...Object.values(this.props)]) p.list = []; }
  // Anything with a place that is only drawn near by.
  put(root, x, z, reach, more = {}) { root.visible = false; const o = { root, x, z, reach, ...more }; this.live.push(o); this.root.add(root); return o; }
  set(town, day) {
    this.clear(); this.town = town; this.day = day; const Q = parts(), r = rng(town.seed ^ 77);
    for (const t of town.trees) (t.dead ? this.dead[(t.x * 7 + t.z) & 1] : this.pines).add(t.x, t.z, t.yaw, t.s * (t.dead ? 1 : 0.95));
    for (let e = 0; e < 4; e++) for (let row = 0; row < 5; row++) for (let a = -HALF - 14; a < HALF + 14; a += 2.1) { const o = HALF - 0.4 + row * 2.4 + r.range(-0.8, 0.8), q = a + r.range(-0.8, 0.8), x = e === 0 ? q : e === 1 ? o : e === 2 ? q : -o, z = e === 0 ? -o : e === 1 ? q : e === 2 ? o : q; (r.chance(0.72) ? this.pines : this.dead[r.int(2)]).add(x, z, r.range(0, 6.28), r.range(0.9, 1.5)); }
    for (const h of town.houses) if (h.story === 'tree' && h.mid) this.dead[h.id & 1].add(h.mid.x, h.mid.z, h.id, 1.32);
    this.dress = town.houses.flatMap(h => h.furniture.filter(f => f.kind === 'dummy').map(f => ({ x: f.x, z: f.z, yaw: f.yaw, h }))).slice(0, 12);
    for (const p of town.props) this.props[p.kind].add(p.x, p.z, p.yaw + (GRID.has(p.kind) ? 0 : 0.2));
    for (const t of town.trees) if (t.hang) { const [x, y, z] = Q.dead[(t.x * 7 + t.z) & 1].hang, c = Math.cos(t.yaw), q = Math.sin(t.yaw); this.props[t.hang].add(t.x + (x * c + z * q) * t.s, t.z + (z * c - x * q) * t.s, t.yaw * 3, 1, y * t.s); }
    this.signs = town.signs.map(s => { const g = new THREE.Group(); g.add(meshOf(Q.sign[0]), meshOf(Q.sign[1], kit.decal, { cast: false })); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw; g.rotation.x = 0; this.put(g, s.x, s.z, 1); return g; });
    this.houses = town.houses.map(h => {
      const hr = rng(town.seed + h.id * 991), wrong = town.traps.find(t => t.kind === 'wrong' && t.house === h.id), [s, c, lights] = houseGeo(h, hr, wrong ? wrong.gap : -1), root = new THREE.Group(), a = s.build(), b = c.build(); root.add(meshOf(a), meshOf(b, kit.cut));
      this.put(root, h.cx, h.cz, 9, { own: [a, b], house: h, lights });
      if (h.cellar) { const k = cellarGeo(h, hr).build(), m = meshOf(k); m.visible = false; this.put(m, h.cx, h.cz, 9, { own: [k], cellar: h.id }); }
      return root; });
    this.doors = town.doors.map((d, i) => { if (d.kind === 'cabin') return null; const h = town.houses[d.house], m = meshOf(Q.doors[(d.house * 5 + (d.kind === 'back' ? 1 : 0)) % 3]), inward = d.axis === 'x' ? (d.z > h.cz ? 1 : -1) : (d.x < h.cx ? 1 : -1); m.position.set(d.axis === 'x' ? d.ex : d.x, 0.02, d.axis === 'x' ? d.z : d.ez);
      const o = this.put(m, d.x, d.z, 1, { base: d.axis === 'x' ? 0 : -Math.PI / 2, inward, open: d.open ? 1 : 0, now: d.open ? 1 : 0, door: true }); m.rotation.y = o.base + o.inward * 1.75 * o.now;
      if (d.sealed) { const s = meshOf(Q.sealed); s.add(P.opens.clone()); const out = d.axis === 'x' ? (d.z > h.cz ? 0 : Math.PI) : (d.x > h.cx ? Math.PI / 2 : -Math.PI / 2); s.position.set(d.x, 0, d.z); s.rotation.y = out; this.put(s, d.x, d.z, 1, { sealed: true }); } return o; });
    this.gaps = town.gaps.map(g => { const m = meshOf(Q.barricade); m.position.set(g.x, 0.02, g.z); m.rotation.y = g.axis === 'x' ? 0 : Math.PI / 2; return this.put(m, g.x, g.z, 1, { off: !g.blocked, gap: true }); });
    this.traps = town.traps.map(t => this.trap(t, Q)); this.places.set(town); this.shift(town, null);
  }
  trap(t, Q) {
    const root = new THREE.Group(), o = { kind: t.kind, sign: [], sprung: [], done: [] }, add = (list, geo, mat, y = 0) => { const m = meshOf(geo, mat, { cast: mat !== kit.decal }); m.position.y = y; root.add(m); list?.push(m); return m; };
    root.position.set(t.x, 0, t.z);
    if (t.kind === 'barricade') { add(o.sign, Q.scrape, kit.decal); root.rotation.y = this.town.gaps[t.gap].axis === 'x' ? 0 : Math.PI / 2; }
    else if (t.kind === 'rotten') { add(o.sign, Q.rotten, kit.solid); add(o.sprung, Q.hole, kit.solid); }
    else if (t.kind === 'snare') { root.rotation.y = t.x * 3; add(o.sign, Q.snare, kit.solid); add(o.sign, Q.snareLeaf, kit.decal); add(o.sprung, Q.rope, kit.solid); }
    else if (t.kind === 'bog') { add(o.sign, Q.bog, kit.solid).castShadow = false; { const src = Q.reeds.toNonIndexed ? Q.reeds : null, keep = []; for (let i = 0; i < src.attributes.position.count; i += 6) { const p = src.attributes.position, x = t.x + (p.getX(i) + p.getX(i + 1)) / 2, z = t.z + (p.getZ(i) + p.getZ(i + 1)) / 2; if (!this.town.houses.some(h => x > h.x0 - 0.5 && x < h.x1 + 0.5 && z > h.z0 - 0.5 && z < h.z1 + 0.5)) keep.push(i); } const g = new THREE.BufferGeometry(); for (const k in src.attributes) { const a = src.attributes[k], n = a.itemSize, d = new Float32Array(keep.length * 6 * n); keep.forEach((i, j) => d.set(a.array.subarray(i * n, (i + 6) * n), j * 6 * n)); g.setAttribute(k, new THREE.BufferAttribute(d, n)); } if (keep.length) g.computeBoundingSphere(); o.reeds = g; add(o.sign, g, kit.cut).frustumCulled = false; } o.always = o.sign; }
    else if (t.kind === 'music') { root.rotation.y = t.z; add(o.sign, Q.music, kit.solid, 0.02); o.sprung = o.sign; add(o.done, Q.musicBroken, kit.solid, 0.02); o.keep = true; }
    this.put(root, t.x, t.z, 4, { trap: o, own: o.reeds ? [o.reeds] : [] }); this.trapState(o, 0); return o;
  }
  trapState(o, f) {
    o.f = f; for (const m of [...o.sign, ...o.sprung, ...o.done]) m.visible = false;
    if (o.kind === 'bog') { for (const m of o.sign) m.visible = !(this.hideSigns && f === 0 && m === o.sign[1]); return; }
    if (f === 0) for (const m of o.sign) m.visible = !this.hideSigns || !!o.keep; else if (f === 1 || !o.done.length) for (const m of o.sprung) m.visible = o.kind !== 'snare' || f === 1; else for (const m of o.done) m.visible = true;
  }
  thing(t, id) {
    if (t.k === 'door') { const o = this.doors[id]; if (o) o.open = t.o ? 1 : 0; } else if (t.k === 'gap') { const o = this.gaps[id]; if (o) o.off = !t.b; } else if (t.k === 'trap') { const o = this.traps[id]; if (o) this.trapState(o, t.f || 0); }
  }
  // Redraw what can move: hedges, tracks and signposts.
  shift(town, changes) {
    if (!changes || changes.some(c => c[0] === 'h')) { this.hedges.list = []; this.fences.list = []; for (const [id, style] of town.hedges) { const h = hedgeInfo(id); (style === 1 ? this.hedges : this.fences).add(h.cx, h.cz, (h.axis === 'x' ? 0 : Math.PI / 2) + (id % 3 ? Math.PI : 0)); } this.at[0] = 1e9; }
    if (!changes || changes.some(c => c[0] === 'd')) { this.drawMask(town); this.at[0] = 1e9; }
    if (changes) for (const [k, id, v] of changes) if (k === 's' && this.signs[id]) this.signs[id].rotation.y = v;
  }
  drawMask(town) {
    const { data, px } = this, m = px / (2 * HALF); data.fill(0);
    const line = (x0, z0, x1, z1) => { const pad = 2.6, a = Math.max(0, Math.floor((Math.min(x0, x1) - pad + HALF) * m)), b = Math.min(px - 1, Math.ceil((Math.max(x0, x1) + pad + HALF) * m)), c = Math.max(0, Math.floor((Math.min(z0, z1) - pad + HALF) * m)), d = Math.min(px - 1, Math.ceil((Math.max(z0, z1) + pad + HALF) * m)), dx = x1 - x0, dz = z1 - z0, len = dx * dx + dz * dz;
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const x = (i + 0.5) / m - HALF, z = (j + 0.5) / m - HALF, t = clamp(((x - x0) * dx + (z - z0) * dz) / len, 0, 1), bend = Math.sin((x + z) * 0.35) * 0.35, q = Math.abs(Math.hypot(x - x0 - dx * t, z - z0 - dz * t) + bend * 0.5), o = (j * px + i) * 4, v = clamp(1.45 - q / 1.55, 0, 1) * 255, w = Math.exp(-((q - 0.62) ** 2) / 0.05) * 255; if (v > data[o]) data[o] = v; if (w > data[o + 1]) data[o + 1] = w; } };
    for (const e of town.dirt) { const h = hedgeInfo(e), x = (h.i - K) * L, z = (h.j - K) * L; line(x, z, x + (h.d ? 0 : L), z + (h.d ? L : 0)); }
    const yard = (x0, z0, x1, z1, k) => { for (let j = Math.floor((z0 - 3 + HALF) * m); j < (z1 + 3 + HALF) * m; j++) for (let i = Math.floor((x0 - 3 + HALF) * m); i < (x1 + 3 + HALF) * m; i++) { const x = (i + 0.5) / m - HALF, z = (j + 0.5) / m - HALF, d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)), o = (j * px + i) * 4; data[o] = Math.max(data[o], clamp(k - d / 2.6, 0, 1) * 255); if (d < 0.05) data[o + 2] = 255; } };
    for (const h of town.houses) yard(h.x0, h.z0, h.x1, h.z1, 0.62); yard(-7, -6, 7, 6, 0.8); for (const p of town.places) for (const [a, b, c, d] of BARE[p.kind]) { const u = placePoint(p, a, b), v = placePoint(p, c, d); yard(Math.min(u.x, v.x), Math.min(u.z, v.z), Math.max(u.x, v.x), Math.max(u.z, v.z), 0.35); } for (const p of town.props) if (GRID.has(p.kind)) { const q = Math.abs(Math.sin(p.yaw)) > 0.5, [a, b] = { car: [0.8, 2], bath: [0.4, 0.9], lounge: [0.9, 1.4] }[p.kind] || [0.45, 0.45], w = q ? b : a, d = q ? a : b; yard(p.x - w, p.z - d, p.x + w, p.z + d, 0.2); } line(-0.5, 6, -0.5, 9.5); this.mask.needsUpdate = true;
  }
  scatter(cx, cz, r) {   // grass and fallen leaves, worked out on the spot from the place itself
    const R = Math.min(r, 25), step = 1.02, m = this.px / (2 * HALF); this.grass.list.length = 0; this.litter.list.length = 0;
    for (let j = Math.floor((cz - R) / step); j < (cz + R) / step; j++) for (let i = Math.floor((cx - R) / step); i < (cx + R) / step; i++) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0; const a = (h & 255) / 255, b = ((h >> 8) & 255) / 255, c = ((h >> 16) & 255) / 255, x = (i + a) * step, z = (j + b) * step; if ((x - cx) ** 2 + (z - cz) ** 2 > R * R || Math.abs(x) > HALF + 8 || Math.abs(z) > HALF + 8) continue;
      const o = (clamp(Math.floor((z + HALF) * m), 0, this.px - 1) * this.px + clamp(Math.floor((x + HALF) * m), 0, this.px - 1)) * 4, path = this.data[o]; if (this.data[o + 2]) continue; if (c > 0.93 && this.litter.list.length < 255) this.litter.add(x, z, a * 6, 0.6 + b * 0.7); if (path > 110 + c * 60) continue; this.grass.add(x, z, b * 6.28, 0.7 + a * 0.8, 0, (0.5 + c * 0.9) * (1 - path / 300)); }
    this.grass.refresh(cx, cz, R); this.litter.refresh(cx, cz, R);
  }
  // They only ever turn while you are not looking.
  turnDummies(cam, vis, yaw) {
    const D = this.dress || [], near = D.length && Math.hypot(D[0].h.cx - cam.x, D[0].h.cz - cam.z) < vis + 9 && cam.y > -0.1; this.dummies.visible = !!near; if (!near) return; const f = forward(yaw), m = new THREE.Matrix4(), home = cam.x > D[0].h.x0 && cam.x < D[0].h.x1 && cam.z > D[0].h.z0 && cam.z < D[0].h.z1;
    D.forEach((o, i) => { const dx = o.x - cam.x, dz = o.z - cam.z, d = Math.hypot(dx, dz) || 1; if (home && (dx * f.x + dz * f.z) / d < 0.2) o.yaw = Math.atan2(dx, dz); m.makeRotationY(o.yaw); m.setPosition(o.x, 0.024, o.z); this.dummies.setMatrixAt(i, m); }); this.dummies.count = D.length; this.dummies.instanceMatrix.needsUpdate = true;
  }
  // What burns or glows out here, for the few lamps near enough to matter.
  light(dt, lamps, puffs, cam, vis, day) {
    const t = performance.now() / 1000, under = cam.y < -0.1; this.places.frame(dt, lamps, puffs, cam, vis, day, under); U.uGlow.value[GLOW.candle].setRGB(9, 5, 1.9); if (under) return; roadLight(this.town.props, lamps, puffs, cam, vis, day);
    for (const o of this.live) if (o.lights?.length && o.root.visible) for (const l of o.lights) { const h = o.house, k = l.candle ? 0.84 + 0.1 * Math.sin(t * 11 + l.x) + 0.08 * Math.sin(t * 17.3 + l.z) : l.k ? l.k(t) : 1, [r, g, b] = l.c; lamps.add(l.x, l.y, l.z, l.reach, r * k, g * k, b * k, { wrap: 0.4, box: [h.x0, -0.2, h.z0, h.x1, 2.7, h.z1] }); if (l.flame) { puffs.glow(l.x, l.flame, l.z, 0.3, r * 0.3 * k, g * 0.3 * k, b * 0.3 * k); } }
  }
  frame(dt, cam, vis, s) {
    this.turnDummies(cam, vis, s.me?.yaw || 0);
    const r = vis + 9; this.ground.visible = cam.y > -0.1;
    if (Math.hypot(cam.x - this.at[0], cam.z - this.at[1]) > 2.5 || Math.abs(r - this.at[2]) > 1.5) { this.at = [cam.x, cam.z, r]; const R = r + 2.5; for (const p of [this.hedges, this.fences, this.pines, ...this.dead, ...Object.values(this.props)]) p.refresh(cam.x, cam.z, R); this.scatter(cam.x, cam.z, R); }
    const under = cam.y < -0.1 ? s.me.h : -1;
    for (const o of this.live) {
      const d = Math.hypot(o.x - cam.x, o.z - cam.z); let v = d < r + o.reach && under < 0; if (o.cellar !== undefined) v = under === o.cellar; else if (o.off) v = false; else if (o.sealed) v = v && (s.day || s.hour < TUNE.haul.opens); o.root.visible = v;
      if (o.door && Math.abs(o.now - o.open) > 0.001) { const q = o.open > o.now ? 1 : -1; o.now = clamp(o.now + q * dt * (q > 0 ? 2.6 : 5.5), 0, 1); const e = o.now * o.now * (3 - 2 * o.now); o.root.rotation.y = o.base + o.inward * 1.75 * e; }
    }
    if (this.hideSigns !== this.wasHide) { this.wasHide = this.hideSigns; for (const t of this.traps) this.trapState(t, t.f); }
  }
}
export { chairGeo, itemMesh, forward };
