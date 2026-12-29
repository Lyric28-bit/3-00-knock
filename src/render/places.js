// The places people steer by, and the junk along the tracks. Each is drawn in its own
// space, front towards +z, and stood where src/sim/places.js put it. In fog a place is a
// light and a noise long before it is a shape, so every one has a glow of its own.
import * as THREE from 'three';
import { rng, clamp } from '../rng.js';
import { BEATS, beat, placePoint, placeLocal } from '../sim/places.js';
import { Geo, GLOW, Near, U, kit, meshOf } from './gfx.js';

const TAU = Math.PI * 2, CONCRETE = 0x55544e, STEEL = 0x4a4d4c, RED = 0x7c2a22, CREAM = 0xa39a84;
const clock = () => performance.now() / 1000;
// A slab of ground with its colour broken up.
function pad(g, r, x0, z0, x1, z1, y, step = 2) { for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) { const a = Math.min(x + step, x1), b = Math.min(z + step, z1), s = g.size, k = r.range(0.78, 1.12); g.quad([x, y, b], [a, y, b], [a, y, z], [x, y, z], [[x / s, -b / s], [a / s, -b / s], [a / s, -z / s], [x / s, -z / s]], k); } }
const rod = (g, a, b, r0, r1 = r0, n = 6) => g.tube([{ p: a, r: r0 }, { p: b, r: r1 }], n);
const rope = (g, a, b, sag, r = 0.012, n = 8) => g.tube(Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k], r }; }), 5);

