// Everything written down in the cabin: the whiteboard, the order screen, and paint on wood.
import * as THREE from 'three';
import { COATS, UPGRADES } from '../tuning.js';
import { BOARD, LAPTOP, SHOP, HAUL_TIME, OVER, FIXES, SWITCHES, TROUBLE, shopLine, dollars } from '../signs.js';
import { LEVERS } from '../sim/town.js';
import { settings, keyName } from '../settings.js';
import { rng, clamp } from '../rng.js';
import { Geo, U, worldMaterial, meshOf } from './gfx.js';

const MARKER = '"Permanent Marker", "Segoe Print", "Comic Sans MS", cursive', SCREEN = '"Courier Prime", "Courier New", monospace', PAINT = '900 {}px "Arial Narrow", Impact, Arial, sans-serif';
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return { c, g: c.getContext('2d'), t }; };
// A canvas lit by the same lamps, torch and fog as everything else. cut: only the paint, not what is round it.
function lit(tex, cut) {
  const m = worldMaterial(cut ? 'cut' : 'solid', { offset: cut, flat: 1, key: 'pic', uniforms: { uPic: { value: tex } } }), was = m.onBeforeCompile;
  m.onBeforeCompile = s => { was(s); s.fragmentShader = s.fragmentShader.replace('uniform sampler2DArray uTex;', 'uniform sampler2DArray uTex; uniform sampler2D uPic;').replace('vec4 tx = texture(uTex, vec3(vT, floor(vM.x + 0.5)));', 'vec4 tx = texture2D(uPic, vT);').replace('diffuseColor.rgb *= tx.rgb * 2.0;', 'diffuseColor.rgb *= tx.rgb;'); };
  return m;
}
const card = (w, h, mat, wet = 0) => meshOf(new Geo().mat('plain', 0xffffff, { wet }).card(0, -h / 2, w, h), mat, { cast: false });
// The handwriting arrives a moment after the game does.
export const onFonts = f => { document.fonts?.load?.('40px "Permanent Marker"').then(f, () => {}); document.fonts?.load?.('700 40px "Courier Prime"').then(f, () => {}); };

