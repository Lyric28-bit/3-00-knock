// Every sound in the game, made from arithmetic. Each one is built once as a short
// recording (struck wood, breath through a throat, wet mud) and then played in place.
import { inCabin } from './sim/town.js';
import { rng, clamp, lerp } from './rng.js';

const R = 32000, TAU = Math.PI * 2;

// --- a small workshop -----------------------------------------------------------
class Tape {
  constructor(seconds, seed = 1) { this.b = new Float32Array(Math.ceil(seconds * R)); this.r = rng(seed); }
  nz() { return this.r() * 2 - 1; }
  // Something struck: [pitch, how long it rings, how loud] for each way it can shake.
  ring(t, modes, g = 1, bend = 0) {
    const b = this.b, s = Math.floor(t * R);
    for (const [f, d, a] of modes) {
      const n = Math.min(b.length - s, Math.floor(d * 6.5 * R)), k = Math.exp(-1 / (d * R)); let e = g * a, ph = this.r() * 0.6; const w = TAU * f / R;
      for (let i = 0; i < n; i++) { b[s + i] += Math.sin(ph) * e; e *= k; ph += bend ? w * (1 + bend * Math.exp(-i / (R * 0.03))) : w; }
    }
    return this;
  }
  // Rushing air or scraping: noise through a moving filter. f and q may be [from, to].
  air(t, len, { f = 1000, q = 1, type = 'band', g = 1, up = 0.01, shape = 1, down = 1, grit = 0, wob = 0, wobHz = 6 } = {}) {
    const b = this.b, s = Math.floor(t * R), n = Math.min(b.length - s, Math.floor(len * R)), F = Array.isArray(f) ? f : [f, f]; let lo = 0, bd = 0, hold = 1;
    for (let i = 0; i < n; i++) {
      const p = i / n, fr = clamp(F[0] * Math.pow(F[1] / F[0], p) * (1 + wob * Math.sin(TAU * wobHz * i / R)), 20, R * 0.22), k = 2 * Math.sin(Math.PI * fr / R), x = this.nz();
      const hi = x - lo - bd / q; bd += k * hi; lo += k * bd; const y = type === 'low' ? lo : type === 'high' ? hi : bd / Math.sqrt(q) * 1.4;
      if (grit && i % 40 === 0) hold = this.r() < grit ? this.r() * 0.25 : 0.6 + this.r() * 0.7;
      const e = Math.min(1, i / (up * R)) * Math.pow(1 - p, down) * Math.pow(Math.min(1, p * 4 + 0.001), shape === 1 ? 0 : shape); b[s + i] += y * e * g * hold;
    }
    return this;
  }
  // A throat. pitch: [[time, hz]...], vowels: [[time, f1, f2, f3]...]
  throat(t, len, { pitch, vowels, g = 1, breathy = 0.2, rough = 0, up = 0.05, down = 0.15, shake = 0.01 }) {
    const b = this.b, s = Math.floor(t * R), n = Math.min(b.length - s, Math.floor(len * R)), at = (list, p, k) => { let i = 0; while (i < list.length - 2 && p > list[i + 1][0]) i++; const A = list[i], B = list[i + 1] || A, q = B === A ? 0 : clamp((p - A[0]) / (B[0] - A[0]), 0, 1); return A[k] + (B[k] - A[k]) * q; };
    const lo = [0, 0, 0, 0], bd = [0, 0, 0, 0], amp = [1, 0.7, 0.4, 0.18], Q = [7, 9, 10, 9]; let ph = 0, jit = 0, sub = 0;
    for (let i = 0; i < n; i++) {
      const p = i / n; if (i % 64 === 0) jit += (this.nz() * shake * 6 - jit) * 0.25; const f0 = at(pitch, p, 1) * (1 + jit + shake * Math.sin(i / R * 33)); ph += f0 / R; if (ph >= 1) { ph -= 1; sub = 1 - sub; }
      let x = ph < 0.55 ? Math.sin(ph / 0.55 * Math.PI) ** 2 - 0.35 : -0.35 + (ph - 0.55) * 0.3; x *= 1 - rough * (sub ? 0.55 : 0) - rough * 0.3 * this.r(); x = x * (1 - breathy) + this.nz() * breathy * (0.35 + 0.65 * (ph < 0.55 ? 1 : 0.2)); let y = 0;
      for (let k = 0; k < 4; k++) { const fr = k < 3 ? at(vowels, p, k + 1) : 3900, c = 2 * Math.sin(Math.PI * Math.min(fr, R * 0.21) / R), hi = x - lo[k] - bd[k] / Q[k]; bd[k] += c * hi; lo[k] += c * bd[k]; y += bd[k] * amp[k]; }
      b[s + i] += y * g * Math.min(1, i / (up * R)) * Math.min(1, (n - i) / (down * R));
    }
    return this;
  }
  tone(t, len, f, g, { up = 0.01, down = 0.05, saw = 0 } = {}) { const b = this.b, s = Math.floor(t * R), n = Math.min(b.length - s, Math.floor(len * R)); let ph = 0; for (let i = 0; i < n; i++) { ph += (typeof f === 'function' ? f(i / R) : f) / R; let y = Math.sin(TAU * ph); if (saw) for (let k = 2; k < 9; k++) y += Math.sin(TAU * ph * k) * saw / k; b[s + i] += y * g * Math.min(1, i / (up * R)) * Math.min(1, (n - i) / (down * R)); } return this; }
  // Stick and slip: the way hinges and floorboards complain.
  creak(t, len, { from = 60, to = 110, body = [[340, 0.02, 1], [610, 0.016, 0.8], [980, 0.012, 0.6], [1650, 0.008, 0.35]], g = 1 }) { let x = t; while (x < t + len) { const p = (x - t) / len, rate = lerp(from, to, p) * (0.8 + 0.4 * this.r()) * (0.65 + 0.35 * Math.sin(p * 9)); this.ring(x, body.map(([f, d, a]) => [f * (0.94 + 0.12 * p + 0.03 * this.nz()), d, a]), g * (0.35 + 0.65 * Math.sin(Math.min(1, p * 1.05) * Math.PI)) * (0.5 + 0.5 * this.r())); x += 1 / Math.max(8, rate); } return this; }
  // Something solid being hit. The contact is a rough push a few thousandths of a second
  // long, and everything the thing can do is shaken by it at once and dies almost at once.
  // hard: how long the contact lasts (ms). touches: knuckles, a heel's edge. vary: how much the spot matters.
  strike(t, body, { g = 1, hard = 1.2, touches = 1, spread = 4, rough = 0.5, vary = 0.6, damp = 1 } = {}) {
    const b = this.b, s = Math.floor(t * R), fn = Math.floor((hard * 2.5 + spread * (touches > 1 ? 1 : 0) + 4) * R / 1000), F = new Float32Array(fn);
    for (let q = 0; q < touches; q++) { const at = q ? this.r() * spread * R / 1000 : 0, len = Math.max(4, hard * (0.8 + 0.5 * this.r()) * R / 1000), a = q ? 0.35 + 0.5 * this.r() : 1; for (let i = 0; i < len && at + i < fn; i++) { const w = Math.sin(Math.PI * i / len); F[Math.floor(at + i)] += a * w * w * (1 + rough * this.nz() * 1.6); } }
    const push = 1 / Math.max(3, hard * R / 1000);
    for (const [f, d, a] of body) {
      const w = TAU * f / R, r = Math.exp(-1 / (d * damp * R)), c1 = 2 * r * Math.cos(w), c2 = r * r, k = g * a * push * 6 * Math.min(1, w * 9) * (1 - vary + 2 * vary * this.r()), n = Math.min(b.length - s, fn + Math.floor(d * damp * 7 * R)); let y1 = 0, y2 = 0;
      for (let i = 0; i < n; i++) { const y = c1 * y1 - c2 * y2 + (i < fn ? F[i] : 0); y2 = y1; y1 = y; b[s + i] += y * k * w * 2.2; }
    }
    return this;
  }
  // Weight landing: one shove of air, no note in it.
  shove(t, ms, g) { const b = this.b, s = Math.floor(t * R), k = ms * R / 1000, n = Math.min(b.length - s, Math.floor(k * 12)); for (let i = 0; i < n; i++) { const x = i / k, y = i / (k * 2.1); b[s + i] += g * (x * Math.exp(1 - x) - y * Math.exp(1 - y) / 2.1); } return this; }
  // A handful of grit: hundreds of tiny knocks, thick then thin. when(p) says how likely each moment is.
  grit(t, len, n, g, { lo = 500, hi = 3500, ms = 2.2, q = 1.1, when = p => Math.sin(Math.PI * Math.sqrt(p)) } = {}) {
    const b = this.b, B = b.length; for (let j = 0; j < n; j++) { let p = this.r(); for (let k = 0; k < 8 && this.r() > when(p); k++) p = this.r(); const s = Math.floor((t + p * len) * R), f = lo * Math.pow(hi / lo, this.r()), c = 2 * Math.sin(Math.PI * Math.min(f, R * 0.2) / R), life = ms * (0.4 + 1.6 * this.r()) * R / 1000, a = g * Math.pow(this.r(), 2.2) * when(p); let l = 0, d = 0; for (let i = 0; i < life * 5 && s + i < B; i++) { const x = this.nz() * Math.exp(-i / life), h = x - l - d / q; d += c * h; l += c * d; b[s + i] += d * a; } } return this;
  }
  // Wet or limp things: rushing noise that swells and slackens at random, with no hard edges in it.
  ooze(t, len, { lo = 200, hi = 900, g = 0.5, q = 0.9, quick = 0.012, slow = 0.05, sparse = 1.5, shape = p => Math.sin(Math.PI * p) } = {}) {
    const b = this.b, s = Math.floor(t * R), n = Math.min(b.length - s, Math.floor(len * R)), k = 1 - Math.exp(-TAU * 90 / R); let l = 0, d = 0, left = 0, step = 1, a0 = 0, a1 = 0, f0 = lo, f1 = lo, sm = lo;
    for (let i = 0; i < n; i++) { if (left <= 0) { step = left = Math.floor((quick + (slow - quick) * this.r()) * R); a0 = a1; a1 = Math.pow(this.r(), sparse); f0 = f1; f1 = lo * Math.pow(hi / lo, this.r()); } const w = 0.5 + 0.5 * Math.cos(Math.PI * left / step); left--; sm += (f0 + (f1 - f0) * w - sm) * k; const c = 2 * Math.sin(Math.PI * Math.min(sm, R * 0.2) / R), h = this.nz() - l - d / q; d += c * h; l += c * d; b[s + i] += d * g * (a0 + (a1 - a0) * w) * shape(i / n); }
    return this;
  }
  // A real room has no note of its own: hundreds of scattered echoes, each duller than the last.
  space(long, wet, { dull = 2600, first = 0.004, size = 0.012 } = {}) {
    const n = this.b.length, dry = this.b.slice(), bands = 4, taps = 46; let src = dry;
    for (let q = 0; q < bands; q++) { const k = 1 - Math.exp(-TAU * dull * Math.pow(0.55, q) / R), o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { a += (src[i] - a) * k; o[i] = a; } src = o;
      const t0 = q ? long * (Math.pow(2, q) - 1) / 22 : 0, t1 = long * (Math.pow(2, q + 1) - 1) / 22 + size; for (let j = 0; j < taps; j++) { const t = first + t0 + (t1 - t0) * this.r(), d = Math.floor(t * R), g = wet * (this.r() < 0.5 ? -1 : 1) * Math.pow(0.001, t / long) * 0.42 * Math.sqrt((q + 1) / 2) * (0.5 + this.r()); for (let i = d; i < n; i++) this.b[i] += src[i - d] * g; } }
    return this;
  }
  low(f) { const k = 1 - Math.exp(-TAU * f / R); let a = 0, c = 0; for (let i = 0; i < this.b.length; i++) { a += (this.b[i] - a) * k; c += (a - c) * k; this.b[i] = c; } return this; }
  high(f) { const k = 1 - Math.exp(-TAU * f / R); let a = 0; for (let i = 0; i < this.b.length; i++) { a += (this.b[i] - a) * k; this.b[i] -= a; } return this; }
  crush(k) { for (let i = 0; i < this.b.length; i++) this.b[i] = Math.tanh(this.b[i] * k); return this; }
  // The room it happened in.
  room(size, long, wet, dull = 3500) {
    const b = this.b, n = b.length, D = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617].map(d => Math.floor(d * size * R)), L = D.map(d => new Float32Array(d)), P = D.map(() => 0), Z = D.map(() => 0), G = D.map(d => Math.pow(0.001, d / R / long)), k = 1 - Math.exp(-TAU * dull / R), m = D.length;
    for (let i = 0; i < n; i++) { let sum = 0; const o = []; for (let j = 0; j < m; j++) { o[j] = L[j][P[j]]; sum += o[j]; } const dry = b[i]; for (let j = 0; j < m; j++) { Z[j] += (o[j] - sum * 2 / m - Z[j]) * k; L[j][P[j]] = dry * (j & 1 ? -0.4 : 0.4) + Z[j] * G[j]; P[j] = (P[j] + 1) % D[j]; } b[i] = dry + sum * wet * 0.5; }
    return this;
  }
  // One stray tick must not decide how loud the whole thing is.
  tame(k = 5) { const n = this.b.length, w = Math.floor(R * 0.02); let m = 0, e = 0; for (let i = 0; i < n; i++) { e += this.b[i] ** 2 - (i >= w ? this.b[i - w] ** 2 : 0); m = Math.max(m, e); } const top = k * Math.sqrt(m / w); if (top > 0) for (let i = 0; i < n; i++) { const a = Math.abs(this.b[i]); if (a > top * 0.7) this.b[i] = Math.sign(this.b[i]) * top * (0.7 + 0.3 * Math.tanh((a / top - 0.7) / 0.3)); } return this; }
  level(peak) { let m = 0; const n = this.b.length, f = Math.floor(R * 0.012); for (const v of this.b) m = Math.max(m, Math.abs(v)); const k = m > 1e-6 ? peak / m : 0; for (let i = 0; i < n; i++) this.b[i] *= k * Math.min(1, (n - i) / f); return this; }
  // Join the end to the beginning so it can go round for ever.
  loop(over = 0.4) { const o = Math.floor(over * R), n = this.b.length - o, c = new Float32Array(n); c.set(this.b.subarray(0, n)); for (let i = 0; i < o; i++) { const p = i / o; c[i] = this.b[i] * Math.sqrt(p) + this.b[n + i] * Math.sqrt(1 - p); } this.b = c; return this; }
}

