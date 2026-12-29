// The cabin and everything in it that can be used.
import * as THREE from 'three';
import { clamp, lerp } from '../rng.js';
import { STATIONS, LEVERS, SPOTS } from '../sim/town.js';
import { TUNE } from '../tuning.js';
import { Geo, U, GLOW, kit, meshOf } from './gfx.js';
import { chairGeo } from './furniture.js';
import { itemMesh, itemGeo, isSmall } from './items.js';
import { hood } from './people.js';
import { MapTable, Monitor } from './screens.js';
import { Whiteboard, HowBoards, Laptop, painted, brush, arrow, note } from './written.js';
import { BOARD, OVER, FIXES, LAPTOP, TABLE, GLASSES } from '../signs.js';

const TOP = 2.6, WOOD = 0x4d3a28, WOOD2 = 0x35271b, WALL = 0x5a4632, MAPW = 0x4b5146, PLANT = 0x57544c, TRIM = 0x3a2c1f, SHINGLE = 1.6;
export const ROOMS = { main: [-6.96, -0.1, 0.02, 6.96, 2.62, 6.0], map: [-6.96, -0.1, -5.96, -0.02, 2.62, 0.0], plant: [0.02, -0.1, -5.96, 6.96, 2.62, 0.0], porch: [-6, -0.2, 6.0, 5, 3.0, 15] };
const SWITCH = i => -4.36 + i * 0.24, SWITCH_Y = 1.32, CLOCK = 2.08;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t, 0, 1));
const hoop = (x, y, z, r, n) => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, y + Math.sin(i / n * 6.2832) * r, z]);

// Where the big things stand: along the wall on both sides of the crate.
const SIDE = [[0.95, 0, 0.1], [1.6, 0.05, -0.1], [-0.95, 0.1, 0.15], [1.0, -0.75, 0.3], [0.1, -0.95, 0], [1.75, -0.7, -0.3]];