// g: solid. t: cut out (words, leaves, cloth). Returns the bits that move: { g, t, at }.
const build = {
  petrol(g, t, r) {
    g.jitter = 0.03; g.mat('plaster', CONCRETE, { wet: 0.35 }); pad(g, r, -6.4, -3, 6.4, 5.4, 0.03);
    g.mat('plain', 0x0b0b0c, { wet: 1.4 }); for (const [x, z, a, b] of [[-1.4, 2.6, 0.9, 0.5], [3.7, 2.4, 0.6, 0.8], [0.8, -0.8, 1.1, 0.4]]) { for (let i = 0; i < 14; i++) { const p = q => { const w = q / 14 * TAU, k = 0.85 + 0.25 * Math.sin(w * 3 + x); return [x + Math.cos(w) * a * k, 0.036, z + Math.sin(w) * b * k]; }; g.tri([x, 0.036, z], p(i + 1), p(i)); } }
    // The shop
    g.shade = (x, y) => (y < 0.35 ? 0.55 : y > 2.5 ? 0.75 : 1); g.mat('plaster', 0x8d8874).box(-3.5, 1.5, -5.9, 5, 3, 0.2).box(-5.9, 1.5, -4.5, 0.2, 3, 3).box(-1.1, 1.5, -4.5, 0.2, 3, 3);
    g.box(-5.2, 1.5, -3.1, 1.6, 3, 0.2).box(-1.35, 1.5, -3.1, 0.7, 3, 0.2).box(-3.05, 0.45, -3.1, 2.7, 0.9, 0.2).box(-3.05, 2.65, -3.1, 2.7, 0.7, 0.2); g.shade = null;
    g.mat('plain', RED).box(-3.5, 0.62, -2.985, 5.02, 0.16, 0.03).box(-6.01, 0.62, -4.5, 0.03, 0.16, 3).box(-0.985, 0.62, -4.5, 0.03, 0.16, 3);
    g.mat('plain', 0x53706a, { wet: 1, glow: 'tube' }); g.shade = () => 0.2; g.box(-3.05, 1.6, -3.14, 2.7, 1.4, 0.02); g.shade = null;
    g.mat('plain', 0x0e0f0f); for (let i = 0; i < 9; i++) g.box(-4.2 + i * 0.29, 1.06 + (i % 3) * 0.05, -3.09, 0.16, 0.3 + (i * 7 % 5) * 0.05, 0.02); g.box(-3.05, 1.62, -3.09, 2.7, 0.03, 0.02);
    g.mat('rust', 0x6a6c68, { wet: 0.4 }); for (let i = 0; i < 6; i++) g.box(-3.05, 2.28 - i * 0.075, -3.0, 2.74, 0.07, 0.04 + (i % 2) * 0.015);        // the shutter, given up part way
    g.mat('rust', 0x5a5d58).box(-3.05, 0.9, -2.99, 2.9, 0.06, 0.1).box(-4.42, 1.6, -3, 0.05, 1.4, 0.06).box(-1.68, 1.6, -3, 0.05, 1.4, 0.06);
    g.mat('wood', 0x4f5a50, { wet: 0.2 }).box(-5.2, 1.05, -2.98, 0.92, 2.06, 0.05); g.mat('plain', 0x2a3634, { wet: 1 }).box(-5.2, 1.45, -2.95, 0.6, 0.9, 0.02); g.mat('rust', 0x8a8674, { wet: 0.8 }).box(-4.85, 1.0, -2.93, 0.04, 0.24, 0.05);
    g.mat('plain', 0xb8b09a).at(-5.2, 1.5, -2.93, 0, 0, -0.06).box(0, 0, 0, 0.56, 0.2, 0.01); t.at(-5.2, 1.5, -2.92, 0, 0, -0.06).word('BACK IN 5 MINUTES', 0, -0.055, 0.11, 0x7a1f1a, 0.6).at(0, 0, 0); g.at(0, 0, 0);
    g.mat('rust', 0x4c4a44).box(-3.5, 3.08, -4.5, 5.5, 0.18, 3.5).mat('plain', RED).box(-3.5, 3.1, -2.72, 5.5, 0.3, 0.05); g.mat('rust', 0x55584f).box(-2, 3.5, -5, 0.8, 0.6, 0.7);
    // Ice nobody will ever buy, and some drums
    g.mat('rust', 0x8d948f, { wet: 0.3 }).box(2, 0.55, -4.5, 1.9, 1.1, 0.8).mat('rust', 0x74807d, { wet: 0.5 }).box(2, 1.13, -4.5, 1.96, 0.08, 0.86).mat('plain', 0x35505a).box(2, 0.62, -4.09, 1.5, 0.4, 0.02);
    for (const [x, z, a] of [[5.5, -5.5, 0], [5.0, -4.9, 0.3]]) g.at(x, 0, z, a).mat('rust', 0x5a3a2a, { wet: 0.2 }).tube([{ p: [0, 0, 0], r: 0.29 }, { p: [0, 0.3, 0], r: 0.3 }, { p: [0, 0.31, 0], r: 0.285 }, { p: [0, 0.6, 0], r: 0.3 }, { p: [0, 0.88, 0], r: 0.29 }], 12); g.at(0, 0, 0);
    // The canopy
    for (const x of [-4.5, 4.5]) { g.mat('plaster', 0x7d7c70).box(x, 2.0, 1.5, 0.3, 4, 0.3, 'yY').mat('plaster', CONCRETE).box(x, 0.16, 1.5, 0.7, 0.32, 0.7); g.mat('plain', RED).box(x, 1.1, 1.5, 0.32, 0.35, 0.32, 'yY'); }
    g.mat('plaster', 0x86857a).box(0, 4.05, 1.5, 11.4, 0.12, 6.4); g.mat('rust', 0x55564f); for (let i = -4; i <= 4; i++) g.box(i * 1.25, 3.97, 1.5, 0.05, 0.05, 6.3); for (const [x, z, w, d] of [[0, 4.72, 11.5, 0.08], [0, -1.72, 11.5, 0.08], [5.72, 1.5, 0.08, 6.5], [-5.72, 1.5, 0.08, 6.5]]) { g.mat('plaster', CREAM, { wet: 0.2 }).box(x, 4.28, z, w, 0.62, d); g.mat('plain', RED).box(x, 4.03, z, w + 0.02, 0.13, d + 0.02); }
    for (const [x, z, a] of [[-3, 0.2, 0], [-3, 2.9, 0], [3, 0.2, 0], [3, 2.9, 0.34]]) { g.at(x, a ? 3.62 : 3.94, z, 0, 0, a).mat('rust', 0x77786f).box(0, 0, 0, 1.7, 0.08, 0.22); g.mat('plain', a ? 0x3f4745 : 0xb9c9c2, { glow: 'tube' }).cyl(0, -0.07, 0, 0.032, 0.032, 1.55, 7, 'x'); } g.at(0, 0, 0); rod(g.mat('plain', 0x141414), [2.25, 4, 2.9], [2.2, 3.35, 2.9], 0.01);
    t.at(0, 0, 4.775).word('LAST PETROL', 0, 4.1, 0.48, 0x6a1c16, 1.5).at(0, 0, 0);
    // Pumps. One hose has been left where it fell.
    for (const x of [-2.5, 2.5]) {
      g.mat('plaster', 0x67665e).box(x, 0.09, 1.5, 1.3, 0.18, 0.9); g.mat('rust', x < 0 ? 0x8c3a2e : 0x7f7a66, { wet: 0.35 }).box(x, 0.85, 1.5, 0.66, 1.36, 0.42).box(x, 1.62, 1.5, 0.72, 0.2, 0.46); g.mat('plain', 0xc9c2ac, { glow: 'tube' }); g.shade = () => 0.32; g.box(x, 1.3, 1.725, 0.5, 0.34, 0.02).box(x, 1.3, 1.275, 0.5, 0.34, 0.02); g.shade = null;
      g.mat('plain', 0x141210); for (const s of [1, -1]) { for (let i = 0; i < 3; i++) g.box(x - 0.14 + i * 0.14, 1.36, 1.5 + s * 0.237, 0.09, 0.12, 0.008); g.box(x, 1.22, 1.5 + s * 0.237, 0.36, 0.03, 0.008); }
      g.mat('plain', 0x8a5a44, { glow: 'tubeRed', wet: 0.6 }).cyl(x, 1.77, 1.5, 0.12, 0.12, 0.1, 10).ball(x, 2.02, 1.5, 0.23, 0.23, 0.1, 14, 8); g.mat('rust', 0x3a3a38).box(x + 0.36, 1.05, 1.5, 0.08, 0.3, 0.16);
      g.mat('plain', 0x121212, { wet: 0.6 }); if (x < 0) { rope(g, [x + 0.36, 1.5, 1.6], [x + 0.42, 1.0, 1.6], 0.45, 0.022); g.mat('rust', 0x6a6a66, { wet: 0.7 }).at(x + 0.43, 1.05, 1.62, 0, 0.5).box(0, 0, 0, 0.05, 0.22, 0.06).at(0, 0, 0); }
      else { g.tube([[0.36, 1.5, 1.6], [0.62, 0.7, 1.8], [0.7, 0.07, 2.1], [0.4, 0.06, 2.9], [0.9, 0.06, 3.5], [1.7, 0.06, 3.6], [1.9, 0.06, 4.3]].map(p => ({ p: [x + p[0], p[1], p[2]], r: 0.022 })), 6); g.mat('rust', 0x6a6a66, { wet: 0.7 }).at(x + 1.92, 0.08, 4.42, 0.2).box(0, 0, 0, 0.06, 0.05, 0.26).at(0, 0, 0); }
    }
    // The sign you see from the road
    g.mat('rust', STEEL).box(5.25, 3.1, 5.5, 0.12, 6.2, 0.14, 'y').box(5.95, 3.1, 5.5, 0.12, 6.2, 0.14, 'y'); for (const [y, h, w, glow, col] of [[6.35, 1.1, 2.3, 'tubeRed', 0x9a2a1c], [5.2, 0.9, 1.9, 'tube', 0x93a59c], [4.25, 0.8, 1.9, 'tube', 0x93a59c]]) { g.mat('rust', 0x35332e).box(5.6, y, 5.5, w + 0.12, h + 0.12, 0.3); g.mat('plain', col, { glow, wet: 0.4 }); g.shade = () => 0.5; g.box(5.6, y, 5.66, w, h, 0.02).box(5.6, y, 5.34, w, h, 0.02); g.shade = null; }
    for (const s of [1, -1]) { const p = (w, x, y, h, c, k) => t.at(5.6 + s * x, 0, 5.5 + s * 0.175, s > 0 ? 0 : Math.PI).word(w, 0, y, h, c, k); p('PETROL', 0, 6.0, 0.68, 0x160706, 1.9); p('UNLEADED', -0.36, 5.02, 0.36, 0x141210, 0.8); p('3.00', 0.56, 4.94, 0.5, 0x7a1512, 0.55); p('DIESEL', -0.4, 4.07, 0.36, 0x141210, 0.8); p('30.0', 0.56, 3.99, 0.5, 0x7a1512, 0.55); } t.at(0, 0, 0);
    return [];
  },
  playground(g, t, r) {
    g.jitter = 0.05; g.mat('dirt', 0x5f5040, { wet: 0.15 }); pad(g, r, -6.6, -6, -0.6, -1.2, 0.025, 1.5); pad(g, r, 2.2, -5.6, 4.8, 0.4, 0.025, 1.3); g.mat('plaster', 0x4c4b45, { wet: 0.3 }); pad(g, r, -0.75, 0.6, 0.75, 6.8, 0.028, 1.55);
    // Swings: one hanging still with a bear on it, one not (see below)
    g.mat('rust', 0x6f8a94, { wet: 0.4 }); for (const x of [-5.5, -1.5]) { rod(g, [x, 2.55, -3.5], [x + (x < -3 ? -0.15 : 0.15), 0, -4.45], 0.045); rod(g, [x, 2.55, -3.5], [x + (x < -3 ? -0.15 : 0.15), 0, -2.55], 0.045); rod(g, [x, 1.0, -4.08], [x, 1.0, -2.92], 0.03); } rod(g, [-5.7, 2.55, -3.5], [-1.3, 2.55, -3.5], 0.05, 0.05, 8);
    swing(g, -2.5, 0, -3.5, 2.5); bear(g, -2.5, 0.52, -3.52, 0);
    // The slide
    g.mat('rust', 0xa8863a, { wet: 0.3 }); for (const x of [3.18, 3.82]) { rod(g, [x, 0, -4.95], [x, 2.7, -4.35], 0.035); rod(g, [x, 2.7, -4.35], [x, 2.35, -3.6], 0.03); rod(g, [x, 1.75, -3.75], [x, 0, -3.65], 0.035); } for (let i = 0; i < 7; i++) rod(g, [3.18, 0.25 + i * 0.25, -4.9 + i * 0.056], [3.82, 0.25 + i * 0.25, -4.9 + i * 0.056], 0.02); g.box(3.5, 1.8, -4.05, 0.62, 0.05, 0.7);
    g.mat('rust', 0x8a9296, { wet: 1 }); const chute = [[1.82, -3.72], [1.7, -3.4], [1.05, -2.55], [0.5, -1.85], [0.3, -1.35], [0.27, -1.0]]; for (let i = 0; i + 1 < chute.length; i++) { const [a, z0] = chute[i], [b, z1] = chute[i + 1]; g.quad([3.2, b, z1], [3.8, b, z1], [3.8, a, z0], [3.2, a, z0]).quad([3.2, a, z0], [3.8, a, z0], [3.8, b, z1], [3.2, b, z1]); for (const x of [3.2, 3.8]) rod(g, [x, a + 0.1, z0], [x, b + 0.1, z1], 0.035); } g.mat('rust', 0x7a6a34); for (const x of [3.25, 3.75]) rod(g, [x, 0.28, -1.2], [x, 0, -1.2], 0.03);
    // See-saw stand, lamp, sign
    g.mat('rust', 0x5a4a3a); for (const z of [3.3, 3.7]) { rod(g, [3.75, 0, z], [4, 0.52, z], 0.035); rod(g, [4.25, 0, z], [4, 0.52, z], 0.035); } rod(g, [4, 0.5, 3.25], [4, 0.5, 3.75], 0.03);
    g.mat('rust', 0x2f3230, { wet: 0.4 }).tube([{ p: [1.5, 0, -5.5], r: 0.13 }, { p: [1.5, 0.5, -5.5], r: 0.08 }, { p: [1.5, 0.55, -5.5], r: 0.055 }, { p: [1.5, 3.9, -5.5], r: 0.045 }, { p: [1.38, 4.3, -5.35], r: 0.04 }, { p: [1.0, 4.45, -4.95], r: 0.035 }], 8).at(0.92, 4.4, -4.87, -0.75).box(0, 0.03, 0, 0.3, 0.1, 0.62).at(0, 0, 0); g.mat('plain', 0xb9c08a, { glow: 'park' }).at(0.92, 4.36, -4.87, -0.75).box(0, 0, 0, 0.22, 0.05, 0.5).at(0, 0, 0);
    g.mat('wood', 0x4c4538).box(-1.9, 0.75, 5.9, 0.09, 1.5, 0.09, 'y').at(-1.9, 1.35, 5.96, 0.1, 0, 0.05).mat('wood', 0x7f7a62).box(0, 0, 0, 1.15, 0.34, 0.03).at(0, 0, 0); t.at(-1.9, 1.35, 5.98, 0.1, 0, 0.05).word('UNDER 12s ONLY', 0, -0.09, 0.19, 0x2a3a30, 0.72).at(0, 0, 0);
    // Hopscotch. Somebody could only count to three.
    const chalk = 0x9f9c90, sq = (x, z, n) => { for (const [a, b, w, d] of [[0, -0.27, 0.54, 0.025], [0, 0.27, 0.54, 0.025], [-0.27, 0, 0.025, 0.54], [0.27, 0, 0.025, 0.54]]) g.mat('plain', chalk).box(x + a, 0.034, z + b, w, 0.004, d, 'y'); t.at(x, 0.042, z + 0.17, 0, -Math.PI / 2).word(n, 0, 0, 0.34, chalk, 0.9).at(0, 0, 0); };
    sq(0, 5.9, '1'); sq(0, 5.34, '2'); sq(-0.28, 4.78, '3'); sq(0.28, 4.78, '3'); sq(0, 4.22, '3'); sq(-0.28, 3.66, '3'); sq(0.28, 3.66, '3'); sq(0, 3.1, '3');
    const s = new Geo(), w = new Geo(), p = new Geo(); s.jitter = 0; swing(s, 0, 0, 0, 0);
    w.mat('rust', 0x7a3a2c, { wet: 0.3 }).cyl(0, 0.22, 0, 1.05, 1.05, 0.05, 18).mat('rust', 0x5a5d58, { wet: 0.4 }).cyl(0, 0.12, 0, 0.12, 0.09, 0.24, 8).cyl(0, 0.62, 0, 0.05, 0.05, 0.8, 7); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), q = Math.sin(a); w.tube([{ p: [0, 1.0, 0], r: 0.022 }, { p: [c * 0.8, 0.95, q * 0.8], r: 0.022 }, { p: [c * 0.98, 0.82, q * 0.98], r: 0.022 }, { p: [c * 0.98, 0.24, q * 0.98], r: 0.022 }], 5); }
    p.mat('wood', 0x6a5a3c).box(0, 0.04, 0, 3.7, 0.06, 0.26); for (const x of [-1.72, 1.72]) p.mat('rust', 0x7a3a2c).box(x, 0.09, 0, 0.36, 0.05, 0.3).mat('rust', 0x5a5d58, { wet: 0.4 }).tube([{ p: [x * 0.84, 0.05, -0.12], r: 0.016 }, { p: [x * 0.84, 0.33, -0.12], r: 0.016 }, { p: [x * 0.84, 0.33, 0.12], r: 0.016 }, { p: [x * 0.84, 0.05, 0.12], r: 0.016 }], 5);
    return [{ g: s, at: [-4.5, 2.55, -3.5], move: (o, t) => { o.rotation.x = 0.44 * Math.sin(t / BEATS.playground.every * TAU); } },
      { g: w, at: [-3, 0, 3], move: (o, t) => { o.rotation.y = t * 0.22 + 0.5 * Math.sin(t * 0.13); } },
      // It tips the other way now and then, but not while you are close enough to see what is on it.
      { g: p, at: [4, 0.52, 3.5], move: (o, t, d, dt) => { const m = o.userData; if (m.side === undefined) { m.side = 1; m.a = 0.26; } if (d > 7 && Math.floor(t / 9) !== m.n) { m.n = Math.floor(t / 9); m.side = m.n & 1 ? 1 : -1; } m.a += clamp(m.side * 0.26 - m.a, -dt * 0.35, dt * 0.35); o.rotation.z = m.a; } }];
  },

  chook(g, t, r) {
    g.jitter = 0.04; g.mat('plaster', CONCRETE, { wet: 0.3 }); pad(g, r, -3.2, -2.2, 3.2, 2.4, 0.03);
    // Fibreglass over wire, forty years in the rain
    const stain = (x, y, z) => (0.62 + 0.38 * clamp((y - 2.3) / 1.5, 0, 1)) * (0.86 + 0.14 * Math.sin(x * 7 + z * 3) * Math.sin(y * 1.3)); g.shade = stain; g.mat('plaster', 0xaaa391, { wet: 0.12 });
    g.tube([{ p: [0, 5.35, -2.75], rx: 0.25, ry: 0.2 }, { p: [0, 4.95, -2.4], rx: 0.7, ry: 0.6 }, { p: [0, 4.35, -1.6], rx: 1.25, ry: 1.2 }, { p: [0, 4.0, -0.5], rx: 1.55, ry: 1.55 }, { p: [0, 4.0, 0.5], rx: 1.55, ry: 1.6 }, { p: [0, 4.35, 1.35], rx: 1.32, ry: 1.35 }, { p: [0, 5.0, 1.8], rx: 1.0, ry: 0.95 }, { p: [0, 5.75, 1.9], rx: 0.74, ry: 0.72 }, { p: [0, 6.35, 1.9], rx: 0.62, ry: 0.6 }], 16);
    for (const s of [1, -1]) { for (let i = 0; i < 4; i++) g.at(s * (1.42 - i * 0.02), 4.25 - i * 0.3, 0.1 - i * 0.22, 0, -0.25).ball(0, 0, 0, 0.22 - i * 0.02, 0.34, 1.15 - i * 0.12, 8, 6); g.at(0, 0, 0); }
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.26, l = 2.3 - Math.abs(i - 3) * 0.22; g.mat('plaster', i & 1 ? 0x8f897a : 0xa49d8b, { wet: 0.12 }).at(Math.sin(a) * 0.35, 4.9, -2.3, 0, 0, -a).tube([{ p: [0, 0, 0], rx: 0.2, ry: 0.1 }, { p: [0, l * 0.45, -0.75], rx: 0.33, ry: 0.07 }, { p: [0, l * 0.85, -1.05], rx: 0.3, ry: 0.06 }, { p: [0, l * 1.05, -0.85], rx: 0.08, ry: 0.04 }], 8); } g.at(0, 0, 0);
    g.shade = null; for (const s of [1, -1]) { g.mat('plaster', 0x9b9482).tube([{ p: [s * 0.85, 3.4, 0], r: 0.72 }, { p: [s * 1.2, 2.5, 0.05], r: 0.44 }, { p: [s * 1.42, 1.95, 0], r: 0.24 }], 10); g.mat('rust', 0x9a7a2c, { wet: 0.2 }).tube([{ p: [s * 1.4, 2.1, 0], r: 0.17 }, { p: [s * 1.5, 1.1, -0.1], r: 0.15 }, { p: [s * 1.5, 0.2, 0], r: 0.19 }], 9);
      for (const [a, l] of [[0, 1.0], [0.55, 0.85], [-0.55, 0.85], [Math.PI, 0.6]]) g.tube([{ p: [s * 1.5, 0.25, 0], r: 0.15 }, { p: [s * 1.5 + Math.sin(a) * l * 0.6, 0.2, Math.cos(a) * l * 0.6], r: 0.12 }, { p: [s * 1.5 + Math.sin(a) * l, 0.05, Math.cos(a) * l], r: 0.03 }], 7); for (let i = 0; i < 4; i++) g.mat('rust', 0x3f3d38).cyl(s * 1.5 + (i & 1 ? 0.3 : -0.3), 0.06, i & 2 ? 0.36 : -0.36, 0.05, 0.05, 0.08, 6); }
    // The way up inside it, for changing the bulbs
    g.mat('plain', 0x050505).at(0, 3.0, 1.32, 0, 0.85).box(0, 0, 0, 0.62, 0.85, 0.14).mat('rust', 0x6a675c).box(0.36, 0, 0.02, 0.06, 0.95, 0.16).box(-0.36, 0, 0.02, 0.06, 0.95, 0.16).at(0, 0, 0); g.mat('rust', 0x4c4a44); for (const x of [-0.17, 0.17]) rod(g, [x, 2.85, 1.25], [x, 1.35, 1.7], 0.02); for (let i = 0; i < 5; i++) rod(g, [-0.17, 2.6 - i * 0.28, 1.33 + i * 0.083], [0.17, 2.6 - i * 0.28, 1.33 + i * 0.083], 0.016);
    // Its sign
    for (const x of [3.7, 6.2]) g.mat('wood', 0x4a4236).box(x, 1.45, 4.5, 0.16, 2.9, 0.16, 'y'); g.mat('wood', 0x7f3a26, { wet: 0.2 }); for (let i = 0; i < 4; i++) g.box(4.95, 1.92 + i * 0.27, 4.61, 3.1, 0.26, 0.05); t.at(4.95, 0, 4.65).word('THE BIG CHOOK', 0, 2.04, 0.68, 0xc9b67a, 0.55).at(0, 0, 0); g.at(4.75, 1.42, 4.62, 0, 0, 0.13).mat('wood', 0x8d876f).box(0, 0, 0, 1.7, 0.34, 0.03); t.at(4.75, 1.42, 4.65, 0, 0, 0.13).word('GIFT SHOP SHUT', 0, -0.11, 0.23, 0x3a1a14, 0.86).at(0, 0, 0); g.at(0, 0, 0);
    // What it laid, from the inside out
    g.at(-4, 0, 4, 0.5); g.mat('litter', 0x7a6a3c); for (let i = 0; i < 34; i++) { const a = r.range(0, TAU), q = r.range(0.6, 1.05); g.mat('wood', r.pick([0x7a683a, 0x6a5a34, 0x8a7644])).push().at(Math.cos(a) * q, r.range(0.05, 0.22), Math.sin(a) * q, a + 1.57 + r.range(-0.5, 0.5), r.range(-0.3, 0.3)).box(0, 0, 0, 0.035, 0.035, r.range(0.6, 1.1)).pop(); }
    g.at(-4, 0.08, 4, 0.4, 0.12); g.mat('plaster', 0xb3a68e, { wet: 0.5 }); g.tube([{ p: [0, 0, 0], r: 0.3 }, { p: [0, 0.18, 0], r: 0.56 }, { p: [0, 0.5, 0], r: 0.7 }, { p: [0, 0.8, 0], r: 0.66 }], 12, { caps: false }).tube([{ p: [0, 0.02, 0], r: 0.27, k: 0.2 }, { p: [0, 0.18, 0], r: 0.53, k: 0.25 }, { p: [0, 0.5, 0], r: 0.67, k: 0.35 }, { p: [0, 0.8, 0], r: 0.63, k: 0.6 }], 12, { caps: false, inside: true }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU, h = 0.12 + 0.34 * Math.abs(Math.sin(i * 2.3)), p = (w, y, q) => [Math.cos(w) * q, y, Math.sin(w) * q]; g.tri(p(b, 0.8, 0.66), p(a, 0.8, 0.66), p((a + b) / 2, 0.8 + h, 0.6)).tri(p(a, 0.8, 0.65), p(b, 0.8, 0.65), p((a + b) / 2, 0.8 + h, 0.59)); }
    g.at(-2.9, 0.1, 4.9, 1, 2.0).ball(0, 0, 0, 0.3, 0.1, 0.36, 8, 4).at(0, 0, 0);
    for (const x of [-2.4, 2.6]) { g.at(x, 0.16, 4.4, x < 0 ? -0.5 : 0.5, 0.75).mat('rust', 0x35352f).box(0, 0, 0, 0.44, 0.3, 0.2).mat('plain', 0xb5b3a4, { glow: x < 0 ? undefined : 'flood', wet: 0.8 }).box(0, 0, -0.105, 0.38, 0.24, 0.015).at(0, 0, 0); }
    const h = new Geo(); h.jitter = 0.03; h.mat('plaster', 0xaaa391, { wet: 0.12 }).tube([{ p: [0, -0.15, 0], rx: 0.62, ry: 0.6, k: 0.6 }, { p: [0, 0.35, 0.02], rx: 0.55, ry: 0.55 }, { p: [0, 0.8, 0.12], rx: 0.6, ry: 0.68 }, { p: [0, 1.15, 0.14], rx: 0.52, ry: 0.6 }, { p: [0, 1.42, 0.08], rx: 0.22, ry: 0.28 }], 14);
    h.mat('rust', 0xb08a34, { wet: 0.25 }).tube([{ p: [0, 0.92, 0.6], rx: 0.27, ry: 0.17 }, { p: [0, 0.88, 1.0], rx: 0.17, ry: 0.11 }, { p: [0, 0.72, 1.36], rx: 0.03, ry: 0.03 }], 8).tube([{ p: [0, 0.68, 0.6], rx: 0.23, ry: 0.1 }, { p: [0, 0.52, 0.95], rx: 0.13, ry: 0.07 }, { p: [0, 0.44, 1.18], rx: 0.03, ry: 0.02 }], 8);
    h.mat('plaster', 0x8a2a20, { wet: 0.2 }); for (const [z, y, q] of [[0.55, 1.42, 0.17], [0.3, 1.62, 0.22], [0.02, 1.68, 0.24], [-0.24, 1.58, 0.21], [-0.44, 1.38, 0.17]]) h.ball(0, y, z, 0.09, q, q, 7, 5); for (const s of [1, -1]) h.at(s * 0.13, 0.42, 0.68, 0, 0.1).ball(0, 0, 0, 0.1, 0.27, 0.13, 7, 5); h.at(0, 0, 0);
    h.mat('plain', 0x1a1613).ball(0.55, 1.03, 0.36, 0.12, 0.2, 0.2, 9, 6).ball(-0.55, 1.03, 0.36, 0.12, 0.2, 0.2, 9, 6); h.mat('plain', 0xb02a1a, { glow: 'eye', wet: 1 }).ball(0.63, 1.03, 0.39, 0.08, 0.12, 0.12, 9, 6); h.mat('plain', 0x241e1a, { wet: 1 }).ball(-0.63, 1.03, 0.39, 0.08, 0.12, 0.12, 9, 6);
    // Its last visitor
    for (const s of [1, -1]) h.at(0.03 + s * 0.11, 0.74, 0.86, s * 0.16, s > 0 ? 0.35 : 0.15).mat('cloth', 0x2f3a4a).tube([{ p: [0, 0, 0], r: 0.08 }, { p: [0, -0.04, 0.32], r: 0.075 }], 7).mat('plain', 0x3f4a2c, { wet: 0.6 }).tube([{ p: [0, -0.03, 0.26], r: 0.095 }, { p: [0, -0.06, 0.62], r: 0.085 }, { p: [0, -0.05, 0.7], r: 0.09 }], 8).box(0, 0.07, 0.68, 0.13, 0.3, 0.1); h.at(0, 0, 0);
    return [{ g: h, at: [0, 6.3, 1.9], move: (o, t, d, dt, look) => {
      const m = o.userData, b = beat('chook', t); if (m.a === undefined) { m.a = 0; m.to = 0; }
      if (b.n !== m.n) { m.n = b.n; m.to = d < 45 ? clamp(Math.atan2(look.x, look.z - 1.9), -2.3, 2.3) : r() * 3 - 1.5; } if (b.since < 1.7) { const step = Math.floor(b.since * 6); if (step !== m.step) { m.step = step; m.a += (m.to - m.a) / Math.max(1, 10 - step); } } o.rotation.y += (m.a - o.rotation.y) * Math.min(1, dt * 16); } }];
  },

  graveyard(g, t, r) {
    g.jitter = 0.08; const G = [0x62635d, 0x55584f, 0x6b685e], stone = (x, z, kind, word, col = 0x1c1c1a) => {
      const lean = r.range(-0.1, 0.1), tip = r.range(-0.12, 0.08); g.at(x, 0, z, r.range(-0.12, 0.12), tip, lean); t.at(x, 0, z, 0, tip, lean); g.mat('plaster', r.pick(G), { wet: 0.2 });
      if (kind === 0) g.box(0, 0.42, 0, 0.62, 0.9, 0.15).tube([{ p: [0, 0.86, -0.075], rx: 0.31, ry: 0.22 }, { p: [0, 0.86, 0.075], rx: 0.31, ry: 0.22 }], 14); else if (kind === 1) g.box(0, 0.75, 0, 0.17, 1.5, 0.16).box(0, 1.08, 0, 0.72, 0.17, 0.155).box(0, 0.1, 0, 0.5, 0.24, 0.36); else if (kind === 2) g.box(0, 0.16, 0, 0.66, 0.34, 0.66).tube([{ p: [0, 0.3, 0], r: 0.25, turn: 0.785 }, { p: [0, 1.75, 0], r: 0.16, turn: 0.785 }, { p: [0, 1.95, 0], r: 0.005, turn: 0.785 }], 4, { flat: true }); else g.box(0, 0.35, 0, 0.8, 0.72, 0.16).box(0, 0.73, 0, 0.88, 0.08, 0.2);
      if (word) t.word(word, 0, kind === 3 ? 0.34 : 0.52, 0.24, col, kind === 3 ? 0.95 : 0.72); g.at(0, 0, 0); t.at(0, 0, 0); 
      g.mat('dirt', 0x3b3226).tube([{ p: [x, -0.06, z + 0.3], rx: 0.34, ry: 0.14 }, { p: [x, -0.03, z + 1.0], rx: 0.38, ry: 0.17 }, { p: [x, -0.08, z + 1.7], rx: 0.3, ry: 0.12 }], 8);
    };
    const front = (z, w) => { for (let i = w; i < t.p.length; i += 3) t.p[i + 2] += z; };   // words sit on the face of the stone
    let n = 0; for (const [x, z, k, w] of [[-5.5, -4.5, 0], [-3.5, -4.5, 1], [-1.5, -4.5, 2], [1.5, -4.5, 0, 'TOLD YOU'], [3.5, -4.5, 3], [-5.5, -2.5, 3], [-1.5, -2.5, 0, 'BACK SOON'], [1.5, -2.5, 1], [3.5, -2.5, 0], [-5.5, 2.5, 2], [-3.5, 2.5, 3, 'OPENED IT'], [1.5, 2.5, 0], [-5.5, 4.5, 0], [-3.5, 4.5, 1], [-1.5, 4.5, 3]]) { const at = t.p.length; stone(x, z, k, w, 0x181816); if (w) front(0.09, at); n++; }
    // An angel that would rather not look
    g.at(5.5, 0, -4.5, 0.35); g.mat('plaster', 0x74756c, { wet: 0.2 }).box(0, 0.4, 0, 0.8, 0.8, 0.8).box(0, 0.84, 0, 0.9, 0.1, 0.9); g.tube([{ p: [0, 0.88, 0], rx: 0.33, ry: 0.28 }, { p: [0, 1.4, 0], rx: 0.24, ry: 0.2 }, { p: [0, 1.95, 0.02], rx: 0.2, ry: 0.15 }, { p: [0, 2.2, 0.03], rx: 0.24, ry: 0.14 }, { p: [0, 2.32, 0.05], rx: 0.09, ry: 0.08 }], 10, { squash: (i, a) => (i < 2 ? 1 + 0.12 * Math.sin(a * 2.6) : 1) }).ball(0, 2.45, 0.1, 0.12, 0.15, 0.13, 9, 7); for (const s of [1, -1]) { g.tube([{ p: [s * 0.2, 2.15, 0.05], r: 0.075 }, { p: [s * 0.27, 1.98, 0.24], r: 0.06 }, { p: [s * 0.07, 2.4, 0.27], r: 0.05 }, { p: [s * 0.05, 2.52, 0.24], r: 0.035 }], 7); g.tube([{ p: [s * 0.1, 2.15, -0.12], rx: 0.06, ry: 0.05 }, { p: [s * 0.45, 2.65, -0.22], rx: 0.2, ry: 0.05 }, { p: [s * 0.62, 2.1, -0.24], rx: 0.22, ry: 0.05 }, { p: [s * 0.52, 1.35, -0.2], rx: 0.05, ry: 0.03 }], 7); } g.at(0, 0, 0);
    // The one that is ready. Black in the middle, because there is nothing to see down there.
    const X0 = 3.05, X1 = 3.95, Z0 = 3.0, Z1 = 5.0; for (let i = 0; i < 4; i++) { const q = i * 0.1; g.mat(i < 2 ? 'dirt' : 'plain', [0x2c241a, 0x17120d, 0x070605, 0x010101][i], { wet: i ? 0 : 0.3 }).box((X0 + X1) / 2, 0.028 + i * 0.004, (Z0 + Z1) / 2, X1 - X0 + 0.24 - q, 0.012, Z1 - Z0 + 0.24 - q, 'y'); }
    g.mat('dirt', 0x4a3c2a, { wet: 0.1 }).tube([{ p: [4.55, -0.1, 2.7], rx: 0.2, ry: 0.1 }, { p: [4.55, 0.04, 3.2], rx: 0.5, ry: 0.42 }, { p: [4.6, 0.06, 4.1], rx: 0.6, ry: 0.62 }, { p: [4.55, 0.0, 4.8], rx: 0.48, ry: 0.4 }, { p: [4.5, -0.1, 5.2], rx: 0.2, ry: 0.1 }], 10, { squash: (i, a) => 0.88 + 0.2 * Math.abs(Math.sin(i * 2.7 + a * 1.9)) }); for (let i = 0; i < 16; i++) g.ball(4.1 + r.range(-0.3, 1.1), 0.04, 2.6 + r.range(0, 2.9), r.range(0.04, 0.1), 0.05, r.range(0.04, 0.1), 5, 3);
    { const at = t.p.length; g.at(3.5, 0, 2.6); g.mat('plaster', 0x7a796f, { wet: 0.2 }).box(0, 0.45, 0, 0.72, 0.95, 0.15).tube([{ p: [0, 0.9, -0.075], rx: 0.36, ry: 0.22 }, { p: [0, 0.9, 0.075], rx: 0.36, ry: 0.22 }], 14).at(0, 0, 0); t.at(3.5, 0, 2.6).word('RESERVED', 0, 0.56, 0.28, 0x141412, 0.62).at(0, 0, 0); front(0.09, at); }
    g.at(4.6, 0.45, 3.7, 0.4, -0.3, 0.12).mat('wood', 0x6a5638).tube([{ p: [0, 0, 0], r: 0.018 }, { p: [0, 1.05, 0], r: 0.018 }], 6).tube([{ p: [-0.09, 1.08, 0], r: 0.016 }, { p: [0.09, 1.08, 0], r: 0.016 }], 6).mat('rust', 0x5a5a56, { wet: 0.6 }).box(0, -0.06, 0, 0.2, 0.26, 0.015).at(0, 0, 0);
    lantern(g, 2.72, 0.02, 4.6);
    // Gate posts, and what is left of the gate
    for (const s of [1, -1]) { g.mat('stone', 0x5e5d55, { wet: 0.2 }).box(s * 1.5, 1.05, 6.5, 0.56, 2.1, 0.56).box(s * 1.5, 2.16, 6.5, 0.72, 0.14, 0.72).ball(s * 1.5, 2.42, 6.5, 0.2, 0.2, 0.2, 10, 7); } g.mat('rust', 0x1d1e1d, { wet: 0.5 }); g.tube(Array.from({ length: 11 }, (_, i) => { const a = Math.PI * i / 10; return { p: [-Math.cos(a) * 1.3, 2.3 + Math.sin(a) * 0.75, 6.5], r: 0.022 }; }), 5); rod(g, [-1.3, 2.3, 6.5], [1.3, 2.3, 6.5], 0.02); for (let i = 1; i < 8; i++) { const x = -1.3 + i * 0.325; rod(g, [x, 2.3, 6.5], [x, 2.3 + Math.sqrt(Math.max(0, 1 - (x / 1.3) ** 2)) * 0.75, 6.5], 0.01); }
    for (const x of [-0.5, 0.5]) rod(g, [x, 2.3, 6.5], [x, 2.12, 6.5], 0.008); g.mat('wood', 0x7a745f).box(0, 2.0, 6.5, 1.5, 0.27, 0.03); t.at(0, 0, 6.525).word('PLOTS AVAILABLE', 0, 1.9, 0.2, 0x1f1c18, 0.88).at(0, 0, 0);
    g.mat('rust', 0x1d1e1d, { wet: 0.5 }).at(1.2, 0, 6.3, 1.25); for (let i = 0; i < 9; i++) rod(g, [-i * 0.13, 0.12, 0], [-i * 0.13, 1.5 + 0.12 * Math.sin(i), 0], 0.012); for (const y of [0.25, 1.3]) rod(g, [0, y, 0], [-1.05, y, 0], 0.016); g.at(0, 0, 0);
    return [];
  },

  pond(g, t, r) {
    g.jitter = 0; const edge = a => 5.5 + 0.5 * Math.sin(a * 2 + 1) + 0.35 * Math.sin(a * 5), up = new THREE.Vector3(0, 1, 0), n = 40;
    for (const [q0, q1, y0, y1, c, wet, layer] of [[0, 0.5, 0.055, 0.055, 0x050908, 2.2, 'plain'], [0.5, 0.86, 0.055, 0.05, 0x070b0a, 2.4, 'plain'], [0.86, 0.95, 0.05, 0.04, 0x100f0b, 1.6, 'dirt'], [0.95, 1.12, 0.04, 0.012, 0x241d14, 0.6, 'dirt']]) { g.mat(layer, c, { wet }); for (let i = 0; i < n; i++) { const p = (k, q, y) => { const a = k / n * TAU; return [Math.cos(a) * edge(a) * q, y, Math.sin(a) * edge(a) * q]; }, A = p(i + 1, q0, y0), B = p(i, q0, y0), C = p(i, q1, y1), D = p(i + 1, q1, y1), uv = v => [v[0] / 3, v[2] / 3]; g.quad(D, C, B, A, [uv(D), uv(C), uv(B), uv(A)], 1, up); } }
    for (let i = 0; i < 70; i++) { const a = r.range(0, TAU); if (Math.abs(Math.cos(a)) < 0.2 || Math.abs(Math.sin(a)) < 0.2) continue; const q = edge(a) * r.range(0.86, 1.1), h = r.range(0.7, 1.5); t.mat('blade', r.pick([0x4c4a28, 0x5a5430, 0x3c4026]), { sway: 0.05 }).at(Math.cos(a) * q, 0, Math.sin(a) * q, r.range(0, 3)).card(0, 0, 0.6, h); if (i % 4 === 0) { g.mat('blade', 0x4a4828, { sway: 0 }); rod(g, [Math.cos(a) * q, 0, Math.sin(a) * q], [Math.cos(a) * q, h + 0.25, Math.sin(a) * q], 0.007, 0.005, 4); g.mat('bark', 0x4a3422).cyl(Math.cos(a) * q, h + 0.1, Math.sin(a) * q, 0.022, 0.02, 0.2, 6); } } t.at(0, 0, 0);
    g.at(0, -0.78, 0.25, 0.12, -0.24, 0.06).push(); car(g, r, 0x5a6a6c, { sunk: 1 }); g.pop().at(0, 0, 0); g.jitter = 0.05;
    g.mat('wood', 0x4a4236).at(4.5, 0, 4.5, 0.5, 0, 0.12).box(0, 0.75, 0, 0.1, 1.6, 0.1, 'y').mat('wood', 0x8b8570).box(0, 1.4, 0.07, 1.3, 0.42, 0.03); t.at(4.5, 0, 4.5, 0.5, 0, 0.12); t.push().at(0, 0, 0.09).word('NO SWIMMING', 0, 1.26, 0.26, 0x7a1f18, 0.72).pop().at(0, 0, 0); g.at(0, 0, 0);
    g.mat('rust', 0x55585a, { wet: 0.7 }).at(-3.4, -0.15, 2.4, 0.7, 0.3, 0.5).push(); trolley(g); g.pop().at(0, 0, 0);
    const d = new Geo(); d.mat('plain', 0xb08a24, { wet: 0.6 }).tube([{ p: [0, 0.05, 0.13], rx: 0.02, ry: 0.02 }, { p: [0, 0.04, 0.08], rx: 0.07, ry: 0.05 }, { p: [0, 0.03, 0], rx: 0.1, ry: 0.07 }, { p: [0, 0.05, -0.08], rx: 0.07, ry: 0.06 }], 9).ball(0, 0.15, -0.05, 0.062, 0.06, 0.062, 9, 7).mat('plain', 0x9a4a1c).ball(0, 0.14, -0.115, 0.03, 0.012, 0.03, 6, 4).mat('plain', 0x090807, { wet: 1 }).ball(0.035, 0.17, -0.095, 0.01).ball(-0.035, 0.17, -0.095, 0.01);
    return [{ g: d, at: [0, 0.03, 0], move: (o, t) => { const a = t * 0.07; o.position.set(Math.cos(a) * 3.3, 0.035 + 0.01 * Math.sin(t * 1.7), Math.sin(a) * 3.3); o.rotation.set(0.05 * Math.sin(t * 1.3), -a + Math.PI + 0.4 * Math.sin(t * 0.3), 0.05 * Math.sin(t * 1.1)); } }];
  },

  church(g, t, r) {
    g.jitter = 0.05; const S = 0x5c5a51, D = 0x47463f, H = 4.6, grime = (x, y) => (y < 0.5 ? 0.6 : 0.82 + 0.18 * clamp(y / 4, 0, 1)); g.shade = grime;
    const block = (x0, y0, z0, x1, y1, z1, c = S) => { g.mat('stone', c, { wet: 0.12 }); for (let y = y0; y < y1 - 0.01; y += 1.6) { const b = Math.min(y + 1.6, y1); g.box((x0 + x1) / 2, (y + b) / 2, (z0 + z1) / 2, x1 - x0, b - y, z1 - z0, y > y0 ? 'y' : ''); } };
    g.mat('stone', 0x4c4a43, { wet: 0.35 }); pad(g, r, -3, -6, 3, 3, 0.03, 1); pad(g, r, -1, 3, 1, 7, 0.03, 1);
    block(-4, 0, -7, 4, H, -6); block(-4, 0, -6, -3, H, 3); block(3, 0, -6, 4, H, -2.1); block(3, 0, -0.9, 4, H, 3); block(3, 0, -2.1, 4, 0.35, -1.6, D); block(-3, 0, 2, -1, H, 3); block(1, 0, 2, 3, H, 3);
    for (const [x, y, z, s] of [[4.6, 0.2, -1.9, 0.45], [4.9, 0.14, -1.1, 0.32], [2.5, 0.18, -1.2, 0.36], [4.4, 0.12, -0.7, 0.26], [2.7, 0.1, -1.9, 0.22]]) { g.at(x, y, z, r.range(0, 3), r.range(-0.3, 0.3)).mat('stone', D).box(0, 0, 0, s, s * 0.8, s * 1.1); } g.at(0, 0, 0); g.mat('stone', S); for (let i = 0; i < 5; i++) g.box(3.5, H - 0.25 - i * 0.5, -2.1 + 0.15 + (i % 2) * 0.1, 1, 0.5, 0.35 - i * 0.05).box(3.5, H - 0.25 - i * 0.5, -0.9 - 0.13 - (i % 3) * 0.06, 1, 0.5, 0.3 - i * 0.04);
    // The gable behind the altar, and a roof with a hole in it
    const RI = 8.1; for (const [z, s] of [[-7, -1], [-6, 1]]) { const a = [-4, H, z], b = [4, H, z], c = [0, RI, z]; s > 0 ? g.tri(a, b, c) : g.tri(b, a, c); }
    g.shade = null; for (let z = -7.3; z < 2.9; z += 1.05) for (const s of [1, -1]) { const gone = s > 0 && z > -4.6 && z < -0.9; if (gone && Math.abs(z + 2.6) < 1.7) continue; const cut = gone ? 0.5 : 0, z1 = z + 1.06, X = q => s * 4.45 * (1 - q), Y = q => H - 0.32 + (RI + 0.3 - H + 0.32) * q; g.mat('shingle', 0x34353a, { wet: 0.25 }); const f = (q0, q1) => { const A = [X(q0), Y(q0) + 0.09, s > 0 ? z1 : z], B = [X(q0), Y(q0) + 0.09, s > 0 ? z : z1], C = [X(q1), Y(q1) + 0.09, B[2]], E = [X(q1), Y(q1) + 0.09, A[2]]; g.quad(A, B, C, E); g.mat('wood', 0x2a241d).quad([B[0], B[1] - 0.09, B[2]], [A[0], A[1] - 0.09, A[2]], [E[0], E[1] - 0.09, E[2]], [C[0], C[1] - 0.09, C[2]]); }; f(0, 1 - cut); }
    g.mat('wood', 0x2c251c); for (let z = -5.9; z < 2; z += 1.3) { for (const s of [1, -1]) rod(g, [s * 3.9, H - 0.1, z], [0, RI, z], 0.08, 0.08, 4); rod(g, [-3.1, H + 0.35, z], [3.1, H + 0.35, z], 0.08, 0.08, 4); }
    // Coloured glass, lit from the wrong side
    const pane = [0x3a4aa8, 0x5a3a9a, 0x2f6a9a, 0x8a2f3a, 0x3a5ab0, 0x9a7a3a], win = (x, y, z, yaw, w, h, cols, rows) => { g.at(x, y, z, yaw); g.mat('stone', D).box(0, -0.06, 0.02, w + 0.3, 0.14, 0.14).box(-w / 2 - 0.08, h / 2, 0.02, 0.14, h, 0.14).box(w / 2 + 0.08, h / 2, 0.02, 0.14, h, 0.14); g.at(x, y, z, yaw).mat('plain', 0x0a0a0a).box(0, h / 2, -0.02, w, h, 0.02); const cw = w / cols, ch = h / rows; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const u = (i + 0.5) * cw - w / 2, top = 1 - Math.pow(Math.abs(u) / (w / 2 + 0.05), 2) * 0.32; if ((j + 1) * ch > h * top + 0.05 || r.chance(0.09)) continue; g.mat('plain', new THREE.Color(r.pick(pane)).multiplyScalar(r.range(0.55, 1.2)).getHex(), { glow: 'glass', wet: 0.6 }).box(u, (j + 0.5) * ch, 0.0, cw - 0.025, ch - 0.025, 0.02); } g.at(0, 0, 0); };
    for (const z of [-4.9, -2.9, 0.4]) { win(-4.02, 1.3, z, -Math.PI / 2, 0.8, 2.5, 3, 9); win(-2.98, 1.3, z, Math.PI / 2, 0.8, 2.5, 3, 9); } for (const z of [-4.9, 0.8]) { win(4.02, 1.3, z, Math.PI / 2, 0.8, 2.5, 3, 9); win(2.98, 1.3, z, -Math.PI / 2, 0.8, 2.5, 3, 9); } win(0, 1.7, -5.97, 0, 1.7, 3.6, 5, 11); win(0, 1.7, -7.03, Math.PI, 1.7, 3.6, 5, 11);
    // Tower
    g.shade = grime; const T = 7.6; block(-2, 0, 2.02, -1, T, 6); block(1, 0, 2.02, 2, T, 6); block(-1, 3.1, 5.1, 1, T, 6); block(-1, 3.1, 2.02, 1, T, 2.9); for (const s of [1, -1]) g.mat('stone', S).tri([s * 1, 2.35, 6], [s * 0.0, 3.12, 6], [s * 1, 3.12, 6]).tri([s * 1, 3.12, 6], [s * 0.0, 3.12, 6], [s * 1, 2.35, 6]);
    for (const x of [-1.65, 1.65]) for (const z of [2.35, 5.65]) block(x - 0.35, T, z - 0.35, x + 0.35, 10.2, z + 0.35); g.mat('stone', D).box(0, T + 0.06, 4, 4.3, 0.14, 4.3).box(0, 10.28, 4, 4.4, 0.22, 4.4); g.shade = null; for (const s of [1, -1]) { g.mat('stone', S).box(0, 9.95, 4 + s * 1.65, 2.6, 0.5, 0.5).box(s * 1.65, 9.95, 4, 0.5, 0.5, 2.6); }
    win(0, 4.6, 6.02, 0, 1.1, 1.9, 4, 7); g.mat('shingle', 0x2e3034, { wet: 0.3 }).tube([{ p: [0, 10.38, 4], r: 3.05, turn: 0.785 }, { p: [0, 11.6, 4], r: 1.75, turn: 0.785 }, { p: [0.12, 14, 4.05], r: 0.75, turn: 0.785 }, { p: [0.34, 16.2, 4.12], r: 0.03, turn: 0.785 }], 4, { flat: true, caps: false });
    g.mat('rust', 0x33322d, { wet: 0.4 }); rod(g, [0.33, 16, 4.12], [0.42, 17.3, 4.15], 0.03); rod(g, [0.05, 16.85, 4.13], [0.75, 16.8, 4.13], 0.025); g.mat('wood', 0x2f271d).box(0, 9.72, 4, 3, 0.16, 0.16);
    for (const s of [1, -1]) { g.at(s * 0.93, 0, 4.9, s * 1.48).mat('wood', 0x3a2b1d, { wet: 0.2 }).box(0, 1.35, 0, 1.1, 2.6, 0.08).mat('rust', 0x26272a, { wet: 0.5 }).box(0, 0.6, 0, 1.0, 0.08, 0.1).box(0, 2.0, 0, 1.0, 0.08, 0.1).at(0, 0, 0); }
    // Inside: pews, a table, one candle, and the hymns
    for (const z of [-2.5, -0.5]) for (const s of [1, -1]) { const x = s * 2; g.mat('wood', 0x4a3624, { wet: 0.12 }).box(x, 0.44, z - 0.02, 1.9, 0.05, 0.4).box(x, 0.72, z + 0.22, 1.9, 0.6, 0.05); for (const e of [-0.95, 0.95]) g.box(x + e, 0.52, z + 0.02, 0.06, 1.05, 0.54); }
    g.mat('stone', 0x6b685d).box(0, 0.48, -4.5, 1.8, 0.96, 0.9).box(0, 1.0, -4.5, 2.0, 0.1, 1.0); g.mat('cloth', 0x5a2a2a).box(0, 1.056, -4.5, 0.6, 0.01, 1.02).box(0, 0.8, -3.99, 0.6, 0.5, 0.01); g.at(-0.35, 1.08, -4.45, 0.15, 0.25).mat('cloth', 0x2c2018).box(0, 0, 0, 0.6, 0.04, 0.42).mat('plain', 0xa39a80).box(-0.14, 0.03, 0, 0.26, 0.02, 0.36).box(0.14, 0.03, 0, 0.26, 0.02, 0.36).at(0, 0, 0);
    g.mat('plain', 0xb8ad90).cyl(0.62, 1.18, -4.5, 0.045, 0.05, 0.26, 8); g.mat('plain', 0xffd9a0, { glow: 'candle' }).tube([{ p: [0.62, 1.32, -4.5], r: 0.006 }, { p: [0.62, 1.345, -4.5], r: 0.014 }, { p: [0.62, 1.4, -4.5], r: 0.002 }], 6);
    g.mat('wood', 0x3a2a1c).box(-2.94, 2.5, 1.5, 0.05, 1.1, 0.6); for (let i = 0; i < 3; i++) t.at(-2.91, 2.63 - i * 0.33, 1.5, Math.PI / 2).word('3', 0, 0, 0.26, 0xb5ab90, 0.9); t.at(0, 0, 0);
    // What is on this week
    for (const x of [-3.55, -2.35]) g.mat('wood', 0x3f3527).box(x, 0.95, 6.4, 0.08, 1.9, 0.08, 'y'); g.mat('wood', 0x2f382f).box(-2.95, 1.45, 6.42, 1.24, 0.8, 0.05); t.at(-2.95, 0, 6.455).word('SERVICE 3:00', 0, 1.5, 0.27, 0xb5ab8c, 0.68).word('BRING A TORCH', 0, 1.18, 0.2, 0xb5ab8c, 0.76).at(0, 0, 0);
    const b = new Geo(); b.mat('rust', 0x6a5a38, { wet: 0.5 }).tube([{ p: [0, -0.05, 0], r: 0.1 }, { p: [0, -0.12, 0], r: 0.3 }, { p: [0, -0.45, 0], r: 0.38 }, { p: [0, -0.85, 0], r: 0.52 }, { p: [0, -1.0, 0], r: 0.66 }], 14, { caps: false }).tube([{ p: [0, -0.15, 0], r: 0.26, k: 0.3 }, { p: [0, -0.85, 0], r: 0.48, k: 0.3 }, { p: [0, -1.0, 0], r: 0.64, k: 0.5 }], 14, { caps: false, inside: true }).mat('rust', 0x3a352c).cyl(0, -0.75, 0, 0.03, 0.03, 0.7, 6).ball(0, -1.08, 0, 0.1).mat('wood', 0x3a2c1c).box(0, 0, 0, 1.1, 0.16, 0.18);
    return [{ g: b, at: [0, 9.6, 4], move: (o, t) => { const n = beat('church', t), k = n.on ? Math.exp(-n.since * 0.55) : 0; o.rotation.x = 0.5 * k * Math.sin((n.since + 0.7) * 2.6) + 0.03 * Math.sin(t * 0.8); } }];
  }
};
// --- things several places share ------------------------------------------------
function swing(g, x, y, z, top) { g.mat('rust', 0x6a6c68, { wet: 0.5 }); for (const s of [-1, 1]) for (let i = 0; i < 13; i++) g.at(x + s * 0.22, top - 0.08 - i * 0.153, z, i & 1 ? 1.57 : 0).box(0, 0, 0, 0.035, 0.13, 0.012); g.at(x, top, z).mat('wood', 0x5a3a2a).box(0, -2.03, 0, 0.54, 0.035, 0.22).at(0, 0, 0); }
export function bear(g, x, y, z, yaw) { g.push().at(x, y, z, yaw).mat('wool', 0x6a4a2c).ball(0, 0.13, 0, 0.1, 0.13, 0.09, 8, 6).ball(0, 0.32, -0.01, 0.085, 0.08, 0.08, 8, 6).ball(-0.07, 0.39, 0, 0.03).ball(0.07, 0.39, 0, 0.03); for (const s of [-1, 1]) g.tube([{ p: [s * 0.08, 0.2, 0], r: 0.036 }, { p: [s * 0.16, 0.1, 0.05], r: 0.03 }], 6).tube([{ p: [s * 0.05, 0.05, 0], r: 0.042 }, { p: [s * 0.08, 0.03, 0.17], r: 0.036 }], 6); g.mat('wool', 0x8a6a44).ball(0, 0.3, 0.07, 0.04, 0.032, 0.03).mat('plain', 0x080706, { wet: 1 }).ball(-0.032, 0.34, 0.068, 0.011).ball(0, 0.312, 0.1, 0.012); g.pop(); }   // one eye
function lantern(g, x, y, z) { g.push().at(x, y, z, 0.4).mat('rust', 0x34332f, { wet: 0.5 }).cyl(0, 0.04, 0, 0.1, 0.09, 0.08, 9).cyl(0, 0.34, 0, 0.04, 0.09, 0.08, 9); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; rod(g, [Math.cos(a) * 0.085, 0.07, Math.sin(a) * 0.085], [Math.cos(a) * 0.085, 0.32, Math.sin(a) * 0.085], 0.007, 0.007, 4); } g.tube(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return { p: [Math.cos(a) * 0.09, 0.34 + Math.sin(a) * 0.15, 0], r: 0.006 }; }), 4); g.mat('plain', 0xc98a3a, { glow: 'lantern' }).cyl(0, 0.2, 0, 0.055, 0.045, 0.2, 9); g.pop(); }
function trolley(g) { const p = (x, y, z) => [x, y, z]; g.mat('rust', 0x6f7476, { wet: 0.7 }); const top = [[-0.27, 1.0, 0.42], [0.27, 1.0, 0.42], [0.22, 0.85, -0.45], [-0.22, 0.85, -0.45]], bot = [[-0.22, 0.5, 0.36], [0.22, 0.5, 0.36], [0.18, 0.5, -0.38], [-0.18, 0.5, -0.38]]; const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; rod(g, top[e], top[f], 0.014, 0.014, 5); rod(g, bot[e], bot[f], 0.01, 0.01, 4); for (let i = 0; i < 6; i++) rod(g, mix(top[e], top[f], i / 6), mix(bot[e], bot[f], i / 6), 0.005, 0.005, 4); for (const k of [0.35, 0.7]) rod(g, mix(top[e], bot[e], k), mix(top[f], bot[f], k), 0.005, 0.005, 4); } for (let i = 1; i < 6; i++) rod(g, mix(bot[0], bot[1], i / 6), mix(bot[3], bot[2], i / 6), 0.005, 0.005, 4);
  for (const s of [-1, 1]) { rod(g, p(s * 0.24, 0.5, 0.34), p(s * 0.24, 0.13, 0.42), 0.014, 0.014, 5); rod(g, p(s * 0.24, 0.16, 0.42), p(s * 0.2, 0.16, -0.42), 0.014, 0.014, 5); rod(g, p(s * 0.27, 1.0, 0.42), p(s * 0.27, 1.06, 0.56), 0.012, 0.012, 5); for (const z of [0.42, -0.4]) g.mat('plain', 0x141414).cyl(s * 0.21, 0.06, z, 0.06, 0.06, 0.03, 9, 'x').mat('rust', 0x6f7476, { wet: 0.7 }); } g.mat('plain', 0x7a2a20).cyl(0, 1.06, 0.56, 0.02, 0.02, 0.56, 7, 'x'); }