// --- what things are made of -------------------------------------------------------
const DOOR = [[64, 0.17, 1], [97, 0.15, 0.95], [141, 0.12, 0.8], [188, 0.10, 0.62], [262, 0.075, 0.5], [349, 0.055, 0.42], [468, 0.04, 0.3], [655, 0.028, 0.22], [910, 0.018, 0.15], [1340, 0.010, 0.09]];
const PLANK = [[118, 0.05, 0.8], [203, 0.045, 0.7], [331, 0.034, 0.5], [512, 0.022, 0.34], [840, 0.013, 0.2]];
const IRON = [[412, 0.22, 0.5], [967, 0.3, 0.55], [1523, 0.24, 0.5], [2210, 0.17, 0.4], [3140, 0.12, 0.3], [4420, 0.07, 0.2]];
const LATCH = [[1420, 0.02, 0.4], [2350, 0.026, 0.5], [3680, 0.018, 0.4], [5200, 0.01, 0.25]];
const GLASS = [[2130, 0.09, 0.5], [3370, 0.12, 0.5], [4680, 0.1, 0.45], [6120, 0.07, 0.35], [7900, 0.04, 0.25]];
const tuned = (m, k, long = 1) => m.map(([f, d, a]) => [f * k, d * long, a]);

// Everything a slab of something can do, worked out once so the same door is always the same door.
// lo..hi: its range. n: how crowded. d: how long the lowest rings (s). loss: where the top starts dying faster (Hz).
function slab(seed, { lo, hi, n, d, loss, tilt = 0.6, crowd = 1.7 }) { const r = rng(seed), m = []; for (let i = 0; i < n; i++) { const f = lo + (hi - lo) * Math.pow((i + r()) / n, crowd); m.push([f, d * (0.6 + 0.8 * r()) / (1 + Math.pow(f / loss, 1.15)), (0.35 + r()) * Math.pow(lo / f, tilt) * (r() < 0.5 ? -1 : 1)]); } return m; }
const OAK = slab(31, { lo: 128, hi: 5200, n: 130, d: 0.027, loss: 560, tilt: 0.42, crowd: 1.4 }), BIGOAK = slab(77, { lo: 92, hi: 4200, n: 140, d: 0.025, loss: 460, tilt: 0.5, crowd: 1.42 });
const BOARD = slab(5, { lo: 70, hi: 3600, n: 120, d: 0.022, loss: 340, tilt: 0.66, crowd: 1.35 }), CEILING = slab(9, { lo: 48, hi: 1300, n: 70, d: 0.026, loss: 240, tilt: 0.7, crowd: 1.2 });
const LOOSE = slab(13, { lo: 620, hi: 7600, n: 60, d: 0.008, loss: 2600, tilt: 0.1, crowd: 1.3 });
// Metal answers a blow far more loudly than wood does; bring each to the oak door's level so the numbers below mean the same thing.
const force = b => Math.sqrt(b.reduce((q, [f, , a]) => { const w = TAU * f / R; return q + (a * w * Math.min(1, w * 9)) ** 2; }, 0)), even = b => { const k = force(OAK) / force(b); return b.map(([f, d, a]) => [f, d, a * k]); };
const louder = (k, b) => even(b).map(([f, d, a]) => [f, d, a * k]);
const STEEL = even(slab(21, { lo: 310, hi: 9000, n: 110, d: 0.03, loss: 4200, tilt: 0.2, crowd: 1.25 })), VAULT = even(slab(23, { lo: 74, hi: 6500, n: 160, d: 0.075, loss: 900, tilt: 0.5, crowd: 1.4 }));
const SMALL = even(slab(25, { lo: 900, hi: 11000, n: 60, d: 0.007, loss: 6000, tilt: 0.1, crowd: 1.2 })), HINGE = even(slab(27, { lo: 360, hi: 4200, n: 46, d: 0.011, loss: 1500, tilt: 0.3, crowd: 1.3 })), SHARD = louder(2.4, slab(29, { lo: 2300, hi: 14000, n: 60, d: 0.013, loss: 9000, tilt: 0, crowd: 1.1 }));
const LATCHES = even(LOOSE);
const tap = (T, t, g, body = LATCHES, o = {}) => T.strike(t, body, { g, hard: 0.4, rough: 0.8, vary: 0.97, ...o });
// Pieces landing: quick at first, then fewer, never in time.
const debris = (T, t, len, n, g, bodies, o) => { for (let i = 0; i < n; i++) { const p = Math.pow(T.r(), 1.7); tap(T, t + p * len, g * (0.2 + 0.8 * T.r()) * (1 - 0.7 * p), bodies[T.r.int(bodies.length)], { hard: 0.4 + T.r() * 1.2, damp: 0.5 + T.r() * 0.7, ...o }); } };
// Wood giving way: a run of sharp tears, thick then scattered.
const tear = (T, t, len, n, g) => { for (let i = 0; i < n; i++) { const p = i ? Math.pow(T.r(), 1.8) : 0, a = g * (i ? 0.2 + 0.6 * T.r() * (1 - p) : 1); T.strike(t + p * len, BOARD, { g: a * 0.7, hard: 0.3 + 0.5 * T.r(), rough: 1, vary: 0.97, damp: 0.45 }); T.grit(t + p * len, 0.012, 14, a * 0.6, { lo: 900, hi: 7000, ms: 0.6, when: q => 1 - q }); } };
// The generator: each firing is a dull shove and a cough of exhaust, no two alike.
const fire = (T, t, g) => { T.shove(t, 3 + T.r() * 1.5, 1.7 * g * (0.5 + 0.5 * T.r())); T.air(t, 0.03, { type: 'low', f: 260 + 420 * T.r(), g: 2 * g * (0.4 + 0.5 * T.r()), up: 0.002, down: 2 }); if (T.r() < 0.5) tap(T, t + T.r() * 0.012, g * 0.12, STEEL, { damp: 0.4 }); };
// A tongue pulled off the roof of a mouth, and teeth meeting under it. Over in a few thousandths of a second.
const BONE = even(slab(41, { lo: 480, hi: 7800, n: 80, d: 0.0028, loss: 5200, tilt: 0.15, crowd: 1.15 }));
function tongue(T, t, g, jaw) {
  T.strike(t, BONE, { g: g * (jaw ? 1 : 0.6), hard: jaw ? 0.5 : 0.25, touches: 1 + T.r.int(3), spread: jaw ? 5 : 2, rough: 1.2, vary: 0.98, damp: 0.6 + 0.6 * T.r() }); T.air(t, 0.007 + T.r() * 0.006, { f: 1300 + 1500 * T.r(), q: 0.7, g: g * 0.8, up: 0.0004, down: 3 });
  if (jaw) T.shove(t, 1.4, 0.25 * g); T.ooze(t + 0.004, 0.018 + T.r() * 0.03, { lo: 1500, hi: 4600, g: 0.4 * g, quick: 0.002, slow: 0.007, sparse: 2.5, shape: p => (1 - p) ** 1.5 });   // spit
}
// It tries one, waits, then a run of them tumbling over each other from further down the throat.
function hunting(T, t, len) {
  const stop = t + len; while (t < stop) { if (T.r() < 0.45) { tongue(T, t, 0.8 + 0.3 * T.r(), T.r() < 0.5); t += 0.09 + T.r() * 0.2; } else { let n = 3 + T.r.int(6), gap = 0.022 + T.r() * 0.05; while (n-- && t < stop) { tongue(T, t, 0.3 + 0.7 * T.r(), T.r() < 0.6); t += gap * (0.45 + 1.2 * T.r()); gap *= 0.85 + 0.35 * T.r(); } t += 0.08 + T.r() * 0.16; } }
}
// One beat of a clock: the catch lets go, the wheel is stopped. The tock is stopped by the case.
function ticktock(T, t, tock) { tap(T, t - 0.011 - T.r() * 0.004, tock ? 0.16 : 0.26, SMALL, { damp: 0.5, hard: 0.2 }); T.strike(t, tock ? BOARD : LATCHES, { g: tock ? 0.75 : 0.8, hard: tock ? 1.3 : 0.45, rough: 0.9, vary: 0.7, damp: tock ? 0.55 : 0.5 }); tap(T, t + 0.006, tock ? 0.18 : 0.4, SMALL, { damp: 0.6 }); tap(T, t + 0.022 + T.r() * 0.012, 0.07, STEEL, { damp: 0.3 }); }
// Knuckles: bone on wood through a little skin. The door shifts against its frame straight after.
function knuckles(T, t, g, door, { hard = 1.1, loose = 0.06, weight = 0.12 } = {}) {
  T.strike(t, door, { g, hard: hard * (0.85 + 0.3 * T.r()), touches: 2 + T.r.int(3), spread: 5, rough: 0.7, vary: 0.5 });
  T.grit(t, 0.012, 9, 0.5 * g, { lo: 900, hi: 4800, ms: 0.7, when: p => 1 - p }); T.shove(t, 3.2, weight * g);
  T.strike(t + 0.011 + T.r() * 0.012, LOOSE, { g: loose * g, hard: 0.35, vary: 0.95 }); T.strike(t + 0.03 + T.r() * 0.025, LOOSE, { g: loose * 0.45 * g, hard: 0.35, vary: 0.95 });
}

// One blow on a heavy door: flesh first, then the panel, then the frame and the loose latch.
function knockAt(T, t, g, k = 1, fist = 1) {
  T.air(t, 0.012, { type: 'low', f: 1500 * fist, g: 0.9 * g, up: 0.0004, down: 2 }); T.air(t, 0.05, { type: 'low', f: 260, g: 1.5 * g, up: 0.001, down: 3 });
  T.ring(t + 0.0006, tuned(DOOR, k * (0.985 + 0.03 * T.r())), 0.62 * g, 0.05); T.ring(t + 0.0125 + T.r() * 0.004, tuned(DOOR, k * 1.04, 0.6), 0.13 * g); T.ring(t + 0.017, LATCH, 0.028 * g); T.ring(t + 0.041 + T.r() * 0.01, LATCH, 0.015 * g);
}
// Dry timber letting go a little at a time. Never regular, or it turns into a voice.
function stick(T, t, len, { from = 9, to = 26, g = 0.5, body = BOARD, hard = 0.9 } = {}) { let x = t; const end = t + len; while (x < end) { const p = (x - t) / len; T.strike(x, body, { g: g * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, p + 0.06))) * (0.25 + T.r()), hard: hard * (0.6 + 0.8 * T.r()), rough: 0.9, vary: 0.45, damp: 0.75 }); x += -Math.log(1 - T.r() * 0.93) / lerp(from, to, p) * 0.75 + 0.25 / lerp(from, to, p); } }
const footfall = (T, t, g, hz) => T.air(t, 0.055, { type: 'low', f: hz, g, up: 0.004, down: 2.4 });
const crunch = (T, t, len, n, g, f0 = 1400, f1 = 5200) => { for (let i = 0; i < n; i++) { const p = Math.pow(T.r(), 1.3); T.air(t + p * len, 0.004 + T.r() * 0.014, { f: f0 + T.r() * (f1 - f0), q: 2.2, g: g * (0.3 + 0.7 * T.r()) * (1 - p * 0.7), up: 0.0008, down: 2 }); } };
const splat = (T, t, g) => { T.air(t, 0.14, { type: 'low', f: [900, 240], g: g * 0.9, up: 0.008, down: 1.6 }); for (let i = 0; i < 5; i++) { const f = 210 + T.r() * 380; T.tone(t + 0.03 + T.r() * 0.15, 0.035 + T.r() * 0.03, q => f * (1 + q * 14), g * 0.24, { up: 0.006, down: 0.02 }); } };
const shatter = (T, t, n, g) => { for (let i = 0; i < n; i++) { const p = Math.pow(T.r(), 2); T.ring(t + p * 0.7, tuned(GLASS, 0.6 + T.r() * 0.8, 0.5 + T.r()), g * (0.25 + T.r()) * (1 - p) * 0.28); } T.air(t, 0.09, { type: 'high', f: 2600, g: g * 0.5, up: 0.0006, down: 2.5 }); };
const splinter = (T, t, n, g, len = 0.3) => { for (let i = 0; i < n; i++) { const p = i ? Math.pow(T.r(), 1.6) : 0; T.ring(t + p * len, tuned(PLANK, 1.2 + T.r() * 2.2, 0.5), g * (i ? 0.3 + 0.5 * T.r() : 1) * 0.6); T.air(t + p * len, 0.012, { type: 'high', f: 1300, g: g * (i ? 0.3 : 0.9), up: 0.0004, down: 2 }); } };
const inhale = (T, t, len, g, f = [900, 1900]) => { T.air(t, len, { f, q: 1.1, g, up: len * 0.45, down: 0.8 }); T.air(t, len, { f: [f[0] * 2.6, f[1] * 2.1], q: 1.6, g: g * 0.45, up: len * 0.5, down: 1 }); };
const exhale = (T, t, len, g, f = [1100, 520]) => { T.air(t, len, { f, q: 0.9, g, up: len * 0.16, down: 1.5 }); T.air(t, len, { type: 'low', f: 420, g: g * 0.35, up: len * 0.2, down: 1.6 }); };

