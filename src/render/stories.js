// What is left in each house. The layout comes from src/sim/stories.js; this dresses it.
import { furniture, chairAt } from './furniture.js';
import { bear } from './places.js';
import { forward, yawTo } from '../sim/town.js';

// Outside and inside colours. papers: front room, kitchen, bedroom.
export const STYLE = {
  party: { ext: 0x7a5f55, trim: 0x8a8474, papers: [0x7a6a35, 0x5f6b5c, 0x4c6070], roof: 0x453a31 },
  gnomes: { ext: 0x4a5c42, trim: 0x7a7258, papers: [0x5a6a44, 0x7a6a4a, 0x5a5a3c], roof: 0x5a3228 },
  sheets: { ext: 0x8a887c, trim: 0x9a968a, papers: [0x76726a, 0x7a786e, 0x6e6a66], roof: 0x35383a },
  picture: { ext: 0x4c5a6a, trim: 0x8a7a4a, papers: [0x5a2f2a, 0x6a4a36, 0x4a2a30], roof: 0x36393b },
  clocks: { ext: 0x5a4b3c, trim: 0x39322a, papers: [0x3a4a48, 0x5a5a4a, 0x3c4450], roof: 0x3b3833 },
  chairs: { ext: 0x6b6a5e, trim: 0x3a3a36, papers: [0x6a6660, 0x5a5850, 0x5c5a5a], roof: 0x2e2f30 },
  supper: { ext: 0x6f5f4a, trim: 0x4a463c, papers: [0x6b4a30, 0x5a6248, 0x6a5a4c], roof: 0x453a31 },
  heads: { ext: 0x4a3526, trim: 0x2c2219, papers: [0x3c4a30, 0x4a4030, 0x3a4434], roof: 0x3b3228 },
  tailor: { ext: 0x5f4a58, trim: 0x7a7566, papers: [0x6a4a58, 0x5c5450, 0x5a4a60], roof: 0x36393b },
  tally: { ext: 0x4b4f54, trim: 0x39322a, papers: [0x4c4840, 0x46443c, 0x44403a], roof: 0x33302c },
  tree: { ext: 0x59605a, trim: 0x4a463c, papers: [0x4f5a4c, 0x55583f, 0x4a5a54], roof: 0x3b3833 },
  burnt: { ext: 0x39332e, trim: 0x1c1815, papers: [0x35302b, 0x2f2b27, 0x332e29], roof: 0x24211f, burnt: 1 },
  toaster: { ext: 0x4a3a44, trim: 0x2c2622, papers: [0x4a2226, 0x4a3a34, 0x3c2430], roof: 0x2b2a2c }
};
// A board on two sticks by the front path. Words have to be on a sheet in textures.js.
const board = ({ g, t, door }, word, { x = -1.35, y = 1.15, w = 1.1, h = 0.32, back = 0x7f7a66, ink = 0x2a201a, z = 1.15, tilt = 0.05 } = {}) => { g.at(door.x, 0, door.z, door.yaw).push().at(x, 0, z, -0.12, 0, tilt).mat('wood', 0x453c30).box(-w * 0.32, y * 0.5, 0, 0.07, y + 0.2, 0.05, 'y').box(w * 0.32, y * 0.5, 0, 0.07, y + 0.2, 0.05, 'y').mat('wood', back).box(0, y, 0.04, w, h, 0.03).pop().at(0, 0, 0); t.at(door.x, 0, door.z, door.yaw).push().at(x, 0, z, -0.12, 0, tilt).push().at(0, 0, 0.062).word(word, 0, y - h * 0.36, h * 0.72, ink, w * 0.94 / (h * 0.72 * 8)).pop().pop().at(0, 0, 0); };
const hang = (g, w, y, fn, up = 0) => { g.push().at(w.x, y, w.z, w.yaw).push(); fn(g, up); g.pop().pop().at(0, 0, 0); };
const framed = (g, t, w, x, y, a, b, uv, o = {}) => { const m = [w.x, y, w.z, w.yaw]; g.push().at(...m).push().at(x, 0, 0.012, 0, 0, o.tilt || 0).mat('wood', o.frame || 0x4a3620, { wet: 0.4 }).box(0, b / 2 + 0.03, 0, a, 0.06, 0.04).box(0, -b / 2 - 0.03, 0, a, 0.06, 0.04).box(-a / 2 - 0.03, 0, 0, 0.06, b + 0.12, 0.04).box(a / 2 + 0.03, 0, 0, 0.06, b + 0.12, 0.04).mat('plain', 0x1a1510).box(0, 0, -0.008, a, b, 0.01); g.pop().pop().at(0, 0, 0); t.push().at(...m).push().at(x, 0, 0.018, 0, 0, (o.tilt || 0) + (o.flip ? Math.PI : 0)).mat(o.layer || 'picture', o.tint || 0x8c877c).card(0, -b / 2, a, b, uv); t.pop().pop().at(0, 0, 0); };
const lathe = (g, rows, n = 9, o) => g.tube(rows.map(([y, r, r2, z]) => ({ p: [0, y, z || 0], rx: r, ry: r2 ?? r })), n, o);
const gnome = (g, x, y, z, yaw, r, s = 1) => { const c = r.pick([0x2f4f78, 0x7a2f28, 0x4a6a34, 0x7a6228]), fat = r.range(0.9, 1.15); g.push().at(x, y, z, yaw, 0, 0, s).push(); g.mat('plain', 0x2a1f16).box(-0.045, 0.02, -0.02, 0.06, 0.04, 0.1).box(0.045, 0.02, -0.02, 0.06, 0.04, 0.1); g.mat('plain', c, { wet: 0.35 }); lathe(g, [[0.03, 0.085 * fat], [0.1, 0.1 * fat], [0.2, 0.075], [0.23, 0.04]], 8); g.mat('plain', 0x1a1410).tube([{ p: [0, 0.105, 0], r: 0.103 * fat }, { p: [0, 0.122, 0], r: 0.101 * fat }], 8, { caps: false });
  g.mat('plain', 0xa8866c, { wet: 0.3 }).ball(0, 0.265, 0, 0.056, 0.056, 0.056, 7, 5).ball(0, 0.262, -0.058, 0.016); g.mat('plain', 0xb5b0a4).tube([{ p: [0, 0.255, -0.03], rx: 0.052, ry: 0.034 }, { p: [0, 0.2, -0.062], rx: 0.045, ry: 0.03 }, { p: [0, 0.135, -0.085], rx: 0.006, ry: 0.006 }], 7); g.mat('plain', 0x0c0a08, { wet: 1 }).ball(-0.022, 0.281, -0.049, 0.008).ball(0.022, 0.281, -0.049, 0.008); g.mat('plain', r.pick([0x8a2620, 0x8a2620, 0x7a3a1c]), { wet: 0.35 }).tube([{ p: [0, 0.285, 0], r: 0.068 }, { p: [0, 0.36, 0.005], r: 0.045 }, { p: [r.range(-0.015, 0.015), 0.49, 0.02], r: 0.004 }], 8); g.pop().pop(); };