// --- the whiteboard ---------------------------------------------------------------
const BW = 2048, BH = Math.round(BW * BOARD.h / BOARD.w), BLACK = '#17181c', RED = '#b3201c', GREEN = '#14703a';
export class Whiteboard {
  constructor() {
    this.s = sheet(BW, BH); this.back = document.createElement('canvas'); this.back.width = BW; this.back.height = BH; this.wipe();
    this.mesh = card(BOARD.w, BOARD.h, lit(this.s.t), 0.25); this.mesh.position.set(BOARD.x, BOARD.y, BOARD.z); this.key = ''; this.shown = null; this.gain = null; onFonts(() => { this.key = ''; });
  }
  // An old board that never quite wipes clean.
  wipe() {
    const g = this.back.getContext('2d'), r = rng(5); g.fillStyle = '#d9dad3'; g.fillRect(0, 0, BW, BH);
    for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${r.pick(['90,95,110', '120,60,60', '70,100,80'])},${0.012 + r() * 0.03})`; g.lineWidth = 18 + r() * 50; g.lineCap = 'round'; const x = r() * BW, y = r() * BH; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r.range(-160, 160), y + r.range(-90, 90), x + r.range(-420, 420), y + r.range(-60, 60)); g.stroke(); }
    for (const [x0, y0, x1, y1] of [[0, 0, 0, 90], [0, BH, 0, BH - 90], [0, 0, 60, 0], [BW, 0, BW - 60, 0]]) { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(70,60,40,.35)'); q.addColorStop(1, 'rgba(70,60,40,0)'); g.fillStyle = q; g.fillRect(0, 0, BW, BH); }
  }
  // Nobody writes in a dead straight line.
  write(text, x, y, size, colour, { fit = 0, right = false, turn = 0 } = {}) {
    const g = this.s.g, r = rng(text.length * 97 + Math.round(x + y)); g.font = `${size}px ${MARKER}`; const w = g.measureText(text).width, k = fit && w > fit ? fit / w : 1;
    g.save(); g.translate(right ? x - w * k : x, y); g.rotate(turn + (r() - 0.5) * 0.008); g.scale(k, k < 1 ? Math.max(k, 0.8) : 1); g.fillStyle = colour; let at = 0; for (const ch of text) { const cw = g.measureText(ch).width; g.save(); g.translate(at, (r() - 0.5) * size * 0.05); g.rotate((r() - 0.5) * 0.045); g.fillText(ch, 0, 0); g.restore(); at += cw; } g.restore(); return w * k;
  }
  line(pts, width, colour) { const g = this.s.g; g.strokeStyle = colour; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
  update(dt, b) {
    if (!b) return;
    // The number runs up when something goes in the crate, with what it was worth beside it.
    if (this.shown === null || b.got < this.shown || b.left !== this.left) { this.shown = b.got; this.gain = null; } else if (b.got > (this.to ?? b.got)) this.gain = { n: b.got - this.to + (this.gain?.n || 0), t: 7 };
    this.to = b.got; this.left = b.left; if (this.shown < b.got) this.shown = Math.min(b.got, this.shown + Math.max(40, (b.got - this.shown) * 4) * dt); if (this.gain && (this.gain.t -= dt) <= 0) this.gain = null;
    const got = Math.round(this.shown), key = JSON.stringify([b, got, this.gain?.n]); if (key === this.key) return; this.key = key; this.draw(b, got);
  }
  draw(b, got) {
    const g = this.s.g, r = rng(9); g.drawImage(this.back, 0, 0); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const need = this.write('WE NEED', 70, 172, 104, BLACK); this.write(dollars(b.need), 70 + need + 50, 186, 176, RED);
    const g1 = this.write("WE'VE GOT", 70, 372, 104, BLACK), g2 = this.write(dollars(got), 70 + g1 + 50, 388, 176, GREEN);
    if (this.gain) this.write('+' + dollars(this.gain.n), 70 + g1 + 50 + g2 + 40, 372, 92, GREEN, { turn: -0.06, fit: 1330 - (70 + g1 + 50 + g2 + 40) });
    // How far along, coloured in by hand.
    const X = 74, Y = 436, W = 1240, H = 74, full = clamp(got / Math.max(1, b.need), 0, 1) * W, n = Math.floor(full / 11);
    if (n > 0) this.line(Array.from({ length: n * 2 }, (_, i) => [X + 6 + Math.floor(i / 2) * 11 + (i % 2 ? 9 : 0) + (r() - 0.5) * 3, i % 2 ? Y + 6 + r() * 5 : Y + H - 6 - r() * 5]), 10, GREEN);
    this.line([[X, Y + 3], [X + W * 0.5, Y - 2], [X + W, Y + 2], [X + W + 3, Y + H], [X + W * 0.4, Y + H + 3], [X - 2, Y + H - 1], [X, Y - 4]], 8, BLACK);
    // Nights
    const last = b.left <= 1, x0 = 1430; this.line([[1380, 60], [1376, 300], [1382, 512]], 7, BLACK);
    if (last) { this.write('LAST', x0, 220, 200, RED, { fit: 540 }); this.write('NIGHT', x0, 420, 200, RED, { fit: 540 }); }
    else { const w = this.write(String(b.left), x0 + 10, 330, 330, RED); this.write('NIGHTS', x0 + w + 40, 200, 110, BLACK, { fit: BW - x0 - w - 90 }); this.write('LEFT', x0 + w + 40, 326, 110, BLACK, { fit: BW - x0 - w - 90 });
      for (let i = 0; i < 7; i++) { const x = x0 + 24 + i * 78, y = 400; this.line([[x, y], [x + 50, y - 3], [x + 52, y + 54], [x - 2, y + 56], [x, y - 3]], 6, BLACK); if (i < 7 - b.left) { this.line([[x - 8, y - 8], [x + 58, y + 62]], 9, RED); this.line([[x + 60, y - 6], [x - 8, y + 64]], 9, RED); } } }
    this.line([[70, 560], [900, 555], [BW - 70, 562]], 7, BLACK);
    if (b.crew) this.names(b); else if (b.haul) this.jobs(b); else this.write(b.line, 74, 770, 150, BLACK, { fit: BW - 150 });
    this.s.t.needsUpdate = true;
  }
  // At night: what to do, a step to a line, and in the corner somebody's note about the house that opens late.
  jobs(b) {
    const w = 1250, n = b.line.length > 24 ? 3 : 1, words = b.line.split(' '), rows = b.line.split(/(?<=[.!]) /);
    while (rows.length > n) { const i = rows.reduce((q, t, k) => k && t.length + rows[k - 1].length < rows[q].length + rows[q - 1].length ? k : q, 1); rows.splice(i - 1, 2, rows[i - 1] + ' ' + rows[i]); }
    if (rows.length === 1 && words.length > 3) { const half = Math.ceil(words.length / 2); rows.splice(0, 1, words.slice(0, half).join(' '), words.slice(half).join(' ')); }
    const step = rows.length > 2 ? 104 : 128; rows.forEach((t, i) => this.write(t, 74, (rows.length > 2 ? 668 : 700) + i * step, rows.length > 2 ? 116 : 132, BLACK, { fit: w }));
    const h = b.haul, x = 1424, fit = BW - x - 64, turn = -0.025, ink = '#1f4f86'; this.line([[1378, 604], [1384, 740], [1379, 868]], 5, '#8d9095');
    this.write(`HOUSE ${h.house}:`, x, 664, 84, ink, { turn, fit }); this.write(`STRONGBOX, ${dollars(h.value)}`, x, 736, 66, ink, { turn, fit });
    const out = h.open ? ["IT'S OPEN NOW.", 'TAKES BOTH HANDS.'] : ['NAILED SHUT', `TILL ${HAUL_TIME}`]; out.forEach((t, i) => this.write(t, x, 804 + i * 66, h.open ? 60 : 66, h.open ? GREEN : RED, { turn, fit }));
    if (h.done) { this.line([[x - 16, 640], [x + 300, 750], [x + fit, 862]], 15, BLACK); this.line([[x + fit - 6, 622], [x + 280, 748], [x - 10, 872]], 15, BLACK); }
  }
  names(b) {
    this.write(b.line, 74, 662, 92, BLACK, { fit: BW - 150 }); const all = b.crew.length; this.write('READY?', 74, 830, 118, RED, { fit: 400 });
    const x0 = 520, w = (BW - x0 - 50) / Math.max(2, all);
    b.crew.forEach((q, i) => { const x = x0 + i * w, y = 752, c = INK[q.n - 1]; this.line([[x, y], [x + 84, y - 4], [x + 88, y + 84], [x - 3, y + 88], [x, y - 5]], 9, BLACK); if (q.ready) this.line([[x + 12, y + 40], [x + 38, y + 78], [x + 116, y - 38]], 20, c); this.write(q.name.toUpperCase(), x + 114, 832, 96, c, { fit: w - 140 }); });
  }
}

// --- how the cabin works, in the control room --------------------------------------
// The same pen and the same person. Drawn again only when a key is changed or another switch can be on.
export class HowBoards {
  constructor() {
    const make = (b, w, turn) => { const s = sheet(w, Math.round(w * b.h / b.w)), mesh = card(b.w, b.h, lit(s.t), 0.2); mesh.position.set(b.x, b.y, b.z); mesh.rotation.y = turn; return { s, mesh, w, h: s.c.height, write: Whiteboard.prototype.write, line: Whiteboard.prototype.line }; };
    this.over = make(OVER, 2048, -Math.PI / 2); this.fixes = make(FIXES, 1536, Math.PI); this.meshes = [this.over.mesh, this.fixes.mesh]; this.key = ''; onFonts(() => { this.key = ''; });
  }
  update(units = 3) {
    const key = { use: keyName(settings.keys.use), radio: keyName(settings.keys.radio) }, now = JSON.stringify([key, units]); if (now === this.key) return; this.key = now;
    for (const b of [this.over, this.fixes]) { const g = b.s.g, r = rng(b.w); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#d4d5cd'; g.fillRect(0, 0, b.w, b.h); for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(90,95,110,${0.012 + r() * 0.03})`; g.lineWidth = 16 + r() * 40; g.lineCap = 'round'; const x = r() * b.w, y = r() * b.h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-300, 300), y + r.range(-50, 50)); g.stroke(); } }
    const a = this.over, words = SWITCHES(key), step = a.w / OVER.w; a.write(units >= LEVERS.length ? 'THEY CAN ALL BE ON.' : `ONLY ${units} CAN BE ON AT ONCE.`, 50, 108, 96, RED);
    LEVERS.forEach((l, i) => { const x = (l.z - OVER.z + OVER.w / 2) * step, w = 0.6 * step; if (i) a.line([[x - w / 2, 152], [x - w / 2 + 3, 392]], 5, '#8d9095'); words[l.k].forEach((t, k) => { const g = a.s.g; g.font = `62px ${MARKER}`; const n = Math.min(w - 34, g.measureText(t).width); a.write(t, x - n / 2, 226 + k * 76, 62, BLACK, { fit: w - 34 }); }); a.line([[x, 330], [x + 1, 388]], 8, RED); a.line([[x - 17, 366], [x + 1, 392], [x + 18, 366]], 8, RED); });
    const f = this.fixes; f.write('WHEN THINGS GO WRONG', 56, 122, 100, BLACK, { fit: f.w - 112 }); f.line([[56, 156], [700, 150], [f.w - 60, 158]], 7, BLACK);
    const rows = TROUBLE(key), gap = (f.h - 190) / rows.length; rows.forEach(([t, d], i) => { const y = 258 + i * gap; f.write(t, 56, y, 76, RED, { fit: 500 }); f.write(d, 600, y, 72, BLACK, { fit: f.w - 650 }); });
    a.s.t.needsUpdate = f.s.t.needsUpdate = true;
  }
}
const INK = ['#9a7400', '#a02a1c', '#1f6a3a', '#1f4f86'];      // the coats, as marker pens