// An old family car, nose towards -z.
export function car(g, r, colour, { sunk = 0, open = 0 } = {}) {
  const W = 0.82, low = [[-2.0, 0.42], [-2.04, 0.7], [-1.95, 0.84], [-0.9, 0.96], [1.2, 0.96], [1.95, 0.9], [2.03, 0.72], [2.0, 0.4]], P = (x, [z, y]) => [x, y, z]; g.mat('rust', colour, { wet: 0.55 });
  for (let i = 0; i + 1 < low.length; i++) g.quad(P(W, low[i]), P(-W, low[i]), P(-W, low[i + 1]), P(W, low[i + 1]));
  for (const s of [1, -1]) { const x = s * W; for (const [a, b] of [[-2.02, -1.55], [-1.05, 1.02], [1.52, 2.02]]) { const ya = z => (z < -1.9 ? 0.78 : z < -0.9 ? 0.84 + (z + 1.95) * 0.114 : z > 1.9 ? 0.8 : z > 1.2 ? 0.96 - (z - 1.2) * 0.08 : 0.96), q = [[x, 0.3, s > 0 ? b : a], [x, 0.3, s > 0 ? a : b], [x, ya(s > 0 ? a : b), s > 0 ? a : b], [x, ya(s > 0 ? b : a), s > 0 ? b : a]]; g.quad(...q); }
    for (const z of [-1.3, 1.27]) { const y = z < 0 ? 0.92 : 0.955; g.quad([x, 0.68, z + s * 0.26], [x, 0.68, z - s * 0.26], [x, y, z - s * 0.26], [x, y, z + s * 0.26]); g.mat('plain', 0x0a0a0a).cyl(s * (W - 0.14), 0.3, z, 0.36, 0.36, 0.2, 12, 'x').mat('plain', 0x151515).cyl(s * (W - 0.1), 0.27, z, 0.29, 0.29, 0.2, 14, 'x').mat('rust', 0x77766e, { wet: 0.7 }).cyl(s * (W + 0.005), 0.27, z, 0.15, 0.13, 0.02, 10, 'x').mat('rust', colour, { wet: 0.55 }); } }
  // Glass and roof
  const b0 = [[-0.76, 0.95, -0.92], [0.76, 0.95, -0.92], [0.76, 0.95, 1.22], [-0.76, 0.95, 1.22]], b1 = [[-0.6, 1.42, -0.36], [0.6, 1.42, -0.36], [0.6, 1.42, 0.78], [-0.6, 1.42, 0.78]], m = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k); g.mat('rust', colour, { wet: 0.55 }).quad([-0.6, 1.42, 0.78], [0.6, 1.42, 0.78], [0.6, 1.42, -0.36], [-0.6, 1.42, -0.36]); g.box(0, 1.435, 0.21, 1.16, 0.03, 1.08);
  for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; g.mat('plain', 0x0d1112, { wet: 1.2 }).quad(b0[f], b0[e], b1[e], b1[f]); g.mat('rust', colour, { wet: 0.5 }); rod(g, b0[e], b1[e], 0.035, 0.03, 5); rod(g, b1[e], b1[f], 0.03, 0.03, 5); if (e & 1) rod(g, m(b0[e], b0[f], 0.52), m(b1[e], b1[f], 0.52), 0.026, 0.026, 5); }
  g.mat('rust', 0x807f78, { wet: 0.8 }).box(0, 0.42, -2.08, 1.68, 0.13, 0.09).box(0, 0.42, 2.07, 1.68, 0.13, 0.09).box(0, 0.64, -2.045, 0.8, 0.14, 0.02); for (const s of [1, -1]) { g.mat('plain', 0x9a9a8c, { wet: 1, glow: sunk ? 'drowned' : undefined }).ball(s * 0.62, 0.66, -2.03, 0.11, 0.11, 0.05, 10, 6); g.mat('plain', 0x6a1a14, { wet: 0.8 }).box(s * 0.58, 0.7, 2.035, 0.2, 0.12, 0.02); g.mat('plain', 0xb8701a, { wet: 0.8, glow: sunk ? 'blink' : undefined }).box(s * 0.75, 0.7, 2.03, 0.12, 0.13, 0.03).box(s * 0.76, 0.62, -2.04, 0.1, 0.08, 0.03); } g.mat('plain', 0xb0a888).box(0, 0.56, 2.045, 0.44, 0.12, 0.01);
  if (open) { // the driver's door hanging, and the light still on
    g.mat('plain', 0xa87a48, { glow: 'dome' }); g.shade = (x, y) => 0.12; g.box(W + 0.004, 0.68, -0.34, 0.012, 0.6, 0.98).box(0.7, 1.17, -0.27, 0.03, 0.36, 0.72); g.shade = null; g.mat('cloth', 0x3a2f28).box(W + 0.012, 0.6, -0.05, 0.01, 0.34, 0.3); g.at(W, 0, -0.84, 1.15).mat('rust', colour, { wet: 0.55 }).box(0, 0.64, 0.5, 0.06, 0.62, 1.0).mat('cloth', 0x4a3c30).box(-0.035, 0.66, 0.5, 0.02, 0.5, 0.9); rod(g.mat('rust', colour), [0, 0.95, 0.04], [0, 1.4, 0.45], 0.022, 0.022, 5); rod(g, [0, 1.4, 0.45], [0, 1.4, 0.95], 0.022, 0.022, 5); rod(g, [0, 1.4, 0.95], [0, 0.95, 0.99], 0.022, 0.022, 5); g.at(0, 0, 0); }
  // Why it stopped
  if (open) { g.mat('plain', 0x050505, { wet: 1.2 }).at(0.1, 0.012, -2.7).cyl(0, 0, 0, 0.5, 0.5, 0.006, 12).at(0, 0, 0); }
}