// kind: [seconds, how loud (peak), how far it carries (metres at full strength), takes, how]
const KINDS = {
  step: [0.55, 0.6, 2.8, 8, T => { const roll = 0.1 + T.r() * 0.035, dirt = (t, l, g, n) => { T.ooze(t, l, { lo: 420, hi: 1700, g: 0.3 * g, quick: 0.004, slow: 0.016, sparse: 1.3, shape: p => Math.min(1, p * 7) * (1 - p) ** 1.3 }); T.grit(t, l * 0.9, n, 0.55 * g, { lo: 500, hi: 2700, ms: 2.4, q: 0.9, when: p => Math.min(1, p * 6 + 0.1) * (1 - p) }); };
    T.shove(0.008, 4.5, 0.5); T.air(0.002, 0.1, { type: 'low', f: 210, g: 1.25, up: 0.012, down: 1.9 }); dirt(0.003, 0.085, 1, 34);   // heel, with somebody on top of it
    T.shove(roll, 6, 0.16); T.air(roll - 0.01, 0.13, { type: 'low', f: 150, g: 0.5, up: 0.03, down: 1.5 }); dirt(roll, 0.15 + T.r() * 0.05, 0.62, 52); T.low(5200).high(55); T.space(0.3, 0.12, { dull: 1200 }); }],
  stepwood: [0.6, 0.6, 2.8, 8, T => { const roll = 0.085 + T.r() * 0.035; T.shove(0.003, 5, 0.2); T.strike(0.003, BOARD, { g: 0.95, hard: 1.9, touches: 3, spread: 6, rough: 0.9, vary: 0.7, damp: 0.85 }); T.grit(0.003, 0.02, 30, 0.3, { lo: 600, hi: 3800, ms: 0.9 }); T.air(0.012, roll + 0.05, { f: [1500, 2300], q: 0.7, g: 0.1, up: 0.03, down: 0.9, grit: 0.6 }); T.grit(0.015, roll + 0.05, 34, 0.17, { lo: 900, hi: 4600, ms: 1 }); T.strike(roll, BOARD, { g: 0.34, hard: 2.6, touches: 4, spread: 14, rough: 0.9, vary: 0.8, damp: 0.7 }); T.grit(roll + 0.02, 0.08, 14, 0.1, { lo: 1200, hi: 5000, ms: 0.8 }); if (T.r() < 0.35) stick(T, 0.12, 0.2, { from: 20, to: 34, g: 0.09 }); T.space(0.32, 0.34, { dull: 1900 }); }],
  stepmud: [0.75, 0.6, 2.4, 6, T => { const lift = 0.25 + T.r() * 0.08, l = 0.17 + T.r() * 0.05; T.shove(0.01, 5, 0.45); T.air(0.002, 0.13, { type: 'low', f: 230, g: 1.15, up: 0.016, down: 1.8 });
    T.ooze(0.004, 0.2, { lo: 230, hi: 850, g: 1.3, q: 1.3, quick: 0.007, slow: 0.026, shape: p => Math.min(1, p * 8) * (1 - p) ** 1.2 }); T.ooze(0.01, 0.17, { lo: 1000, hi: 2700, g: 0.3, quick: 0.004, slow: 0.014, sparse: 2.4, shape: p => 1 - p });   // it goes in
    T.ooze(lift, l, { lo: 300, hi: 1050, g: 1.25, q: 1.6, quick: 0.005, slow: 0.022, sparse: 1.8, shape: p => p ** 1.4 * Math.min(1, (1 - p) * 9) }); T.shove(lift + l - 0.012, 3, 0.16); T.ooze(lift + l - 0.01, 0.1, { lo: 500, hi: 1800, g: 0.6, quick: 0.004, slow: 0.016, sparse: 2, shape: p => (1 - p) ** 2 });   // and does not want to come out
    T.low(4200).high(55); T.space(0.25, 0.12, { dull: 1100 }); }],
  take: [0.35, 0.32, 2, 4, T => { T.air(0, 0.14, { f: [1300, 2300], q: 0.7, g: 0.3, up: 0.05, grit: 0.6 }); T.grit(0.01, 0.13, 22, 0.2, { lo: 700, hi: 3500, ms: 1.2 }); T.strike(0.11, BOARD, { g: 0.24, hard: 1, touches: 2, vary: 0.95, damp: 0.5 }); tap(T, 0.125 + T.r() * 0.02, 0.24, SMALL); T.space(0.25, 0.16); }],
  heave: [1.05, 0.5, 3.4, 3, T => { stick(T, 0, 0.6, { from: 10, to: 24, g: 0.45 }); T.air(0, 0.7, { type: 'low', f: [260, 420], g: 0.5, up: 0.15, grit: 0.6 }); T.throat(0.04, 0.4, { pitch: [[0, 126], [1, 94]], vowels: [[0, 420, 900, 2300], [1, 480, 1000, 2400]], g: 0.2, breathy: 0.6, rough: 0.6 }); exhale(T, 0.42, 0.5, 0.55); T.space(0.4, 0.2); }],
  thud: [0.6, 0.6, 4, 3, T => { T.shove(0.003, 7, 0.6); T.strike(0.003, BOARD, { g: 0.9, hard: 3, touches: 4, spread: 18, rough: 0.9, vary: 0.8, damp: 0.8 }); T.grit(0, 0.05, 40, 0.5, { lo: 350, hi: 3000, ms: 1.6, when: p => 1 - p }); T.strike(0.07 + T.r() * 0.03, BOARD, { g: 0.22, hard: 2.4, touches: 2, vary: 0.9, damp: 0.6 }); T.space(0.4, 0.3, { dull: 1600 }); }],
  door: [1.5, 0.45, 3.6, 3, T => { tap(T, 0.005, 0.8, SMALL); tap(T, 0.03 + T.r() * 0.02, 0.6, STEEL, { damp: 0.3 }); T.strike(0.06, OAK, { g: 0.22, hard: 2, vary: 0.8, damp: 0.7 }); const n = 2 + T.r.int(2); let t = 0.16; for (let i = 0; i < n; i++) { const l = 0.18 + T.r() * 0.3; stick(T, t, l, { from: 16 + T.r() * 14, to: 30 + T.r() * 26, g: 0.34, body: HINGE }); t += l + 0.03 + T.r() * 0.14; } T.air(0.12, 0.9, { type: 'low', f: 480, g: 0.09, up: 0.35 }); T.space(0.5, 0.36); }],
  doorshut: [0.9, 0.62, 4.5, 3, T => { T.air(0, 0.2, { type: 'low', f: [300, 600], g: 0.12, up: 0.15, down: 0.3 }); T.shove(0.2, 5, 0.4); T.strike(0.2, OAK, { g: 1.1, hard: 1.5, touches: 5, spread: 10, rough: 0.9, vary: 0.75 }); T.grit(0.2, 0.02, 24, 0.4, { lo: 500, hi: 4000, ms: 1 }); tap(T, 0.212, 0.5, STEEL, { damp: 0.35 }); tap(T, 0.245 + T.r() * 0.02, 0.35, SMALL); tap(T, 0.3 + T.r() * 0.03, 0.1, LATCHES); T.space(0.5, 0.42, { dull: 2200 }); }],
  creak: [1.7, 0.32, 3.2, 5, T => { const n = 1 + T.r.int(3); let t = 0.02; for (let i = 0; i < n; i++) { const l = (n === 1 ? 0.8 : 0.3) + T.r() * 0.35, a = 7 + T.r() * 12; stick(T, t, l, { from: a, to: a * (1.4 + T.r() * 1.3), g: 0.7, body: T.r() < 0.5 ? BOARD : HINGE }); t += l + 0.05 + T.r() * 0.2; } T.space(0.5, 0.42, { dull: 2000 }); }],
  slam: [1.4, 0.92, 9, 2, T => { T.shove(0.002, 6, 1.1); T.strike(0.002, BIGOAK, { g: 1.9, hard: 1.1, touches: 5, spread: 8, rough: 1, vary: 0.7 }); T.grit(0, 0.025, 60, 1.2, { lo: 500, hi: 6000, ms: 1, when: p => 1 - p }); T.air(0, 0.09, { type: 'low', f: 1400, g: 0.7, up: 0.0006, down: 2.6 }); let t = 0.02, g = 0.5; while (g > 0.03) { tap(T, t, g, T.r() < 0.5 ? LATCHES : STEEL, { damp: 0.4 + 0.5 * T.r() }); t += 0.018 + T.r() * 0.055; g *= 0.74; } T.crush(0.8); T.space(0.75, 0.5, { dull: 2400 }); }],
  burst: [1.8, 0.92, 9, 2, T => { T.shove(0.002, 7, 1.2); T.strike(0.002, BIGOAK, { g: 1.7, hard: 1.2, touches: 5, spread: 10, rough: 1, vary: 0.8 }); tear(T, 0.0, 0.42, 26, 1.1); T.grit(0, 0.1, 120, 0.8, { lo: 600, hi: 7000, ms: 1, when: p => 1 - p }); debris(T, 0.16, 1.05, 16, 0.6, [BOARD, LATCHES, BOARD, STEEL], { damp: 0.4 }); T.crush(0.8); T.space(0.75, 0.42, { dull: 2300 }); }],
  kick: [0.9, 0.8, 7, 3, T => { T.shove(0.002, 6, 0.8); T.strike(0.002, BIGOAK, { g: 1.5, hard: 2.2, touches: 3, spread: 7, rough: 0.9, vary: 0.7 }); T.grit(0, 0.02, 30, 0.6, { lo: 400, hi: 3500, ms: 1.2 }); let t = 0.02, g = 0.24; while (g > 0.03) { tap(T, t, g, LATCHES); t += 0.02 + T.r() * 0.05; g *= 0.66; } T.space(0.5, 0.42, { dull: 2000 }); }],
  crack: [0.7, 0.75, 6, 3, T => { tear(T, 0.002, 0.2, 13, 1); T.strike(0.002, BOARD, { g: 0.7, hard: 0.6, rough: 1, vary: 0.9 }); debris(T, 0.08, 0.32, 5, 0.18, [BOARD, LATCHES]); T.space(0.45, 0.3, { dull: 2800 }); }],
  rattle: [0.95, 0.5, 4, 3, T => { let t = 0.01; while (t < 0.62) { const g = 0.5 + 0.6 * T.r(); T.strike(t, OAK, { g: 0.4 * g, hard: 1.4, touches: 2, spread: 7, rough: 0.9, vary: 0.95, damp: 0.55 }); tap(T, t + T.r() * 0.01, 0.75 * g, LATCHES); tap(T, t + 0.012 + T.r() * 0.012, 0.4 * g, STEEL, { damp: 0.35 }); t += 0.045 + T.r() * 0.075; } T.space(0.4, 0.3); }],
  climb: [0.95, 0.4, 3, 2, T => { T.air(0, 0.32, { f: [700, 1600], q: 0.8, g: 0.35, up: 0.1, grit: 0.4 }); T.ring(0.16, PLANK, 0.35); T.creak(0.2, 0.3, { from: 30, to: 70, g: 0.2 }); T.air(0.42, 0.22, { f: [1700, 800], q: 0.8, g: 0.3, up: 0.05 }); T.shove(0.66, 5, 0.3); T.strike(0.66, BOARD, { g: 0.6, hard: 2.4, touches: 4, spread: 14, rough: 1, vary: 0.9, damp: 0.6 }); T.space(0.35, 0.25); }],
  stash: [0.9, 0.5, 3, 3, T => { T.shove(0.003, 5, 0.4); T.strike(0.003, BOARD, { g: 0.9, hard: 2.4, touches: 4, spread: 16, rough: 0.8, vary: 0.8 }); T.grit(0, 0.09, 50, 0.28, { lo: 400, hi: 2200, ms: 2 }); debris(T, 0.02, 0.34, 7, 0.3, [SMALL, HINGE, BOARD]); T.air(0.05, 0.3, { f: 1100, q: 0.7, g: 0.07, up: 0.05, grit: 0.7 }); T.space(0.3, 0.3, { dull: 1700 }); }],
  flare: [1.5, 0.6, 5, 2, T => { T.air(0, 0.02, { type: 'high', f: 1600, g: 0.8, up: 0.0005, down: 2 }); T.air(0.05, 1.4, { f: [900, 3400], q: 0.6, g: 0.75, up: 0.12, down: 0.9, grit: 0.3 }); T.air(0.05, 1.3, { type: 'low', f: [300, 700], g: 0.6, up: 0.2, grit: 0.2 }); }],
  throw: [0.45, 0.28, 2, 2, T => { T.air(0, 0.32, { f: [500, 1700], q: 1.6, g: 0.7, up: 0.13, down: 1.1 }); }],
  stamp: [0.8, 0.5, 3, 2, T => { T.shove(0.003, 6, 0.5); T.grit(0, 0.09, 50, 0.7, { lo: 500, hi: 3600, ms: 1.6, when: p => 1 - p }); T.air(0.05, 0.5, { f: [3000, 1300], q: 0.7, g: 0.22, up: 0.02, down: 2, grit: 0.4 }); T.grit(0.05, 0.6, 46, 0.3, { lo: 1800, hi: 6500, ms: 0.6, when: p => (1 - p) ** 1.6 }); T.space(0.35, 0.16); }],
  shot: [2.4, 0.95, 16, 2, T => { T.air(0, 0.03, { type: 'high', f: 700, g: 2.2, up: 0.0002, down: 2 }); T.air(0, 0.24, { type: 'low', f: [1500, 180], g: 2.6, up: 0.0004, down: 2.2 }); T.air(0.05, 1.2, { f: [2600, 700], q: 0.9, g: 0.34, up: 0.05, down: 1.6, grit: 0.25 }); T.crush(1); T.room(2.6, 1.7, 0.36, 1800); }],
  hit: [0.55, 0.85, 5, 3, T => { T.shove(0.003, 3.6, 1.5); T.shove(0.012 + T.r() * 0.008, 5, 0.6); T.air(0.001, 0.065, { type: 'low', f: 420, g: 2.0, up: 0.0015, down: 2.2 }); T.ooze(0.004, 0.09, { lo: 170, hi: 620, g: 1.2, q: 1, quick: 0.004, slow: 0.014, shape: p => (1 - p) ** 1.6 }); T.grit(0, 0.022, 50, 0.7, { lo: 350, hi: 1900, ms: 1.6, when: p => 1 - p }); T.strike(0.003, BOARD, { g: 0.22, hard: 4, touches: 3, spread: 8, rough: 1, vary: 0.95, damp: 0.5 }); T.low(2300).high(60).crush(1.5); T.space(0.22, 0.12, { dull: 1000 }); }],
  drag: [2.0, 0.45, 4, 3, T => { let t = 0; while (t < 1.45) { const l = 0.36 + T.r() * 0.22, g = 0.75 + 0.4 * T.r(), pull = p => Math.min(1, p * 5) * Math.min(1, (1 - p) * 2.4);   // one heave, then a breath
      T.ooze(t, l, { lo: 90, hi: 260, g: 1.7 * g, q: 0.8, quick: 0.02, slow: 0.07, sparse: 0.7, shape: pull }); T.ooze(t, l, { lo: 330, hi: 900, g: 0.55 * g, quick: 0.01, slow: 0.045, sparse: 1.4, shape: pull }); T.ooze(t, l, { lo: 1100, hi: 2300, g: 0.1 * g, quick: 0.008, slow: 0.03, sparse: 2, shape: pull }); stick(T, t + 0.05, l * 0.75, { from: 13, to: 22, g: 0.13 * g, hard: 2.5 });
      for (let q = t + 0.04 + T.r() * 0.08; q < t + l; q += 0.1 + T.r() * 0.16) { T.strike(q, BOARD, { g: 0.34 * g * (0.4 + T.r()), hard: 4.5, touches: 3, spread: 16, rough: 0.8, vary: 0.95, damp: 0.6 }); T.shove(q, 9, 0.2 * g); } t += l + 0.05 + T.r() * 0.12; } T.low(3000); T.space(0.3, 0.2, { dull: 1200 }); }],
  clip: [0.09, 0.5, 2.6, 3, T => { T.ring(0, tuned(LATCH, 1.1, 0.5), 0.6); T.ring(0.026, tuned(LATCH, 1.35, 0.4), 0.4); }],
  knock: [1.5, 0.75, 6, 4, T => { const n = 2 + (T.r() < 0.65 ? 1 : 0); let t = 0.01; for (let i = 0; i < n; i++) { knuckles(T, t, [0.8, 1, 0.72][i] * (0.85 + 0.3 * T.r()), OAK); t += 0.2 + T.r() * 0.075; } T.space(0.42, 0.5, { dull: 2200 }); }],
  knock3: [6.2, 0.95, 11, 1, T => {
    // Unhurried. Each one waits for the last to finish dying, and the third is a little late and a little harder.
    for (const [t, g] of [[0.02, 0.8], [1.36, 0.88], [2.88, 1.1]]) { knuckles(T, t, g, BIGOAK, { hard: 1.5, loose: 0.085, weight: 0.3 }); T.strike(t + 0.004, BIGOAK, { g: 0.3 * g, hard: 3, vary: 0.6 }); T.strike(t + 0.07 + T.r() * 0.03, LOOSE, { g: 0.022 * g, hard: 0.4, vary: 0.95 }); }
    stick(T, 4.35, 1.5, { from: 5, to: 13, g: 0.14, body: BOARD });   // it leans on the door
    T.space(0.5, 0.5, { dull: 2000 }); T.high(85); }],
  bang: [1.3, 0.92, 9, 4, T => { T.shove(0.002, 6, 0.8); T.strike(0.002, BIGOAK, { g: 1.7, hard: 2, touches: 3, spread: 6, rough: 0.9, vary: 0.6 }); T.strike(0.007, OAK, { g: 0.5, hard: 1, touches: 3, spread: 6, rough: 1, vary: 0.9 }); T.grit(0, 0.02, 34, 0.7, { lo: 500, hi: 4500, ms: 1 }); let t = 0.015, g = 0.5; while (g > 0.03) { tap(T, t, g, T.r() < 0.6 ? LATCHES : STEEL, { damp: 0.4 + 0.4 * T.r() }); t += 0.016 + T.r() * 0.05; g *= 0.76; } if (T.r() < 0.6) tear(T, 0.01, 0.12, 4, 0.35); T.crush(0.8); T.space(0.6, 0.45, { dull: 2100 }); }],
  intercom: [0.75, 0.4, 3.4, 2, T => { T.tone(0, 0.42, 187, 0.4, { saw: 1, up: 0.004, down: 0.03 }); T.tone(0, 0.42, 374.6, 0.2, { saw: 0.8 }); T.air(0, 0.68, { f: 1900, q: 0.7, g: 0.13, up: 0.01, down: 0.4 }); T.ring(0.43, LATCH, 0.14); T.crush(1.5).high(320).low(3400); }],
  siren: [15, 0.7, 60, 1, T => { const f = t => (1 + 0.006 * Math.sin(t * 23) + 0.004 * Math.sin(t * 61 + 2 * Math.sin(t * 1.7))) * 88 + 355 * (1 + 0.007 * Math.sin(t * 19 + Math.sin(t * 2.3)) + 0.004 * Math.sin(t * 47)) * (1 - Math.exp(-Math.min(t, 8.4) / 2.1)) * (t > 8.4 ? Math.exp(-(t - 8.4) / 3.1) : 1); T.tone(0, 14.6, f, 0.5, { saw: 0.8, up: 1.4, down: 3 }); T.tone(0, 14.6, t => f(t) * 1.199, 0.34, { saw: 0.7, up: 1.6, down: 3 }); T.air(0, 14.5, { f: [500, 700], q: 0.7, g: 0.05, up: 2 }); T.low(1500); T.room(4.6, 2.8, 0.55, 1300); }],
  bell: [5, 0.6, 24, 1, T => { const bronze = []; for (const [k, d, a] of [[0.5, 1.5, 0.3], [1, 1.05, 0.75], [1.183, 0.85, 0.7], [1.506, 0.42, 0.4], [2, 0.7, 0.8], [2.514, 0.33, 0.45], [2.662, 0.4, 0.4], [3.011, 0.27, 0.5], [3.37, 0.16, 0.3], [4.166, 0.17, 0.4], [4.73, 0.09, 0.3], [5.433, 0.1, 0.36], [6.21, 0.055, 0.3], [6.796, 0.06, 0.3], [8.215, 0.04, 0.3], [9.77, 0.03, 0.28], [11.9, 0.018, 0.26], [14.6, 0.012, 0.24]]) { const f = 317 * k * (1 + 0.006 * T.nz()); bronze.push([f, d, a], [f * (1 + (0.7 + 1.6 * T.r()) / f), d * (0.7 + 0.5 * T.r()), a * (0.35 + 0.4 * T.r())]); }   // cast badly: every note is really two
    for (const [t, g] of [[0.004, 1], [0.62, 0.4], [1.17, 0.62], [1.93, 0.22]]) { T.ring(t, bronze.map(([f, d, a]) => [f, d * (0.85 + 0.3 * T.r()), a * (0.3 + 1.1 * T.r()) * Math.pow(g, f > 1500 ? 1.6 : 1)]), 0.3); tap(T, t, 0.16 * g, STEEL, { damp: 0.7, hard: 0.25, touches: 2, spread: 2 }); T.grit(t, 0.008, 16, 0.4 * g, { lo: 1800, hi: 9000, ms: 0.6, when: p => 1 - p }); T.shove(t, 2.5, 0.2 * g); }
    T.space(1.3, 0.3, { dull: 2400, size: 0.03 }); }],
  // --- the places people steer by, heard through fog ---
  // One pass of a swing nobody is on: two dry hinges, the second one worse, and the chain taking up.
  swing: [3.2, 0.42, 7, 3, T => { const k = 0.9 + T.r() * 0.2; const rub = (t, l, a, b, g) => { stick(T, t, l, { from: a * k, to: b * k, g, body: HINGE, hard: 0.35 }); T.air(t, l, { f: [1700 * k, 2500 * k], q: 7, g: g * 0.5, up: l * 0.3, down: 0.8, grit: 0.95 }); }; rub(0.05, 0.55, 70, 135, 0.4); rub(0.66, 0.12, 110, 80, 0.2); for (let i = 0; i < 3; i++) tap(T, 0.78 + T.r() * 0.25, 0.1, STEEL, { damp: 0.6, hard: 0.25 }); rub(1.7, 0.72, 120, 58, 0.5); for (let i = 0; i < 2; i++) tap(T, 2.5 + T.r() * 0.2, 0.08, STEEL, { damp: 0.6, hard: 0.25 }); T.low(5600); T.space(0.5, 0.2, { dull: 2200 }); }],
  // A forty-year-old motor finding out whether it can still turn a two-metre head.
  crank: [3.4, 0.55, 9, 2, T => { T.strike(0.01, VAULT, { g: 0.7, hard: 1.6, touches: 2, rough: 0.9, vary: 0.8, damp: 0.6 }); for (let i = 0; i < 10; i++) { const t = 0.05 + i * 0.165; T.strike(t, VAULT, { g: 0.4 * (0.6 + 0.6 * T.r()), hard: 2, touches: 3, spread: 9, rough: 1, vary: 0.95, damp: 0.4 }); T.grit(t, 0.09, 14, 0.25, { lo: 400, hi: 2600, ms: 1.4 }); } T.air(0.02, 1.72, { type: 'low', f: [190, 260], g: 0.6, up: 0.1, down: 0.3, grit: 0.7 }); stick(T, 0.4, 1.2, { from: 20, to: 34, g: 0.3, body: HINGE }); T.shove(1.74, 6, 0.6); T.strike(1.74, VAULT, { g: 1, hard: 2.4, touches: 3, spread: 8, rough: 0.9, vary: 0.8 }); T.low(3600); T.space(0.8, 0.3, { dull: 1500 }); }],
  // The spade goes in, thinks, and what was on it lands on the rest.
  dig: [2.6, 0.5, 7, 4, T => { const l = 0.5 + T.r() * 0.12; T.grit(0.01, l, 260, 0.75, { lo: 900, hi: 6200, ms: 0.9, when: p => p ** 0.6 * (1 - p * 0.5) }); T.air(0.01, l, { f: [1300, 2600], q: 0.7, g: 0.5, up: 0.2, down: 0.5, grit: 0.95 }); T.air(0.03, l, { f: [3100, 4300], q: 5, g: 0.16, up: 0.25, down: 0.5, grit: 0.8 }); const f = 1.2 + T.r() * 0.2; T.air(f, 0.55, { f: [900, 500], q: 0.5, g: 0.4, up: 0.12, down: 1.4, grit: 0.9 }); T.grit(f, 0.85, 230, 0.6, { lo: 500, hi: 4200, ms: 1.5, when: p => Math.min(1, p * 9) * (1 - p) ** 1.6 }); T.grit(f + 0.3, 0.8, 26, 0.35, { lo: 900, hi: 3800, ms: 2.4, when: p => 1 - p }); T.low(6000); T.space(0.35, 0.16, { dull: 2200 }); }],
  // An indicator relay with pond in it.
  relay: [0.22, 0.4, 4.5, 3, T => { tap(T, 0.004, 0.8, SMALL, { hard: 0.6 }); T.strike(0.005, BOARD, { g: 0.35, hard: 0.8, rough: 0.8, vary: 0.8, damp: 0.35 }); T.ooze(0.01, 0.06, { lo: 500, hi: 1500, g: 0.16, quick: 0.003, slow: 0.012 }); T.low(3800); }],
  // The church bell is cracked. It clanks more than it rings, and the crack buzzes.
  toll: [6, 0.62, 22, 3, T => { const crackd = [[0.5, 1.3, 0.55], [1, 0.8, 0.5], [1.09, 0.7, 0.45], [1.21, 0.6, 0.4], [1.47, 0.4, 0.4], [1.93, 0.3, 0.4], [2.08, 0.28, 0.36], [2.71, 0.16, 0.3], [3.37, 0.1, 0.25], [4.6, 0.05, 0.2]].map(([k, d, a]) => [k * 131, d * (0.8 + 0.4 * T.r()), a * (0.5 + T.r())]);
    T.shove(0.004, 6, 0.5); T.strike(0.003, VAULT, { g: 0.95, hard: 1.8, touches: 3, spread: 7, rough: 0.9, vary: 0.8 }); T.ring(0.004, crackd, 0.3); T.air(0.01, 0.9, { f: [900, 520], q: 1.4, g: 0.42, up: 0.004, down: 2.4, grit: 0.75, wob: 0.06, wobHz: 66 }); stick(T, 2.5, 0.8, { from: 7, to: 12, g: 0.1, body: BOARD }); T.low(2600); T.space(1.6, 0.42, { dull: 1300, size: 0.03 }); }],
  bark: [1.1, 0.72, 7, 3, T => { const k = 0.82 + T.r() * 0.2, one = (t, l, p, open, g) => { T.air(t, 0.03, { type: 'low', f: 700, g: 0.8 * g, up: 0.002, down: 2 }); T.throat(t, l, { pitch: [[0, p * 0.62], [0.16, p], [0.45, p * 0.86], [1, p * 0.42]], vowels: [[0, 400, 900, 2200], [0.25, open, open * 1.75, 2700], [0.6, open * 0.8, open * 1.5, 2500], [1, 380, 850, 2200]], g: 0.75 * g, breathy: 0.5, rough: 1, shake: 0.09, up: 0.006, down: l * 0.45 }); T.throat(t + 0.004, l * 0.9, { pitch: [[0, p * 0.3], [0.2, p * 0.42], [1, p * 0.24]], vowels: [[0, 420, 1000, 2300], [1, 360, 820, 2100]], g: 0.6 * g, breathy: 0.35, rough: 1, shake: 0.12, up: 0.008, down: l * 0.4 });
      T.ooze(t + 0.01, l, { lo: 700, hi: 2200, g: 0.55 * g, quick: 0.003, slow: 0.009, sparse: 1.2, shape: p => 1 - p }); T.air(t + l * 0.7, 0.24, { f: [1250, 560], q: 0.7, g: 0.42 * g, up: 0.04, down: 1.6, grit: 0.4 }); };
    one(0.004, 0.15, 400 * k, 880, 1); one(0.36 + T.r() * 0.13, 0.21 + T.r() * 0.05, 300 * k, 690, 0.8); T.crush(1.5); T.space(0.4, 0.26, { dull: 2100 }); }],
  lever: [0.7, 0.55, 3.4, 3, T => { T.air(0, 0.11, { f: [700, 1100], q: 0.8, g: 0.16, up: 0.03, down: 0.5, grit: 0.7 }); for (let i = 0; i < 4; i++) tap(T, 0.01 + T.r() * 0.09, 0.14, HINGE); T.strike(0.115, VAULT, { g: 0.55, hard: 0.7, touches: 2, spread: 5, rough: 0.9, vary: 0.9, damp: 0.4 }); tap(T, 0.116, 0.8, STEEL, { damp: 0.5 }); T.grit(0.115, 0.012, 14, 0.7, { lo: 1200, hi: 7000, ms: 0.6 }); tap(T, 0.139 + T.r() * 0.01, 0.35, STEEL, { damp: 0.4 }); tap(T, 0.175, 0.1, SMALL); T.space(0.4, 0.32); }],
  buzz: [0.8, 0.42, 4, 2, T => { T.tone(0, 0.7, 100, 0.4, { saw: 1.2 }); T.air(0, 0.7, { f: 3100, q: 1, g: 0.4, up: 0.005, grit: 0.7 }); T.crush(1.6); }],
  breaker: [0.5, 0.62, 4, 4, T => { T.strike(0.002, OAK, { g: 0.5, hard: 0.5, rough: 1, vary: 0.9, damp: 0.4 }); tap(T, 0.002, 0.8, STEEL, { damp: 0.3, hard: 0.3 }); T.grit(0, 0.008, 12, 0.8, { lo: 1200, hi: 7500, ms: 0.5 }); tap(T, 0.018 + T.r() * 0.01, 0.3, SMALL); T.space(0.4, 0.34, { dull: 2600 }); }],
  pour: [2.4, 0.6, 3, 2, T => { tap(T, 0.01, 0.03, STEEL, { damp: 0.4, hard: 1 }); T.ooze(0.06, 2.1, { lo: 900, hi: 2300, g: 0.26, q: 0.8, quick: 0.012, slow: 0.05, sparse: 0.5, shape: p => Math.min(1, p * 9) * Math.min(1, (1 - p) * 4) }); T.ooze(0.06, 2.1, { lo: 2400, hi: 4600, g: 0.1, q: 0.9, quick: 0.006, slow: 0.03, sparse: 1.2, shape: p => Math.min(1, p * 9) * Math.min(1, (1 - p) * 4) });
    let t = 0.16; while (t < 1.9) { const g = 0.5 + 0.5 * T.r(), l = 0.07 + T.r() * 0.05; T.shove(t, 10 + T.r() * 5, 0.42 * g); T.air(t, l, { f: 150 + 70 * T.r(), q: 1.7, g: 0.85 * g, up: 0.018, down: 1.6 }); T.air(t + 0.01, l, { f: 420 + 160 * T.r(), q: 1, g: 0.22 * g, up: 0.02, down: 1.8 }); t += T.r() < 0.25 ? 0.09 + T.r() * 0.05 : 0.19 + T.r() * 0.2; }   // the can gulping air
    T.space(0.35, 0.4, { dull: 1100 }); }],
  log: [1.7, 0.45, 3.4, 2, T => { T.strike(0.003, BOARD, { g: 0.7, hard: 1.8, touches: 3, spread: 12, rough: 1, vary: 0.9, damp: 0.6 }); tap(T, 0.006, 0.12, STEEL, { damp: 0.4 }); T.strike(0.12, BOARD, { g: 0.35, hard: 1.4, touches: 2, vary: 0.95, damp: 0.6 }); T.air(0.02, 1.5, { type: 'low', f: [900, 400], g: 0.4, up: 0.15, down: 1.2 }); for (let i = 0; i < 22; i++) T.air(0.1 + T.r() * 1.4, 0.006, { type: 'high', f: 1800, g: 0.3 + 0.5 * T.r(), up: 0.0004, down: 2 }); }],
  answer: [0.6, 0.35, 3, 1, T => { T.ring(0, tuned(LATCH, 0.8), 0.6); T.ring(0.05, tuned(IRON, 2, 0.3), 0.12); T.air(0.12, 0.45, { f: 1500, q: 0.9, g: 0.22, up: 0.02, down: 0.6, grit: 0.4 }); }],
  valve: [0.95, 0.42, 3, 2, T => { T.creak(0, 0.7, { from: 26, to: 44, body: [[720, 0.05, 0.7], [1240, 0.05, 0.8], [1960, 0.035, 0.5]], g: 0.4 }); T.air(0.1, 0.8, { f: [2600, 4600], q: 0.7, g: 0.24, up: 0.2 }); T.room(0.6, 0.4, 0.22); }],
  hammer: [0.5, 0.68, 5, 4, T => { T.shove(0.002, 3, 0.2); T.strike(0.002, BOARD, { g: 0.9, hard: 0.7, touches: 2, spread: 3, rough: 1, vary: 0.8, damp: 0.6 }); tap(T, 0.002, 0.7, STEEL, { damp: 0.35, hard: 0.25 }); T.grit(0, 0.012, 22, 0.8, { lo: 1000, hi: 7000, ms: 0.6, when: p => 1 - p }); tap(T, 0.03 + T.r() * 0.02, 0.1, SMALL); T.space(0.4, 0.34, { dull: 2600 }); }],
  shock: [0.75, 0.78, 6, 2, T => { for (let i = 0; i < 26; i++) T.air(Math.pow(T.r(), 1.4) * 0.5, 0.006 + T.r() * 0.02, { type: 'high', f: 1400, g: 0.5 + T.r(), up: 0.0003, down: 1.5 }); T.tone(0, 0.55, 100, 0.55, { saw: 1.4, up: 0.001, down: 0.3 }); T.grit(0.3, 0.35, 26, 0.5, { lo: 1500, hi: 8000, ms: 0.5, when: p => (1 - p) ** 2 }); T.crush(2); }],
  scream: [2.6, 0.92, 15, 2, T => { T.throat(0, 1.02, { pitch: [[0, 430], [0.12, 900], [0.6, 1090], [0.86, 1010], [1, 1180]], vowels: [[0, 700, 1300, 2700], [0.2, 1040, 1750, 3100], [1, 980, 1700, 3000]], g: 1, breathy: 0.32, rough: 0.75, shake: 0.035, up: 0.02, down: 0.05 }); T.air(1.0, 0.13, { f: [1500, 2500], q: 0.9, g: 0.5, up: 0.05, down: 0.8 }); T.throat(1.12, 0.95, { pitch: [[0, 700], [0.14, 980], [0.5, 860], [0.72, 910], [1, 380]], vowels: [[0, 860, 1500, 2900], [0.4, 1020, 1650, 3000], [1, 640, 1150, 2700]], g: 0.95, breathy: 0.42, rough: 0.95, shake: 0.05, up: 0.03, down: 0.3 }); T.throat(0.02, 0.98, { pitch: [[0, 210], [0.15, 361], [0.6, 402], [1, 170]], vowels: [[0, 560, 1500, 3300], [1, 900, 1700, 3300]], g: 0.7, breathy: 0.4, rough: 1, shake: 0.05, down: 0.3 }); T.air(0, 1.7, { f: [2400, 3300], q: 0.8, g: 0.4, up: 0.05, down: 0.7, grit: 0.5 }); T.crush(3); T.room(1.6, 1.0, 0.24, 3000); }],
  dragged: [4.2, 0.85, 12, 1, T => {        // somebody pulled backwards off a porch, over boards, then grass
    T.throat(0, 0.22, { pitch: [[0, 260], [1, 390]], vowels: [[0, 520, 1200, 2600], [1, 800, 1400, 2700]], g: 0.5, breathy: 0.55, rough: 0.4, up: 0.01 }); T.air(0.2, 0.1, { type: 'low', f: 210, g: 1.8, up: 0.001, down: 2.2 }); T.strike(0.2, BOARD, { g: 0.9, hard: 2.4, touches: 4, spread: 14, rough: 1, vary: 0.9 });
    for (const [t, l, a, b] of [[0.42, 0.42, 400, 690], [0.9, 0.2, 560, 470], [1.17, 0.7, 520, 720]]) T.throat(t, l, { pitch: [[0, a], [0.3, b], [0.7, b * 0.96], [1, b * 0.6]], vowels: [[0, 760, 1300, 2700], [0.4, 960, 1600, 2900], [1, 620, 1100, 2600]], g: 0.8, breathy: 0.38, rough: 0.8, shake: 0.05, up: 0.02, down: 0.07 }); for (let i = 0; i < 9; i++) T.strike(0.4 + i * 0.085 + T.r() * 0.05, BOARD, { g: 0.55, hard: 1.8, touches: 3, spread: 10, rough: 1, vary: 0.95, damp: 0.6 }); T.air(0.35, 0.85, { type: 'low', f: 620, g: 0.9, up: 0.05, grit: 0.55 });
    T.air(1.3, 2.4, { f: [900, 420], q: 0.6, g: 0.8, up: 0.15, down: 1.3, grit: 0.55 }); crunch(T, 1.3, 2.2, 90, 0.4, 900, 4200); T.throat(2.15, 0.9, { pitch: [[0, 520], [1, 260]], vowels: [[0, 640, 1200, 2600], [1, 420, 900, 2400]], g: 0.22, breathy: 0.55, rough: 0.6, shake: 0.04 }); T.crush(1.4); T.room(1.8, 1.1, 0.22, 2300); }],
  gasp: [0.75, 0.5, 3.4, 3, T => { inhale(T, 0, 0.4, 0.9, [1000, 2300]); T.throat(0.02, 0.3, { pitch: [[0, 240], [1, 370]], vowels: [[0, 540, 1300, 2600], [1, 700, 1500, 2700]], g: 0.22, breathy: 0.8 }); }],
  snare: [1.6, 0.7, 6, 2, T => { crunch(T, 0, 0.12, 24, 0.5); T.air(0.05, 0.3, { f: [500, 2900], q: 1.4, g: 0.9, up: 0.03, down: 0.7 }); T.shove(0.3, 5, 0.5); T.strike(0.3, BOARD, { g: 0.8, hard: 1.4, touches: 3, spread: 6, rough: 1, vary: 0.9 }); stick(T, 0.42, 1.0, { from: 16, to: 6, g: 0.55 }); T.space(0.4, 0.2); }],
  bog: [1.2, 0.55, 3.4, 3, T => { T.shove(0.005, 10, 0.5); T.air(0, 0.16, { type: 'low', f: 380, g: 0.7, up: 0.015, down: 1.8 }); T.grit(0, 0.26, 70, 1.1, { lo: 200, hi: 1100, ms: 6, q: 2.2, when: p => (1 - p) }); T.grit(0, 0.3, 50, 0.6, { lo: 1300, hi: 5500, ms: 1 }); let t = 0.38; while (t < 0.9) { T.grit(t, 0.01 + T.r() * 0.025, 4 + T.r.int(6), 0.35 + 0.6 * T.r(), { lo: 180, hi: 1000, ms: 4 + T.r() * 5, q: 2.8 }); t += 0.015 + T.r() * T.r() * 0.11; } T.air(0.4, 0.5, { type: 'low', f: 520, g: 0.22, up: 0.2, down: 0.8, grit: 0.7 }); T.space(0.3, 0.14, { dull: 1000 }); }],
  fall: [1.8, 0.88, 7, 2, T => { tear(T, 0.0, 0.22, 16, 0.9); T.air(0.12, 0.35, { f: [700, 1500], q: 0.7, g: 0.14, up: 0.2 }); T.shove(0.52, 9, 1.2); T.air(0.52, 0.12, { type: 'low', f: 420, g: 1.2, up: 0.002, down: 2.2 }); T.strike(0.52, BOARD, { g: 0.7, hard: 2.4, touches: 5, spread: 20, rough: 1, vary: 0.9 }); T.grit(0.52, 0.12, 90, 0.8, { lo: 300, hi: 3500, ms: 2, when: p => 1 - p }); debris(T, 0.56, 0.95, 14, 0.7, [BOARD, BOARD, LATCHES], { damp: 0.45 }); T.space(0.7, 0.42, { dull: 1700 }); }],
  smash: [1.5, 0.75, 5, 2, T => { T.shove(0.002, 4, 0.5); T.strike(0.002, BOARD, { g: 0.9, hard: 0.9, touches: 3, spread: 5, rough: 1, vary: 0.9 }); tear(T, 0.004, 0.12, 5, 0.5); T.grit(0, 0.06, 90, 0.8, { lo: 1800, hi: 9000, ms: 0.8, when: p => 1 - p }); debris(T, 0.01, 0.9, 30, 0.6, [SHARD, SHARD, SMALL, BOARD]); T.grit(0.05, 0.7, 60, 0.3, { lo: 2500, hi: 9500, ms: 0.7, when: p => (1 - p) ** 2 }); T.space(0.45, 0.3, { dull: 3500 }); }],
  branch: [0.75, 0.6, 7, 4, T => { splinter(T, 0, 4, 1, 0.05); crunch(T, 0.04, 0.3, 16, 0.25); T.room(2.2, 0.8, 0.2, 2400); }],
  flicker: [0.55, 0.3, 2.4, 3, T => { for (let i = 0; i < 9; i++) T.air(T.r() * 0.42, 0.01, { f: 3400 + T.r() * 2500, q: 2, g: 0.6 * T.r() + 0.2, up: 0.0004, down: 2 }); for (let i = 0; i < 6; i++) T.tone(T.r() * 0.36, 0.02 + T.r() * 0.05, 100, 0.07, { saw: 1.3 }); T.grit(0, 0.45, 50, 0.4, { lo: 1800, hi: 9000, ms: 0.5 }); }],
  poweroff: [2.8, 0.75, 8, 1, T => { T.strike(0.01, VAULT, { g: 0.5, hard: 0.7, rough: 1, vary: 0.9, damp: 0.5 }); tap(T, 0.011, 0.4, STEEL, { damp: 0.5 }); let t = 0.05, gap = 0.043; while (t < 2.2) { fire(T, t, 0.8 * Math.pow(1 - t / 2.35, 0.6) * (0.7 + 0.5 * T.r())); if (t > 0.7) tap(T, t + 0.01 + T.r() * 0.03, 0.16, STEEL, { damp: 0.4 }); gap *= 1.052; t += gap * (0.78 + 0.44 * T.r()); } for (const q of [2.28, 2.39]) tap(T, q + T.r() * 0.03, 0.2, HINGE); T.space(0.7, 0.4, { dull: 1500 }); }],
  poweron: [2.6, 0.65, 8, 1, T => { T.strike(0.01, VAULT, { g: 0.4, hard: 0.8, rough: 1, vary: 0.9, damp: 0.45 }); tap(T, 0.012, 0.3, STEEL, { damp: 0.5 }); let t = 0.22; for (const gap of [0.19, 0.14, 0.17, 0.11]) { fire(T, t, 0.55 + 0.4 * T.r()); t += gap * (0.8 + 0.4 * T.r()); } while (t < 2.4) { const p = (t - 0.7) / 1.7; fire(T, t, 0.75 * Math.min(1, (2.45 - t) * 1.6) * (0.75 + 0.5 * T.r())); t += lerp(0.085, 0.043, clamp(p, 0, 1)) * (0.82 + 0.36 * T.r()); } T.space(0.5, 0.35, { dull: 1500 }); }],
  upstairs: [3.6, 0.55, 6, 3, T => { let t = 0.02; for (let i = 0; i < 5; i++) { const g = 0.65 + 0.5 * T.r(), lag = 0.075 + T.r() * 0.06; for (const [q, a] of [[t, g], [t + lag, g * (0.25 + 0.35 * T.r())]]) { T.strike(q, CEILING, { g: a * 0.62, hard: 1.8 + 1.4 * T.r(), touches: 3, spread: 9, rough: 1, vary: 0.97, damp: 0.75 }); T.strike(q, BOARD, { g: a * 0.6, hard: 0.9 + T.r(), touches: 3, spread: 8, rough: 1, vary: 0.9, damp: 0.6 }); T.grit(q, 0.03, 16, 0.3 * a, { lo: 500, hi: 2600, ms: 1.2, when: p => 1 - p }); } T.grit(t + 0.03, lag, 12, 0.12, { lo: 700, hi: 2400, ms: 1.5 }); if (T.r() < 0.6) stick(T, t + 0.17, 0.3, { from: 12, to: 24, g: 0.16 }); t += 0.5 + T.r() * 0.3; } T.low(1700); T.space(0.45, 0.4, { dull: 900 }); T.high(70); }],
  clicks: [0.95, 0.42, 4.5, 6, T => { hunting(T, 0.005, 0.35 + T.r() * 0.35); T.space(0.22, 0.14, { dull: 2600 }); }],
  // It has heard you.
  screech: [1.5, 0.9, 13, 3, T => { const h = 0.9 + T.r() * 0.25; T.throat(0, 0.95, { pitch: [[0, 210 * h], [0.1, 640 * h], [0.35, 820 * h], [0.7, 700 * h], [1, 260 * h]], vowels: [[0, 520, 1400, 2800], [0.3, 980, 2100, 3500], [1, 620, 1200, 2600]], g: 0.9, breathy: 0.5, rough: 1, shake: 0.09, up: 0.015, down: 0.2 }); T.air(0, 0.8, { f: [2600, 1100], q: 0.8, g: 0.55, up: 0.02, down: 1.1, grit: 0.8 }); stick(T, 0.05, 0.7, { from: 60, to: 26, g: 0.3 }); T.crush(1.7); T.room(1.6, 0.9, 0.22, 2400); }],
  sniff: [1.5, 0.5, 3, 4, T => { let t = 0; for (let i = 0; i < 2 + T.r.int(2); i++) { const l = 0.1 + T.r() * 0.08; inhale(T, t, l, 0.8, [1100, 2400]); t += l + 0.05 + T.r() * 0.06; } inhale(T, t, 0.32, 0.9, [900, 2000]); T.air(t + 0.45, 0.6, { f: [620, 420], q: 0.6, g: 0.55, up: 0.14, down: 1.3 }); T.air(t + 0.45, 0.6, { type: 'low', f: 260, g: 0.5, up: 0.16, down: 1.2 }); }],
  // Under a jump scare: a door-sized thump and a breath let out in your face.
  sting: [1.3, 0.95, 99, 3, T => { tear(T, 0.002, 0.2, 13, 1); T.strike(0.002, BOARD, { g: 0.7, hard: 0.6, rough: 1, vary: 0.9 }); debris(T, 0.08, 0.32, 5, 0.18, [BOARD, LATCHES]); T.space(0.45, 0.3, { dull: 2800 });  T.shove(0.002, 12, 1.2); T.air(0, 0.3, { type: 'low', f: 120, g: 1.8, up: 0.003, down: 1.6 }); inhale(T, 0.06, 0.42, 1.1, [900, 2600]); }],
  groan: [2.8, 0.7, 9, 2, T => { T.throat(0, 2.3, { pitch: [[0, 58], [0.3, 74], [0.7, 66], [1, 43]], vowels: [[0, 310, 720, 2100], [0.5, 440, 860, 2200], [1, 290, 640, 2000]], g: 1, breathy: 0.3, rough: 0.95, shake: 0.04, up: 0.3, down: 0.7 }); T.creak(0.1, 2.0, { from: 13, to: 24, body: [[120, 0.06, 1], [205, 0.05, 0.8], [330, 0.03, 0.5]], g: 0.24 }); T.crush(1.8); T.room(1.8, 1.3, 0.3, 1200); }],
  boards: [1.2, 0.62, 5, 3, T => { let t = 0.01; for (let i = 0; i < 5; i++) { const g = 0.5 + 0.6 * T.r(); T.strike(t, BOARD, { g: 0.9 * g, hard: 1.2, touches: 3, spread: 7, rough: 1, vary: 0.9 }); tap(T, t + T.r() * 0.012, 0.4 * g, LATCHES); if (T.r() < 0.6) tap(T, t + 0.01, 0.25 * g, STEEL, { damp: 0.3 }); t += 0.08 + T.r() * 0.13; } stick(T, 0.15, 0.7, { from: 14, to: 34, g: 0.26, body: HINGE }); T.space(0.4, 0.3); }],
  panic: [2.2, 0.85, 8, 1, T => { T.air(0, 0.5, { f: [420, 760], q: 0.7, g: 0.4, up: 0.12, down: 0.5, grit: 0.6 }); stick(T, 0.02, 0.44, { from: 22, to: 46, g: 0.28, body: HINGE }); T.shove(0.52, 9, 1.0); T.strike(0.52, VAULT, { g: 1.5, hard: 1.3, touches: 4, spread: 9, rough: 0.9, vary: 0.9 }); T.grit(0.52, 0.03, 40, 0.8, { lo: 500, hi: 5000, ms: 1.2 }); for (const [t, g] of [[0.9, 0.7], [1.13, 0.85]]) { T.air(t - 0.09, 0.09, { f: 1700, q: 0.7, g: 0.22, up: 0.02, down: 0.4, grit: 0.7 }); T.strike(t, VAULT, { g: g * 0.6, hard: 0.7, touches: 2, spread: 4, rough: 1, vary: 0.95, damp: 0.4 }); tap(T, t, g * 0.6, STEEL, { damp: 0.6 }); } T.space(0.8, 0.5, { dull: 1900 }); }],
  tallstep: [2.3, 0.88, 20, 3, T => { T.shove(0.004, 16, 1.9); T.shove(0.03, 28, 1.1); T.air(0.01, 0.55, { type: 'low', f: [85, 48], g: 2.2, up: 0.02, down: 1.6 }); T.air(0.0, 0.5, { type: 'low', f: [150, 60], g: 1.5, up: 0.008, down: 2 }); T.air(0.0, 0.16, { type: 'low', f: 620, g: 0.32, up: 0.004, down: 2 }); T.grit(0.005, 0.3, 160, 0.5, { lo: 180, hi: 1300, ms: 4 });
    let t = 0.3; while (t < 1.35) { T.grit(t, 0.02 + T.r() * 0.05, 3 + T.r.int(7), 0.3 * (1.5 - t), { lo: 240, hi: 1900, ms: 3 }); t += 0.04 + T.r() * T.r() * 0.35; }   // what it kicked up comes down
    T.strike(0.12 + T.r() * 0.2, LOOSE, { g: 0.05, hard: 0.5, vary: 0.95 }); T.space(1.3, 0.5, { dull: 650, size: 0.03 }); }],
  music: [2.4, 0.5, 6, 1, T => { T.creak(0, 0.3, { from: 60, to: 140, body: [[2100, 0.006, 1], [3300, 0.004, 0.6]], g: 0.14 }); for (const [t, n] of [[0.3, 0], [0.76, 6.8], [1.3, 2.75]]) tine(T, t, n, 0.5); T.high(520).crush(1.6); T.space(0.4, 0.2); }],
  win: [5, 0.55, 20, 1, T => { for (const [t, n] of [[0, -12], [0, -5], [0.9, 0], [1.8, 4], [2.7, 7]]) for (const d of [-0.6, 0.6]) T.tone(t, 5 - t, 261.6 * Math.pow(2, n / 12) + d, 0.12, { up: 0.9, down: 1.6, saw: 0.22 }); T.low(1500); T.room(2.4, 2, 0.4, 2000); }],
  lose: [5.5, 0.65, 20, 1, T => { for (const n of [-24, -17, -16, -11]) { const w = 2 + T.r() * 3, k = T.r() * 6; T.tone(0, 5, t => 261.6 * Math.pow(2, n / 12) * (1 - 0.018 * t + 0.004 * Math.sin(t * w + k) + 0.003 * Math.sin(t * w * 3.7)), 0.18, { up: 0.5, down: 2.6, saw: 0.5 }); } T.air(0, 5, { type: 'low', f: 220, g: 0.5, up: 0.4, down: 1, grit: 0.5 }); T.ring(0, [[37, 0.6, 1], [55, 0.4, 0.6]], 0.8); T.low(900); T.room(2.6, 2.4, 0.45, 900); }],
  sell: [0.9, 0.4, 3, 2, T => { let t = 0.01; for (let i = 0; i < 7; i++) { tap(T, t, 0.5 * (0.4 + 0.6 * T.r()), SMALL, { vary: 0.6, damp: 1.3 }); t += 0.03 + T.r() * 0.08; } T.strike(0.55, BOARD, { g: 0.5, hard: 1.2, touches: 3, spread: 8, rough: 1, vary: 0.8 }); T.space(0.3, 0.22); }],
  tick: [0.3, 0.36, 2.2, 2, (T, i) => { ticktock(T, 0.03, i); T.space(0.12, 0.2, { dull: 1800 }); }],   // two takes, so it goes tick, tock
  // Only used in here
  cough: [1.1, 0.5, 4, 4, T => { let t = 0.01; for (let i = 0; i < 2 + T.r.int(2); i++) { const k = 0.8 + T.r() * 0.4; T.air(t, 0.02, { type: 'high', f: 900, g: 0.8, up: 0.0006, down: 1.5 }); T.air(t, 0.17, { f: [1300 * k, 620 * k], q: 0.9, g: 1.1, up: 0.004, down: 1.7, grit: 0.35 }); T.throat(t + 0.004, 0.15, { pitch: [[0, 190 * k], [1, 118 * k]], vowels: [[0, 640, 1150, 2500], [1, 470, 980, 2400]], g: 0.5, breathy: 0.6, rough: 0.8, up: 0.004, down: 0.07 }); t += 0.27 + T.r() * 0.1; } T.crush(1.3); }],
  sigh: [1.9, 0.3, 3, 4, T => { inhale(T, 0, 0.7, 0.5); exhale(T, 0.85, 0.95, 0.8); T.throat(0.86, 0.5, { pitch: [[0, 150], [1, 104]], vowels: [[0, 500, 1100, 2400], [1, 420, 950, 2300]], g: 0.07, breathy: 0.75 }); }],
  heart: [0.5, 0.7, 1, 1, T => { T.ring(0, [[47, 0.045, 1], [71, 0.03, 0.5]], 1, 0.35); T.air(0, 0.06, { type: 'low', f: 110, g: 0.8, up: 0.006, down: 2 }); T.ring(0.2, [[58, 0.034, 1], [86, 0.022, 0.4]], 0.62, 0.3); }],
  breathin: [1.3, 0.3, 1, 3, T => inhale(T, 0, 1.0 + T.r() * 0.2, 0.7, [700, 1500])], breathout: [1.5, 0.3, 1, 3, T => exhale(T, 0, 1.15 + T.r() * 0.2, 0.8)],
  crow: [1.6, 0.4, 12, 3, T => { for (let i = 0; i < 2 + T.r.int(2); i++) T.throat(i * 0.46, 0.3, { pitch: [[0, 430], [0.3, 510], [1, 380]], vowels: [[0, 1000, 1700, 2900], [1, 900, 1500, 2800]], g: 0.8, breathy: 0.4, rough: 1, up: 0.02, down: 0.09 }); T.crush(2); T.room(3, 1.2, 0.3, 2000); }]
};
function tine(T, t, note, g) { const f = 987.8 * Math.pow(2, note / 12); T.ring(t, [[f, 0.42, 1], [f * 2.02, 0.2, 0.28], [f * 5.4, 0.05, 0.22], [f * 0.5, 0.12, 0.1]], g); T.air(t, 0.004, { type: 'high', f: 3000, g: g * 0.4, up: 0.0002, down: 2 }); }