// --- the order screen -----------------------------------------------------------------
const VERT = 'varying vec2 v; void main(){ v = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export class Laptop {
  constructor() {
    this.s = sheet(SHOP.w, SHOP.h); this.key = ''; onFonts(() => { this.key = ''; });
    this.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: this.s.t }, k: { value: 0 }, uTime: U.uTime }, vertexShader: VERT,
      fragmentShader: 'uniform sampler2D t; uniform float k, uTime; varying vec2 v; void main(){ vec3 c = texture2D(t, v).rgb; vec2 q = v - 0.5; float e = 1.0 - dot(q, q) * 0.5, roll = 1.0 + 0.05 * smoothstep(0.08, 0.0, abs(fract(v.y - uTime * 0.09) - 0.5)); gl_FragColor = vec4((c * 1.05 + vec3(0.006, 0.010, 0.016)) * k * e * roll + vec3(0.003, 0.004, 0.005), 1.0); }' });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(LAPTOP.w, LAPTOP.h), this.mat); this.mesh.position.set(LAPTOP.x, LAPTOP.y, LAPTOP.z); this.mesh.rotation.x = -LAPTOP.tilt; this.light = 0;
  }
  // m: the ledger everybody has. at: the line this player is looking at, -1 for none.
  update(dt, m, at, open, power) {
    this.light += ((power ? (open ? 1 : 0.55) : 0) - this.light) * Math.min(1, dt * 6); this.mat.uniforms.k.value = this.light; if (!m) return;
    const key = open ? JSON.stringify([m.money, m.loot.length, m.upgrades, m.votes, m.crew.map(q => q.conn), at]) : 'shut'; if (key === this.key) return; this.key = key; if (open) this.draw(m, at); else this.shut(); this.s.t.needsUpdate = true;
  }
  text(t, x, y, size, colour, o = {}) { const g = this.s.g; g.font = `700 ${size}px ${SCREEN}`; g.fillStyle = colour; g.textAlign = o.right ? 'right' : o.mid ? 'center' : 'left'; g.textBaseline = 'middle'; g.fillText(t, x, y, o.fit); }
  shut() { const g = this.s.g; g.fillStyle = '#050b16'; g.fillRect(0, 0, SHOP.w, SHOP.h); this.text('HOLLIS & DAUGHTER', 512, 300, 56, '#7f98b8', { mid: true }); this.text('CLOSED. BACK AT SUNRISE', 512, 390, 46, '#52678a', { mid: true }); }
  draw(m, at) {
    const g = this.s.g, { w, h, top, row, rows, pad } = SHOP, half = w / 2, sum = m.loot.reduce((s, l) => s + l.value, 0); g.fillStyle = '#071024'; g.fillRect(0, 0, w, h); g.fillStyle = '#12305e'; g.fillRect(0, 0, w, top - 14);
    this.text('HOLLIS & DAUGHTER', pad, 30, 34, '#b8cbe6'); this.text('Everything delivered before dark', pad, 65, 25, '#8aa3c6'); this.text(m.money < 0 ? 'YOU OWE ' + dollars(m.money).slice(1) : 'YOU HAVE ' + dollars(m.money), w - pad, 30, 40, m.money < 0 ? '#ff8d76' : '#ffe08a', { right: true }); if (sum) this.text(`and ${dollars(sum)} of loot to sell`, w - pad, 66, 25, '#d9c98f', { right: true });
    UPGRADES.forEach((u, i) => {
      const x = i < rows ? 0 : half, y = top + (i % rows) * row, on = i === at, s = shopLine(m, u), done = s.cost == null, poor = s.short > 0, far = x + half - pad;
      if (on) { g.fillStyle = done ? '#1b2a44' : poor ? '#4a2430' : '#2a62c0'; g.fillRect(x + 8, y + 2, half - 16, row - 4); }
      const hot = on && !done && !poor, name = hot ? '#ffffff' : done ? '#7186a6' : poor ? '#93a0b4' : '#eef4ff', small = hot ? '#dbe8ff' : done ? '#6f9a80' : poor ? '#c98f84' : '#8fa9cd';
      this.text(u.name + (s.own && !done ? ', again' : ''), x + pad, y + 24, 34, name, { fit: half - 170 }); if (!done) this.text(dollars(s.cost), far, y + 24, 36, hot ? '#ffe08a' : poor ? '#d99a8d' : '#ffe08a', { right: true });
      this.text(done ? 'you have this' : poor ? dollars(s.short) + ' short' : s.votes.length ? (s.need - s.votes.length === 1 ? 'one more vote' : s.need - s.votes.length + ' more votes') : '', x + pad, y + 54, 26, small);
      // One square for every vote it needs, coloured in as people agree.
      if (!done && !poor) for (let k = 0; k < Math.max(s.need, s.votes.length); k++) { const X = far - 24 - k * 34, n = s.votes[k]; g.fillStyle = n ? BRIGHT[n - 1] : hot ? '#a9c4ee' : '#2a4470'; g.fillRect(X, y + 43, 24, 22); if (!n) { g.fillStyle = hot ? '#2a62c0' : '#071024'; g.fillRect(X + 3, y + 46, 18, 16); } }
    });
    const y = top + rows * row + 14; g.fillStyle = '#12305e'; g.fillRect(0, y, w, h - y); const u = UPGRADES[at], need = shopLine(m, UPGRADES[0]).need;
    if (u) this.text(u.text, pad, y + 36, 32, '#eef4ff', { fit: w - pad * 2 }); else this.text('Look at what you want.', pad, y + 36, 32, '#b8cbe6');
    this.text(need < 2 ? 'Just you, so it is up to you.' : `It comes when ${need} of you have picked it.`, pad, y + 80, 28, '#8aa3c6', { fit: w - pad * 2 });
  }
}
const BRIGHT = ['#f2c838', '#ee5a45', '#4fc07a', '#5a9fe8'];