// A sheet thrown over something: rings from the floor up, with folds in the skirt.
const draped = (g, rows, seed, c = 0x8a867a) => { g.mat('cloth', c); g.shade = null; g.tube(rows.map(([y, a, b, z]) => ({ p: [0, y, z || 0], rx: a, ry: b, k: y < 0.12 ? 0.6 : 1 })), 18, { squash: (i, a) => 1 + (i === 0 ? 0.13 : i === 1 ? 0.08 : i < rows.length - 4 ? 0.045 : 0.012) * Math.sin(a * 2.09 * 1.7 + seed + i * 0.15) }); };
const mug = r => r.range(0, 6.28);
const BALLOON = [0x8a2f28, 0x2f5a78, 0x9a7a2a, 0x3f6b48, 0x7a3f62];
const balloon = (g, x, y, z, c, sink = 1) => { g.mat('plain', c, { wet: 0.9, sway: 0.03 }).tube([{ p: [x, y - 0.17 * sink, z], r: 0.012 }, { p: [x, y - 0.12 * sink, z], r: 0.05 }, { p: [x, y - 0.02, z], r: 0.115 }, { p: [x, y + 0.07 * sink, z], r: 0.115 }, { p: [x, y + 0.14 * sink, z], r: 0.06 }, { p: [x, y + 0.16 * sink, z], r: 0.004 }], 9, { caps: false }); };
const string = (g, x, y0, y1, z, dx = 0) => g.mat('cloth', 0x9a9484, { sway: 0.012 }).tube([{ p: [x + dx, y0, z], r: 0.004 }, { p: [x + dx * 0.3, (y0 + y1) / 2, z], r: 0.004 }, { p: [x, y1, z], r: 0.004 }], 4, { caps: false });
const hat = (g, x, y, z, c, a = 0) => { g.push().at(x, y, z, 0, a).mat('plain', c).tube([{ p: [0, 0, 0], r: 0.075 }, { p: [0, 0.2, 0], r: 0.002 }], 9).mat('wool', 0xb0a890).ball(0, 0.205, 0, 0.02).pop(); };