// Lights: [x, y, z in the plan], colour, and how it behaves. halo: seen from far off as a glow.
const flick = (t, s) => { const n = Math.sin(t * 13 + s) + Math.sin(t * 7.3 + s * 2) + Math.sin(t * 31 + s * 3); const out = Math.sin(t * 0.61 + s) > 0.86; return out ? (n > 0.9 ? 0.7 : 0.05) : 0.94 + 0.03 * Math.sin(t * 40); };
const shine = {
  petrol(L, t, d) {
    const a = flick(t, 1), b = 0.8 + 0.2 * Math.sin(t * 2.2) * Math.sin(t * 5.1); L.glow('tube', 2.6 * a, 3.2 * a, 3.0 * a); L.glow('tubeRed', 5.2 * b, 1.1 * b, 0.6 * b);
    L.lamp(-2.6, 3.6, 1.5, 9, 0.95 * a, 1.2 * a, 1.1 * a); L.lamp(2.8, 3.5, 1.2, 9, 0.8 * a, 1.0 * a, 0.92 * a); L.lamp(5.6, 5.2, 6.4, 7, 0.75 * b, 0.2 * b, 0.1 * b);
    L.halo(0, 3.8, 1.5, [0.36, 0.5, 0.46], 1.1 * a * clamp((d - 12) / 12, 0.12, 1), 1); L.halo(5.6, 6.2, 5.5, [0.8, 0.13, 0.06], 0.85 * b, 1.15);
  },
  playground(L, t) { const a = flick(t * 0.8, 7); L.glow('park', 3.4 * a, 3.3 * a, 1.2 * a); L.lamp(0.9, 4.1, -4.4, 17, 8 * a, 8.2 * a, 2.6 * a, { wrap: 0.5 }); L.lamp(0.4, 3.2, 1.2, 11, 1.3 * a, 1.35 * a, 0.42 * a, { wrap: 0.6 }); L.spot(0.7, 2.6, -4.4, 1.9, 0.07 * a, 0.075 * a, 0.02 * a); L.spot(0.6, 1.2, -4.2, 2.6, 0.035 * a, 0.037 * a, 0.01 * a); L.spot(0.9, 4.3, -4.85, 0.8, 0.5 * a, 0.52 * a, 0.12 * a); L.halo(0.9, 4.3, -4.85, [0.6, 0.7, 0.08], 1.9 * a); },
  chook(L, t) { const b = 0.75 + 0.25 * Math.sin(t * 1.1), a = 0.92 + 0.08 * Math.sin(t * 37) * Math.sin(t * 3); L.glow('eye', 9 * b, 0.9 * b, 0.5 * b); L.glow('flood', 6 * a, 5.2 * a, 3.6 * a); L.lamp(2.6, 0.4, 4.6, 17, 4.6 * a, 3.9 * a, 2.7 * a, { dir: norm(-0.3, 0.86, -0.42), cone: 0.62, wrap: 0.3 }); L.spot(2.6, 0.22, 4.3, 0.35, 0.5 * a, 0.44 * a, 0.3 * a); L.halo(0.4, 7.3, 2.6, [0.75, 0.07, 0.04], 0.75 * b, 1.1); L.halo(1.6, 3.4, 3.4, [0.36, 0.3, 0.2], 0.55 * a); },
  graveyard(L, t) { const a = 0.82 + 0.1 * Math.sin(t * 9) + 0.08 * Math.sin(t * 15.7); L.glow('lantern', 7 * a, 3.6 * a, 1.1 * a); L.lamp(2.72, 0.42, 4.62, 7.5, 1.7 * a, 0.86 * a, 0.28 * a, { wrap: 0.35 }); L.spot(2.72, 0.24, 4.6, 0.42, 0.75 * a, 0.36 * a, 0.1 * a); L.halo(2.72, 0.5, 4.6, [0.62, 0.29, 0.07], 0.75 * a, 0.9); },
  pond(L, t) { const b = beat('pond', t), on = b.n & 1 ? 0.03 : Math.min(1, b.since * 14) * (b.since > 0.74 ? 0.3 : 1), w = 0.8 + 0.2 * Math.sin(t * 0.9); L.glow('blink', 9 * on, 3.6 * on, 0.4 * on); L.glow('drowned', 1.4 * w, 3 * w, 2 * w); for (const s of [-0.53, 0.97]) L.spot(s, s < 0 ? 0.33 : 0.41, 2.12, 0.3, 0.9 * on, 0.36 * on, 0.03 * on); L.lamp(0, 0.9, 3, 7, 1.6 * on, 0.66 * on, 0.06 * on, { wrap: 0.5 }); L.lamp(0, 0.35, -3.4, 5.5, 0.12 * w, 0.42 * w, 0.27 * w, { wrap: 0.8 }); L.spot(0, 0.12, -3.2, 1.7, 0.016 * w, 0.07 * w, 0.045 * w); L.halo(0.2, 0.8, 2.2, [0.9, 0.35, 0.03], 1.0 * on, 1.05); L.halo(0, 0.4, -3.4, [0.05, 0.24, 0.15], 0.5 * w, 0.8); },
  church(L, t) { const a = 0.86 + 0.14 * Math.sin(t * 0.7) * Math.sin(t * 0.31); L.glow('glass', 0.8 * a, 0.85 * a, 1.6 * a); L.lamp(0, 3.6, -3.6, 9, 0.24 * a, 0.27 * a, 0.72 * a, { wrap: 0.6 }); L.lamp(0.62, 1.7, -4.4, 4, 0.8, 0.42, 0.15); L.lamp(-5.4, 2.4, -2.6, 5, 0.16 * a, 0.16 * a, 0.46 * a); L.lamp(0, 5, 7.4, 6, 0.14 * a, 0.15 * a, 0.44 * a); L.halo(0, 5.4, 6.4, [0.17, 0.19, 0.62], 1.0 * a, 1.25); L.halo(0, 3.2, -3, [0.13, 0.12, 0.42], 0.8 * a, 1.15); L.spot(0.62, 1.36, -4.5, 0.22, 0.3, 0.15, 0.04); }
};
const norm = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