export class Cabin {
  constructor() { this.root = new THREE.Group(); this.t = 0; this.own = []; this.flame = 1; this.map = new MapTable(); this.monitor = new Monitor(); this.board = new Whiteboard(); this.how = new HowBoards(); this.laptop = new Laptop(); this.signs = this.paintSigns(); this.chairAt = 0; this.bulbLevel = 0.55; }
  mesh(g, mat, parent = this.root, o) { const m = meshOf(g, mat, o); this.own.push(m.geometry); parent.add(m); return m; }
  build(town, up = {}) {
    for (const g of this.own) g.dispose(); this.own = []; this.root.clear(); this.steel = !!up.steelDoor;
    const g = new Geo(), t = new Geo(), S = STATIONS; g.jitter = 0;
    this.shell(g, up); this.main(g, S); this.mapRoom(g, t, S); this.plant(g, t);
    this.solid = this.mesh(g, kit.solid); this.paint = this.mesh(t, kit.decal, this.root, { cast: false });
    this.moving(S, up);
    this.map.mesh.position.set(-6.835, 1.4, -3); this.map.mesh.rotation.y = Math.PI / 2; this.root.add(this.map.mesh); this.map.setTown(town);
    this.monitor.mesh.position.set(-1.07, 1.19, -5.383); this.root.add(this.monitor.mesh); this.root.add(this.board.mesh, ...this.how.meshes, this.laptop.mesh, ...this.signs); this.bought(S, up);
  }
  shell(g, up) {
    const grime = (x, y) => (y < 0.3 ? 0.6 : y > 2.3 ? 0.62 : 1);
    const wall = (axis, c, a, b, plus, minus, holes = {}) => {
      for (let k = a; k < b; k++) for (const [y0, y1] of holes[k] || [[0, TOP]]) {
        const cuts = [y0, ...[0.4, 2.15].filter(y => y > y0 + 0.02 && y < y1 - 0.02), y1]; g.shade = grime;
        for (const s of [1, -1]) {
          const M = s > 0 ? plus : minus; if (!M) continue; g.mat(...M); const q = g.size;
          for (let i = 0; i + 1 < cuts.length; i++) {
            let A, B; if (axis === 'x') { A = [s > 0 ? k : k + 1, 0, c + s * 0.1]; B = [s > 0 ? k + 1 : k, 0, c + s * 0.1]; } else { A = [c + s * 0.1, 0, s > 0 ? k + 1 : k]; B = [c + s * 0.1, 0, s > 0 ? k : k + 1]; }
            const ua = (axis === 'x' ? A[0] : -A[2]) * s / q, ub = (axis === 'x' ? B[0] : -B[2]) * s / q;
            g.quad([A[0], cuts[i], A[2]], [B[0], cuts[i], B[2]], [B[0], cuts[i + 1], B[2]], [A[0], cuts[i + 1], A[2]], [[ua, cuts[i] / q], [ub, cuts[i] / q], [ub, cuts[i + 1] / q], [ua, cuts[i + 1] / q]]);
          }
        }
        g.shade = null;
      }
    };
    const OUT = ['clap', 0x4a3a2b, { wet: 0.1 }], IN = ['clap', WALL], MP = ['plaster', MAPW], PL = ['brick', PLANT], win = [[0, 0.95], [2.0, TOP]], way = [[2.14, TOP]];
    wall('x', 6, -7, 7, OUT, IN, { '-1': [] }); wall('x', -6, -7, 0, MP, OUT, { '-4': win }); wall('x', -6, 0, 7, PL, OUT, { 3: win });
    wall('z', -7, 0, 6, IN, OUT, { 3: win }); wall('z', -7, -6, 0, MP, OUT); wall('z', 7, 0, 6, OUT, IN, { 3: win }); wall('z', 7, -6, 0, OUT, PL, { '-3': [[0, 0.7], [1.7, TOP]] });
    wall('x', 0, -7, 0, IN, MP, { '-4': way }); wall('x', 0, 0, 7, IN, PL, { 3: way }); wall('z', 0, -6, 0, PL, MP, { '-2': way });
    if (up.panicRoom) { const P = ['rust', 0x5b6264, { wet: 0.3 }]; wall('z', 4, 0, 2, P, P, { 1: way }); wall('x', 2, 4, 7, P, P); wall('x', 0.012, 4, 7, P, null); wall('z', 6.988, 0, 2, null, P); g.mat('rust', 0x4a5052, { wet: 0.4 }); for (const z of [0.98, 2.02]) g.box(4, 1.07, z, 0.3, 2.14, 0.08); g.box(4, 2.14, 1.5, 0.3, 0.08, 1.1); g.mat('plain', 0x5c5236).box(6.3, 0.45, 0.45, 1.2, 0.08, 0.6).mat('wood', TRIM).box(5.8, 0.2, 0.45, 0.06, 0.4, 0.5).box(6.8, 0.2, 0.45, 0.06, 0.4, 0.5); }
    g.mat('wood', TRIM); for (const x of [-7, 7]) for (const z of [-6, 6]) g.box(x, TOP / 2, z, 0.26, TOP, 0.26, 'yY');
    const frame = (axis, x, z, h, d = 0.27) => { g.mat('wood', TRIM); const L = (u, y, lu, ly, ln = d, n = 0) => (axis === 'x' ? g.box(x + u, y, z + n, lu, ly, ln) : g.box(x + n, y, z + u, ln, ly, lu)); L(-0.475, h / 2, 0.05, h); L(0.475, h / 2, 0.05, h); L(0, h + 0.03, 1, 0.06); for (const s of [-1, 1]) { L(-0.55, h / 2, 0.11, h, 0.03, s * 0.115); L(0.55, h / 2, 0.11, h, 0.03, s * 0.115); } };
    frame('x', -3.5, 0, 2.12); frame('x', 3.5, 0, 2.12); frame('z', 0, -1.5, 2.12); frame('x', -0.5, 6, 2.1);
    // Open space over the front door, where the bulb hangs and can be seen from both sides.
    g.mat('wood', TRIM); for (const s of [-1, 1]) g.box(-0.5, 2.6, 6 + s * 0.115, 1.2, 0.07, 0.03).box(-0.5 + s * 0.55, 2.36, 6.115, 0.11, 0.5, 0.03).box(-0.5 + s * 0.55, 2.36, 5.885, 0.11, 0.5, 0.03).box(-0.5 + s * 0.48, 2.36, 6, 0.04, 0.5, 0.2);
    for (const k of ['w0', 'w1', 'w2', 'w3']) { const { x, z } = SPOTS[k], ax = k < 'w2' ? 'z' : 'x', L = (u, y, lu, ly, ln, n = 0) => (ax === 'x' ? g.box(x + u, y, z + n, lu, ly, ln) : g.box(x + n, y, z + u, ln, ly, lu)); g.mat('wood', TRIM); L(0, 0.95, 1.1, 0.06, 0.34); L(0, 2.02, 1.1, 0.07, 0.28); L(-0.47, 1.49, 0.07, 1.08, 0.27); L(0.47, 1.49, 0.07, 1.08, 0.27); L(0, 1.49, 0.03, 1.05, 0.04); L(0, 1.49, 0.9, 0.03, 0.04); const o = (k === 'w0' || k === 'w2') ? -1 : 1; g.mat('plain', 0x6a5c40, { wet: 0.6, glow: 'cabinWin' }); L(0, 1.49, 0.88, 1.04, 0.012, o * 0.03); }
    const slab = (x0, z0, x1, z1, y, up1, M) => { g.mat(...M); const q = g.size; g.shade = (a, _, b) => { a = Math.round(a); b = Math.round(b); return a === x0 || a === x1 || b === z0 || b === z1 ? 0.55 : 1; };
      for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) { if (up1) g.quad([x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z], [[x / q, -(z + 1) / q], [(x + 1) / q, -(z + 1) / q], [(x + 1) / q, -z / q], [x / q, -z / q]]); else g.quad([x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1], [[x / q, z / q], [(x + 1) / q, z / q], [(x + 1) / q, (z + 1) / q], [x / q, (z + 1) / q]]); } g.shade = null; };
    slab(-7, 0, 7, 6, 0.02, 1, ['floor', 0x6a4e35, { wet: 0.15 }]); slab(-7, -6, 0, 0, 0.02, 1, ['floor', 0x55432f, { wet: 0.1 }]); slab(0, -6, 7, 0, 0.02, 1, ['stone', 0x5b5a54, { wet: 0.35 }]); slab(-7, -6, 7, 6, TOP, 0, ['floor', 0x40301f]);
    g.mat('wood', WOOD2); for (let x = -6; x <= 6; x += 2) g.box(x, TOP - 0.09, 3, 0.16, 0.18, 5.8).box(x, TOP - 0.07, -3, 0.14, 0.14, 5.8);
    // Roof, chimney and the beacon on its mast
    const half = 6.6, rise = 3.0, y = TOP - 0.02, len = 7.55, sl = Math.hypot(half, rise), q = SHINGLE;
    for (const s of [1, -1]) { const a = -len * s, b = len * s; g.mat('shingle', 0x37332d, { wet: 0.25 }).quad([a, y, s * half], [b, y, s * half], [b, y + rise, 0], [a, y + rise, 0], [[a * s / q, 0], [b * s / q, 0], [b * s / q, sl / q], [a * s / q, sl / q]]); g.mat('wood', 0x241d16).quad([b, y - 0.1, s * half], [a, y - 0.1, s * half], [a, y + rise - 0.1, 0], [b, y + rise - 0.1, 0]).box(0, y - 0.05, s * half, len * 2, 0.18, 0.06); g.mat('clap', 0x4a3a2b).tri([s * 7.1, TOP - 0.05, s * 6.1], [s * 7.1, TOP - 0.05, -s * 6.1], [s * 7.1, y + rise - 0.2, 0], [[4, 1.7], [-4, 1.7], [0, 3.7]]); }
    g.mat('brick', 0x5a4038).box(-6.5, 3.6, 1.5, 0.9, 4.4, 0.95, 'y').box(-6.5, 5.82, 1.5, 1.04, 0.14, 1.08);
    g.mat('rust', 0x3a3c3b, { wet: 0.4 }).cyl(0, 6.05, 0, 0.06, 0.05, 1.3, 8).cyl(0, 6.72, 0, 0.3, 0.3, 0.06, 12).cyl(0, 7.36, 0, 0.34, 0.1, 0.14, 12); for (let i = 0; i < 6; i++) g.cyl(Math.cos(i * 1.047) * 0.26, 7.02, Math.sin(i * 1.047) * 0.26, 0.014, 0.014, 0.6, 4); for (const s of [-1, 1]) g.tube([{ p: [s * 0.9, 5.2, 0.02], r: 0.02 }, { p: [0, 6.4, 0], r: 0.02 }], 4); g.mat('plain', 0xffffff, { glow: 'beacon' }).cyl(0, 7.0, 0, 0.19, 0.19, 0.5, 12);
    // Porch
    g.mat('floor', 0x4a3b2b, { wet: 0.3 }).box(-0.5, 0.0, 7.35, 4.4, 0.06, 2.3, 'y'); g.mat('wood', 0x46382a); for (const x of [-2.55, 1.55]) { g.box(x, 1.35, 8.35, 0.13, 2.7, 0.13).box(x, 0.85, 7.25, 0.07, 0.07, 2.2); for (let i = 0; i < 6; i++) g.box(x, 0.45, 6.35 + i * 0.36, 0.04, 0.8, 0.04); } g.box(-0.5, 2.7, 8.35, 4.5, 0.14, 0.12);
    g.mat('shingle', 0x3a352e, { wet: 0.25 }).quad([-2.9, 2.74, 8.65], [1.9, 2.74, 8.65], [1.9, 3.05, 6.05], [-2.9, 3.05, 6.05]).mat('wood', 0x2b231a).quad([-2.9, 3.0, 6.05], [1.9, 3.0, 6.05], [1.9, 2.7, 8.65], [-2.9, 2.7, 8.65]); g.mat('wool', 0x4a4030).box(-0.5, 0.045, 6.75, 0.95, 0.025, 0.55);
    g.jitter = 0.05;
  }
  main(g, S) {
    { const { x, z } = S.ledger; g.mat('wood', WOOD).box(x, 0.78, z, 1.9, 0.06, 0.92).box(x, 0.7, z, 1.7, 0.1, 0.76); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + a * 0.82, 0.36, z + b * 0.36, 0.09, 0.7, 0.09);
      { const B = TABLE.book; g.at(B.x, 0.83, B.z, 0.14, 0, 0, 0.84).mat('cloth', 0x4a2018).box(0, 0, 0, 0.66, 0.03, 0.44).mat('plain', 0xb7a985).box(-0.155, 0.025, 0, 0.29, 0.03, 0.4).box(0.155, 0.025, 0, 0.29, 0.03, 0.4).mat('plain', 0x40362a); for (let i = 0; i < 9; i++) g.box(-0.155, 0.042, -0.16 + i * 0.038, 0.2 + 0.04 * ((i * 7) % 3), 0.002, 0.006).box(0.155, 0.042, -0.16 + i * 0.038, 0.22 - 0.05 * ((i * 5) % 3), 0.002, 0.006); g.at(0, 0, 0); }
      this.computer(g); this.recorder(g);
      g.mat('rust', 0xb0883a, { wet: 1 }); for (let i = 0; i < 4; i++) g.cyl(x - 0.32 + (i % 2) * 0.07, 0.83 + 0.02 * (i % 3), z - 0.36 + i * 0.05, 0.028, 0.028, 0.03 + 0.03 * (i % 3), 8); g.mat('wool', 0x5a2c24).box(x, 0.03, z, 3.1, 0.012, 2.3).mat('wool', 0x5f5138).box(x, 0.034, z, 2.8, 0.012, 2.0); }
    g.mat('rust', 0x2a2723, { wet: 0.4 }).cyl(-2, 2.38, 2.5, 0.01, 0.01, 0.4, 4).tube([{ p: [-2, 2.2, 2.5], r: 0.04 }, { p: [-2, 2.06, 2.5], r: 0.2 }], 10, { caps: false }); g.mat('plain', 0xffe0a8, { glow: 'lamp' }).ball(-2, 2.05, 2.5, 0.06, 0.07, 0.06);
    for (const [x, z] of [[-3.5, -3], [3.4, -3.2]]) g.mat('rust', 0x2a2723, { wet: 0.4 }).cyl(x, 2.45, z, 0.012, 0.012, 0.2, 4).tube([{ p: [x, 2.38, z], r: 0.04 }, { p: [x, 2.28, z], r: 0.16 }], 9, { caps: false }).mat('plain', 0xffe0a8, { glow: 'lamp' }).ball(x, 2.27, z, 0.05, 0.06, 0.05);
    { const { x, z } = S.crate; g.at(x, 0, z).mat('wood', 0x5b452e); for (const a of [-1, 1]) { for (let i = 0; i < 3; i++) g.box(0, 0.12 + i * 0.2, a * 0.42, 0.94, 0.17, 0.035).box(a * 0.46, 0.12 + i * 0.2, 0, 0.035, 0.17, 0.84); for (const b of [-1, 1]) g.box(a * 0.43, 0.32, b * 0.39, 0.07, 0.64, 0.07); } g.mat('wood', 0x3a2c1e).box(0, 0.06, 0, 0.9, 0.04, 0.8); g.mat('wool', 0x6d5a38).box(0, 0.27, 0, 0.88, 0.05, 0.8).at(0, 0, 0); }
    { const { x, z } = S.fire; g.mat('brick', 0x5f453c).box(-6.5, 0.75, z - 0.6, 0.95, 1.5, 0.3).box(-6.5, 0.75, z + 0.6, 0.95, 1.5, 0.3).box(-6.5, 1.35, z, 0.95, 0.4, 0.92).box(-6.6, 2.1, z, 0.75, 1.1, 1.2).box(-5.8, 0.03, z, 0.6, 0.06, 1.6); g.mat('plain', 0x070605).box(-6.88, 0.6, z, 0.05, 1.2, 0.9).box(-6.5, 1.14, z, 0.9, 0.02, 0.9); g.mat('wood', WOOD2).box(-6.42, 1.6, z, 1.12, 0.09, 1.66);
      g.mat('bark', 0x2b2019).at(x - 0.08, 0.16, z - 0.03, 0.2).cyl(0, 0, 0, 0.07, 0.065, 0.66, 7, 'z').at(x + 0.08, 0.15, z, -0.15).cyl(0, 0, 0, 0.065, 0.07, 0.6, 7, 'z').at(x, 0.28, z, 0.5).cyl(0, 0, 0, 0.06, 0.055, 0.56, 7, 'z').at(0, 0, 0); g.mat('plain', 0xff6a20, { glow: 'fire' }).box(x, 0.09, z, 0.36, 0.05, 0.56); g.mat('rust', 0x1f1f20, { wet: 0.5 }); for (const s of [-1, 1]) g.box(x + 0.12, 0.2, z + s * 0.26, 0.42, 0.035, 0.03).cyl(x + 0.33, 0.24, z + s * 0.26, 0.018, 0.018, 0.4, 5);
      g.mat('bark', 0x4a3a2a); for (let i = 0; i < 9; i++) g.cyl(-6.5 + (i % 2) * 0.05, 0.1 + Math.floor(i / 3) * 0.15, z + 1.05 + (i % 3) * 0.17, 0.08, 0.075, 0.62, 7, 'x'); g.mat('rust', 0x8b6f3a, { wet: 0.8 }).cyl(-6.4, 1.73, z - 0.5, 0.05, 0.03, 0.16, 8); g.mat('plain', 0x8a8474).box(-6.4, 1.75, z + 0.4, 0.03, 0.22, 0.17); }
    { const x = -6.5, z = 5.5; g.mat('wood', WOOD2).box(x, 1.05, z + 0.44, 0.9, 2.1, 0.06).box(x, 1.05, z - 0.44, 0.9, 2.1, 0.06).box(x - 0.42, 1.05, z, 0.05, 2.1, 0.88).box(x, 2.1, z, 0.98, 0.06, 0.98).box(x, 0.05, z, 0.9, 0.1, 0.88).box(x, 1.62, z, 0.8, 0.03, 0.84); g.mat('plain', 0x020202).box(x - 0.38, 1.05, z, 0.02, 2.0, 0.86); }
    { g.at(S.phone.x, S.phone.y, 0.1).mat('wood', 0x3c2919, { wet: 0.3 }).box(0, 0, 0.05, 0.24, 0.4, 0.1).box(0, -0.24, 0.09, 0.28, 0.03, 0.2); g.mat('rust', 0xa88a48, { wet: 1 }).ball(-0.06, 0.14, 0.12, 0.045, 0.045, 0.03).ball(0.06, 0.14, 0.12, 0.045, 0.045, 0.03); g.mat('plain', 0x101010, { wet: 0.8 }).tube([{ p: [0, 0.0, 0.1], r: 0.02 }, { p: [0, -0.01, 0.2], r: 0.02 }, { p: [0, 0.0, 0.25], r: 0.05 }], 8).cyl(-0.15, 0.02, 0.06, 0.016, 0.016, 0.08, 6, 'x').at(0, 0, 0); }
    for (const [z, a] of [[5.89, Math.PI], [6.11, 0]]) { g.at(S.intercom.x, 1.4, z, a).mat('rust', 0x6a6b66, { wet: 0.4 }).box(0, 0, 0.03, 0.2, 0.32, 0.06); g.mat('plain', 0x0c0c0c); for (let i = 0; i < 6; i++) g.box(0, 0.11 - i * 0.022, 0.061, 0.13, 0.009, 0.004); g.mat('plain', 0x8a2018, { wet: 0.8 }).cyl(0, -0.085, 0.07, 0.026, 0.026, 0.02, 10, 'z').mat('rust', 0x2a2a2a).cyl(0, 0.55, 0.012, 0.008, 0.008, 0.8, 4).at(0, 0, 0); }
    // Gear shelf
    g.at(5.4, 0, 5.6).mat('wood', WOOD).box(0, 1.14, 0, 1.9, 0.04, 0.6).box(0, 1.66, 0.12, 1.9, 0.035, 0.32); g.mat('rust', 0x2f2f2e); for (const x of [-0.8, 0.8]) g.box(x, 1.4, 0.26, 0.03, 0.6, 0.03).at(5.4 + x, 1.0, 5.7, 0, -0.7).box(0, 0, 0, 0.03, 0.03, 0.4).at(5.4, 0, 5.6); g.at(0, 0, 0);
    g.mat('rust', 0x5d5038, { wet: 0.5 }).cyl(5.0, 1.75, 5.74, 0.06, 0.06, 0.15, 9).cyl(5.9, 1.74, 5.74, 0.05, 0.05, 0.12, 9);
    // Coats on hooks beside the door. One of them always looks like somebody.
    g.mat('wood', WOOD2).box(-2.7, 1.86, 5.88, 1.5, 0.1, 0.04); for (let i = 0; i < 4; i++) { const x = -3.3 + i * 0.4; g.mat('rust', 0x8a7a4a, { wet: 0.8 }).tube([{ p: [x, 1.86, 5.87], r: 0.01 }, { p: [x, 1.83, 5.78], r: 0.01 }, { p: [x, 1.88, 5.75], r: 0.012 }], 5); }
    g.at(-2.9, 1.66, 5.72, 0.35, -0.4); hood(g, 0x3b3a30, { wet: 0.3 }); g.at(-2.9, 0, 5.72).mat('cloth', 0x3b3a30, { wet: 0.3 }).tube([{ p: [0, 0.62, 0], rx: 0.27, ry: 0.13 }, { p: [0, 1.1, 0], rx: 0.22, ry: 0.11 }, { p: [0, 1.45, 0], rx: 0.2, ry: 0.1 }, { p: [0, 1.58, 0], rx: 0.07, ry: 0.06 }], 11, { squash: (i, a) => 0.86 + 0.28 * ((a * 5 + i) % 3) / 2 }); for (const s of [-1, 1]) g.tube([{ p: [s * 0.18, 1.44, 0], r: 0.075 }, { p: [s * 0.27, 1.1, 0], r: 0.07 }, { p: [s * 0.27, 0.86, -0.02], r: 0.075 }], 7); g.at(0, 0, 0);
    g.mat('plain', 0x15120f, { wet: 0.5 }); for (const x of [-3.5, -3.34, -2.3]) g.tube([{ p: [x, 0.02, 5.7], r: 0.06 }, { p: [x, 0.34, 5.72], r: 0.075 }], 8).tube([{ p: [x, 0.05, 5.74], r: 0.055 }, { p: [x, 0.05, 5.52], r: 0.045 }], 7);
    // Clock
    g.at(CLOCK, 2.02, 0.1).mat('wood', WOOD2, { wet: 0.3 }).cyl(0, 0, 0.03, 0.26, 0.25, 0.07, 20, 'z'); g.mat('plain', 0xb9ae8f).cyl(0, 0, 0.068, 0.215, 0.215, 0.01, 20, 'z'); g.mat('plain', 0x191510); for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.at(CLOCK + Math.sin(a) * 0.18, 2.02 + Math.cos(a) * 0.18, 0.176, 0, 0, -a).box(0, 0, 0, i % 3 ? 0.01 : 0.02, i % 3 ? 0.03 : 0.045, 0.004); } g.at(0, 0, 0);
  }
  mapRoom(g, t, S) {
    // Frames for the two boards that say how it all works.
    for (const [b, turn] of [[OVER, -Math.PI / 2], [FIXES, Math.PI]]) { g.at(b.x, b.y, b.z, turn).mat('plain', 0x6f7274, { wet: 0.7 }); for (const s of [-1, 1]) g.box(s * (b.w / 2 + 0.015), 0, -0.005, 0.04, b.h + 0.07, 0.04).box(0, s * (b.h / 2 + 0.015), -0.005, b.w, 0.04, 0.04); g.mat('plain', 0x55585a).box(0, 0, -0.03, b.w, b.h, 0.03).at(0, 0, 0); }
    const mid = LEVERS[2].z; g.at(-0.1, 0, mid, -Math.PI / 2).mat('rust', 0x4c534e, { wet: 0.35 }).box(0, 1.4, 0.03, 3.02, 0.86, 0.06); g.mat('rust', 0x353a37, { wet: 0.3 }).box(0, 1.84, 0.04, 3.08, 0.04, 0.09).box(0, 0.96, 0.04, 3.08, 0.04, 0.09); g.mat('plain', 0x0a0a0a); for (const l of LEVERS) g.box(l.z - mid, 1.33, 0.062, 0.06, 0.42, 0.006); g.mat('rust', 0x2c2c2c); for (const l of LEVERS) g.cyl(l.z - mid, 2.2, 0.03, 0.012, 0.012, 0.7, 5); g.at(0, 0, 0);
    for (const l of LEVERS) t.at(-0.166, 0, l.z, -Math.PI / 2).word(l.k.toUpperCase(), 0, 1.63, 0.15, 0xd6cda8, l.k === 'map' ? 0.85 : l.k === 'cameras' ? 0.98 : 1.14); t.at(0, 0, 0);
    g.mat('wood', WOOD).box(-1, 0.76, -5.5, 1.94, 0.05, 0.9); for (const a of [-1.9, -0.1]) g.box(a, 0.38, -5.5, 0.06, 0.76, 0.84); g.mat('wood', WOOD2).box(-1.68, 0.55, -5.5, 0.44, 0.38, 0.8); g.mat('rust', 0x4e4c43, { wet: 0.35 }).box(-1, 1.16, -5.66, 0.84, 0.7, 0.5).box(-1, 0.8, -5.6, 0.6, 0.06, 0.5); g.mat('plain', 0x1a1a18, { wet: 0.6 }).box(-1.07, 1.19, -5.4, 0.66, 0.54, 0.03); for (let i = 0; i < 4; i++) g.mat('plain', 0x8d8776, { wet: 0.7 }).cyl(-0.65, 1.38 - i * 0.12, -5.395, 0.022, 0.022, 0.03, 8, 'z'); g.mat('plain', 0x9a917a).at(-0.35, 0.79, -5.25, 0.3).box(0, 0, 0, 0.22, 0.006, 0.3).at(0, 0, 0); g.mat('plain', 0x6e3b2c, { wet: 0.5 }).tube([{ p: [-1.7, 0.785, -5.25], r: 0.035 }, { p: [-1.7, 0.88, -5.25], r: 0.042 }], 9);
    g.at(-1.75, 0.02, -4.7, 2.7).add(chairGeo()).at(0, 0, 0);
    g.mat('wood', WOOD2, { wet: 0.2 }).box(-6.87, 1.4, -3, 0.06, 2.36, 2.36); g.mat('wood', TRIM); for (const s of [-1, 1]) g.box(-6.83, 1.4 + s * 1.17, -3, 0.12, 0.08, 2.44).box(-6.83, 1.4, -3 + s * 1.17, 0.12, 2.44, 0.08); g.mat('rust', 0x2c2c2c).cyl(-6.86, 2.5, -4, 0.012, 0.012, 0.2, 5);
    g.mat('wood', WOOD).box(-6.7, 1.2, -0.4, 0.4, 0.03, 0.6).mat('books', 0x8a8578).box(-6.75, 1.34, -0.4, 0.2, 0.26, 0.5);
  }
  plant(g, t) {
    g.at(6, 0, -3).mat('rust', 0x3f4a3e, { wet: 0.3 }).box(0, 0.12, 0, 1.7, 0.24, 1.6).box(0.2, 0.72, 0.15, 1.2, 0.9, 0.9); g.mat('rust', 0x2c302c, { wet: 0.5 }).cyl(-0.62, 0.62, 0.12, 0.34, 0.34, 0.26, 14, 'x'); for (let i = 0; i < 7; i++) g.box(0.2, 0.42 + i * 0.1, 0.62, 1.0, 0.045, 0.05).box(0.2, 0.42 + i * 0.1, -0.31, 1.0, 0.045, 0.05); g.mat('rust', 0x6b3a22, { wet: 0.4 }).cyl(0.35, 1.42, 0.2, 0.2, 0.2, 1.0, 12, 'x').cyl(-0.1, 1.24, 0.2, 0.04, 0.04, 0.14, 6).cyl(0, 1.66, 0.2, 0.055, 0.055, 0.08, 8); g.mat('rust', 0x37332e, { wet: 0.4 }).tube([{ p: [0.7, 1.1, -0.2], r: 0.06 }, { p: [0.75, 1.9, -0.25], r: 0.06 }, { p: [0.75, 2.6, -0.25], r: 0.06 }], 8);
    g.at(5.12, 1.2, -3, -Math.PI / 2).mat('rust', 0x3b403b, { wet: 0.3 }).box(0, -0.3, -0.05, 0.5, 1.1, 0.1).mat('plain', 0xb3ab95).cyl(0, 0, 0.02, 0.12, 0.12, 0.04, 16, 'z').mat('plain', 0x8a2018).box(-0.085, -0.045, 0.042, 0.03, 0.02, 0.003).mat('plain', 0x2c4a2c).box(0.085, -0.045, 0.042, 0.03, 0.02, 0.003).at(0, 0, 0); t.at(5.055, 0, -3, -Math.PI / 2).word('FUEL', 0, 0.93, 0.11, 0xb9ae8a, 0.9).at(0, 0, 0);
    g.at(1.5, 0, -5.52).mat('rust', 0x5f3b2c, { wet: 0.35 }).tube([{ p: [0, 0.12, 0], r: 0.42 }, { p: [0, 1.75, 0], r: 0.42 }, { p: [0, 1.98, 0], r: 0.2 }], 14); g.mat('rust', 0x3a2a22, { wet: 0.4 }); for (const y of [0.3, 0.95, 1.6]) g.tube([{ p: [0, y - 0.025, 0], r: 0.437 }, { p: [0, y + 0.025, 0], r: 0.437 }], 14, { caps: false }); g.tube([{ p: [0, 1.95, 0], r: 0.09 }, { p: [0, 2.6, 0], r: 0.09 }], 8).tube([{ p: [0.38, 1.3, 0.1], r: 0.045 }, { p: [0.7, 1.3, 0.1], r: 0.045 }, { p: [0.7, 0.0, 0.1], r: 0.045 }], 7).tube([{ p: [-0.38, 1.5, 0], r: 0.045 }, { p: [-0.9, 1.5, -0.25], r: 0.045 }, { p: [-1.45, 1.5, -0.3], r: 0.045 }], 7).tube([{ p: [0, 1.2, 0.35], r: 0.035 }, { p: [0, 1.2, 0.5], r: 0.03 }], 6); g.mat('plain', 0xb3ab95).cyl(0, 1.55, 0.44, 0.12, 0.12, 0.04, 16, 'z'); g.mat('plain', 0x0a0706).box(0, 0.42, 0.41, 0.3, 0.2, 0.03); g.mat('plain', 0xff6a20, { glow: 'fire' }); for (const y of [0.37, 0.42, 0.47]) g.box(0, y, 0.428, 0.22, 0.02, 0.01); g.at(0, 0, 0);
    const mid = (SWITCH(0) + SWITCH(3)) / 2; g.at(0.1, 0, mid, Math.PI / 2).mat('rust', 0x5a5f5c, { wet: 0.35 }).box(0, 1.42, 0.03, 1.06, 0.74, 0.06); g.mat('plain', 0x1a1b1b, { wet: 0.4 }).box(0, 1.42, 0.062, 0.96, 0.64, 0.006); g.mat('rust', 0x2f3230); for (const x of [-0.36, -0.12, 0.12, 0.36]) g.cyl(x, 2.2, 0.03, 0.014, 0.014, 0.85, 5); for (let i = 0; i < 4; i++) { const u = mid - SWITCH(i); g.mat('plain', 0x3c4040).box(u, SWITCH_Y, 0.066, 0.1, 0.22, 0.006).mat('plain', 0x050505).box(u, SWITCH_Y, 0.07, 0.04, 0.13, 0.006).mat('rust', 0x7a7a74, { wet: 0.8 }).cyl(u, SWITCH_Y + 0.26, 0.07, 0.038, 0.034, 0.02, 10, 'z').mat('plain', 0x2a1c08, { wet: 1 }).ball(u, SWITCH_Y + 0.26, 0.08, 0.026); } g.at(0, 0, 0);
    t.at(0.2, 0, mid, Math.PI / 2).word('DANGER', 0, 1.82, 0.12, 0xb8a24a, 0.9).at(0, 0, 0); g.mat('wood', WOOD); g.box(3.35, 0.4, -5.6, 1.0, 0.8, 0.5).mat('rust', 0x55504a, { wet: 0.6 }).box(3.2, 0.88, -5.6, 0.4, 0.16, 0.2).cyl(3.65, 0.9, -5.55, 0.06, 0.06, 0.2, 8);
  }
  moving(S, up) {
    const part = (f, x, y, z, ry = 0, mat, o) => { const q = new Geo(); f(q); const m = this.mesh(q, mat, this.root, o); m.position.set(x, y, z); m.rotation.y = ry; m.rotation.order = 'YXZ'; return m; };
    this.door = part(q => { if (this.steel) { q.mat('rust', 0x565d60, { wet: 0.35 }).box(0.49, 1.04, 0, 0.93, 2.06, 0.07); for (const z of [0.045, -0.045]) for (const y of [0.25, 1.05, 1.85]) { q.mat('rust', 0x4a5154, { wet: 0.4 }).box(0.49, y, z, 0.9, 0.12, 0.02).mat('plain', 0x8f9492, { wet: 0.8 }); for (let i = 0; i < 6; i++) q.ball(0.1 + i * 0.155, y, z * 1.25, 0.016); } }
      else { q.mat('wood', 0x5a3b26, { wet: 0.12 }).box(0.49, 1.04, 0, 0.93, 2.06, 0.07); for (const z of [0.036, -0.036]) { for (let i = 0; i < 5; i++) q.mat('plain', 0x120c08).box(0.12 + i * 0.186, 1.04, z, 0.008, 2.04, 0.002); for (const y of [0.35, 1.72]) q.mat('wood', 0x452d1c).box(0.49, y, z * 1.4, 0.88, 0.14, 0.03); } }
      q.mat('rust', 0x86703e, { wet: 1 }).ball(0.86, 1.0, 0.09, 0.04).ball(0.86, 1.0, -0.09, 0.04).mat('rust', 0x3a3835, { wet: 0.6 }).box(0.8, 1.3, -0.055, 0.26, 0.05, 0.03).box(0.8, 1.3, -0.075, 0.03, 0.07, 0.03); if (up.peephole) q.mat('rust', 0x9a8248, { wet: 1 }).cyl(0.5, 1.62, 0, 0.03, 0.03, 0.1, 10, 'z').mat('plain', 0x050505, { wet: 1 }).cyl(0.5, 1.62, 0, 0.019, 0.019, 0.104, 10, 'z'); }, -1, 0.02, 6);
    this.boards = {}; for (const k of ['w0', 'w1', 'w2', 'w3']) { const { x, z } = SPOTS[k], q = new THREE.Group(); q.position.set(x + (k === 'w0' ? 0.17 : k === 'w1' ? -0.17 : 0), 0, z + (k >= 'w2' ? 0.17 : 0)); q.rotation.y = k === 'w0' ? Math.PI / 2 : k === 'w1' ? -Math.PI / 2 : 0; q.userData.home = q.position.clone();
      q.userData.b = [0, 1, 2].map(i => { const b = new Geo(); b.mat('wood', [0x6a573c, 0x5a4932, 0x705c40][i]).box(0, 0, 0, 1.24, 0.21, 0.035).mat('rust', 0x8a8a84, { wet: 1 }); for (const s of [-1, 1]) b.cyl(s * 0.55, 0.04, 0.02, 0.012, 0.012, 0.012, 5, 'z').cyl(s * 0.56, -0.05, 0.02, 0.012, 0.012, 0.012, 5, 'z'); const m = this.mesh(b, kit.solid, q); m.position.set(0, 1.17 + i * 0.33, 0.01 * i); m.rotation.z = [0.05, -0.06, 0.03][i]; m.userData.a = m.rotation.z; m.userData.y = m.position.y; return m; }); this.root.add(q); this.boards[k] = q; }
    this.vent = part(q => { q.mat('rust', 0x505650, { wet: 0.4 }); for (let i = 0; i < 8; i++) q.at(0, 0.78 + i * 0.12, 0, 0, 0, 0.6).box(0, 0, 0, 0.1, 0.015, 0.95); q.at(0, 0, 0); }, 6.96, 0, -2.5);
    this.levers = LEVERS.map(l => { const m = part(q => q.mat('rust', 0x9a9c98, { wet: 0.8 }).cyl(0, 0, 0.09, 0.014, 0.012, 0.18, 7, 'z').mat('plain', 0x7a1d16, { wet: 0.8 }).ball(0, 0, 0.2, 0.034, 0.034, 0.045), -0.15, 1.33, l.z, -Math.PI / 2); m.userData.v = 0; return m; });
    this.switches = [0, 1, 2, 3].map(i => part(q => q.mat('plain', 0xb8b2a0, { wet: 0.7 }).box(0, 0, 0.04, 0.034, 0.05, 0.08), 0.165, SWITCH_Y, SWITCH(i), Math.PI / 2));
    this.valve = part(q => { q.mat('rust', 0x8a2a1c, { wet: 0.5 }).tube(hoop(0, 0, 0, 0.16, 14).map(p => ({ p, r: 0.018 })), 6, { caps: false }); for (let i = 0; i < 3; i++) q.at(0, 0, 0, 0, 0, i * 1.047).box(0, 0, 0, 0.3, 0.02, 0.02); q.at(0, 0, 0); }, 1.5, 1.2, -5.0);
    this.gauge = part(q => q.mat('plain', 0x8a2018).box(0, 0.035, 0, 0.014, 0.09, 0.004), 1.5, 1.55, -5.055);
    this.hands = [[0.12, 0.018], [0.175, 0.011]].map(([l, w], i) => part(q => q.mat('plain', 0x100c08).box(0, l / 2 - 0.02, 0, w, l, 0.006), CLOCK, 2.02, 0.184 + i * 0.006));
    this.receiver = part(q => q.mat('plain', 0x0f0f0f, { wet: 0.9 }).tube([{ p: [0, -0.1, 0], r: 0.045 }, { p: [0, -0.06, 0], r: 0.022 }, { p: [0, 0.08, 0], r: 0.018 }], 8), S.phone.x - 0.2, S.phone.y + 0.04, 0.16);
    this.cupboard = [-1, 1].map(s => part(q => { q.mat('wood', WOOD).box(0, 1.05, -s * 0.22, 0.035, 1.98, 0.42).mat('wood', WOOD2).box(0.02, 1.5, -s * 0.22, 0.012, 0.8, 0.28).box(0.02, 0.6, -s * 0.22, 0.012, 0.7, 0.28).mat('rust', 0x9a8248, { wet: 0.9 }).ball(0.04, 1.05, -s * 0.38, 0.022); }, -6.05, 0, 5.5 + s * 0.44));
    this.needle = part(q => q.mat('plain', 0x8a1a12).box(0, 0.035, 0, 0.012, 0.09, 0.004), 5.074, 1.19, -3, -Math.PI / 2);
    this.bulb = part(q => { q.mat('rust', 0x24221f, { wet: 0.4 }).cyl(0, 0.2, 0, 0.012, 0.012, 0.16, 5).cyl(0, 0.115, 0, 0.034, 0.03, 0.07, 8); q.mat('plain', 0x303030, { glow: 'bulb' }).ball(0, 0.02, 0, 0.074, 0.088, 0.074, 10, 8); q.mat('rust', 0x24221f); for (let i = 0; i < 6; i++) { const a = i * 1.047, c = Math.cos(a), s = Math.sin(a); q.tube([[0.05, 0.1], [0.1, 0.02], [0.06, -0.09], [0, -0.105]].map(([r, y]) => ({ p: [c * r, y, s * r], r: 0.004 })), 3, { caps: false }); } }, -0.5, 2.32, 6, 0, kit.solid, { cast: false });
    this.cans = Array.from({ length: 8 }, (_, i) => { const q = new Geo(); q.add(itemGeo('can')); const m = this.mesh(q); m.position.set(6.28 + (i % 2) * 0.38, 0.02 + (i > 5 ? 0.42 : 0), 5.2 + (Math.floor(i / 2) % 3) * 0.25); m.rotation.y = 0.1 * ((i * 7) % 3 - 1); return m; });
    this.heap = new THREE.Group(); this.root.add(this.heap); this.heapKey = '';
    this.chair = this.mesh(chairGeo()); this.placeChair();
    this.panic = up.panicRoom ? part(q => q.mat('rust', 0x606a6c, { wet: 0.4 }).box(0, 1.06, 0.48, 0.09, 2.1, 0.96).mat('rust', 0x474e50, { wet: 0.5 }).box(-0.05, 1.06, 0.48, 0.03, 0.14, 0.9).box(-0.05, 1.7, 0.48, 0.03, 0.14, 0.9).box(-0.05, 0.4, 0.48, 0.03, 0.14, 0.9).mat('plain', 0x9ca09c, { wet: 1 }).tube(hoop(0, 0, 0, 0.12, 12).map(([a, b]) => ({ p: [-0.1, 1.06 + b, 0.6 + a], r: 0.014 })), 5, { caps: false }), 4, 0.02, 1.02) : null;
    this.dogs = up.dog ? [dogLying(), dogUp()].map(q => { const m = this.mesh(q); m.position.set(-5.2, 0.03, 2.9); m.rotation.y = -1.9; return m; }) : null;
    { const q = new Geo(), R = TUNE.fence.radius, post = (x, z) => { q.at(x, 0, z, 0, 0.03, 0.02).mat('wood', 0x443a2e).box(0, 0.6, 0, 0.11, 1.25, 0.11, 'y').mat('plain', 0x9a948a, { wet: 1 }); for (const y of [0.35, 1.05]) q.cyl(0, y, 0, 0.034, 0.034, 0.2, 7, 'x').cyl(0, y, 0, 0.034, 0.034, 0.2, 7, 'z'); q.at(0, 0, 0); };
      for (let i = -3; i < 3; i++) { const a = i * 4; post(a, -R); post(R, a); post(-a, R); post(-R, -a); } q.mat('rust', 0x7a766c, { wet: 1 });
      for (let i = 0; i < 6; i++) for (const y of [0.35, 1.05]) { const a = -R + i * 4, gap = i === 2 || i === 3; if (gap && y > 1) continue; const yy = gap ? 0.06 : y, w = (x0, z0, x1, z1) => q.tube([{ p: [x0, y, z0], r: 0.007 }, { p: [(x0 + x1) / 2, yy - 0.05, (z0 + z1) / 2], r: 0.007 }, { p: [x1, y, z1], r: 0.007 }], 3, { caps: false }); w(a, -R, a + 4, -R); w(a, R, a + 4, R); w(-R, a, -R, a + 4); w(R, a, R, a + 4); }
      this.mesh(q); }
  }
  // An old luggable, all plastic and hinges, with the screen drawn in written.js.
  computer(g) {
    const { x, y, z, w, h, tilt } = LAPTOP, P = 0x8d8874, D = 0x5f5b4d; g.at(x, 0.81, z + 0.26).mat('plain', P, { wet: 0.25 }).box(0, 0.035, 0, w + 0.06, 0.07, 0.4); g.mat('plain', D).box(0, 0.072, -0.03, w - 0.04, 0.006, 0.2).box(0, 0.045, 0.202, 0.2, 0.012, 0.006); g.mat('plain', 0xb0a98f, { wet: 0.2 });
    for (let j = 0; j < 5; j++) for (let i = 0; i < 14 - (j === 4) * 6; i++) g.box((i - 6.5 + (j === 4) * 3) * 0.037 + (j % 2) * 0.006, 0.081, -0.108 + j * 0.038, 0.031, 0.014, 0.031); g.mat('plain', D).cyl(0.02, 0.078, 0.13, 0.022, 0.026, 0.018, 12); g.mat('plain', 0x9d2f22, { wet: 0.8 }).ball(0.02, 0.09, 0.13, 0.014);
    g.at(x, y, z, 0, -tilt).mat('plain', P, { wet: 0.25 }); const o = 0.045, d = 0.05; g.box(0, 0, -0.03, w + o * 2, h + o * 2, d - 0.012); for (const s of [-1, 1]) g.box(s * (w / 2 + o / 2), 0, 0.004, o, h + o * 2, 0.03).box(0, s * (h / 2 + o / 2), 0.004, w, o, 0.03); g.mat('plain', D).box(w / 2 - 0.05, -h / 2 - o / 2, 0.021, 0.07, 0.014, 0.004).mat('plain', 0x4a9a5a, { wet: 1 }).box(-w / 2 + 0.02, -h / 2 - o / 2, 0.021, 0.012, 0.012, 0.004); g.at(0, 0, 0);
    g.mat('plain', D).cyl(x - 0.2, 0.875, z + 0.075, 0.022, 0.022, 0.12, 8, 'x').cyl(x + 0.2, 0.875, z + 0.075, 0.022, 0.022, 0.12, 8, 'x').mat('plain', 0x101010).tube([{ p: [x + 0.3, 0.83, z + 0.1], r: 0.008 }, { p: [x + 0.36, 0.82, z - 0.1], r: 0.008 }, { p: [x + 0.3, 0.82, z - 0.24], r: 0.008 }, { p: [x + 0.3, 0.3, z - 0.29], r: 0.008 }, { p: [x + 0.3, 0.03, z - 0.3], r: 0.008 }], 5);
  }
  recorder(g) {
    const { x, z } = TABLE.tape; g.at(x, 0.81, z).mat('plain', 0x24231f, { wet: 0.5 }).box(0, 0.03, 0, 0.36, 0.06, 0.25); g.mat('plain', 0x9a9a92, { wet: 0.8 }).box(0, 0.061, -0.035, 0.345, 0.004, 0.165); g.mat('plain', 0x151412, { wet: 0.7 }).box(-0.055, 0.064, -0.035, 0.2, 0.006, 0.13); g.mat('plain', 0xb9a27a).box(-0.055, 0.0675, -0.035, 0.16, 0.003, 0.098); g.mat('plain', 0x2a2118).box(-0.055, 0.0695, -0.03, 0.1, 0.002, 0.036);
    g.mat('plain', 0x111010); for (let i = 0; i < 6; i++) g.box(0.118, 0.064, -0.02 + i * 0.012, 0.085, 0.003, 0.005); g.mat('plain', 0x3a0d0a).cyl(0.125, 0.066, -0.05, 0.008, 0.008, 0.008, 8); g.mat('rust', 0x8e8e88, { wet: 1 }).tube([{ p: [-0.17, 0.05, -0.125], r: 0.008 }, { p: [-0.17, 0.052, -0.165], r: 0.008 }, { p: [0.17, 0.052, -0.165], r: 0.008 }, { p: [0.17, 0.05, -0.125], r: 0.008 }], 5); g.at(0, 0, 0);
  }
  // Paint and card. Made once; the cabin is put together again round them every night.
  paintSigns() {
    const over = painted(2.5, 1.3, 420, (q, w, h) => { brush(q, 'LOOT GOES HERE', w / 2, h * 0.19, h * 0.36, w * 0.98); arrow(q, w / 2, h * 0.41, w / 2, h * 0.99, h * 0.27); }, { colour: 0xe0b23a, age: 0.55, seed: 4 }); over.position.set(STATIONS.crate.x, 1.6, 5.89); over.rotation.y = Math.PI;
    const floor = painted(2.35, 0.62, 300, (q, w, h) => arrow(q, w * 0.01, h / 2, w * 0.99, h / 2, h * 0.42), { colour: 0xe0b23a, age: 1.1, seed: 8 }); floor.position.set(0.83, 0.026, 5.2); floor.rotation.x = -Math.PI / 2;
    const out = painted(1.62, 0.86, 420, (q, w, h) => { brush(q, 'LOOT', w / 2, h * 0.2, h * 0.42, w * 0.9); brush(q, 'IN HERE', w / 2, h * 0.53, h * 0.3, w * 0.9); arrow(q, w * 0.06, h * 0.84, w * 0.96, h * 0.84, h * 0.13); }, { colour: 0xe0b23a, age: 0.6, seed: 6 }); out.position.set(-1.98, 1.62, 6.108);
    const tag = note('PLAY ME', 0.25, 0.1); tag.position.set(TABLE.tape.x - 0.01, 0.885, TABLE.tape.z - 0.2); tag.rotation.set(-0.3, 0.06, 0); return [over, floor, out, tag];
  }
  // What is in the crate is what was put there. Big things stand beside it.
  fill(names) {
    const key = names.join(); if (key === this.heapKey) return; this.heapKey = key; this.heap.clear(); let small = 0, big = 0; const { x, z } = STATIONS.crate;
    for (const n of names) {
      const m = itemMesh(n), b = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
      if (isSmall(n)) { if (small >= 34) continue; const i = small++, row = Math.floor(i / 6), k = i % 6, tight = row > 2 ? 0.66 : 1; m.position.set(x + ((k % 3) - 1) * 0.27 * tight + Math.sin(i * 5.3) * 0.04, 0.3 + row * 0.115, z + (k < 3 ? -0.18 : 0.18) * tight + Math.cos(i * 3.1) * 0.04); m.rotation.set(0.25 * Math.sin(i * 2.7), i * 1.9, 0.25 * Math.cos(i * 1.7)); }
      else { if (big >= SIDE.length) continue; const [dx, dz, ry] = SIDE[big++]; m.position.set(x + dx, 0.024 - b.min.y, z + dz); m.rotation.y = ry; }
      this.heap.add(m);
    }
  }
  // Everything that has been bought is somewhere to be seen. The steel door, the dog, the peephole and the panic room are built above.
  bought(S, up) {
    const g = new Geo(), day = (q, x, y, z, ry = 0) => { const m = q.isMesh ? q : this.mesh(q); m.position.set(x, y, z); m.rotation.y = ry; this.root.add(m); this.byDay.push(m); }; g.jitter = 0; this.byDay = []; this.glasses = !!up.beacon;
    // the spools and the key of the recorder, which move
    this.spools = [-0.03, 0.03].map(d => { const q = new Geo(); q.mat('plain', 0xe2ddcc).cyl(0, 0, 0, 0.012, 0.012, 0.004, 9).mat('plain', 0x111010); for (let i = 0; i < 3; i++) q.at(0, 0, 0, i * 2.094).box(0.007, 0.0025, 0, 0.008, 0.002, 0.003); q.at(0, 0, 0); const m = this.mesh(q); m.position.set(TABLE.tape.x - 0.055 + d, 0.882, TABLE.tape.z - 0.03); return m; });
    { const q = new Geo(); q.mat('plain', 0xb8b4a6, { wet: 0.6 }).box(0, 0, 0, 0.044, 0.03, 0.03); this.playKey = this.mesh(q); this.playKey.position.set(TABLE.tape.x - 0.02, 0.848, TABLE.tape.z + 0.132); for (let i = 0; i < 5; i++) if (i !== 2) g.mat('plain', i ? 0x6f6d64 : 0x9a2418, { wet: 0.6 }).box(TABLE.tape.x - 0.12 + i * 0.05, 0.848, TABLE.tape.z + 0.132, 0.044, 0.03, 0.03); }
    // the board's frame, its tray, a pen on it and the light above
    { const { x, y, w, h } = BOARD; g.mat('plain', 0x6f7274, { wet: 0.7 }); for (const s of [-1, 1]) g.box(x + s * (w / 2 + 0.02), y, 0.13, 0.05, h + 0.09, 0.05).box(x, y + s * (h / 2 + 0.02), 0.13, w, 0.05, 0.05); g.box(x, y - h / 2 - 0.045, 0.175, 0.9, 0.015, 0.1).mat('plain', 0x1c1d22).cyl(x - 0.2, y - h / 2 - 0.028, 0.18, 0.011, 0.011, 0.13, 7, 'x').mat('plain', 0xa3221c).cyl(x, y - h / 2 - 0.028, 0.19, 0.011, 0.011, 0.13, 7, 'x').mat('cloth', 0x4a4a52).box(x + 0.25, y - h / 2 - 0.02, 0.18, 0.14, 0.035, 0.055);
      g.mat('rust', 0x8a6f34, { wet: 0.9 }); for (const s of [-0.5, 0.5]) g.tube([{ p: [x + s, 2.41, 0.1], r: 0.012 }, { p: [x + s, 2.5, 0.22], r: 0.012 }, { p: [x + s, 2.49, 0.4], r: 0.012 }], 6); g.cyl(x, 2.475, 0.42, 0.045, 0.045, 1.5, 10, 'x').mat('plain', 0xffe0a8, { glow: 'lamp' }).box(x, 2.432, 0.42, 1.44, 0.01, 0.05); }
    { const x = S.crate.x + 0.3, z = 4.3; g.mat('rust', 0x2a2723, { wet: 0.4 }).cyl(x, 2.45, z, 0.01, 0.01, 0.3, 4).tube([{ p: [x, 2.32, z], r: 0.04 }, { p: [x, 2.2, z], r: 0.17 }], 9, { caps: false }).mat('plain', 0xffe0a8, { glow: 'lamp' }).ball(x, 2.19, z, 0.05, 0.06, 0.05); }
    if (up.beacon) for (const q of GLASSES) { g.at(q.x, q.y - 0.115, q.z).mat('rust', 0x7d6433, { wet: 0.9 }).cyl(0, 0.02, 0, 0.055, 0.045, 0.04, 10).mat('plain', new THREE.Color(q.c).multiplyScalar(0.5).getHex(), { wet: 1 }).tube([{ p: [0, 0.04, 0], r: 0.04 }, { p: [0, 0.1, 0], r: 0.062 }, { p: [0, 0.16, 0], r: 0.048 }, { p: [0, 0.23, 0], r: 0.03 }], 10).at(0, 0, 0); }
    if (up.generator) for (let i = 0; i < Math.min(2, up.generator); i++) { const z = i ? -5.1 : -0.95; g.at(6.35, 0.02, z).mat('rust', 0x7a3b22, { wet: 0.4 }).box(0, 0.1, 0, 1.0, 0.2, 0.8).cyl(0, 0.55, 0, 0.32, 0.32, 0.86, 14, 'x').mat('rust', 0x2c302c, { wet: 0.5 }).cyl(-0.46, 0.55, 0, 0.35, 0.35, 0.06, 14, 'x').cyl(0.46, 0.55, 0, 0.35, 0.35, 0.06, 14, 'x').box(0.05, 0.95, 0, 0.4, 0.2, 0.26).mat('plain', 0xb3ab95).cyl(-0.12, 1.06, 0.06, 0.07, 0.07, 0.03, 12); g.mat('plain', 0x141312).tube([{ p: [0.2, 0.95, i ? 0.2 : -0.2], r: 0.03 }, { p: [0.2, 1.1, i ? 0.7 : -0.7], r: 0.03 }, { p: [0.1, 0.95, i ? 1.72 : -1.72], r: 0.03 }], 7).at(0, 0, 0); }
    if (up.rope) { g.mat('cloth', 0x8a7a55); for (let i = 0; i < 5; i++) g.tube(hoop(0, 0, 0, 0.12, 12).map(([a, b]) => ({ p: [5.42 + a, 1.69 + i * 0.026, 5.72 + b], r: 0.015 })), 5, { caps: false }); }
    if (up.crowbar) g.at(4.24, 1.35, 5.86, 0, 0, 0.12).mat('rust', 0xa02a1c, { wet: 0.7 }).tube([{ p: [0, -0.36, 0], r: 0.016 }, { p: [0, 0.3, 0], r: 0.016 }, { p: [0.03, 0.37, 0], r: 0.017 }, { p: [0.09, 0.38, 0], r: 0.016 }, { p: [0.13, 0.33, 0], rx: 0.018, ry: 0.007 }], 7).mat('rust', 0x8a7a4a, { wet: 0.8 }).cyl(0.02, 0.24, 0.02, 0.01, 0.01, 0.07, 5, 'z').at(0, 0, 0);
    if (up.torch) { g.mat('rust', 0x3a3a38, { wet: 0.4 }).box(5.3, 1.08, 5.36, 1.3, 0.04, 0.04); for (let i = 0; i < 4; i++) { const q = new Geo(); q.at(0, 0, 0, 0, -Math.PI / 2, 0, 1.5).mat('rust', 0xb08a1e, { wet: 0.6 }).tube([{ p: [0, 0, 0.12], r: 0.024 }, { p: [0, 0, -0.05], r: 0.024 }, { p: [0, 0, -0.1], r: 0.05 }, { p: [0, 0, -0.13], r: 0.052 }], 10).mat('plain', 0xcfd6d8, { wet: 1 }).cyl(0, 0, -0.131, 0.045, 0.045, 0.004, 10, 'z'); q.at(0, 0, 0); day(q, 4.82 + i * 0.32, 0.86, 5.33); } }
    if (up.wedge) for (let i = 0; i < 4; i++) { const q = new Geo(); q.mat('wood', 0xa07a48).quad([-0.04, 0, 0.1], [0.04, 0, 0.1], [0.04, 0.07, -0.1], [-0.04, 0.07, -0.1]).quad([0.04, 0, -0.1], [-0.04, 0, -0.1], [-0.04, 0.07, -0.1], [0.04, 0.07, -0.1]).tri([0.04, 0, 0.1], [0.04, 0, -0.1], [0.04, 0.07, -0.1]).tri([-0.04, 0, -0.1], [-0.04, 0, 0.1], [-0.04, 0.07, -0.1]); day(q, 6.02 + (i % 2) * 0.12, 1.68 + (i > 1 ? 0.05 : 0), 5.68, 0.3 * i - 0.4); }
    ['flareGun', 'mirror', 'decoy'].forEach((k, i) => { if (up[k]) day(itemMesh(k), 4.6 + i * 0.6, 1.165, 5.48, 0.4); });      // at night the real ones are there to be taken
    this.mesh(g);
  }
  placeChair() { const [x, z, a] = [[-3.5, 2.7, -1.5], [0.6, 3.3, 2.2], [-4.3, 1.1, -1.2], [-0.5, 4.7, 3.14], [2.6, 1.0, 0.7]][this.chairAt % 5]; this.chair.position.set(x, 0.02, z); this.chair.rotation.y = a; }
  moved() { this.chairAt += 1 + Math.floor(Math.random() * 3); this.placeChair(); }

  update(dt, cab, s, near) {
    this.t += dt; const t = this.t, on = cab.on || {}, atk = Object.fromEntries((cab.atk || []).map(a => [a.s, a])), prob = cab.prob || [], has = k => prob.some(p => p.k === k);
    const open = near.doorOpen ? 1 : 0, now = this.doorNow || 0; this.doorNow = Math.abs(now - open) < 0.03 ? open : clamp(now + Math.sign(open - now) * dt * (open ? 1.9 : 4.5), 0, 1);
    const e = this.doorNow; let bang = 0; if (atk.door) bang = Math.exp(-((t * 1.35) % 1) * 9) * (0.05 + 0.02 * Math.sin(t * 60)); this.door.rotation.y = 1.8 * e * e * (3 - 2 * e) + bang; this.door.position.x = -1 + bang * 0.2;
    for (const k in this.boards) {
      const q = this.boards[k], weak = (cab.weak || []).includes(k) || prob.some(p => p.k === 'board' && (p.s || p.spot) === k), h = q.userData.home, hit = atk[k] ? Math.exp(-((t * 1.7 + k.charCodeAt(1)) % 1) * 7) : 0, j = n => (Math.random() - 0.5) * n * hit;
      q.position.set(h.x + j(0.05), j(0.04), h.z + j(0.05));
      q.userData.b.forEach((m, i) => { const loose = weak && i === 1 ? 1 : 0, f = Math.min(1, dt * 9); m.rotation.z = lerp(m.rotation.z, m.userData.a + loose * 1.05 + hit * 0.12 * (i - 1), f); m.position.y = lerp(m.position.y, m.userData.y - loose * 0.2, f); m.position.z = 0.01 * i + hit * 0.07; });
    }
    this.vent.position.x = 6.96 - (atk.gen ? Math.random() * 0.06 : 0);
    LEVERS.forEach((l, i) => { const m = this.levers[i]; m.userData.v = lerp(m.userData.v, on[l.k] ? 1 : -1, Math.min(1, dt * 10)); m.rotation.x = -0.62 * m.userData.v; });
    this.tripped = has('breaker') || !!cab.bw; this.bw = cab.bw || null; this.switches.forEach((m, i) => { const v = cab.br ? cab.br[i] : 1; m.rotation.x = lerp(m.rotation.x, v ? -0.6 : 0.6, Math.min(1, dt * 14)); });
    this.pressure = has('boiler'); this.chimney = has('chimney'); this.ringing = has('phone'); this.valve.rotation.z = this.pressure ? Math.sin(t * 31) * 0.03 : 0; this.press = lerp(this.press || 0, this.pressure ? 1 : 0, Math.min(1, dt)); this.gauge.rotation.z = lerp(0.9, -1.5, this.press) + (this.pressure ? Math.sin(t * 23) * 0.06 : 0);
    this.receiver.position.y = STATIONS.phone.y + 0.04 + (this.ringing && (t % 3) < 1.6 ? Math.abs(Math.sin(t * 50)) * 0.008 : 0);
    const hr = s.day ? 8 + (t / 60) % 2 : s.hour; this.hands[0].rotation.z = -(hr % 12) / 12 * 6.2832; this.hands[1].rotation.z = -(hr % 1) * 6.2832;
    this.cup = lerp(this.cup || 0, cab.cup ? 1 : 0, Math.min(1, dt * 3)); this.cupboard[0].rotation.y = this.cup * 1.9; this.cupboard[1].rotation.y = -this.cup * 1.9;
    this.needle.rotation.z = lerp(1.2, -1.2, clamp(cab.tank ?? 1, 0, 1)); this.cans.forEach((m, i) => { m.visible = i < (cab.cans ?? 5); }); this.fill(s.crate || []);
    if (this.panic) { this.pan = lerp(this.pan || 0, cab.pan > 0 ? 1 : 0, Math.min(1, dt * 5)); this.panic.rotation.y = -(1 - this.pan) * 1.62; }
    if (this.dogs) { const b = cab.dog === 2, q = (t * 2.3) % 1, k = q < 0.25 ? Math.sin(q * 12.6) : 0; this.dogs[0].visible = !b; this.dogs[1].visible = b; this.dogs[0].scale.y = 1 + Math.sin(t * 1.4) * 0.012; this.dogs[1].position.set(-3.0, 0.03 + k * 0.05, 4.0); this.dogs[1].rotation.set(0.08 * k, Math.PI + 0.9, 0); }
    const lit = cab.lit === 0 ? 0 : 1; this.map.update(dt, cab, near.inside); this.monitor.update(dt, cab, s.cam ?? 0); if (near.inside) { this.board.update(dt, s.board); this.how.update(cab.units); this.laptop.update(dt, s.ledger, s.shopAt ?? -1, s.day, lit); }
    this.playing = s.tape != null; if (this.playing) this.spools.forEach((m, i) => { m.rotation.y -= dt * (i ? 2.1 : 3.2); }); this.playKey.position.y = lerp(this.playKey.position.y, this.playing ? 0.836 : 0.848, Math.min(1, dt * 20)); this.taped = this.taped || this.playing;
    for (const m of this.byDay) m.visible = !!s.day; this.colour = s.ledger?.colour;
  }

  // Every lamp and glow the cabin gives off this frame.
  light(dt, lamps, puffs, cab, near) {
    const t = this.t, G = U.uGlow.value, lit = cab.lit === 0 ? 0 : 1, gen = lit * (0.94 + 0.04 * Math.sin(t * 11) + 0.05 * Math.sin(t * 2.3)), deciding = cab.bulb !== null && cab.bulb !== undefined, inside = near.inside, left = deciding ? clamp(cab.bulb, 0, 1) : 1;
    // The bulb over the door. White hot, orange, dull red, then nothing.
    let level = 0.62 * lit, c = [1, 0.74, 0.42], flick = 1;
    if (deciding) { c = left > 0.6 ? mix([1, 0.62, 0.24], [1, 0.9, 0.7], (left - 0.6) / 0.4) : left > 0.28 ? mix([1, 0.27, 0.06], [1, 0.62, 0.24], (left - 0.28) / 0.32) : mix([0.7, 0.05, 0.015], [1, 0.27, 0.06], left / 0.28); level = left <= 0 ? 0 : 0.10 + 1.15 * Math.pow(left, 1.25); if (left < 0.3 && Math.sin(t * 47) + Math.sin(t * 29.3) + Math.sin(t * 13.1) > 1.5 - (0.3 - left) * 6) flick = 0.35; }
    this.bulbLevel = lerp(this.bulbLevel, level, Math.min(1, dt * 14)); const B = this.bulbLevel * flick;
    // The glass itself has to keep its colour, so it is set apart from the light it throws.
    { const hot = deciding ? (left > 0.6 ? mix([1.6, 0.22, 0.018], [7, 5.6, 3.9], (left - 0.6) / 0.4) : left > 0.28 ? mix([1.25, 0.13, 0.012], [1.6, 0.22, 0.018], (left - 0.28) / 0.32) : mix([0.2, 0.006, 0.002], [1.25, 0.13, 0.012], left / 0.28)) : [3.4 * lit, 2.1 * lit, 0.95 * lit], k = left <= 0 ? 0 : flick; G[GLOW.bulb].setRGB(...hot.map(h => h * k * 34));   // dark glass, or its own lamp would bleach it
    }
    lamps.add(-0.5, 2.3, 5.72, 9.5, c[0] * B * 2.7, c[1] * B * 2.7, c[2] * B * 2.7, { box: ROOMS.main, keep: 1, wrap: 0.45 }); lamps.add(-0.5, 2.3, 6.35, 9, c[0] * B * 2.3, c[1] * B * 2.3, c[2] * B * 2.3, { box: ROOMS.porch, keep: 1, wrap: 0.45 });
    puffs.glow(-0.5, 2.33, 6 + (near.z < 6 ? -0.12 : 0.12), 0.42 + 0.5 * B, c[0] * B * 0.5 + (left > 0 && deciding ? 0.05 * flick : 0), c[1] * B * (deciding ? 0.12 + 0.24 * left * left : 0.36), c[2] * B * (deciding ? 0.26 * left * left : 0.26));
    // While the bulb burns down the room goes with it.
    const room = gen * (deciding ? 0.03 + 0.62 * Math.pow(left, 1.4) : 1); this.room = lerp(this.room ?? room, room, Math.min(1, dt * 10)); const R = this.room;
    G[GLOW.lamp].setRGB(5 * R, 3.3 * R, 1.5 * R); const W = 0.45 * R + 0.12 * B; G[GLOW.cabinWin].setRGB(W * 1.6, W * 0.95, W * 0.4);
    lamps.add(-2, 1.98, 2.5, 8.5, 1.5 * R, 0.98 * R, 0.5 * R, { box: ROOMS.main, wrap: 0.35 });
    if (inside && near.room === 'main') {
      // The picture light over the board, the screen on the table, and whichever glass is in the beacon.
      lamps.add(BOARD.x, 2.42, 1.15, 4.2, 1.25 * R, 1.12 * R, 0.86 * R, { box: ROOMS.main, wrap: 0.5 }); lamps.add(STATIONS.crate.x + 0.3, 2.3, 4.3, 4.6, 0.95 * R, 0.66 * R, 0.36 * R, { box: ROOMS.main, wrap: 0.4 }); puffs.glow(STATIONS.crate.x + 0.3, 2.16, 4.3, 0.3, 0.16 * R, 0.1 * R, 0.045 * R); const L = this.laptop.light; lamps.add(LAPTOP.x, 1.12, LAPTOP.z + 0.42, 2.0, 0.10 * L, 0.17 * L, 0.32 * L, { box: ROOMS.main, wrap: 0.6 });
      if (this.playing || (!this.taped && t % 1.6 < 0.8)) puffs.glow(TABLE.tape.x + 0.125, 0.905, TABLE.tape.z - 0.05, 0.035, 1.6, 0.09, 0.04);
      if (this.glasses) for (const q of GLASSES) if (q.c === this.colour) { const c = new THREE.Color(q.c), f = 0.85 + 0.1 * Math.sin(t * 9 + q.z * 7) + 0.05 * Math.sin(t * 23); puffs.glow(q.x, q.y, q.z, 0.05, 3 * f, 2 * f, 0.9 * f); puffs.glow(q.x, q.y, q.z, 0.24, c.r * 0.55 * f, c.g * 0.55 * f, c.b * 0.55 * f); }
    }
    const F = (this.chimney ? 0.35 : 1) * (0.8 + 0.12 * Math.sin(t * 9.1) + 0.1 * Math.sin(t * 14.7 + 1) + 0.08 * Math.sin(t * 23)) * (0.35 + 0.65 * left); G[GLOW.fire].setRGB(3.2 * F, 0.9 * F, 0.15 * F);
    lamps.add(-5.75, 0.55, 1.5, 6, 1.5 * F, 0.58 * F, 0.16 * F, { box: ROOMS.main, wrap: 0.3 });
    if (inside) {
      for (let i = 0; i < 9; i++) { const q = (t * (0.9 + 0.13 * i) + i * 0.37) % 1; puffs.glow(-6.42 + Math.sin(i * 2.1) * 0.12, 0.18 + q * 0.62, 1.5 + Math.sin(i * 4.7 + t * 2) * 0.05 + (i / 8 - 0.5) * 0.42, (0.2 - 0.13 * q) * (0.6 + 0.4 * F), 1.5 * F * (1 - q), 0.5 * F * (1 - q) * (1 - q * 0.6), 0.08 * F * (1 - q)); }
      if (this.chimney) for (let i = 0; i < 7; i++) { const q = (t * 0.35 + i / 7) % 1; puffs.smoke(-6.1 + q * 1.4, 1.1 + q * 0.9 + 0.1 * Math.sin(i * 3), 1.5 + Math.sin(i * 5) * 0.4, 0.3 + q * 0.7, 0.03, 0.028, 0.026, 0.6 * (1 - q), i + q); }
      if (near.room === 'main') puffs.glow(-2, 2.02, 2.5, 0.42, 0.22 * R, 0.14 * R, 0.06 * R);
      const on = cab.on || {};
      lamps.add(-3.5, 2.2, -3, 7.5, 1.0 * gen, 0.72 * gen, 0.4 * gen, { box: ROOMS.map, wrap: 0.35 }); lamps.add(3.4, 2.2, -3.2, 7.5, 0.86 * gen, 0.76 * gen, 0.52 * gen, { box: ROOMS.plant, wrap: 0.35 });
      if (near.room === 'map') { lamps.add(-1.25, 2.3, -3.8, 3.2, 0.9 * gen, 0.84 * gen, 0.68 * gen, { box: ROOMS.map, wrap: 0.6 }); lamps.add(-1.44, 2.2, -1.25, 2.8, 0.9 * gen, 0.84 * gen, 0.68 * gen, { box: ROOMS.map, wrap: 0.6 }); }
      if (on.map && lit) lamps.add(-6.3, 1.4, -3, 3.6, 0.32, 0.2, 0.07, { box: ROOMS.map }); if (on.cameras && lit) lamps.add(-1.07, 1.2, -5.0, 2.4, 0.2, 0.26, 0.22, { box: ROOMS.map });
      if (near.room === 'map') LEVERS.forEach(l => { if (on[l.k] && lit) { puffs.glow(-0.2, 1.555, l.z, 0.05, 1.3, 0.42, 0.06); puffs.glow(-0.2, 1.555, l.z, 0.17, 0.12, 0.035, 0.004); } });
      if (near.room === 'plant') { for (let i = 0; i < 4; i++) if (this.bw && this.bw[i]) { puffs.glow(0.2, SWITCH_Y + 0.26, SWITCH(i), 0.065, 1.6, 1.0, 0.24); puffs.glow(0.22, SWITCH_Y + 0.26, SWITCH(i), 0.2, 0.18, 0.1, 0.02); } if (this.tripped && t % 0.8 < 0.4) puffs.glow(0.2, 1.72, -4.44, 0.09, 1.2, 0.05, 0.02); }
      if (cab.steam) for (let i = 0; i < 22; i++) { const q = (t * 0.09 + i * 0.381) % 1, a = i * 2.4, k = 0.29 * (0.25 + gen); puffs.smoke(-3.5 + Math.cos(a) * (1 + (i % 5) * 0.62), 0.5 + q * 1.9, -3 + Math.sin(a) * (0.7 + (i % 4) * 0.62), 1.5 + q * 0.7, k, k, k * 0.92, 0.75 * Math.sin(q * 3.14), a + t * 0.1); }
      if (this.pressure) for (let i = 0; i < 6; i++) { const q = (t * 1.6 + i / 6) % 1; puffs.smoke(1.5 + q * 0.3, 1.25 + q * 0.5, -4.95 + q * 0.7, 0.08 + q * 0.3, 0.3 * gen, 0.3 * gen, 0.28 * gen, 0.6 * (1 - q), i); }
    } else { const f = U.uFogCol.value; for (let i = 0; i < 6; i++) { const q = (t * 0.12 + i / 6) % 1; puffs.smoke(-6.5 + q * 1.8, 6.0 + q * 2.2, 1.5 + Math.sin(i * 3) * 0.2, 0.35 + q * 0.9, f.r * 1.6, f.g * 1.6, f.b * 1.6, 0.5 * (1 - q), i + q); } }
    if (cab.on?.fence && lit) for (let i = 0; i < 2; i++) { const k = Math.floor(t * 3 + i * 0.5), h = Math.abs(Math.sin(k * 91.7 + i * 13)), a = Math.floor(h * 24), R = TUNE.fence.radius, q = (a % 6) * 4 - 12; if (h * 7 % 1 < 0.3 && (t * 3) % 1 < 0.2) { const [x, z] = [[q, -R], [R, q], [-q, R], [-R, -q]][a >> 2 & 3]; puffs.glow(x, 1.05, z, 0.35, 0.5, 0.7, 1.1); puffs.glow(x, 1.05, z, 0.06, 3, 3.4, 4); } }
  }
}
function dogLying() {
  const g = new Geo(); g.mat('wool', 0x3a2e22).tube([{ p: [0, 0.13, 0.5], rx: 0.1, ry: 0.1 }, { p: [0, 0.17, 0.34], rx: 0.18, ry: 0.17 }, { p: [0, 0.17, 0], rx: 0.17, ry: 0.16 }, { p: [0, 0.2, -0.3], rx: 0.16, ry: 0.17 }, { p: [0, 0.2, -0.46], rx: 0.09, ry: 0.1 }], 9).tube([{ p: [0, 0.2, -0.44], rx: 0.09, ry: 0.09 }, { p: [0, 0.15, -0.58], rx: 0.095, ry: 0.085 }, { p: [0, 0.11, -0.7], rx: 0.06, ry: 0.055 }, { p: [0, 0.09, -0.8], rx: 0.04, ry: 0.04 }], 8);
  for (const s of [-1, 1]) { g.tube([{ p: [s * 0.1, 0.08, -0.3], r: 0.05 }, { p: [s * 0.13, 0.04, -0.66], r: 0.036 }], 6).tube([{ p: [s * 0.16, 0.12, 0.36], r: 0.085 }, { p: [s * 0.22, 0.05, 0.12], r: 0.036 }], 6); ear(g, [s * 0.05, 0.22, -0.55], [s * 0.12, 0.13, -0.56], [s * 0.07, 0.22, -0.62]); }
  g.tube([{ p: [0, 0.12, 0.52], r: 0.036 }, { p: [0.16, 0.05, 0.66], r: 0.026 }, { p: [0.3, 0.03, 0.52], r: 0.01 }], 6); g.mat('plain', 0x060505, { wet: 1 }).ball(0, 0.1, -0.84, 0.018); return g;
}
function dogUp() {
  const g = new Geo(); g.mat('wool', 0x3a2e22).tube([{ p: [0, 0.56, 0.42], rx: 0.06, ry: 0.07 }, { p: [0, 0.56, 0.3], rx: 0.12, ry: 0.13 }, { p: [0, 0.55, 0], rx: 0.12, ry: 0.14 }, { p: [0, 0.56, -0.26], rx: 0.145, ry: 0.19 }, { p: [0, 0.68, -0.42], rx: 0.09, ry: 0.11 }, { p: [0, 0.8, -0.52], rx: 0.085, ry: 0.09 }, { p: [0, 0.82, -0.62], rx: 0.09, ry: 0.085 }, { p: [0, 0.8, -0.74], rx: 0.055, ry: 0.045 }, { p: [0, 0.79, -0.85], rx: 0.036, ry: 0.032 }], 9).tube([{ p: [0, 0.75, -0.66], rx: 0.045, ry: 0.025 }, { p: [0, 0.71, -0.8], rx: 0.03, ry: 0.018 }], 6);
  for (const s of [-1, 1]) { g.tube([{ p: [s * 0.08, 0.5, -0.26], r: 0.06 }, { p: [s * 0.08, 0.26, -0.27], r: 0.036 }, { p: [s * 0.08, 0.0, -0.3], r: 0.034 }], 6).tube([{ p: [s * 0.08, 0.54, 0.32], r: 0.085 }, { p: [s * 0.09, 0.28, 0.42], r: 0.036 }, { p: [s * 0.09, 0.0, 0.36], r: 0.034 }], 6); ear(g, [s * 0.03, 0.89, -0.56], [s * 0.09, 0.87, -0.56], [s * 0.07, 0.99, -0.55]); }
  g.tube([{ p: [0, 0.6, 0.42], r: 0.036 }, { p: [0, 0.76, 0.58], r: 0.024 }, { p: [0, 0.86, 0.62], r: 0.008 }], 6); g.mat('plain', 0x060505, { wet: 1 }).ball(0, 0.8, -0.89, 0.016).ball(-0.05, 0.86, -0.68, 0.012).ball(0.05, 0.86, -0.68, 0.012); return g;
}
const ear = (g, a, b, c) => g.tri(a, b, c).tri(b, a, c);