// h: the house. g: solid, t: cut out. r: this house's own dice. The rest are ways to find a spot.
export const DRESS = {
  party({ h, g, t, r, walls, door, lights, table }) {
    const f = table; g.push().at(f.x, 0.8, f.z, f.yaw).push();
    g.mat('cloth', 0x9a8f88).box(0, 0, 0, 1.0, 0.012, 0.92).box(0, -0.1, 0.465, 1.0, 0.2, 0.008).box(0, -0.1, -0.465, 1.0, 0.2, 0.008).box(0.503, -0.1, 0, 0.008, 0.2, 0.93).box(-0.503, -0.1, 0, 0.008, 0.2, 0.93);
    // The cake, one slice out of it
    const slice = 0.7; for (const [y0, y1, R, c] of [[0.03, 0.15, 0.2, 0xb9a48e], [0.15, 0.17, 0.205, 0xb8757a]]) for (let i = 0; i < 18; i++) { const a = slice + i / 18 * (6.283 - slice), b = slice + (i + 1) / 18 * (6.283 - slice), p = (w, y) => [Math.cos(w) * R, y, Math.sin(w) * R]; g.mat('plain', c, { wet: 0.2 }).quad(p(b, y0), p(a, y0), p(a, y1), p(b, y1)).tri([0, y1, 0], p(b, y1), p(a, y1)); }
    for (const a of [0, slice]) { const p = (q, y) => [Math.cos(a) * q, y, Math.sin(a) * q]; for (const [y0, y1, c] of [[0.03, 0.08, 0x5a3a26], [0.08, 0.095, 0x8a2f28], [0.095, 0.15, 0x5a3a26], [0.15, 0.17, 0xb8757a]]) { g.mat('plain', c); if (a) g.quad(p(0, y0), p(0.2, y0), p(0.2, y1), p(0, y1)); else g.quad(p(0.2, y0), p(0, y0), p(0, y1), p(0.2, y1)); } }
    g.mat('plain', 0xaaa69a, { wet: 0.7 }).cyl(0, 0.018, 0, 0.27, 0.27, 0.014, 18);
    for (let i = 0; i < 3; i++) { const a = 2 + i * 1.2, x = Math.cos(a) * 0.11, z = Math.sin(a) * 0.11; g.mat('plain', [0x9a3a34, 0x3a5f7a, 0x9a8a3a][i]).cyl(x, 0.21, z, 0.008, 0.008, 0.08, 6); g.mat('plain', 0xffd9a0, { glow: 'candle' }).tube([{ p: [x, 0.255, z], r: 0.004 }, { p: [x, 0.268, z], r: 0.009 }, { p: [x, 0.295, z], r: 0.001 }], 6); }
    for (let i = 0; i < 4; i++) { const a = i * 1.571, x = Math.sin(a) * 0.36, z = Math.cos(a) * 0.34; g.mat('plain', 0xa8a498, { wet: 0.5 }).tube([{ p: [x, 0.008, z], r: 0.06 }, { p: [x, 0.02, z], r: 0.1 }], 12); if (i === 1) g.mat('plain', 0x5a3a26).box(x, 0.045, z, 0.08, 0.05, 0.05).mat('plain', 0xb8757a).box(x, 0.074, z, 0.08, 0.01, 0.05); }
    g.pop().pop().at(0, 0, 0); lights.push({ x: f.x, y: 1.35, z: f.z, reach: 5, c: [0.85, 0.46, 0.17], candle: 1, flame: 1.09 });
    // Bunting right round the front room, and the banner with one end down
    const W = walls(0); for (const w of W) t.at(w.x, 0, w.z, w.yaw).mat('flag', r.pick([0x8f5a4a, 0x8a7a4a, 0x4f6f7a, 0x5f7a55])).card(0, 2.02, 1.02, 0.42).at(0, 0, 0);
    const b = W.filter(w => w.bare && W.filter(q => q.bare && q.nx === w.nx && q.nz === w.nz && Math.abs(Math.hypot(q.x - w.x, q.z - w.z) - 1) < 0.1).length === 2).sort((a, b) => b.d - a.d)[0]; if (b) { t.at(b.x, 1.62, b.z, b.yaw, 0, -0.13).mat('cloth', 0xa49a82).card(0, -0.04, 2.3, 0.4).at(b.x + Math.sin(b.yaw) * 0.012, 1.62, b.z + Math.cos(b.yaw) * 0.012, b.yaw, 0, -0.13).word('HAPPY BIRTHDAY', 0, 0.02, 0.27, 0x7a231c, 1).at(0, 0, 0); }
    for (const w of [...walls(1), ...walls(2)].filter(w => w.bare).slice(0, 5)) t.at(w.x, 0, w.z, w.yaw, 0, r.range(-0.1, 0.1)).mat('crayon', 0x8a8574).card(r.range(-0.2, 0.2), r.range(1.1, 1.5), 0.3, 0.3, { u0: 0.5 * r.int(2), v0: 0.5 * r.int(2), u1: 0.5, v1: 0.5 }).at(0, 0, 0);
    for (let i = 0; i < 7; i++) { const x = r.range(h.x0 + 0.7, h.x1 - 0.7), z = r.range(h.z0 + 0.7, h.z1 - 0.7); balloon(g, x, 2.42, z, r.pick(BALLOON)); string(g, x, 1.75, 2.27, z, 0.05); }
    // One has got away from the bunch at the front door
    g.at(door.x, 0, door.z, door.yaw); g.mat('wood', 0x4a4236).box(1.0, 0.5, 0.95, 0.07, 1.0, 0.07); for (let i = 0; i < 5; i++) { const x = 1.0 + Math.cos(i * 1.26) * 0.2, y = 1.95 + (i % 3) * 0.2, z = 0.95 + Math.sin(i * 1.26) * 0.2; balloon(g, x, y, z, BALLOON[i]); string(g, x, 0.98, y - 0.17, z, 1.0 - x); } g.at(0, 0, 0);
  },
  // Every one of them was in the garden yesterday. They are all looking at the door you came in by.
  gnomes(c) {
    const { h, g, t, r, door, floor, table } = c; for (const p of r.shuffle(floor).slice(0, 13)) { const x = p.x + r.range(-0.32, 0.32), z = p.z + r.range(-0.32, 0.32); gnome(g, x, 0.024, z, yawTo(x, z, door.x, door.z), r, r.range(1.05, 1.35)); }
    if (table) for (const [a, b] of [[-0.3, 0.25], [0.05, 0.3], [0.3, 0.1]]) gnome(g, table.x + a, 0.79, table.z + b, yawTo(table.x, table.z, door.x, door.z), r, 1.1);
    for (const f of c.all('bed')) gnome(g, f.x, 0.62, f.z, yawTo(f.x, f.z, door.x, door.z), r, 1.3);
    board(c, 'NO GNOMES', { back: 0x8a836a }); g.push().at(door.x, 0, door.z, door.yaw).push(); g.mat('dirt', 0x2c2218); for (let i = 0; i < 6; i++) g.cyl(1.1 + (i % 3) * 0.42, 0.015, 1.0 + Math.floor(i / 3) * 0.45, 0.1, 0.1, 0.02, 10); gnome(g, 1.55, 0.09, 1.9, 2.4, r, 1.2); g.pop().pop().at(0, 0, 0);   // and one still on his way in
  },
  sheets(c) {
    const { g, t, r, walls, door, floor } = c; g.push().at(door.x, 0, door.z, door.yaw).push().at(-1.5, 0, 1.3, 0.25).mat('wood', 0x8a8674).box(-0.5, 0.95, 0, 0.09, 1.9, 0.09, 'y').box(0, 1.8, 0, 1.2, 0.08, 0.07).mat('plain', 0x8f8d80).box(0.05, 1.3, 0, 0.9, 0.78, 0.03).mat('plain', 0x7a2a22).box(0.05, 1.58, 0.017, 0.9, 0.22, 0.004); g.pop().pop().at(0, 0, 0);
    t.push().at(door.x, 0, door.z, door.yaw).push().at(-1.5, 0, 1.3, 0.25).push().at(0.05, 0, 0.022).word('OPEN HOME', 0, 1.5, 0.17, 0xb9b4a0, 1.45).word('3.00', 0, 1.18, 0.24, 0x1f1c18, 1.0).pop().push().at(0.05, 0, 0.03, 0, 0, 0.1).word('STILL FOR SALE', 0, 1.0, 0.13, 0x7a1f18, 0.82).pop().pop().pop().at(0, 0, 0);
    for (const w of [...walls(0), ...walls(2)].filter(w => w.bare)) if (r.chance(0.35)) { g.push().at(w.x, 1.5, w.z, w.yaw).mat('plain', 0x8a857a).box(0, 0, -0.008, 0.5, 0.62, 0.006).mat('plain', 0x2a2622).box(0, 0.4, 0, 0.02, 0.03, 0.02).pop().at(0, 0, 0); }   // where pictures were
    for (const p of r.shuffle(floor).slice(0, 5)) { g.at(p.x, 0.028, p.z, mug(r)).mat('plain', 0x9a988c).box(0, 0, 0, 0.21, 0.004, 0.29).mat('plain', 0x3f5a6a).box(0, 0.003, -0.06, 0.17, 0.003, 0.12); } g.at(0, 0, 0);
  },
  // Forty of them, all the one painting. One is hung the wrong way up, which is worse.
  picture(c) {
    const { g, t, r, walls } = c; const all = [0, 1, 2].flatMap(k => walls(k).filter(w => w.bare)); all.forEach((w, i) => { const big = r.chance(0.3); if (big) framed(g, t, w, 0, 1.52, 0.78, 0.78, {}, { tilt: r.range(-0.03, 0.03), frame: r.pick([0x4a3620, 0x6a5226, 0x2a2018]) }); else for (const [x, y] of [[-0.23, 1.8], [0.24, 1.72], [-0.2, 1.28], [0.23, 1.2]]) if (r.chance(0.72)) { const q = r.range(0.26, 0.36); framed(g, t, w, x, y, q, q, {}, { tilt: r.range(-0.07, 0.07), flip: i === 5, frame: r.pick([0x4a3620, 0x6a5226, 0x2a2018, 0x3a3a34]) }); } });
    board(c, 'WIPE YOUR FEET', { w: 1.2 });
  },
  clocks(c) {
    const { g, t, r, walls, floor } = c, dial = (w, x, y, q, tilt = 0) => { g.push().at(w.x, y, w.z, w.yaw).push().at(x, 0, 0.02, 0, 0, tilt).mat('wood', r.pick([0x3a2818, 0x5a4022, 0x26201a]), { wet: 0.4 }).cyl(0, 0, 0, q * 0.58, q * 0.54, 0.07, 14, 'z').pop().pop().at(0, 0, 0); t.push().at(w.x, y, w.z, w.yaw).push().at(x, 0, 0.064, 0, 0, tilt).mat('dial', 0x8c887c).card(0, -q / 2, q, q).pop().pop().at(0, 0, 0); };
    let n = 0; for (const w of [0, 1, 2].flatMap(k => walls(k).filter(w => w.bare))) { if (n++ === 2) { dial(w, 0, 1.55, 0.95); continue; } for (const [x, y] of [[-0.26, 1.92], [0.22, 1.86], [-0.2, 1.42], [0.26, 1.34], [0.0, 0.98]]) if (r.chance(0.62)) dial(w, x + r.range(-0.03, 0.03), y, r.range(0.2, 0.42), r.range(-0.06, 0.06)); }
    for (const f of c.all('clock')) t.push().at(f.x, 0.024, f.z, f.yaw + Math.PI).push().at(0, 1.6, 0.0).mat('dial', 0x9a968a).push().at(0, 0, -0.032 + 0.12).card(0, -0.17, 0.34, 0.34).pop().pop().pop().at(0, 0, 0);
    for (const p of r.shuffle(floor).slice(0, 6)) { const q = r.range(0.2, 0.32), a = mug(r); g.at(p.x, 0.05, p.z).mat('wood', 0x3a2818).cyl(0, 0, 0, q * 0.58, q * 0.58, 0.06, 14).at(0, 0, 0); t.at(p.x, 0.083, p.z, a, -Math.PI / 2).mat('dial', 0x8c887c).card(0, -q / 2, q, q).at(0, 0, 0); }
    board(c, 'BACK SOON', { back: 0x6f6a58, w: 0.8, h: 0.3 });
  },
  // Rows of chairs, and what they are all looking at.
  chairs(c) {
    const { h, g, t, r, walls } = c, f = c.all('chair')[0], look = f && forward(f.yaw), W = f ? walls(0).filter(w => w.nx * -look.x + w.nz * -look.z > 0.9 && w.clear).sort((a, b) => Math.abs(a.x - h.cx) + Math.abs(a.z - h.cz) - Math.abs(b.x - h.cx) - Math.abs(b.z - h.cz)) : [], w = W[0] || walls(0).find(w => w.bare);
    if (w) { t.push().at(w.x, 1.5, w.z, w.yaw, 0, 0.05).mat('crayon', 0x9a968a).card(0, -0.17, 0.34, 0.34, { u1: 0.5, v1: 0.5 }).pop().at(0, 0, 0); g.push().at(w.x, 1.66, w.z, w.yaw).mat('rust', 0x8a8a84, { wet: 0.8 }).ball(0, 0, 0.008, 0.012).pop().at(0, 0, 0); }
    for (const q of c.all('chair').slice(0, 3)) g.at(q.x, 0.49, q.z, q.yaw + 0.2).mat('plain', 0x9a968a).box(0, 0, 0, 0.15, 0.004, 0.21).at(0, 0, 0);   // programmes
    board(c, 'QUIET PLEASE');
  },
  // Three people in the photographs. Four plates.
  supper(c) {
    const { g, t, r, walls, door, table: f, h } = c, chairs = c.all('supperchair'), guest = chairs[chairs.length - 1]; g.push().at(f.x, 0.79, f.z).push(); g.mat('cloth', 0x7a7462).box(0, 0.004, 0, 1.0, 0.012, 0.94);
    for (const q of chairs) { const dx = Math.sign(Math.round(q.x - f.x)), dz = Math.sign(Math.round(q.z - f.z)), bad = q === guest, yaw = Math.atan2(dx, dz); g.push().at(dx * 0.3, 0.012, dz * 0.28, yaw).mat('plain', bad ? 0x3a3024 : 0xa5a194, { wet: 0.6 }).tube([{ p: [0, 0, 0], r: 0.07 }, { p: [0, 0.014, 0], r: 0.125 }], 14).mat('plain', 0x8f9496, { wet: 1 }).box(-0.16, 0.003, 0, 0.013, 0.005, 0.18).box(0.16, 0.003, 0, 0.015, 0.005, 0.18); if (bad) { g.mat('dirt', 0x2a2118, { wet: 0.7 }).ball(0, 0.018, 0, 0.09, 0.03, 0.08, 8, 4).ball(0.05, 0.03, 0.02, 0.04, 0.03, 0.04, 6, 4); } else g.mat('plain', 0x5a3c22).ball(-0.02, 0.02, 0.01, 0.06, 0.02, 0.045, 7, 4).mat('plain', 0x5a6a34).ball(0.05, 0.02, -0.02, 0.025, 0.018, 0.025, 5, 4); g.pop(); }
    g.mat('plain', 0xcfc4a4).cyl(0, 0.1, 0, 0.022, 0.026, 0.18, 7).mat('plain', 0xffd9a0, { glow: 'candle' }).tube([{ p: [0, 0.2, 0], r: 0.004 }, { p: [0, 0.215, 0], r: 0.01 }, { p: [0, 0.25, 0], r: 0.001 }], 6); g.pop().pop().at(0, 0, 0); c.lights.push({ x: f.x, y: 1.4, z: f.z, reach: 5, c: [0.75, 0.4, 0.15], flame: 1.02, candle: 1 });
    if (guest) { const yaw = yawTo(f.x, f.z, guest.x, guest.z), dx = Math.sign(Math.round(guest.x - f.x)), dz = Math.sign(Math.round(guest.z - f.z)); g.at(f.x + dx * 0.1, 0.81, f.z + dz * 0.1, Math.atan2(dx, dz), -0.5).mat('plain', 0xa5a08e).box(0, 0.03, 0, 0.24, 0.09, 0.006); t.at(f.x + dx * 0.1, 0.81, f.z + dz * 0.1, Math.atan2(dx, dz), -0.5).push().at(0, 0, 0.006).word('RESERVED', 0, 0.0, 0.06, 0x3a120e, 0.95).pop().at(0, 0, 0); g.at(0, 0, 0);
      // It came in by the front door, and it did not wipe its feet
      const n = 9; for (let i = 0; i < n; i++) { const k = (i + 0.6) / n, sx = door.x - Math.sin(door.yaw) * 0.4, sz = door.z - Math.cos(door.yaw) * 0.4, x = sx + (guest.x - sx) * k, z = sz + (guest.z - sz) * k, a = yawTo(sx, sz, guest.x, guest.z), s = i & 1 ? 0.13 : -0.13; g.at(x + Math.cos(a) * s, 0.027, z - Math.sin(a) * s, a + s).mat('dirt', 0x1e170f, { wet: 0.9 }).cyl(0, 0, -0.06, 0.055, 0.055, 0.004, 8).cyl(0, 0, 0.09, 0.042, 0.042, 0.004, 8).box(0, 0, 0.02, 0.07, 0.004, 0.14); } g.at(0, 0, 0); }
    const W = walls(0).filter(w => w.bare).sort((a, b) => b.d - a.d); W.slice(0, 3).forEach((w, i) => framed(g, t, w, 0, 1.58, 0.42, 0.42, { u0: (i & 1) * 0.5, v0: i > 1 ? 0.5 : 0, u1: (i & 1) * 0.5 + 0.5, v1: i > 1 ? 1 : 0.5 }, { layer: 'faces', tint: 0x8c877c })); if (W[3]) framed(g, t, W[3], 0.05, 1.5, 0.42, 0.42, { u0: 0.5, v0: 0.5 }, { layer: 'faces', tilt: 0.3 });
    board(c, 'WE ARE NOT HOME', { w: 1.25 });
  },
  heads(c) {
    const { g, t, r, walls } = c, spots = [0, 2, 1].flatMap(k => walls(k).filter(w => w.bare && w.clear)), plaque = g => { g.mat('wood', 0x3f2716, { wet: 0.3 }).tube([{ p: [0, -0.3, 0.02], r: 0.02 }, { p: [0, -0.12, 0.02], r: 0.2 }], 3).box(0, 0.02, 0.02, 0.4, 0.46, 0.04).mat('rust', 0x8a7236, { wet: 0.8 }).box(0, -0.16, 0.045, 0.22, 0.05, 0.008); };
    spots.forEach((w, i) => { if (i % 2 && spots.length > 7) return; const kind = i === 0 ? 'empty' : r.pick(['deer', 'deer', 'boar', 'fish', 'gnome']); hang(g, w, 1.72, g => { plaque(g); const fur = r.pick([0x5a4430, 0x4a3828, 0x6a5238]);
      if (kind === 'deer') { g.mat('wool', fur).tube([{ p: [0, -0.05, 0.03], rx: 0.13, ry: 0.17 }, { p: [0, 0.08, 0.2], rx: 0.1, ry: 0.13 }, { p: [0, 0.2, 0.32], rx: 0.085, ry: 0.095 }, { p: [0, 0.17, 0.45], rx: 0.06, ry: 0.065 }, { p: [0, 0.12, 0.56], rx: 0.04, ry: 0.04 }], 9); g.mat('plain', 0x0a0908, { wet: 1 }).ball(0, 0.125, 0.59, 0.03, 0.022, 0.02).ball(-0.08, 0.235, 0.37, 0.018).ball(0.08, 0.235, 0.37, 0.018); for (const s of [-1, 1]) { g.mat('wool', fur).ball(s * 0.15, 0.27, 0.27, 0.075, 0.03, 0.025, 6, 4); g.mat('bark', 0x8a7a5c).tube([{ p: [s * 0.05, 0.28, 0.27], r: 0.018 }, { p: [s * 0.2, 0.42, 0.22], r: 0.015 }, { p: [s * 0.27, 0.6, 0.28], r: 0.012 }, { p: [s * 0.22, 0.78, 0.36], r: 0.004 }], 5).tube([{ p: [s * 0.2, 0.42, 0.22], r: 0.012 }, { p: [s * 0.34, 0.5, 0.34], r: 0.004 }], 5).tube([{ p: [s * 0.26, 0.58, 0.27], r: 0.01 }, { p: [s * 0.4, 0.68, 0.3], r: 0.003 }], 5).tube([{ p: [s * 0.1, 0.33, 0.25], r: 0.01 }, { p: [s * 0.09, 0.45, 0.38], r: 0.003 }], 5); } }
      else if (kind === 'boar') { g.mat('wool', 0x2c241d).tube([{ p: [0, 0, 0.03], rx: 0.2, ry: 0.2 }, { p: [0, 0, 0.22], rx: 0.17, ry: 0.17 }, { p: [0, -0.05, 0.42], rx: 0.09, ry: 0.09 }, { p: [0, -0.06, 0.54], rx: 0.075, ry: 0.07 }], 9); g.mat('plain', 0x5a3f38, { wet: 0.5 }).cyl(0, -0.06, 0.55, 0.07, 0.07, 0.02, 9, 'z'); for (const s of [-1, 1]) g.mat('plain', 0xa39a80).tube([{ p: [s * 0.075, -0.13, 0.44], r: 0.016 }, { p: [s * 0.11, -0.05, 0.5], r: 0.003 }], 5).mat('plain', 0x0a0908, { wet: 1 }).ball(s * 0.1, 0.06, 0.32, 0.015).mat('wool', 0x2c241d).ball(s * 0.12, 0.17, 0.16, 0.03, 0.08, 0.02, 6, 4); }
      else if (kind === 'fish') { g.at(0, 0.02, 0.09, 0, 0, 0.12).mat('plain', 0x4c5a52, { wet: 1 }).tube([{ p: [-0.36, 0, 0], rx: 0.02, ry: 0.02 }, { p: [-0.2, 0.01, 0], rx: 0.05, ry: 0.1 }, { p: [0.05, 0.02, 0], rx: 0.055, ry: 0.13 }, { p: [0.25, 0.01, 0], rx: 0.03, ry: 0.06 }, { p: [0.33, 0, 0], rx: 0.012, ry: 0.13 }], 8).mat('plain', 0xa39c84).ball(-0.26, 0.03, 0.045, 0.015); }
      else if (kind === 'gnome') { g.at(0, -0.12, 0.13, Math.PI).push(); gnome(g, 0, -0.18, 0, 0, r, 1.5); g.pop(); } }); if (kind === 'empty') t.push().at(w.x, 1.72, w.z, w.yaw).push().at(0, 0, 0.055).word('RESERVED', 0, -0.05, 0.14, 0x9a8a5c, 0.82).pop().pop().at(0, 0, 0); });
    board(c, 'DO NOT KNOCK', { back: 0x5a4a34, ink: 0x9a8f72 });
  },
  tailor(c) {
    const { g, r, floor } = c; for (const p of r.shuffle(floor).slice(0, 6)) { g.at(p.x, 0.03, p.z, mug(r)).mat('cloth', r.pick([0x5a3a4a, 0x4a4a5a, 0x6a5a44])).box(0, 0, 0, 0.7, 0.012, 0.45).at(p.x + 0.1, 0.045, p.z, mug(r)).mat('plain', 0x9a8a3a).box(0, 0, 0, 0.9, 0.003, 0.02); } g.at(0, 0, 0); board(c, 'BACK SOON', { back: 0x6a5060, ink: 0xa09884, w: 0.8, h: 0.3 });
  },
  tally(c) {
    const { g, t, r, walls, door, floor } = c; for (const k of [0, 1, 2]) for (const w of walls(k)) for (const y of [0.45, 1.3]) if (r.chance(k ? 0.6 : 0.85)) t.push().at(w.x, 0, w.z, w.yaw, 0, r.range(-0.03, 0.03)).mat('tally', 0x8c8676).card(0, y, 0.96, 0.84, { u0: 0, u1: 1 }).pop().at(0, 0, 0);
    // Bolts on the inside of the front door frame, more than anybody needs
    g.push().at(door.x, 0, door.z, door.yaw + Math.PI).push(); for (let i = 0; i < 7; i++) { const y = 0.35 + i * 0.26; g.mat('rust', 0x77766c, { wet: 0.7 }).box(0.62, y, 0.14, 0.12, 0.07, 0.03).cyl(0.56, y, 0.17, 0.014, 0.014, 0.2, 6, 'x').box(0.5, y + 0.03, 0.17, 0.014, 0.05, 0.02); } g.pop().pop().at(0, 0, 0);
    for (const p of r.shuffle(floor).slice(0, 8)) for (let i = 0; i < 3; i++) can(g, p.x + r.range(-0.4, 0.4), 0.05, p.z + r.range(-0.4, 0.4), r, 1); board(c, 'DO NOT KNOCK', { back: 0x5a5648, ink: 0x7a1c14, tilt: 0.12 });
  },
  tree(c) {
    const { h, g, t, r } = c, f = h.mid; if (f) { g.mat('bark', 0x3a332b, { wet: 0.12 }); for (let i = 0; i < 9; i++) { const a = i * 0.7 + r.range(-0.2, 0.2), pts = []; let x = f.x, z = f.z, w = a; for (let k = 0; k < 6; k++) { pts.push({ p: [x, k ? 0.05 - k * 0.012 : 0.35, z], r: 0.15 * (1 - k / 6.4) }); w += r.range(-0.4, 0.4); x += Math.cos(w) * 0.42; z += Math.sin(w) * 0.42; if (x < h.x0 + 0.2 || x > h.x1 - 0.2 || z < h.z0 + 0.2 || z > h.z1 - 0.2) break; } if (pts.length > 1) g.tube(pts, 6, { caps: false }); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, q = 0.62 + r.range(0, 0.25); g.at(f.x + Math.cos(a) * q, 0.05, f.z + Math.sin(a) * q, -a + r.range(-0.3, 0.3), 0, r.range(-0.5, 0.1)).mat('floor', 0x4a3828).box(0, 0, 0, r.range(0.3, 0.6), 0.025, 0.16); } g.at(0, 0, 0);
      for (let i = 0; i < 10; i++) { const a = r.range(0, 6.28), q = r.range(0.5, 1.7), x = f.x + Math.cos(a) * q, z = f.z + Math.sin(a) * q; if (x > h.x0 + 0.6 && x < h.x1 - 0.6 && z > h.z0 + 0.6 && z < h.z1 - 0.6) t.mat('litter', 0x6a5436).at(x, 0.04 + i * 0.001, z, a, -Math.PI / 2).card(0, -0.5, 1, 1); } t.at(0, 0, 0);
      g.at(f.x + 0.75, 0.03, f.z + 0.55, 0.8).mat('rust', 0x5a7a6a, { wet: 0.6 }).cyl(0, 0.14, 0, 0.13, 0.12, 0.26, 10).tube([{ p: [0.12, 0.08, 0], r: 0.022 }, { p: [0.34, 0.3, 0], r: 0.016 }], 6).cyl(0.36, 0.32, 0, 0.02, 0.05, 0.05, 8).tube([{ p: [-0.12, 0.08, 0], r: 0.012 }, { p: [-0.24, 0.2, 0], r: 0.012 }, { p: [-0.1, 0.32, 0], r: 0.012 }], 5).at(0, 0, 0); }   // somebody did
    board(c, 'PLEASE DO NOT WATER', { w: 1.35 });
  },
  burnt(c) {
    const { h, g, r, floor, walls } = c; for (const p of r.shuffle(floor).slice(0, 9)) { g.at(p.x, 0.04, p.z, mug(r), 0, r.range(-0.1, 0.25)).mat('char', 0x2a2521).box(0, 0.02, 0, r.range(0.7, 1.5), 0.09, 0.11).at(p.x + 0.2, 0.03, p.z - 0.2).mat('dirt', 0x24211e).ball(0, 0, 0, 0.3, 0.07, 0.24, 7, 4); } g.at(0, 0, 0);
    // Still going, just, in one corner
    const e = floor[Math.floor(floor.length / 2)]; if (e) { for (let i = 0; i < 26; i++) { const a = mug(r), q = r.range(0, 0.4); g.mat('char', i % 3 ? 0x1a1614 : 0xa0401a, { glow: i % 3 ? undefined : 'candle' }).at(e.x + Math.cos(a) * q, 0.04 + (0.4 - q) * 0.25, e.z + Math.sin(a) * q, a, 0.3, 0.2).box(0, 0, 0, 0.09, 0.03, 0.06); } g.at(0, 0, 0); c.lights.push({ x: e.x, y: 0.5, z: e.z, reach: 3.4, c: [0.7, 0.2, 0.05], candle: 1 }); }
    // The only thing the fire did not touch
    const w = walls(0).find(w => w.bare); if (w) { g.push().at(w.x, 2.25, w.z, w.yaw).mat('plain', 0xb5b2a6, { wet: 0.4 }).cyl(0, 0, 0.03, 0.1, 0.09, 0.05, 14, 'z').mat('plain', 0x8a1a12, { glow: 'redLamp' }).ball(0.05, 0.03, 0.06, 0.009).pop().at(0, 0, 0); }
  },
  // Nobody knows who started it. The toast is fresh.
  toaster(c) {
    const { h, g, t, r } = c, f = h.mid; if (!f) return; const N = 11; for (let i = 0; i < N; i++) { const a = i / N * 6.283, q = 0.82 + (i % 3) * 0.05, x = f.x + Math.cos(a) * q, z = f.z + Math.sin(a) * q, l = r.range(0.06, 0.2); g.mat('plain', 0xb5aa8c).cyl(x, 0.024 + l / 2, z, 0.024, 0.03, l, 7).cyl(x, 0.03, z, 0.05, 0.06, 0.012, 8); if (r.chance(0.85)) g.mat('plain', 0xffd9a0, { glow: 'candle' }).tube([{ p: [x, 0.03 + l, z], r: 0.004 }, { p: [x, 0.045 + l, z], r: 0.01 }, { p: [x, 0.08 + l, z], r: 0.001 }], 5); }
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, b = (i + 1) / 40 * 6.283; for (const q of [1.12, 0.68]) g.mat('plain', 0x9a9484).quad([f.x + Math.cos(b) * q, 0.027, f.z + Math.sin(b) * q], [f.x + Math.cos(a) * q, 0.027, f.z + Math.sin(a) * q], [f.x + Math.cos(a) * (q + 0.025), 0.027, f.z + Math.sin(a) * (q + 0.025)], [f.x + Math.cos(b) * (q + 0.025), 0.027, f.z + Math.sin(b) * (q + 0.025)].map((v, k) => v)); }
    c.lights.push({ x: f.x, y: 1.25, z: f.z, reach: 5.5, c: [1.0, 0.5, 0.17], candle: 1 }); board(c, 'QUIET PLEASE', { back: 0x3a2a26, ink: 0x9a8a6a });
  }
};
const can = (g, x, y, z, r, down) => { g.at(x, y, z, r.range(0, 6), down && r.chance(0.6) ? 1.57 : 0).mat('rust', r.pick([0x7a766a, 0x8a4a34, 0x5a6a5a, 0x8a7a4a]), { wet: 0.6 }).cyl(0, 0, 0, 0.042, 0.042, 0.11, 9).at(0, 0, 0); };
// A dressmaker's dummy: a body with nothing at either end. Stands on its own, so it can turn.
export function dummyGeo(g) {
  g.mat('wood', 0x3a281a, { wet: 0.4 }).cyl(0, 0.42, 0, 0.022, 0.022, 0.84, 7); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.tube([{ p: [0, 0.14, 0], r: 0.022 }, { p: [Math.sin(a) * 0.16, 0.09, Math.cos(a) * 0.16], r: 0.02 }, { p: [Math.sin(a) * 0.25, 0.015, Math.cos(a) * 0.25], r: 0.018 }], 6); }
  g.mat('cloth', 0x8a7a62).tube([{ p: [0, 0.8, 0.01], rx: 0.15, ry: 0.11 }, { p: [0, 0.92, 0.01], rx: 0.175, ry: 0.13 }, { p: [0, 1.1, 0], rx: 0.125, ry: 0.095 }, { p: [0, 1.28, -0.015], rx: 0.165, ry: 0.13 }, { p: [0, 1.42, 0], rx: 0.185, ry: 0.1 }, { p: [0, 1.5, 0.005], rx: 0.09, ry: 0.07 }, { p: [0, 1.6, 0], rx: 0.05, ry: 0.05 }], 12).mat('wood', 0x3a281a, { wet: 0.5 }).ball(0, 1.62, 0, 0.055, 0.03, 0.055, 9, 5).ball(0, 1.665, 0, 0.018);
  g.mat('plain', 0x2a2018); for (let i = 0; i < 9; i++) g.box(0, 0.86 + i * 0.07, -0.142 + (i > 2 && i < 5 ? 0.035 : 0) + (i > 7 ? 0.03 : 0), 0.004, 0.03, 0.006); g.mat('plain', 0x9a8a3a).tube(Array.from({ length: 11 }, (_, i) => { const a = -1.9 + i * 0.38; return { p: [Math.sin(a) * 0.12, 1.47 - 0.24 * Math.max(0, Math.cos(a)) * 0.6, -Math.cos(a) * 0.12], r: 0.009 }; }), 4);
}
export const PIECES = {
  gnomes(g, r) { for (let i = 0; i < 6; i++) gnome(g, (i % 3 - 1) * 0.3 + r.range(-0.05, 0.05), 0, 0.22 - Math.floor(i / 3) * 0.36, r.range(-0.2, 0.2), r, r.range(1.1, 1.5)); },
  sheetsofa(g, r) { const q = r.range(0, 6); draped(g, [[0, 0.5, 0.42], [0.1, 0.49, 0.4], [0.42, 0.47, 0.38], [0.56, 0.45, 0.35], [0.6, 0.38, 0.3]], q); g.push().at(0, 0, 0.26).push(); draped(g, [[0.4, 0.47, 0.13], [0.6, 0.47, 0.13], [0.86, 0.455, 0.125], [0.92, 0.42, 0.11], [0.955, 0.34, 0.08], [0.97, 0.2, 0.04]], q); g.pop().pop(); },
  sheetlamp(g, r) { draped(g, [[0, 0.3, 0.3], [0.1, 0.27, 0.27], [0.8, 0.15, 0.15], [1.3, 0.13, 0.13], [1.42, 0.24, 0.24], [1.72, 0.2, 0.2], [1.78, 0.1, 0.1]], r.range(0, 6)); },
  sheetbox(g, r) { const y = r.range(1.3, 1.8); draped(g, [[0, 0.47, 0.36], [0.1, 0.45, 0.33], [y * 0.6, 0.43, 0.3], [y - 0.06, 0.42, 0.29], [y, 0.4, 0.27]], r.range(0, 6)); },
  // The agent did mention it came partly furnished.
  sheetperson(g, r) { draped(g, [[0.03, 0.34, 0.3], [0.12, 0.31, 0.27], [0.7, 0.24, 0.2], [1.2, 0.25, 0.17], [1.4, 0.235, 0.14], [1.48, 0.12, 0.105], [1.54, 0.105, 0.115], [1.64, 0.108, 0.125], [1.7, 0.095, 0.11], [1.745, 0.068, 0.08], [1.77, 0.03, 0.04]], r.range(0, 6), 0x8b877b); g.mat('plain', 0x1c1713, { wet: 0.7 }); for (const s of [-1, 1]) g.box(s * 0.1, 0.035, -0.32, 0.095, 0.07, 0.17); },
  easel(g, r) { g.mat('wood', 0x6a5434); for (const s of [-1, 1]) g.tube([{ p: [s * 0.34, 0, -0.14], r: 0.018 }, { p: [s * 0.05, 1.75, 0.1], r: 0.018 }], 5); g.tube([{ p: [0, 0, 0.42], r: 0.018 }, { p: [0, 1.7, 0.12], r: 0.018 }], 5).box(0, 0.72, -0.07, 0.7, 0.05, 0.08); g.at(0, 1.08, -0.05, Math.PI, 0.13).mat('plain', 0x8f8a7a).box(0, 0, 0, 0.62, 0.62, 0.025).mat('picture', 0x8c877c).quad([-0.29, -0.29, 0.014], [0.29, -0.29, 0.014], [0.29, 0.29, 0.014], [-0.29, 0.29, 0.014], [[0, 1], [1, 1], [1, 0], [0, 0]]).mat('plain', 0x8f8a7a).box(0.02, 0.18, 0.016, 0.56, 0.2, 0.002).at(0, 0, 0); g.mat('rust', 0x7a7a70).cyl(0.25, 0.79, -0.1, 0.04, 0.035, 0.09, 8); },
  supperchair(g, r) { g.at(0, 0, 0.06, r.range(-0.08, 0.08)); chairAt(g); g.at(0, 0, 0); },
  gunrack(g) { g.mat('wood', 0x3a2818, { wet: 0.2 }).box(0, 0.3, 0.3, 0.9, 0.6, 0.34).box(0, 1.25, 0.44, 0.9, 1.3, 0.04).box(0, 1.9, 0.36, 0.96, 0.05, 0.22).box(0, 1.2, 0.38, 0.86, 0.06, 0.1).box(-0.44, 1.25, 0.36, 0.04, 1.3, 0.2).box(0.44, 1.25, 0.36, 0.04, 1.3, 0.2); for (let i = 0; i < 5; i++) g.mat('plain', 0x120d09).box(-0.32 + i * 0.16, 1.2, 0.325, 0.05, 0.07, 0.01); },
  tins(g, r) { for (let j = 0; j < 9; j++) for (let i = 0; i < 6 - (j > 5 ? 2 : 0); i++) if (r.chance(0.9)) can(g, -0.36 + i * 0.13 + r.range(-0.015, 0.015), 0.058 + j * 0.112, 0.32 + r.range(-0.02, 0.02), r); for (let j = 0; j < 5; j++) for (let i = 0; i < 5 - j; i++) can(g, -0.3 + i * 0.14 + j * 0.06, 0.058 + j * 0.112, 0.14, r); for (let i = 0; i < 8; i++) can(g, r.range(-0.4, 0.4), 0.045, r.range(-0.4, 0.0), r, 1); },
  mattress(g, r) { g.at(0, 0.09, 0, 0.1).mat('cloth', 0x6a6250).box(0, 0, 0, 0.9, 0.17, 0.96).at(0.05, 0.2, -0.1, 0.3).mat('wool', 0x3f3a30).box(0, 0, 0, 0.7, 0.07, 0.5).at(-0.1, 0.22, 0.3, 0.15).mat('cloth', 0x7a725e).box(0, 0, 0, 0.45, 0.09, 0.25).at(0, 0, 0); g.mat('plain', 0xb5aa8c).cyl(0.4, 0.05, -0.44, 0.03, 0.04, 0.1, 7); },
  trunk(g) { g.mat('bark', 0x3a332b, { wet: 0.12 }).tube([{ p: [0, -0.1, 0], r: 0.58 }, { p: [0, 0.3, 0], r: 0.42 }, { p: [0, 1.0, 0], r: 0.33 }], 9, { caps: false }); },
  burnt(g, r) { g.mat('char', 0x2b2622); for (let i = 0; i < 5; i++) g.at(r.range(-0.25, 0.25), 0.3 + i * 0.08, 0.15 + r.range(-0.1, 0.1), r.range(-0.8, 0.8), r.range(-0.7, 0.7), r.range(-1.2, 1.2)).box(0, 0, 0, 0.12, r.range(0.6, 1.1), 0.09); g.at(0, 0, 0).box(-0.38, 0.75, 0.25, 0.07, 1.5, 0.3).box(0.38, 0.45, 0.25, 0.07, 0.9, 0.3).box(0, 0.4, 0.38, 0.75, 0.8, 0.03); },
  burntsofa(g, r) { g.mat('char', 0x26221f).box(0, 0.2, 0, 0.95, 0.2, 0.66).box(0, 0.5, 0.3, 0.95, 0.5, 0.12); g.mat('rust', 0x3a342e); for (let i = 0; i < 10; i++) { const x = -0.38 + (i % 5) * 0.19, z = -0.15 + Math.floor(i / 5) * 0.24; g.tube(Array.from({ length: 13 }, (_, k) => ({ p: [x + Math.cos(k * 1.3) * 0.05, 0.3 + k * 0.014, z + Math.sin(k * 1.3) * 0.05], r: 0.005 })), 3, { caps: false }); } },
  burntbed(g) { g.mat('rust', 0x2a2522); for (const [z, h] of [[0.47, 1.1], [-0.47, 0.75]]) { for (let i = 0; i < 6; i++) g.cyl(-0.4 + i * 0.16, h / 2, z, 0.014, 0.014, h, 5); g.cyl(0, h, z, 0.02, 0.02, 0.86, 6, 'x'); } for (let i = 0; i < 7; i++) g.cyl(0, 0.34, -0.42 + i * 0.14, 0.008, 0.008, 0.84, 4, 'x'); for (let i = 0; i < 5; i++) g.cyl(-0.34 + i * 0.17, 0.34, 0, 0.008, 0.008, 0.92, 4, 'z'); },
  dummy() {},
  shrine(g) { g.mat('wood', 0x3a2818, { wet: 0.3 }).cyl(0, 0.2, 0, 0.2, 0.24, 0.4, 10).cyl(0, 0.72, 0, 0.1, 0.12, 0.7, 10).cyl(0, 1.06, 0, 0.26, 0.2, 0.05, 12); g.mat('cloth', 0x5a1f22).box(0, 1.09, 0, 0.44, 0.012, 0.36).box(0, 0.98, -0.18, 0.44, 0.22, 0.01).box(0, 0.98, 0.18, 0.44, 0.22, 0.01);
    g.mat('plain', 0x9aa0a2, { wet: 1.2 }).tube([{ p: [-0.14, 1.19, 0], rx: 0.1, ry: 0.075 }, { p: [0.14, 1.19, 0], rx: 0.1, ry: 0.075 }], 12).box(0, 1.17, 0, 0.3, 0.14, 0.15).mat('plain', 0x15130f).box(0, 1.292, -0.035, 0.2, 0.004, 0.025).box(0, 1.292, 0.035, 0.2, 0.004, 0.025).box(0.165, 1.2, 0, 0.03, 0.02, 0.05).box(0, 1.105, 0, 0.3, 0.02, 0.16); g.mat('wool', 0x8a5a2c).box(0, 1.335, -0.035, 0.17, 0.12, 0.018).box(0.004, 1.325, 0.035, 0.17, 0.12, 0.018); g.mat('plain', 0x14130f, { wet: 0.4 }).tube([{ p: [0, 1.12, 0.08], r: 0.007 }, { p: [0.05, 0.9, 0.22], r: 0.007 }, { p: [0.1, 0.3, 0.26], r: 0.007 }, { p: [0.12, 0.03, 0.35], r: 0.007 }], 5); },
  kneeler(g, r) { g.mat('cloth', r.pick([0x5a1f22, 0x4a2a3a, 0x3a3a4a])).at(0, 0.07, -0.05, r.range(-0.2, 0.2)).box(0, 0, 0, 0.5, 0.13, 0.36).at(0, 0, 0); g.mat('plain', 0x8a5a2c).box(0.1, 0.145, -0.05, 0.13, 0.015, 0.13).mat('plain', 0xa39c8c, { wet: 0.5 }).cyl(0.1, 0.137, -0.05, 0.1, 0.1, 0.006, 12); },
  partychair(g, r) { g.at(0, 0, 0, r.range(-0.25, 0.25)); chairAt(g); if (r.chance(0.6)) hat(g, 0, 0.47, 0, r.pick(BALLOON), r.range(-0.2, 0.2)); else { balloon(g, 0.17, 1.62, 0.19, r.pick(BALLOON)); string(g, 0.17, 0.9, 1.45, 0.19); } g.at(0, 0, 0); },
  toybox(g, r) { g.mat('wood', 0x5a6b6a).box(0, 0.24, 0.12, 0.8, 0.44, 0.5); g.at(0, 0.46, 0.36, 0, 0.9).box(0, 0.24, 0, 0.8, 0.48, 0.03).at(0, 0, 0); for (let i = 0; i < 6; i++) g.mat('plain', r.pick(BALLOON), { wet: 0.4 }).at(r.range(-0.28, 0.28), 0.47, r.range(-0.05, 0.25), r.range(0, 3), r.range(-0.5, 0.5)).box(0, 0, 0, 0.13, 0.13, 0.13); g.at(0, 0, 0); g.mat('wool', 0x6a4c30).ball(-0.3, 0.12, -0.28, 0.11, 0.13, 0.1).ball(-0.3, 0.3, -0.28, 0.085).ball(-0.37, 0.375, -0.28, 0.03).ball(-0.23, 0.375, -0.28, 0.03).mat('plain', 0x0a0908).ball(-0.33, 0.315, -0.36, 0.011).ball(-0.27, 0.315, -0.36, 0.011); }
};