const ready = {};
function shape(kind) {
  if (!ready[kind]) { const g = new Geo(), t = new Geo(), parts = build[kind](g, t, rng(kind.length * 977 + 5)); ready[kind] = { g: g.empty ? null : g.build(), t: t.empty ? null : t.build(), parts: parts.map(p => ({ ...p, g: p.g && p.g.build(), t: p.t && p.t.build() })) }; }
  return ready[kind];
}

// Ground nothing grows through: rectangles in the plan, and how trodden the edges are.
export const BARE = { petrol: [[-6.4, -6.2, 6.4, 5.4]], playground: [[-6.6, -6, -0.6, -1.2], [2.2, -5.6, 4.8, 0.4], [-0.75, 0.6, 0.75, 6.8], [-4.1, 1.9, -1.9, 4.1]], chook: [[-3.2, -2.2, 3.2, 2.4], [-4.9, 3.1, -3.1, 4.9]], graveyard: [[2.3, 2.5, 5.4, 5.3]], pond: [[-4.4, -4.4, 4.4, 4.4], [-5.6, -2.4, 5.6, 2.4], [-2.4, -5.6, 2.4, 5.6]], church: [[-4, -7, 4, 3], [-2, 3, 2, 7]] };

export class Places {
  constructor(town) { this.town = town; this.list = []; }
  set(town) {
    this.list = town.places.filter(p => build[p.kind]).map(p => {
      const S = shape(p.kind), root = new THREE.Group(); root.position.set(p.x, 0, p.z); root.rotation.y = p.yaw;
      if (S.g) root.add(meshOf(S.g, kit.far)); if (S.t) root.add(meshOf(S.t, kit.cut));
      const moving = S.parts.map(q => { const o = new THREE.Group(); if (q.g) o.add(meshOf(q.g, kit.far)); if (q.t) o.add(meshOf(q.t, kit.cut)); o.position.set(...(q.at || [0, 0, 0])); root.add(o); return { o, move: q.move }; });
      this.town.put(root, p.x, p.z, 14); return { p, root, moving };
    });
  }
  // How far its glow carries: further than you can see, never across town.
  frame(dt, lamps, puffs, P, vis, day, under) {
    const t = clock(), G = U.uGlow.value;
    for (const q of this.list) {
      const { p } = q, d = Math.hypot(p.x - P.x, p.z - P.z), carry = 30 + vis * 1.2; if (d > Math.max(carry, vis + 24)) continue;
      if (q.root.visible) { const look = placeLocal(p, P.x, P.z); for (const m of q.moving) m.move(m.o, t, d, dt, look); }
      if (under) continue; const k = day ? 0.25 : 1;
      shine[p.kind]?.({
        glow: (name, r, g, b) => G[GLOW[name]].setRGB(r * k, g * k, b * k),
        lamp: (x, y, z, reach, r, g, b, o) => { if (d < vis + 22) { const w = placePoint(p, x, z); if (o?.dir) { const [a, e, f] = o.dir; o = { ...o, dir: [a * p.c + f * p.s, e, -a * p.s + f * p.c] }; } lamps.add(w.x, y, w.z, reach, r * k, g * k, b * k, o); } },
        spot: (x, y, z, s, r, g, b) => { if (d < vis + 14) { const w = placePoint(p, x, z); puffs.glow(w.x, y, w.z, s, r * k, g * k, b * k); } },
        halo: (x, y, z, c, a, far = 1) => { const w = placePoint(p, x, z); halo(puffs, P, vis, w.x, y, w.z, c, a * k, carry * far); }
      }, t, d);
    }
  }
}
// The glow of a light too deep in the fog to see itself.
export function halo(puffs, P, vis, x, y, z, c, k, carry) {
  const dx = x - P.x, dy = y - P.y, dz = z - P.z, d = Math.hypot(dx, dy, dz) || 1; if (d > carry) return;
  const m = Math.min(d, vis * 0.92), q = m / d, a = k * clamp((carry - d) / (carry * 0.55), 0, 1) * clamp(d / 14, 0.3, 1);
  for (const [s, b] of [[0.075, 0.4 * clamp((d - 14) / 14, 0, 1)], [0.19, 0.16], [0.5, 0.05]]) puffs.glow(P.x + dx * q, P.y + dy * q, P.z + dz * q, m * s, c[0] * a * b, c[1] * a * b, c[2] * a * b);
}

