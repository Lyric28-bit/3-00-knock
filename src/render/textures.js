// Every surface in the game, painted in code. One 256 px sheet per material, all
// held in a single texture array so the whole world can share one material.
// A value of 128 leaves the colour underneath alone; darker and lighter tint it.
import * as THREE from 'three';
import { rng } from '../rng.js';

const S = 256;
export const LAYERS = ['plain', 'clap', 'floor', 'paper', 'plaster', 'shingle', 'bark', 'brick', 'grass', 'dirt', 'leaf', 'twig',
  'blade', 'cloth', 'rust', 'text', 'text2', 'litter', 'pine', 'skin', 'scratch', 'stone', 'wood', 'picture', 'books', 'wool', 'lace',
  'sign1', 'sign2', 'sign3', 'dial', 'crayon', 'tally', 'faces', 'char', 'flag'];
export const LAYER = Object.fromEntries(LAYERS.map((k, i) => [k, i]));
// How many metres one sheet covers.
export const SIZE = { plain: 2, clap: 1.5, floor: 1.6, paper: 1.3, plaster: 2.6, shingle: 1.6, bark: 1.2, brick: 1.1, grass: 3, dirt: 3, leaf: 1, twig: 1,
  blade: 1, cloth: 0.8, rust: 1.2, text: 1, text2: 1, litter: 1, pine: 1, skin: 1.1, scratch: 1, stone: 1.6, wood: 1.1, picture: 1, books: 1, wool: 0.7, lace: 1,
  sign1: 1, sign2: 1, sign3: 1, dial: 1, crayon: 1, tally: 1, faces: 1, char: 1.2, flag: 1 };

// Words on the text sheets: x, y, w, h in the sheet, 0-1, y down.
export const WORDS = {};

function noiseGrid(r, n) { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r(); return g; }
function makeNoise(r) {
  const grids = new Map();
  const grid = n => { if (!grids.has(n)) grids.set(n, noiseGrid(r, n)); return grids.get(n); };
  const one = (u, v, nx, ny) => {   // tiles over 0-1
    const n = Math.max(nx, ny), g = grid(n), x = u * nx, y = v * ny;
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy);
    const X = ((xi % nx) + nx) % nx, Y = ((yi % ny) + ny) % ny, X1 = (X + 1) % nx, Y1 = (Y + 1) % ny;
    return (g[Y * n + X] * (1 - a) + g[Y * n + X1] * a) * (1 - b) + (g[Y1 * n + X] * (1 - a) + g[Y1 * n + X1] * a) * b;
  };
  const fbm = (u, v, nx, ny, oct = 4) => {
    let s = 0, a = 0.5, t = 0;
    for (let o = 0; o < oct; o++) { s += a * one(u, v, nx << o, ny << o); t += a; a *= 0.55; }
    return s / t;
  };
  return { one, fbm };
}