const TALL = new Set(['wardrobe', 'clock', 'shelf', 'stove', 'sheetperson', 'sheetbox', 'dummy', 'burnt', 'gunrack', 'tins', 'easel']);
export function dress(h, g, t, r) {
  const draw = DRESS[h.story]; if (!draw) return [];
  const lights = [], o = h.openings.find(o => o.kind === 'front'), inX = (x, z) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1;
  const out = o.axis === 'x' ? (inX(o.x, o.z + 0.5) ? -1 : 1) : (inX(o.x + 0.5, o.z) ? -1 : 1), near = (x, z) => h.furniture.find(f => Math.abs(f.x - x) < 0.6 && Math.abs(f.z - z) < 0.6);
  // Every metre of bare wall in a room, seen from inside it. d: how far from the front door.
  const roomOf = (x, z) => { let u, v; if (h.rot === 0) { u = x - h.x0; v = z - h.z0; } else if (h.rot === 1) { u = z - h.z0; v = h.D - (x - h.x0); } else if (h.rot === 2) { u = h.W - (x - h.x0); v = h.D - (z - h.z0); } else { u = h.W - (z - h.z0); v = x - h.x0; } if (h.flip) u = h.W - u; return h.roomOf(u, v); };
  const faces = []; for (const w of h.walls) for (const s of [1, -1]) { const nx = w.axis === 'z' ? s : 0, nz = w.axis === 'x' ? s : 0, x = w.x + nx * 0.5, z = w.z + nz * 0.5; if (!inX(x, z)) continue; const f = near(x, z); faces.push({ x: w.x + nx * 0.115, z: w.z + nz * 0.115, nx, nz, yaw: Math.atan2(nx, nz), room: roomOf(x, z), bare: !f || !TALL.has(f.kind), clear: !f, d: Math.hypot(w.x - o.x, w.z - o.z) }); }
  draw({ h, g, t, r, lights, walls: room => faces.filter(f => f.room === room), door: { x: o.x, z: o.z, yaw: o.axis === 'x' ? (out > 0 ? 0 : Math.PI) : (out > 0 ? Math.PI / 2 : -Math.PI / 2) }, table: h.furniture.find(f => f.kind === 'table'), all: kind => h.furniture.filter(f => f.kind === kind), floor: h.free.filter(([u, v]) => !h.keep.has(u + ',' + v)).map(([u, v]) => ({ ...h.centre(u, v), room: h.roomOf(u, v) })) });
  g.at(0, 0, 0); t.at(0, 0, 0); g.shade = t.shade = null; return lights;
}