// --- the junk along the tracks ------------------------------------------------
// Fronts face -z, at the track. Each gives back [solid] or [solid, cut-out].
export function roadside(r) {
  const out = {}, make = (kind, fn) => { const g = new Geo(), t = new Geo(); g.jitter = 0.04; fn(g, t); out[kind] = [g.build(), t.empty ? null : t.build()]; };
  make('hoist', g => {
    g.mat('rust', 0x7f8684, { wet: 0.6 }).cyl(0, 1.05, 0, 0.035, 0.045, 2.1, 8).cyl(0, 1.2, 0, 0.055, 0.055, 0.3, 8); rod(g, [0.04, 1.15, 0], [0.34, 1.05, 0.05], 0.012); const E = q => [[q, 0], [0, q], [-q, 0], [0, -q]];
    for (const [x, z] of E(1.75)) { rod(g, [0, 1.95, 0], [x, 2.2, z], 0.022, 0.014, 6); rod(g, [0, 1.35, 0], [x * 0.5, 2.02, z * 0.5], 0.012, 0.012, 4); } for (const q of [0.7, 1.2, 1.7]) { const c = E(q); for (let i = 0; i < 4; i++) rod(g, [c[i][0], 1.97 + q * 0.13, c[i][1]], [c[(i + 1) % 4][0], 1.97 + q * 0.13, c[(i + 1) % 4][1]], 0.004, 0.004, 3); }
    // What is on it. Pegs, and a wind that never drops.
    const line = (i, q, k) => { const c = E(q), a = c[i], b = c[(i + 1) % 4]; return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, y: 1.95 + q * 0.13, yaw: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) }; };
    const cloth = (p, colour, pts, wind = 0.12) => { g.at(p.x, p.y, p.z, p.yaw); g.mat('cloth', colour, { sway: 0.05 }); for (const q of pts) { const v = q.map(([x, y]) => [x, y, -y * y * wind + 0.03 * Math.sin(x * 9)]); g.quad(...v).quad(v[1], v[0], v[3], v[2]); } g.at(0, 0, 0); };
    const strips = (x0, x1, y0, y1, n = 4) => Array.from({ length: n }, (_, i) => { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; return [[a, y0], [b, y0], [b, y1], [a, y1]]; });
    cloth(line(0, 1.7, 0.5), 0x9c978a, strips(-0.95, 0.95, -1.35, 0, 8)); g.at(0, 0, 0);
    cloth(line(1, 1.7, 0.3), 0x5a3a3a, [...strips(-0.22, 0.22, -0.62, 0), [[-0.42, -0.34], [-0.22, -0.2], [-0.22, 0], [-0.42, -0.2]], [[0.22, -0.2], [0.42, -0.34], [0.42, -0.2], [0.22, 0]]]);
    cloth(line(1, 1.7, 0.72), 0x3a4658, [...strips(-0.24, 0.24, -0.3, 0), ...[-0.17, 0, 0.17].map(x => [[x - 0.07, -1.0], [x + 0.07, -1.0], [x + 0.08, -0.28], [x - 0.08, -0.28]])]);   // three legs
    for (let i = 0; i < 5; i++) cloth(line(3, 1.7, 0.2 + i * 0.13), [0x8a8478, 0x8a8478, 0x7a3a30, 0x8a8478, 0x8a8478][i], [[[-0.045, -0.24], [0.045, -0.24], [0.045, 0], [-0.045, 0]], [[-0.13, -0.29], [0.045, -0.29], [0.045, -0.22], [-0.11, -0.22]]]);
    cloth(line(2, 1.2, 0.5), 0x7f7a6c, [...strips(-0.2, 0.2, -0.95, 0), [[-0.34, -1.1], [0.34, -1.1], [0.2, -0.6], [-0.2, -0.6]]]);
    g.mat('plain', 0x6a5a34).tube([{ p: [0.6, 0, 0.7], r: 0.2 }, { p: [0.6, 0.26, 0.7], r: 0.27 }], 10).mat('cloth', 0x8a8478).ball(0.6, 0.25, 0.7, 0.2, 0.09, 0.2, 8, 4);
  });
  make('car', g => { car(g, r, 0x5a4a3c, { open: 1 }); });
  make('phonebox', (g, t) => {
    g.mat('rust', 0x7a3a26, { wet: 0.5 }).box(0, 0.05, 0, 0.92, 0.1, 0.92).box(0, 2.28, 0, 0.98, 0.26, 0.98).box(0, 2.45, 0, 0.8, 0.08, 0.8); for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) g.box(x, 1.15, z, 0.07, 2.1, 0.07, 'y'); for (const y of [0.55, 1.15, 1.7]) { g.box(0, y, 0.43, 0.8, 0.035, 0.03); for (const x of [-0.43, 0.43]) g.box(x, y, 0, 0.03, 0.035, 0.8); } g.box(0, 0.3, 0.43, 0.8, 0.42, 0.02); for (const x of [-0.43, 0.43]) g.box(x, 0.3, 0, 0.02, 0.42, 0.8);
    g.mat('plain', 0xb8b49c, { glow: 'booth' }).box(0, 2.13, 0, 0.7, 0.03, 0.7); for (const [x, z, w, d] of [[0, -0.495, 0.8, 0.01], [0, 0.495, 0.8, 0.01], [-0.495, 0, 0.01, 0.8], [0.495, 0, 0.01, 0.8]]) g.box(x, 2.29, z, w, 0.15, d);
    t.at(0, 2.22, -0.503, Math.PI).word('BACK SOON', 0, 0, 0.14, 0x1a120d, 1.0).at(0, 0, 0);
    g.mat('rust', 0x2a2c2c, { wet: 0.7 }).box(0, 1.4, 0.33, 0.36, 0.5, 0.16).mat('plain', 0x8a8c86, { wet: 1 }).box(0.05, 1.33, 0.245, 0.16, 0.2, 0.01); for (let i = 0; i < 9; i++) g.mat('plain', 0x141414).box(0.05 + (i % 3 - 1) * 0.045, 1.39 - Math.floor(i / 3) * 0.05, 0.238, 0.03, 0.032, 0.01); g.mat('wood', 0x4a3a28).box(0, 1.0, 0.28, 0.7, 0.03, 0.26).mat('plain', 0x8a7a3a).box(-0.2, 1.05, 0.28, 0.2, 0.07, 0.17);
    // Off the hook. It has been for some time.
    g.mat('plain', 0x121212, { wet: 0.8 }).tube([{ p: [-0.14, 1.5, 0.24], r: 0.009 }, { p: [-0.24, 1.1, 0.1], r: 0.009 }, { p: [-0.2, 0.72, 0.02], r: 0.009 }], 5).tube([{ p: [-0.2, 0.74, 0.02], r: 0.026 }, { p: [-0.2, 0.56, 0.0], r: 0.022 }, { p: [-0.2, 0.5, -0.03], r: 0.034 }], 7).ball(-0.2, 0.75, -0.02, 0.036, 0.03, 0.04, 7, 5);
    g.at(0.44, 1.1, -0.44, -1.9).mat('rust', 0x7a3a26, { wet: 0.5 }).box(0.41, -0.8, 0, 0.8, 0.4, 0.025).box(0.03, 0, 0, 0.05, 2.0, 0.04).box(0.79, 0, 0, 0.05, 2.0, 0.04).box(0.41, 0.97, 0, 0.8, 0.06, 0.04).box(0.41, 0.05, 0, 0.8, 0.035, 0.03).at(0, 0, 0);
  });
  make('trolley', g => { g.at(0, 0, 0, 0.4, 0, 0).push(); trolley(g); g.pop().at(0, 0, 0); bear(g, 0, 0.51, 0.0, 0.4); g.mat('dirt', 0x3a3024).ball(0, 0, 0.1, 0.4, 0.05, 0.5, 8, 4); });
  make('bath', g => { // somebody is in no hurry to get out
    g.mat('plaster', 0xa09c90, { wet: 0.5 }).tube([{ p: [0, 0.2, 0], rx: 0.26, ry: 0.62 }, { p: [0, 0.4, 0], rx: 0.35, ry: 0.76 }, { p: [0, 0.6, 0], rx: 0.39, ry: 0.84 }, { p: [0, 0.63, 0], rx: 0.43, ry: 0.88 }, { p: [0, 0.6, 0], rx: 0.36, ry: 0.8 }, { p: [0, 0.35, 0], rx: 0.3, ry: 0.7, k: 0.4 }].map(q => q), 16, { up: 1 });
    g.mat('plain', 0x060807, { wet: 2 }).cyl(0, 0.53, 0, 0.36, 0.36, 0.01, 16); for (const z of [-0.36, 0.36]) g.cyl(0, 0.531, z, 0.34, 0.34, 0.01, 16); g.mat('rust', 0x6a6458, { wet: 0.5 }); for (const x of [-0.26, 0.26]) for (const z of [-0.5, 0.5]) g.tube([{ p: [x * 0.8, 0.3, z], r: 0.045 }, { p: [x * 1.15, 0.14, z * 1.06], r: 0.035 }, { p: [x * 1.1, 0.02, z * 1.08], r: 0.05 }], 6);
    rod(g, [0, 0.5, 0.88], [0, 0.82, 0.88], 0.018); rod(g, [0, 0.82, 0.88], [0, 0.8, 0.72], 0.018); for (const s of [-1, 1]) g.mat('plain', 0x23201a, { wet: 0.7 }).tube([{ p: [s * 0.12, 0.45, -0.42], r: 0.07 }, { p: [s * 0.12, 0.76, -0.5], r: 0.062 }, { p: [s * 0.13, 0.82, -0.47], r: 0.06 }], 8).ball(s * 0.13, 0.85, -0.42, 0.055, 0.05, 0.13, 8, 5); });
  make('fridge', g => { // not plugged in to anything
    g.mat('plaster', 0x8f8c80, { wet: 0.4 }).box(0, 0.85, 0.36, 0.72, 1.7, 0.05).box(-0.35, 0.85, 0.05, 0.05, 1.7, 0.64).box(0.35, 0.85, 0.05, 0.05, 1.7, 0.64).box(0, 1.68, 0.05, 0.72, 0.06, 0.66).box(0, 0.06, 0.05, 0.72, 0.12, 0.66); g.mat('plain', 0xa8aca4, { glow: 'fridge' }).box(0, 0.86, 0.33, 0.64, 1.5, 0.01); g.mat('plain', 0x8f9490).box(0, 0.6, 0.08, 0.64, 0.015, 0.48).box(0, 1.1, 0.08, 0.64, 0.015, 0.48);
    g.mat('plain', 0x4a5a34).cyl(-0.16, 0.73, 0.05, 0.05, 0.06, 0.24, 8).mat('plain', 0x7a3a2a).box(0.12, 0.66, 0.06, 0.2, 0.1, 0.2).mat('plain', 0x9a8a5a).ball(0.02, 1.19, 0.02, 0.09, 0.09, 0.09, 9, 6).mat('plain', 0x141210).ball(-0.012, 1.215, -0.062, 0.014).ball(0.052, 1.215, -0.062, 0.014).box(0.02, 1.16, -0.07, 0.06, 0.012, 0.02);
    g.at(-0.36, 0.86, -0.28, 1.95).mat('plaster', 0x8f8c80, { wet: 0.4 }).box(0.35, 0, 0, 0.7, 1.62, 0.07).mat('rust', 0x7a7c78, { wet: 0.9 }).box(0.62, 0.15, -0.05, 0.03, 0.3, 0.04).at(0, 0, 0); });
  make('lounge', g => { // the best seat in town
    furnitureSofa(g); g.at(0, 0, -1.05).mat('wood', 0x4a3420, { wet: 0.4 }).box(0, 0.3, 0, 0.85, 0.06, 0.5); for (const x of [-0.36, 0.36]) for (const z of [-0.18, 0.18]) g.box(x, 0.14, z, 0.04, 0.28, 0.04); g.mat('wood', 0x3a2818, { wet: 0.5 }).box(0, 0.62, 0, 0.72, 0.56, 0.44).mat('litter', 0x39434a, { glow: 'telly', wet: 1 }).box(-0.07, 0.63, 0.222, 0.48, 0.4, 0.012).mat('plain', 0x8a7a4a).cyl(0.27, 0.74, 0.225, 0.03, 0.03, 0.02, 9, 'z').cyl(0.27, 0.64, 0.225, 0.03, 0.03, 0.02, 9, 'z'); g.mat('rust', 0x8a8a84, { wet: 0.8 }); rod(g, [0, 0.9, 0], [-0.32, 1.45, 0.02], 0.007); rod(g, [0, 0.9, 0], [0.28, 1.5, 0.04], 0.007); g.at(0, 0, 0);
    g.mat('plain', 0x8a3a2a).tube([{ p: [0.62, 0.02, 0.1], r: 0.07 }, { p: [0.62, 0.2, 0.1], r: 0.11 }], 9, { caps: false }).mat('plain', 0xa39a7a).ball(0.62, 0.17, 0.1, 0.095, 0.06, 0.095, 8, 4); });
  make('letters', (g, t) => {
    g.mat('wood', 0x4a4236); for (const x of [-0.8, 0.8]) g.box(x, 0.5, 0, 0.09, 1.0, 0.09, 'y'); g.box(0, 0.98, 0, 1.95, 0.06, 0.16); const C = [0x7a7a70, 0x4a5a4a, 0x7a3a2a, 0x3f4a5a, 0x8a7a4a]; for (let i = 0; i < 5; i++) { const x = -0.76 + i * 0.38; g.at(x, 1.01, 0, r.range(-0.12, 0.12), 0, r.range(-0.06, 0.06)).mat('rust', C[i], { wet: 0.5 }); if (i === 3) { g.box(0, 0.02, 0, 0.3, 0.03, 0.4).box(-0.14, 0.13, 0, 0.02, 0.22, 0.4).box(0.14, 0.13, 0, 0.02, 0.22, 0.4).box(0, 0.24, 0.02, 0.3, 0.02, 0.42).mat('plain', 0x050505).box(0, 0.13, -0.17, 0.26, 0.2, 0.01).mat('plain', 0xa8a294); for (let k = 0; k < 6; k++) g.tri([-0.12 + k * 0.045, 0.235, -0.2], [-0.075 + k * 0.045, 0.235, -0.2], [-0.0975 + k * 0.045, 0.17, -0.2]).tri([-0.075 + k * 0.045, 0.035, -0.2], [-0.12 + k * 0.045, 0.035, -0.2], [-0.0975 + k * 0.045, 0.095, -0.2]); continue; }
      g.box(0, 0.13, 0, 0.3, 0.25, 0.38).mat('plain', 0x080808).box(0, 0.19, -0.192, 0.22, 0.035, 0.01); if (i === 1) for (let k = 0; k < 7; k++) g.mat('plain', [0x9a968a, 0x8a846f, 0xa39a80][k % 3]).push().at((k - 3) * 0.022, 0.19, -0.22, r.range(-0.4, 0.4), r.range(-0.4, 0.3)).box(0, 0, 0, 0.12, 0.006, 0.15).pop(); }
    g.at(0, 0, 0); for (let i = 0; i < 14; i++) g.mat('plain', r.pick([0x9a968a, 0x8a846f])).at(-0.38 + r.range(-0.35, 0.35), 0.02 + i * 0.003, -0.35 + r.range(-0.25, 0.25), r.range(0, 6)).box(0, 0, 0, 0.12, 0.004, 0.2); g.at(0, 0, 0); g.mat('wood', 0x7f7a66).box(0, 0.72, -0.06, 1.2, 0.26, 0.03); t.at(0, 0, -0.082, Math.PI).word('TOWN 0', 0, 0.63, 0.19, 0x2a201a, 1.1).at(0, 0, 0); });
  make('scarecrow', g => {
    g.mat('wood', 0x4a3c2a).cyl(0, 1.0, 0.03, 0.04, 0.05, 2.0, 6); rod(g, [-0.85, 1.52, 0.02], [0.85, 1.44, 0.02], 0.03); g.mat('cloth', 0x3f3a2e).tube([{ p: [0, 0.62, 0], rx: 0.34, ry: 0.2, k: 0.6 }, { p: [0, 1.0, 0], rx: 0.25, ry: 0.16 }, { p: [0, 1.45, 0], rx: 0.27, ry: 0.14 }, { p: [0, 1.58, 0], rx: 0.1, ry: 0.08 }], 11); for (const s of [-1, 1]) { g.mat('cloth', 0x3f3a2e).tube([{ p: [s * 0.18, 1.49, 0.01], r: 0.1 }, { p: [s * 0.55, 1.44, 0.01], r: 0.09 }, { p: [s * 0.74, 1.36, 0.0], r: 0.11 }], 8); for (let i = 0; i < 9; i++) { const a = r.range(-0.5, 0.5); rod(g.mat('wood', 0x8a7a44), [s * 0.74, 1.4, 0], [s * (0.95 + r.range(0, 0.1)), 1.32 + a * 0.3, a * 0.2], 0.006, 0.003, 3); } }
    g.mat('cloth', 0x7a6a4c).ball(0.02, 1.76, -0.02, 0.155, 0.19, 0.16, 11, 8).tube([{ p: [0, 1.52, 0], r: 0.11 }, { p: [0, 1.6, 0], r: 0.07 }], 9); g.mat('plain', 0x0c0907); for (const s of [-1, 1]) g.box(0.02 + s * 0.06, 1.8, -0.172, 0.05, 0.014, 0.02).box(0.02 + s * 0.06, 1.8, -0.172, 0.014, 0.05, 0.02); for (let i = 0; i < 7; i++) g.box(0.02 - 0.08 + i * 0.027, 1.685 + Math.abs(i - 3) * 0.011, -0.16, 0.006, 0.035, 0.02); g.mat('cloth', 0x2a241c).cyl(0.02, 1.9, 0, 0.27, 0.27, 0.02, 14).tube([{ p: [0.02, 1.9, 0], r: 0.15 }, { p: [0.05, 2.06, 0.02], r: 0.11 }], 10);
    for (const s of [-1, 1]) g.mat('cloth', 0x2f3440).tube([{ p: [s * 0.13, 0.7, 0], r: 0.1 }, { p: [s * 0.15, 0.2, 0.01], r: 0.09 }], 7).mat('plain', 0x1c1713, { wet: 0.6 }).box(s * 0.15, 0.06, -0.06, 0.11, 0.12, 0.28); });
  // Hung in the trees. The top of the string is at nought.
  make('boots', g => { g.mat('plain', 0x8a8272); for (const s of [-1, 1]) { rod(g, [0, 0, 0], [s * 0.08, -0.85 - s * 0.06, 0], 0.005, 0.005, 3); g.at(s * 0.08, -1.05 - s * 0.06, 0, s * 0.5, 0.5).mat('plain', 0x3a2a1c, { wet: 0.5 }).tube([{ p: [0, 0.2, 0], r: 0.07 }, { p: [0, 0, 0], r: 0.06 }, { p: [0, -0.08, -0.02], r: 0.062 }], 8).ball(0, -0.09, -0.09, 0.055, 0.05, 0.14, 8, 5).at(0, 0, 0).mat('plain', 0x8a8272); } });
  make('doll', g => { rod(g.mat('plain', 0x8a8272), [0, 0, 0], [0, -0.8, 0], 0.005, 0.005, 3); g.mat('plain', 0xa08a78, { wet: 0.5 }).ball(0, -0.9, 0, 0.1, 0.11, 0.1, 10, 7).mat('plain', 0x090807, { wet: 1 }).ball(0.036, -0.89, -0.09, 0.02).ball(-0.036, -0.89, -0.09, 0.02).mat('wool', 0x3a2818).ball(0, -0.86, 0.025, 0.108, 0.1, 0.1, 9, 6).mat('cloth', 0x8a7f78).tube([{ p: [0, -1.0, 0], r: 0.05 }, { p: [0, -1.12, 0], r: 0.09 }, { p: [0, -1.36, 0], r: 0.17 }], 10); g.mat('plain', 0xa08a78, { wet: 0.5 }); for (const s of [-1, 1]) { rod(g, [s * 0.07, -1.05, 0], [s * 0.2, -1.2, 0.02], 0.024, 0.02, 6); rod(g, [s * 0.05, -1.3, 0], [s * 0.06, -1.55, 0], 0.03, 0.024, 6); } });
  make('spoons', g => { g.mat('wood', 0x5a4a34).cyl(0, -0.3, 0, 0.14, 0.14, 0.025, 12); rod(g.mat('plain', 0x8a8272), [0, 0, 0], [0, -0.3, 0], 0.005, 0.005, 3); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, l = 0.3 + (i * 7 % 5) * 0.07; rod(g.mat('plain', 0x8a8272), [x, -0.3, z], [x, -0.3 - l, z], 0.003, 0.003, 3); g.mat('rust', 0x9a9c98, { wet: 1.3 }).box(x, -0.38 - l, z, 0.012, 0.16, 0.008).ball(x, -0.49 - l, z, 0.024, 0.04, 0.012, 7, 5); } });
  return out;
}
function furnitureSofa(g) { g.at(0, 0, 0.98).mat('cloth', 0x5a4a30, { wet: 0.2 }).box(0, 0.24, 0, 1.75, 0.26, 0.8).box(0, 0.62, 0.32, 1.75, 0.62, 0.22).box(-0.86, 0.42, 0, 0.2, 0.52, 0.84).box(0.86, 0.42, 0, 0.2, 0.52, 0.84); for (const x of [-0.39, 0.39]) g.at(x, 0.42, 0.93, 0, x > 0 ? 0.07 : 0, 0).box(0, 0, 0, 0.74, 0.15, 0.68); g.at(0.4, 0.485, 0.9).mat('cloth', 0x2f2618).ball(0, 0, 0, 0.22, 0.02, 0.2, 9, 4).at(0, 0, 0); }
// Which of them give light, and what kind. Everything here has been left on.
const GLOWS = {
  car: (L, t) => { const a = 0.75 + 0.25 * Math.sin(t * 2.1) * Math.sin(t * 5.3); L.lamp(0.5, 1.3, 0, 5, 1.3 * a, 0.86 * a, 0.36 * a); L.lamp(1.6, 0.9, -0.1, 4, 0.9 * a, 0.33 * a, 0.14 * a); L.halo(0.9, 1.0, 0, [0.4, 0.26, 0.1], 0.6 * a); },
  phonebox: (L, t) => { const a = flick(t, 3); L.lamp(0, 1.95, -0.1, 7, 1.0 * a, 1.05 * a, 0.72 * a, { wrap: 0.4 }); L.spot(0, 1.5, 0, 1.0, 0.09 * a, 0.095 * a, 0.06 * a); L.halo(0, 2.1, 0, [0.42, 0.45, 0.3], 0.95 * a); },
  fridge: (L, t) => { L.lamp(0, 1.1, -0.5, 5.5, 0.62, 0.74, 0.72, { wrap: 0.3 }); L.halo(0, 1, -0.2, [0.28, 0.35, 0.34], 0.7); },
  lounge: (L, t) => { const a = 0.65 + 0.35 * Math.abs(Math.sin(t * 7.1) * Math.sin(t * 3.3 + 1)) + 0.15 * Math.sin(t * 23); L.lamp(0, 0.8, -0.4, 5.5, 0.42 * a, 0.62 * a, 0.95 * a, { wrap: 0.5 }); L.halo(0, 0.8, 0, [0.16, 0.25, 0.44], 0.85 * a); }
};
export function roadLight(props, lamps, puffs, P, vis, day) {
  const t = clock(), G = U.uGlow.value, k = day ? 0.3 : 1, far = 16 + vis * 0.7; G[GLOW.booth].setRGB(3.4 * k * flick(t, 3), 3.6 * k * flick(t, 3), 2.4 * k * flick(t, 3)); G[GLOW.dome].setRGB(1.6 * k, 1.05 * k, 0.45 * k); G[GLOW.fridge].setRGB(0.75 * k, 0.95 * k, 0.92 * k); { const a = 0.7 + 0.3 * Math.sin(t * 23) * Math.sin(t * 7.1); G[GLOW.telly].setRGB(0.4 * a * k, 0.68 * a * k, 1.05 * a * k); }
  for (const p of props) { const f = GLOWS[p.kind]; if (!f) continue; const d = Math.hypot(p.x - P.x, p.z - P.z); if (d > Math.max(far, vis + 6)) continue; const c = Math.cos(p.yaw), s = Math.sin(p.yaw), w = (x, z) => ({ x: p.x + x * c + z * s, z: p.z - x * s + z * c });
    f({ lamp: (x, y, z, reach, r, g, b, o) => { if (d < vis + 7) { const q = w(x, z); lamps.add(q.x, y, q.z, reach, r * k, g * k, b * k, o); } }, spot: (x, y, z, s0, r, g, b) => { if (d < vis + 7) { const q = w(x, z); puffs.glow(q.x, y, q.z, s0, r * k, g * k, b * k); } }, halo: (x, y, z, col, a) => { const q = w(x, z); halo(puffs, P, vis, q.x, y, q.z, col, a * k * 0.85, far); } }, t + p.x); }
}