export function makeTextures(renderer) {
  const r = rng(77), { one, fbm } = makeNoise(r), data = new Uint8Array(S * S * 4 * LAYERS.length);
  const put = (layer, f) => {
    let o = LAYER[layer] * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = f(x / S, y / S, x, y);
      if (typeof c === 'number') { data[o] = data[o + 1] = data[o + 2] = Math.max(0, Math.min(255, c * 128)); data[o + 3] = 255; }
      else { data[o] = Math.min(255, c[0] * 128); data[o + 1] = Math.min(255, c[1] * 128); data[o + 2] = Math.min(255, c[2] * 128); data[o + 3] = c[3] === undefined ? 255 : c[3] * 255; }
      o += 4;
    }
  };
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = S;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  // Draw on a canvas; the drawing is repeated round the edges so it tiles.
  const paint = (layer, draw, { wrap = true, under = '#808080', rough = 0 } = {}) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S);
    if (under) { g.fillStyle = under; g.fillRect(0, 0, S, S); }
    const seed = r.int(1e9);
    for (let dy = wrap ? -1 : 0; dy <= (wrap ? 1 : 0); dy++) for (let dx = wrap ? -1 : 0; dx <= (wrap ? 1 : 0); dx++) {
      g.setTransform(1, 0, 0, 1, dx * S, dy * S); draw(g, rng(seed));
    }
    const px = g.getImageData(0, 0, S, S).data;
    if (rough) for (let i = 0; i < S * S; i++) if (px[i * 4 + 3] && fbm((i % S) / S, Math.floor(i / S) / S, 24, 24, 2) < rough) px[i * 4 + 3] = 0;
    // Clear pixels keep a neighbour's colour, or leaves get dark rims.
    if (!under) { let n = 0, R = 0, G = 0, B = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { R += px[i]; G += px[i + 1]; B += px[i + 2]; n++; }
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 40) { px[i] = R / n; px[i + 1] = G / n; px[i + 2] = B / n; } }
    data.set(px, LAYER[layer] * S * S * 4);
  };
  const grain = (u, v, k) => { const w = fbm(u, v, 2, 8 * k, 3); return 0.78 + 0.34 * fbm(u + 0.0, v, 3, 40, 3) + 0.12 * Math.sin((v * 14 * k + w * 9) * 6.283); };

  put('plain', (u, v) => 0.86 + 0.28 * fbm(u, v, 6, 6));
  put('clap', (u, v, x, y) => {           // weatherboards, paint coming off
    const n = 8, b = Math.floor(v * n), f = v * n - b, peel = fbm(u, v, 7, 14), wear = fbm(u, v, 3, 3);
    let c = 0.92 + 0.2 * (one(0.5, (b + 0.5) / n, 1, n) - 0.5) + 0.1 * (fbm(u, v, 4, 60, 2) - 0.5);
    if (peel > 0.56 + 0.1 * (1 - wear)) c *= 0.58 + 0.2 * fbm(u, v, 4, 64, 2);
    c *= 0.78 + 0.42 * wear;
    if (f > 0.86) c *= 0.36 + 0.3 * (1 - f) * 7; else if (f < 0.1) c *= 1.14;
    return c;
  });
  put('floor', (u, v) => {
    const n = 8, b = Math.floor(v * n), f = v * n - b, shift = one(0.1, (b + 0.5) / n, 1, n), cut = Math.abs(((u * 2 + shift * 2) % 1) - 0.5) < 0.006;
    let c = grain(u + shift, v, 1) * (0.8 + 0.4 * one(Math.floor(u * 2 + shift * 2) / 2 % 1, (b + 0.5) / n, 2, n)) * (0.72 + 0.5 * fbm(u, v, 3, 3));
    if (f < 0.05 || f > 0.95 || cut) c *= 0.3;
    return c;
  });
  put('wood', (u, v) => grain(u, v, 1) * (0.84 + 0.3 * fbm(u, v, 3, 3)));
  put('paper', (u, v) => {                // wallpaper: faded stripes and a small flower, water stains
    const st = Math.sin(u * 6.283 * 6) > 0.2 ? 1.05 : 0.9, cu = (u * 6) % 1 - 0.5, cv = (v * 6 + (Math.floor(u * 6) % 2) * 0.5) % 1 - 0.5, d = Math.hypot(cu, cv * 0.8), a = Math.atan2(cv, cu);
    const fl = d < 0.17 + 0.07 * Math.sin(a * 5) ? 0.78 : 1, stain = fbm(u, v, 3, 2), c = st * fl * (0.8 + 0.32 * fbm(u, v, 5, 5));
    const s = stain > 0.58 ? 0.7 : stain > 0.565 ? 0.55 : 1;
    return [c * s, c * s * (s < 1 ? 0.95 : 1), c * s * (s < 1 ? 0.84 : 1)];
  });
  put('plaster', (u, v) => {
    const crack = Math.abs(fbm(u, v, 4, 4) - 0.5), stain = fbm(u, v, 2, 3);
    return (0.82 + 0.3 * fbm(u, v, 8, 8)) * (crack < 0.006 ? 0.55 : 1) * (stain > 0.6 ? 0.8 : 1);
  });
  put('shingle', (u, v) => {
    const n = 10, b = Math.floor(v * n), f = v * n - b, m = 9, uu = u * m + (b % 2) * 0.5, k = Math.floor(uu) % m, e = uu - Math.floor(uu);
    let c = 0.7 + 0.6 * one((k + 0.5) / m, (b + 0.5) / n, m, n);
    c *= 0.8 + 0.35 * fbm(u, v, 10, 30, 2);
    if (e < 0.05 || f > 0.9) c *= 0.35;
    const moss = fbm(u, v, 4, 4);
    return moss > 0.6 ? [c * 0.8, c * 1.05, c * 0.7] : c;
  });
  put('bark', (u, v) => { const w = fbm(u, v, 14, 3, 3), c = Math.pow(Math.abs(w - 0.5) * 3.4, 0.7); return 0.45 + 0.75 * c + 0.25 * fbm(u, v, 20, 20, 2); });
  put('brick', (u, v) => {
    const n = 8, b = Math.floor(v * n), f = v * n - b, uu = u * 4 + (b % 2) * 0.5, k = Math.floor(uu) % 4, e = uu - Math.floor(uu);
    const w = 0.03 * (fbm(u, v, 20, 20, 2) - 0.5), mortar = e < 0.05 + w || f < 0.1 + w * 3;
    const c = (0.65 + 0.6 * one((k + 0.5) / 4, (b + 0.5) / n, 4, n)) * (0.75 + 0.5 * fbm(u, v, 16, 16, 3));
    return mortar ? 0.42 + 0.2 * fbm(u, v, 30, 30, 2) : c;
  });
  put('stone', (u, v) => {
    let d1 = 9, d2 = 9, id = 0; const n = 5, xi = Math.floor(u * n), yi = Math.floor(v * n);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = ((xi + i) % n + n) % n, b = ((yi + j) % n + n) % n, px = xi + i + 0.15 + 0.7 * one((a + 0.01) / n, (b + 0.01) / n, n, n), py = yi + j + 0.15 + 0.7 * one((b + 0.01) / n, (a + 0.01) / n, n, n);
      const d = Math.hypot(u * n - px, v * n - py); if (d < d1) { d2 = d1; d1 = d; id = a * 7 + b; } else if (d < d2) d2 = d;
    }
    return d2 - d1 < 0.07 ? 0.4 : (0.72 + 0.09 * (id % 5)) * (0.72 + 0.5 * fbm(u, v, 14, 14, 3));
  });
  put('grass', (u, v) => {
    const a = fbm(u, v, 5, 5), b = fbm(u, v, 40, 40, 2), c = 0.45 + 0.8 * b + 0.4 * (a - 0.5);
    return b > 0.62 ? [c * 1.12, c * 1.04, c * 0.72] : [c, c, c * 0.9];
  });
  put('dirt', (u, v) => {
    const a = fbm(u, v, 4, 4), b = fbm(u, v, 26, 26, 3), peb = fbm(u, v, 50, 50, 1);
    return (0.5 + 0.55 * b + 0.45 * (a - 0.5)) * (peb > 0.84 ? 1.5 : 1);
  });
  put('cloth', (u, v, x, y) => (0.86 + 0.22 * fbm(u, v, 5, 7)) * (0.95 + 0.05 * ((x + y) % 2)));
  put('wool', (u, v) => 0.55 + 0.85 * fbm(u, v, 22, 40, 2) * (0.8 + 0.3 * fbm(u, v, 4, 4)));
  put('rust', (u, v) => {
    const a = fbm(u, v, 5, 4), b = fbm(u, v, 24, 24, 3), c = 0.75 + 0.35 * b;
    return a > 0.56 ? [c * 1.05, c * 0.62, c * 0.4] : a > 0.52 ? [c * 0.85, c * 0.65, c * 0.55] : c;
  });
  put('skin', (u, v) => {
    const a = fbm(u, v, 4, 4), vein = Math.abs(fbm(u, v, 5, 5) - 0.5), wr = fbm(u, v, 6, 40, 2), c = 0.7 + 0.3 * a + 0.3 * wr;
    return vein < 0.018 ? [c * 0.72, c * 0.62, c * 0.7] : a > 0.62 ? [c * 0.95, c * 0.76, c * 0.72] : c;
  });

  // Leaves, twigs and grass: cut out of their sheets.
  paint('leaf', (g, r) => {
    for (let i = 0; i < 420; i++) {
      const x = r() * S, y = r() * S, a = r() * 6.28, l = 9 + r() * 10, c = 70 + r() * 90;
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${c * (0.9 + r() * 0.3)},${c},${c * 0.7})`;
      g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.55, l, 0); g.quadraticCurveTo(0, l * 0.55, -l, 0); g.fill();
      g.strokeStyle = 'rgba(30,30,20,.5)'; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
    }
  }, { under: null });
  const branch = (g, r, x, y, a, l, w, depth) => {
    g.lineWidth = w; const c = 90 + r() * 40; g.strokeStyle = `rgb(${c},${c * 0.95},${c * 0.88})`;
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 4; i++) {
      a += (r() - 0.5) * 0.5; x += Math.cos(a) * l / 4; y += Math.sin(a) * l / 4; g.lineTo(x, y);
      if (depth > 0) { g.stroke(); branch(g, r, x, y, a + (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.6), l * (0.45 + r() * 0.25), Math.max(1.6, w * 0.62), depth - 1); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); }
    }
    g.stroke();
  };
  paint('twig', (g, r) => { g.lineCap = 'round'; for (let i = 0; i < 3; i++) branch(g, r, 128 + (i - 1) * 14, 256, -1.57 + (i - 1) * 0.42, 170, 6, 3); }, { under: null, wrap: false });
  paint('pine', (g, r) => {
    g.lineCap = 'round';
    const spray = (x, y, a, l) => { g.lineWidth = 3; g.strokeStyle = '#6b5a48'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      for (let t = 0.08; t < 1; t += 0.035) for (const s of [-1, 1]) { const c = 80 + r() * 80, n = 20 * (1.15 - t * 0.6), b = a + s * (0.7 + r() * 0.4); g.lineWidth = 2.4; g.strokeStyle = `rgb(${c * 0.86},${c},${c * 0.84})`;
        g.beginPath(); g.moveTo(x + Math.cos(a) * l * t, y + Math.sin(a) * l * t); g.lineTo(x + Math.cos(a) * l * t + Math.cos(b) * n, y + Math.sin(a) * l * t + Math.sin(b) * n); g.stroke(); } };
    spray(128, 4, 1.57, 240);
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) spray(128, 14 + k * 28, 1.57 - s * (0.95 - k * 0.05), 118 - k * 11);
  }, { under: null, wrap: false });
  paint('blade', (g, r) => {
    for (let i = 0; i < 90; i++) {
      const x = 14 + r() * 228, h = 90 + r() * 150, b = (r() - 0.5) * 80, w = 3 + r() * 4, c = 80 + r() * 100;
      g.fillStyle = `rgb(${c * 1.06},${c},${c * 0.66})`; g.beginPath(); g.moveTo(x - w, 256); g.quadraticCurveTo(x, 256 - h * 0.6, x + b, 256 - h); g.quadraticCurveTo(x + w * 1.6, 256 - h * 0.5, x + w, 256); g.fill();
    }
  }, { under: null, wrap: false });
  paint('litter', (g, r) => {
    for (let i = 0; i < 95; i++) {
      const rad = Math.sqrt(r()) * 112, t = r() * 6.28, x = 128 + Math.cos(t) * rad, y = 128 + Math.sin(t) * rad, a = r() * 6.28, l = 9 + r() * 11, c = 70 + r() * 110;
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${c * 1.25},${c * 0.86},${c * 0.5})`;
      g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.2, -l * 0.8, l, 0); g.quadraticCurveTo(-l * 0.2, l * 0.7, -l, 0); g.fill(); g.restore();
    }
  }, { under: null, wrap: false });
  paint('scratch', (g, r) => {            // furniture has been dragged here
    g.lineCap = 'round';
    for (const x0 of [40, 66, 176, 206]) for (let k = 0; k < 4; k++) {
      const c = 150 + r() * 90; g.strokeStyle = `rgb(${c},${c * 0.92},${c * 0.78})`; g.lineWidth = 2 + r() * 4; g.beginPath();
      const x = x0 + r() * 11, w = 26 + r() * 10; g.moveTo(x, 10 + r() * 50); g.bezierCurveTo(x + w, 90, x - w * 0.6, 150, x + 12 + r() * 8, 250 - r() * 40); g.stroke();
    }
  }, { under: null, wrap: false, rough: 0.36 });
  paint('lace', (g) => { g.strokeStyle = '#a09a90'; g.lineWidth = 3; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 16 + 8, 0); g.lineTo(i * 16 + 8, S); g.moveTo(0, i * 16 + 8); g.lineTo(S, i * 16 + 8); g.stroke(); } }, { under: null });

  const words = (layer, rows, rough, face = '900 $px "Arial Narrow", Impact, Arial, sans-serif') => paint(layer, g => {
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const rh = S / rows.length;
    rows.forEach((row, j) => row.forEach((w, i) => {
      const cw = S / row.length; g.font = face.replace('$', rh * 0.92);
      const m = g.measureText(w).width, sx = Math.min(1, (cw * 0.92) / m);
      g.setTransform(sx, 0, 0, 1, (i + 0.5) * cw, (j + 0.54) * rh); g.fillText(w, 0, 0);
      WORDS[w] = { layer, x: i / row.length, y: j / rows.length, w: 1 / row.length, h: 1 / rows.length };
    }));
  }, { under: null, wrap: false, rough });
  words('text', [['CABIN'], ['1', '2', '3', '4', '5', '6'], ['7', '8', '9', '10', '11', '12'], ['BEACON', 'RADIO', 'MAP'], ['CAMERAS', 'FENCE', 'KEEP OUT']], 0.27);
  words('text2', [['PETROL', 'FUEL', 'NO SIGNAL'], ['ON', 'OFF', 'I', 'O'], ['XII', 'III', 'VI', 'IX'], ['DANGER', 'SAFE', 'TOWN']], 0.22);

  paint('picture', (g, r) => {            // an oil painting of a house by some trees, varnish gone brown
    const sky = g.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, '#8a7a52'); sky.addColorStop(0.6, '#b59a66'); sky.addColorStop(1, '#3a3220'); g.fillStyle = sky; g.fillRect(0, 0, S, S);
    g.fillStyle = '#4a4028'; g.beginPath(); g.moveTo(0, 170); g.quadraticCurveTo(120, 140, 256, 176); g.lineTo(256, 256); g.lineTo(0, 256); g.fill();
    g.fillStyle = '#241c14'; g.fillRect(96, 110, 62, 56); g.beginPath(); g.moveTo(88, 112); g.lineTo(127, 74); g.lineTo(166, 112); g.fill(); g.fillStyle = '#d8b25a'; g.fillRect(120, 128, 9, 13);
    for (let i = 0; i < 6; i++) { g.strokeStyle = '#1c1710'; branch(g, r, 20 + i * 8 + (i > 2 ? 150 : 0), 200, -1.57, 120, 5, 2); }
  }, { wrap: false });
  paint('books', (g, r) => {
    g.fillStyle = '#1a1612'; g.fillRect(0, 0, S, S);
    for (let j = 0; j < 2; j++) for (let x = 2; x < 250;) { const w = 9 + r() * 16, h = 84 + r() * 34, lean = r() < 0.1; const c = r.pick(['#6d3a30', '#4d5a3e', '#6b5a35', '#3c4858', '#5b4a3c', '#7d7460']);
      g.fillStyle = c; g.fillRect(x, j * 128 + 126 - h, lean ? w * 1.4 : w - 1.5, h); g.fillStyle = 'rgba(210,180,100,.5)'; g.fillRect(x + 2, j * 128 + 126 - h + 12, w - 5, 3); g.fillRect(x + 2, j * 128 + 110, w - 5, 2); x += lean ? w * 1.4 : w; }
  }, { wrap: false });

  // --- signs, and what is left in the houses ---
  words('sign1', [['THE BIG CHOOK'], ['GIFT SHOP SHUT'], ['BACK IN 5 MINUTES'], ['NO SWIMMING'], ['PLOTS AVAILABLE'], ['SERVICE 3:00'], ['BRING A TORCH'], ['STILL FOR SALE']], 0.2);
  words('sign2', [['UNLEADED', '3.00'], ['DIESEL', '30.0'], ['OPEN HOME', 'FOR SALE'], ['RESERVED', 'TOLD YOU'], ['BACK SOON', 'OPENED IT'], ['TOWN 0', 'LAST PETROL']], 0.2);
  words('sign3', [['HAPPY BIRTHDAY'], ['NO GNOMES'], ['PLEASE DO NOT WATER'], ['DO NOT KNOCK'], ['UNDER 12s ONLY'], ['QUIET PLEASE'], ['WIPE YOUR FEET'], ['WE ARE NOT HOME']], 0.16, '700 $px "Segoe Print", "Comic Sans MS", "Bradley Hand ITC", cursive');
  paint('dial', g => {                    // stopped at three
    g.fillStyle = '#b9b09a'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.strokeStyle = '#3a2c1c'; g.lineWidth = 11; g.beginPath(); g.arc(128, 128, 117, 0, 7); g.stroke();
    g.fillStyle = '#1b1612'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 32px Georgia, serif';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = i / 12 * 6.2832; const T = g.getTransform(); g.translate(128 + Math.sin(a) * 88, 128 - Math.cos(a) * 88); g.rotate(a); g.scale(0.8, 1); g.fillText(n, 0, 0); g.setTransform(T); });
    g.strokeStyle = '#100c08'; g.lineCap = 'round'; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 144); g.lineTo(128, 52); g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(114, 128); g.lineTo(184, 128); g.stroke(); g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill();
  }, { under: null, wrap: false });
  paint('crayon', (g, r) => {             // four drawings by somebody small
    g.fillStyle = '#a8a190'; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (c, w, pts) => { g.strokeStyle = c; for (let k = 0; k < 2; k++) { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => { const a = x + (r() - 0.5) * 3, b = y + (r() - 0.5) * 3; i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); } };
    const scrawl = (c, x, y, w, h, n) => { const p = []; for (let i = 0; i < n; i++) p.push([x + (i & 1 ? w : 0) + (r() - 0.5) * 5, y + h * i / n]); line(c, 3, p); };
    const man = (x, y, h, c, face) => { line(c, 3, [[x, y - h * 0.62], [x, y - h * 0.3]]); line(c, 3, [[x, y - h * 0.3], [x - h * 0.12, y]]); line(c, 3, [[x, y - h * 0.3], [x + h * 0.12, y]]); line(c, 3, [[x - h * 0.17, y - h * 0.42], [x, y - h * 0.55], [x + h * 0.17, y - h * 0.42]]); g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.arc(x, y - h * 0.75, h * 0.13, 0, 7); g.stroke(); if (face) { g.fillStyle = c; g.fillRect(x - 4, y - h * 0.78, 2.5, 2.5); g.fillRect(x + 2, y - h * 0.78, 2.5, 2.5); } };
    for (const [ox, oy] of [[0, 0], [128, 0], [0, 128], [128, 128]]) { g.strokeStyle = 'rgba(40,30,20,.5)'; g.lineWidth = 2; g.strokeRect(ox + 1, oy + 1, 126, 126); scrawl('#5a6b34', ox + 8, oy + 108, 112, 14, 12); }
    line('#7a3322', 3, [[24, 108], [24, 70], [44, 50], [64, 70], [64, 108], [24, 108]]); line('#c08a2a', 4, [[40, 108], [40, 88], [50, 88], [50, 108]]); man(100, 110, 88, '#15120f', false);                 // the cabin, and the one outside it
    man(154, 110, 46, '#8a2d22', true); man(180, 110, 58, '#2d4a7a', true); man(204, 110, 40, '#3f6b38', true); man(236, 110, 60, '#15120f', false);                                                       // the family, and one more
    scrawl('#15120f', 14, 146, 100, 74, 60); g.fillStyle = '#c9b25a'; g.fillRect(50, 176, 7, 9); g.fillRect(70, 176, 7, 9);                                                                                  // just dark, with eyes
    g.fillStyle = '#d9d2c0'; line('#b8392b', 4, [[166, 176], [172, 160], [178, 176], [184, 158], [190, 176]]); line('#c9c2ac', 5, [[158, 232], [160, 196], [174, 180], [196, 186], [214, 214], [200, 234], [158, 232]]); line('#c08a2a', 4, [[158, 194], [142, 200], [158, 206]]);   // the chook
  }, { under: null, wrap: false });
  paint('tally', (g, r) => {              // days, or something like days
    g.lineCap = 'round'; for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) { const x = 8 + i * 42 + r() * 5, y = 6 + j * 36 + r() * 5; for (let k = 0; k < 5; k++) { const c = 170 + r() * 60; g.strokeStyle = `rgb(${c},${c * 0.95},${c * 0.85})`; g.lineWidth = 1.8 + r() * 1.6; g.beginPath(); if (k < 4) { g.moveTo(x + k * 7 + r() * 2, y + r() * 4); g.lineTo(x + k * 7 + r() * 3 - 1, y + 24 + r() * 4); } else { g.moveTo(x - 4, y + 21 + r() * 4); g.lineTo(x + 28, y + 4 + r() * 4); } g.stroke(); } }
  }, { under: null, wrap: false, rough: 0.3 });
  paint('faces', (g, r) => {              // four photographs. Somebody has been at the last one.
    const skin = ['#a39a88', '#968c7a', '#aaa08d', '#9a907e']; [[0, 0], [128, 0], [0, 128], [128, 128]].forEach(([x, y], i) => {
      const b = g.createLinearGradient(x, y, x, y + 128); b.addColorStop(0, '#5c5344'); b.addColorStop(1, '#2e281f'); g.fillStyle = b; g.fillRect(x, y, 128, 128);
      g.fillStyle = ['#24211d', '#3a332a', '#1f1d1a', '#2b2722'][i]; g.beginPath(); g.ellipse(x + 64, y + 128, 46 - i * 3, 42, 0, 0, 7); g.fill(); g.fillStyle = skin[i]; g.fillRect(x + 56, y + 78, 16, 18); g.beginPath(); g.ellipse(x + 64, y + 58, 20, 26, 0, 0, 7); g.fill();
      g.fillStyle = '#1c1814'; g.beginPath(); if (i & 1) g.ellipse(x + 64, y + 42, 26, 20, 0, 3.14, 6.3); else g.ellipse(x + 64, y + 40, 21, 14, 0, 3.14, 6.3); g.fill(); g.fillRect(x + 54, y + 55, 6, 4); g.fillRect(x + 68, y + 55, 6, 4); g.fillRect(x + 57, y + 72, 14, 2);
      if (i === 3) { g.strokeStyle = '#8a8474'; for (let k = 0; k < 34; k++) { g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(x + 36 + r() * 30, y + 26 + r() * 60); g.lineTo(x + 60 + r() * 34, y + 26 + r() * 60); g.stroke(); } }
      g.strokeStyle = '#1a150f'; g.lineWidth = 5; g.strokeRect(x + 2, y + 2, 124, 124);
    });
  }, { under: null, wrap: false });
  // Burnt boards: long splits down the grain, short cracks across it that never line up, ash in the hollows.
  put('char', (u, v) => { const n = 6, x = u * n + 0.35 * fbm(u, v, 3, 5) - 0.17, i = ((Math.floor(x) % n) + n) % n, a = x - Math.floor(x), m = 5 + (i * 3) % 4, y = v * m + i * 0.37 + 0.55 * fbm(u, v, 9, 4), b = y - Math.floor(y), e = Math.min(a, 1 - a), f = Math.min(b, 1 - b), split = Math.min(1, 0.25 + e * 9), crack = Math.min(1, 0.45 + f * 7 + 0.5 * fbm(u, v, 12, 12)); return split * crack * (0.5 + 0.5 * fbm(u, v, 26, 6, 3)) * (0.55 + 0.9 * fbm(u, v, 3, 3)); });
  paint('flag', g => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 3, S, 5); ['#b9b9b9', '#969696', '#c8c8c8', '#a4a4a4'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(i * 64 + 4, 6); g.lineTo(i * 64 + 60, 6); g.lineTo(i * 64 + 32, 120); g.fill(); }); }, { under: null });

  const tex = new THREE.DataArrayTexture(data, S, S, LAYERS.length);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); tex.needsUpdate = true;
  return tex;
}