// --- paint on wood -----------------------------------------------------------------------
// f draws in white on a clear sheet; age eats holes in it. The result stands facing +z, its middle at 0.
export function painted(w, h, px, f, { colour = 0xd8cfae, age = 0.5, seed = 3 } = {}) {
  const s = sheet(Math.round(w * px), Math.round(h * px)), g = s.g, W = s.c.width, H = s.c.height, r = rng(seed), hex = '#' + colour.toString(16).padStart(6, '0'); g.fillStyle = g.strokeStyle = hex; f(g, W, H, r);
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < W * H / 1300 * age; i++) { g.globalAlpha = 0.35 + r() * 0.65; const x = r() * W, y = r() * H, l = 2 + r() * r() * 46; g.fillRect(x, y, l, 1 + r() * 3.4); } g.globalAlpha = 1;
  return card(w, h, lit(s.t, true));
}
export const brush = (g, text, x, y, size, fit) => { g.font = PAINT.replace('{}', size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y, fit); };
// A fat arrow from one point to another, all in pixels.
export function arrow(g, x0, y0, x1, y1, wide) {
  const a = Math.atan2(y1 - y0, x1 - x0), l = Math.hypot(x1 - x0, y1 - y0), w = wide / 2; g.save(); g.translate(x0, y0); g.rotate(a); g.beginPath(); g.moveTo(0, -w * 0.94); g.lineTo(l - wide * 1.15, -w); g.lineTo(l - wide * 1.2, -w * 2.3); g.lineTo(l, 0); g.lineTo(l - wide * 1.12, w * 2.2); g.lineTo(l - wide * 1.16, w * 0.96); g.lineTo(0, w); g.closePath(); g.fill(); g.restore();
}
// A bit of card somebody has written on.
export function note(text, w, h, { ink = '#23180f', paper = '#d8ceb0', size = 0.6 } = {}) {
  const s = sheet(Math.round(w * 1400), Math.round(h * 1400)), f = () => { const g = s.g, W = s.c.width, H = s.c.height; g.fillStyle = paper; g.fillRect(0, 0, W, H); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${H * size}px ${MARKER}`; g.save(); g.translate(W / 2, H * 0.53); g.rotate(-0.03); g.fillText(text, 0, 0, W * 0.9); g.restore(); s.t.needsUpdate = true; }; f(); onFonts(f); return card(w, h, lit(s.t));
}