// kind: [seconds, peak, carries, how]
const LOOPS = {
  phone: [4.4, 0.6, 6, T => { for (let i = 0; i < 38; i++) { const t = 0.02 + i * 0.043; T.ring(t, [[i % 2 ? 1180 : 1405, 0.09, 0.8], [i % 2 ? 2790 : 3320, 0.06, 0.5], [5100, 0.05, 0.24]], 0.2); T.air(t, 0.003, { type: 'high', f: 2500, g: 0.12, up: 0.0002 }); } tap(T, 1.69, 0.2, STEEL); T.ring(1.7, [[1180, 0.16, 0.5], [2790, 0.1, 0.3]], 0.2); T.room(0.7, 0.5, 0.2); }],
  musicbox: [15.2, 0.5, 9, T => { // it has been round so often that one tooth is gone and the spring is tired
    const tune = [0, 3, 7, 12, 10, 7, 8, 5, 3, 7, 2, 3, 0, null, -1, 2, 5, 11, 8, 5, 7, 3, 2, 0]; let t = 0.05; tune.forEach((n, i) => { const drag = 0.44 + 0.0052 * i + (i % 8 === 7 ? 0.24 : 0); if (n !== null) { tine(T, t, n - 0.18 - (i === 22 ? 0.45 : i === 23 ? 0.8 : 0), 0.42); if (i % 4 === 0) tine(T, t + 0.012, n - 12.1, 0.3); } T.ring(t - 0.02, [[3900, 0.004, 0.4]], 0.05); t += drag; }); T.room(0.6, 0.7, 0.18, 4000); }],
  tick: [2, 0.13, 2.2, T => { for (let i = 0; i < 4; i++) ticktock(T, 0.03 + i * 0.5, i % 2); T.space(0.12, 0.2, { dull: 1800 }); }],
  clicks: [4.2, 0.42, 4.5, T => { let t = 0.02; while (t < 3.6) { const l = 0.15 + T.r() * 0.55; hunting(T, t, l); if (T.r() < 0.5) T.ooze(t + l, 0.3, { lo: 500, hi: 1500, g: 0.05, sparse: 1 }); t += l + 0.25 + T.r() * 0.75; } T.space(0.22, 0.14, { dull: 2600 }); }],
  tallstep: [2.4, 0.85, 20, T => KINDS.tallstep[4](T)],
  generator: [4.4, 0.4, 3.2, T => { let at = 0; for (let i = 0; i < 200; i++) { const t = at; at += (0.92 + 0.16 * T.r()) * (1 + 0.05 * Math.sin(at * 3.1)) / 23.5; if (t > 4.35) break; const k = 0.85 + 0.15 * ((i * 7) % 4) / 3; T.ring(t, [[47, 0.02, 1], [94, 0.016, 0.8], [168, 0.01, 0.5], [410, 0.005, 0.25]], 0.5 * k); T.air(t, 0.016, { type: 'low', f: 900, g: 0.35 * k, up: 0.001, down: 2 }); } T.air(0, 4.4, { f: 1500, q: 0.8, g: 0.07, up: 0.001, down: 0 }); T.room(0.7, 0.35, 0.2, 1800).loop(0.4); }],
  fence: [2.4, 0.2, 5, T => { T.tone(0, 2.4, t => 100 * (1 + 0.004 * Math.sin(t * 7.85) + 0.003 * Math.sin(t * 31.4)), 0.3, { saw: 1.1, up: 0.001, down: 0.001 }); T.air(0, 2.4, { f: 2400, q: 0.8, g: 0.07, up: 0.001, down: 0, grit: 0.7 }); T.tone(0, 2.4, 200.5, 0.12, { saw: 0.7, up: 0.001, down: 0.001 }); for (const t of [0.6, 1.62]) T.air(t, 0.007, { type: 'high', f: 2000, g: 0.8, up: 0.0003, down: 1.5 }); T.loop(0.4); }],
  breathing: [4.6, 0.3, 2.6, T => { inhale(T, 0.05, 1.35, 0.6, [600, 1300]); T.air(0.2, 1.0, { f: 2400, q: 4, g: 0.1, up: 0.5, wob: 0.05 }); exhale(T, 1.7, 2.6, 0.95, [820, 300]); T.throat(1.8, 1.4, { pitch: [[0, 62], [1, 48]], vowels: [[0, 380, 820, 2200], [1, 320, 700, 2100]], g: 0.12, breathy: 0.6, rough: 1 }); }],
  // Petrol station tubes: ballast rattle and a starter that keeps trying.
  tubes: [5.2, 0.2, 5, T => { T.air(0, 5.2, { f: 2900, q: 1.1, g: 0.2, up: 0.001, down: 0, grit: 0.75, wob: 0.02, wobHz: 100 }); T.air(0, 5.2, { type: 'low', f: 230, g: 0.7, up: 0.001, down: 0, grit: 0.35 }); for (let t = 0; t < 5.1; t += 0.02) T.grit(t, 0.004, 1, 0.12 + 0.1 * T.r(), { lo: 700, hi: 3000, ms: 0.8 }); for (const t of [0.9, 1.05, 2.7, 3.9, 3.98, 4.2]) { tap(T, t, 0.34, SMALL); T.air(t, 0.09, { f: 3400, q: 0.8, g: 0.5, up: 0.001, down: 1.5, grit: 0.6 }); } T.loop(0.4); }],
  // Still water that is not quite still.
  lap: [7.5, 0.22, 4.5, T => { for (let i = 0; i < 12; i++) { const t = 0.1 + i * 0.6 + T.r() * 0.3, l = 0.3 + T.r() * 0.4; T.ooze(t, l, { lo: 260, hi: 1000, g: 0.5 + 0.5 * T.r(), quick: 0.009, slow: 0.04, sparse: 1.3, shape: p => Math.sin(Math.PI * p) }); } T.air(0, 7.5, { type: 'low', f: 300, g: 0.1, up: 0.001, down: 0 }); T.low(2600); T.loop(0.4); }],
  // A television with nothing on.
  telly: [3.2, 0.13, 3.2, T => { T.air(0, 3.2, { f: 3000, q: 0.5, g: 0.5, up: 0.001, down: 0, grit: 0.5 }); T.air(0, 3.2, { f: 700, q: 1.2, g: 0.3, up: 0.001, down: 0, wob: 0.3, wobHz: 1.9 }); T.high(300); T.loop(0.4); }],
  flareburn: [3.4, 0.3, 3.4, T => { T.air(0, 3.4, { f: 2500, q: 0.6, g: 0.5, up: 0.001, down: 0, grit: 0.35 }); T.air(0, 3.4, { type: 'low', f: 420, g: 0.6, up: 0.001, down: 0, grit: 0.2 }); let t = 0; while (t < 3.3) { T.grit(t, 0.03, 1 + T.r.int(8), 0.7 * T.r(), { lo: 1200, hi: 7000, ms: 0.6 }); t += 0.01 + T.r() * T.r() * 0.3; } T.loop(0.4); }]
};
const BEDS = {
  wind: [13, 0.5, T => { T.air(0, 13, { f: 330, q: 0.7, g: 0.7, up: 0.001, down: 0, wob: 0.35, wobHz: 0.23 }); T.air(0, 13, { type: 'low', f: 170, g: 0.8, up: 0.001, down: 0 }); T.air(0, 13, { f: 1500, q: 0.5, g: 0.13, up: 0.001, down: 0, wob: 0.3, wobHz: 0.46 }); T.loop(1); }],
  howl: [11, 0.4, T => { T.air(0, 11, { f: 392, q: 26, g: 0.6, up: 0.001, down: 0, wob: 0.13, wobHz: 0.27 }); T.air(0, 11, { f: 587, q: 30, g: 0.3, up: 0.001, down: 0, wob: 0.1, wobHz: 0.36 }); T.loop(1); }],
  dread: [12.4, 0.5, T => { for (const f of [36.5, 38.2, 55.1, 73.6]) T.tone(0, 12.4, f, 0.25, { up: 0.001, down: 0.001, saw: 0.2 }); T.air(0, 12.4, { type: 'low', f: 120, g: 0.5, up: 0.001, down: 0 }); T.low(240).loop(1.4); }],
  steam: [3.4, 0.4, T => { T.air(0, 3.4, { type: 'high', f: 1900, g: 0.5, up: 0.001, down: 0 }); T.air(0, 3.4, { f: 3900, q: 1, g: 0.5, up: 0.001, down: 0 }); T.loop(0.4); }],
  dead: [12.4, 0.4, T => { for (const n of [0, 7, 8, 14]) T.air(0, 12.4, { f: 196 * Math.pow(2, n / 12), q: 60, g: 0.5, up: 0.001, down: 0, wob: 0.006, wobHz: 0.31 + n * 0.05 }); T.room(3, 3, 0.7, 1600).loop(1.4); }]
};
const PASSED = new Set(['shot', 'intercom', 'valve', 'flare', 'answer', 'gasp', 'groan', 'throw', 'branch', 'clip', 'buzz', 'cough', 'sigh', 'knock', 'tallstep']);   // these were right as they were
const NO_WALL = new Set(['knock', 'knock3', 'bang', 'kick', 'boards', 'burst', 'intercom', 'tallstep', 'siren', 'rattle']);   // these shake the wall itself

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; this.t = 0; this.ear = { x: 0, y: 1.62, z: 0, yaw: 0 }; this.cache = new Map(); this.loops = new Map(); this.beds = null; this.amb = { inside: 0 }; this.live = 0; this.lastTake = new Map();
    // Everything, voices included: gentle levelling, then a ceiling nothing gets over.
    this.out = ctx.createGain(); this.master = ctx.createGain(); const hold = ctx.createDynamicsCompressor(), roof = ctx.createWaveShaper(), n = 2049, c = new Float32Array(n);
    hold.threshold.value = -13; hold.knee.value = 8; hold.ratio.value = 9; hold.attack.value = 0.002; hold.release.value = 0.18;
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.26 * Math.tanh((a - 0.6) / 0.26)); } roof.curve = c;
    const trim = ctx.createGain(); trim.gain.value = 0.72; this.out.connect(this.master).connect(hold).connect(trim).connect(roof).connect(ctx.destination);
    this.queue = [...Object.keys(KINDS).flatMap(k => Array.from({ length: KINDS[k][3] }, (_, i) => [k, i])), ...Object.keys(LOOPS).map(k => ['~' + k, 0]), ...Object.keys(BEDS).map(k => ['=' + k, 0])];
    // The long ones first, while everybody is still on the title.
    const long = ([k]) => ("=~".includes(k[0]) || (KINDS[k]?.[0] > 4) ? 0 : 1); this.queue.sort((a, b) => long(a) - long(b) || a[1] - b[1]); if (typeof ctx.length === 'undefined') this.prepare();
  }
  // Build the recordings a little at a time so no frame is ever held up for long.
  prepare() { const go = () => { const q = this.queue.shift(); if (!q) return; this.take(...q); setTimeout(go, 24); }; setTimeout(go, 60); }
  take(kind, i) {
    const key = kind + i; let b = this.cache.get(key); if (b) return b; const loop = kind[0] === '~', bed = kind[0] === '=', name = loop || bed ? kind.slice(1) : kind, d = loop ? LOOPS[name] : bed ? BEDS[name] : KINDS[name]; if (!d) return null;
    let seed = 7 + i * 131; for (const c of kind) seed = (seed * 31 + c.charCodeAt(0)) >>> 0; const T = new Tape(d[0], seed); d[d.length - 1](T, i); if (!loop && !bed) T.high(26); if (!bed && !PASSED.has(name)) T.tame(3.6); T.level(d[1]); b = this.ctx.createBuffer(1, T.b.length, R); b.copyToChannel(T.b, 0); this.cache.set(key, b); return b;
  }
  volume(v) { this.master.gain.setTargetAtTime(clamp(v, 0, 1.5), this.ctx.currentTime, 0.05); }
  listen(x, y, z, yaw) {
    this.ear = { x, y, z, yaw }; const l = this.ctx.listener, t = this.ctx.currentTime, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) { for (const [p, v] of [[l.positionX, x], [l.positionY, y], [l.positionZ, z], [l.forwardX, fx], [l.forwardY, 0], [l.forwardZ, fz], [l.upX, 0], [l.upY, 1], [l.upZ, 0]]) p.setTargetAtTime(v, t, 0.015); } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
    for (const q of this.loops.values()) if (q.at) this.place(q, q.at, q.kind);
  }
  // Distance and walls take the edge off.
  dull(kind, at) { const e = this.ear, d = Math.hypot(at.x - e.x, at.z - e.z), here = e.y < -0.2, there = (at.l || 0) < 0; let f = 17000 / (1 + d / 14), g = 1; if (here !== there) { f = Math.min(f, 520); g = 0.6; } else if (!NO_WALL.has(kind) && !there && inCabin(e.x, e.z) !== inCabin(at.x, at.z)) { f = Math.min(f, 850); g = 0.62; } return [Math.max(180, f), g]; }
  chain(kind, at, reach) { const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain(), p = c.createPanner(); lp.type = 'lowpass'; lp.Q.value = 0.3; p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = reach * 0.6; p.rolloffFactor = 1.25; lp.connect(g).connect(p).connect(this.out); const q = { lp, g, p, kind, first: true }; this.place(q, at, kind); return q; }
  place(q, at, kind) { const t = this.ctx.currentTime, [f, g] = this.dull(kind, at), set = (p, v) => (q.first ? p.setValueAtTime(v, t) : p.setTargetAtTime(v, t, 0.06)); q.at = at; set(q.p.positionX, at.x); set(q.p.positionY, (at.l || 0) * 3 + (at.y ?? 1)); set(q.p.positionZ, at.z); set(q.lp.frequency, f); set(q.g.gain, g * (q.gain ?? 1)); q.first = false; }
  pick(kind, n) { const last = this.lastTake.get(kind) ?? -1; let i = Math.floor(Math.random() * (last < 0 || n < 2 ? n : n - 1)); if (n > 1 && last >= 0 && i >= last) i++; this.lastTake.set(kind, i); return i; }
  play(kind, o = {}) {
    const d = KINDS[kind]; if (!d || this.live > 44) return null; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.take(kind, this.pick(kind, d[3])); s.playbackRate.value = kind === 'knock3' || kind === 'siren' || d[3] === 1 ? 1 : 0.95 + Math.random() * 0.1; g.gain.value = o.gain ?? 1; s.connect(g);
    let q = null; if (o.x !== undefined && !o.far) { q = this.chain(kind, { x: o.x, z: o.z, l: o.l, y: o.y ?? (kind === 'upstairs' ? 3.4 : /^step|^tall|bog|stamp|drag/.test(kind) ? 0.1 : 1.1) }, d[2]); g.connect(q.lp); } else g.connect(this.out);
    this.live++; s.onended = () => { this.live--; g.disconnect(); q?.p.disconnect(); }; s.start(); return s;
  }
  loop(id, kind, at) {
    const old = this.loops.get(id), c = this.ctx; if (old && (!kind || old.kind !== kind)) { old.fade.gain.setTargetAtTime(0, c.currentTime, 0.12); old.s.stop(c.currentTime + 0.7); old.s.onended = () => old.p?.disconnect(); this.loops.delete(id); } if (!kind) return; if (old && old.kind === kind) { if (at && old.p) this.place(old, at, kind); return; }
    const d = LOOPS[kind]; if (!d) return; const s = c.createBufferSource(), fade = c.createGain(); s.buffer = this.take('~' + kind, 0); s.loop = true; fade.gain.setValueAtTime(0, c.currentTime); fade.gain.setTargetAtTime(1, c.currentTime, 0.08); s.connect(fade); let q = { kind }; if (at) { q = this.chain(kind, at, d[2]); fade.connect(q.lp); } else fade.connect(this.out); Object.assign(q, { s, fade }); s.start(0, kind === 'phone' || kind === 'musicbox' ? 0 : Math.random() * s.buffer.duration); this.loops.set(id, q);
  }
  // Somebody who was never recorded still makes noises.
  mimic({ x, z, l = 0, seed = 1 }) { const r = rng(seed * 7919 + 3), k = r.pick(['cough', 'cough', 'sigh', 'gasp', 'knock', 'sigh']), s = this.play(k, { x, z, l, y: k === 'knock' ? 1.2 : 1.5, gain: 0.9 }); if (s) { s.playbackRate.value = 0.86 + r() * 0.2; return s.buffer.duration / s.playbackRate.value; } return 0; }

  ambient(o) {
    const c = this.ctx, now = c.currentTime, dt = clamp(now - (this.last ?? now), 0, 0.25); this.last = now; if (c.state === 'suspended') return;
    if (!this.beds) { this.beds = {}; for (const k in BEDS) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.take('=' + k, 0); s.loop = true; f.type = 'lowpass'; f.frequency.value = 9000; g.gain.value = 0; s.connect(f).connect(g); if (k === 'wind' || k === 'howl') { const p = c.createStereoPanner(); g.connect(p).connect(this.out); this.beds[k] = { s, f, g, p }; } else { g.connect(this.out); this.beds[k] = { s, f, g }; } s.start(0, Math.random() * 3); } this.next = { odd: now + 9, breath: now + 1, heart: now, hush: now + 40 }; this.gust = 0.4; this.aim = 0.5; }
    const B = this.beds, N = this.next, set = (p, v, k = 0.25) => p.setTargetAtTime(v, now, k), inn = o.inside ? 1 : 0, dread = o.tension || 0;
    // Wind comes and goes. Now and then it stops, and sometimes that means something.
    if (Math.random() < dt * 0.4) this.aim = Math.random(); this.gust += (this.aim - this.gust) * dt * 0.5; if (now > N.hush) { this.hush = now + 3 + Math.random() * 4; N.hush = now + 45 + Math.random() * 80; } const still = this.hush > now ? 0.12 : 1, w = (0.3 + 0.7 * this.gust) * still;
    set(B.wind.g.gain, (o.day ? 0.3 : 0.5) * w * (inn ? 0.42 : 1) * (o.ghost ? 0.5 : 1), 0.5); set(B.wind.f.frequency, inn ? 210 + 160 * this.gust : 700 + 3200 * this.gust, 0.4); set(B.howl.g.gain, (o.day ? 0 : 0.34) * Math.max(0, this.gust - 0.42) * (inn ? 1.25 : 0.7) * still, 0.6); set(B.wind.p.pan, Math.sin(now * 0.11) * 0.45, 0.5); set(B.howl.p.pan, Math.sin(now * 0.07 + 2) * 0.6, 0.5);
    set(B.dread.g.gain, o.day ? 0 : 0.05 + 0.3 * dread * (0.7 + 0.3 * Math.sin(now * 0.21)), 0.8); set(B.steam.g.gain, o.steam ? 0.3 : 0, 0.4); set(B.dead.g.gain, o.ghost ? 0.42 : 0, 0.6);
    for (const q of this.loops.values()) if (q.kind === 'generator') { const f = o.fuel ?? 1, low = clamp(1 - f / 0.15, 0, 1); set(q.s.playbackRate, 1 - low * (0.16 + 0.12 * Math.sin(now * 5.3)), 0.1); }
    if (o.heart > 0.02 && now >= N.heart) { this.play('heart', { gain: 0.35 + 0.75 * o.heart }); N.heart = now + lerp(1.05, 0.5, o.heart); }
    if (!o.ghost && !o.day && now >= N.breath) { const hard = o.breath || 0, inb = this.inb = !this.inb; this.play(inb ? 'breathin' : 'breathout', { gain: 0.1 + 0.12 * dread + 0.95 * hard * hard }); const s = lerp(1.75, 0.62, hard); N.breath = now + s * (inb ? 0.92 : 1.1); }
    if (now >= N.odd) {   // something, somewhere, a long way off
      N.odd = now + 13 + Math.random() * 28; if (o.day) this.play('crow', { x: this.ear.x + 60 * Math.sin(now), z: this.ear.z + 60 * Math.cos(now), gain: 0.7 }); else { const k = ['door', 'creak', 'doorshut', 'branch', 'creak', 'slam', 'crow'][Math.floor(Math.random() * 7)], a = Math.random() * TAU, d = 26 + Math.random() * 26; this.play(k, { x: this.ear.x + Math.cos(a) * d, z: this.ear.z + Math.sin(a) * d, l: 0, gain: k === 'slam' ? 0.45 : 1.3 }); }
    }
  }
}
export const SOUND_KINDS = Object.keys(KINDS), LOOP_KINDS = Object.keys(LOOPS);
