// Things that are mostly nothing. One each every minute or so, never the same one
// twice in a night, and about one in three has something real behind it.
import { visibility } from '../config.js';
import { TUNE } from '../tuning.js';
import { dist } from '../rng.js';
import { houseAt, inCabin, yawTo, forward, HALF } from './town.js';

const OUTSIDE = ['voice', 'fakeCabin', 'figure', 'echo', 'table', 'phone', 'body', 'lights'];
const INSIDE = ['moved', 'camself', 'upstairs'];

export const scareRules = {
  resetScares() { this.fake = null; this.ringing = null; },
  tickScares(dt) {
    for (const p of this.living) if (p.conn && p.l === 0) this.tickJump(p, dt);
    for (const p of this.living) {
      if (!p.conn || p.l !== 0) continue;
      const home = inCabin(p.x, p.z);
      if (home && this.night < 3) continue;
      if ((p.scareAt -= dt) > 0) continue;
      p.scareAt = this.r.range(...TUNE.scare.every);
      for (const k of this.r.shuffle(home ? INSIDE : OUTSIDE)) {
        if (p.scares.has(k) || this.scare(p, k) === false) continue;
        p.scares.add(k);
        if (!home && this.r.chance(TUNE.scare.threatShare)) this.threaten(p);
        break;
      }
    }
    const f = this.fake;
    if (f && ((f.t -= dt) <= 0 || this.living.some(p => dist(p.x, p.z, f.x, f.z) < 18))) { this.fake = null; this.all({ t: 'event', e: 'scare', s: 'fakeCabin', x: f.x, z: f.z, on: 0 }); }
    const r = this.ringing;
    if (r) {
      r.t -= dt; r.ring -= dt;
      if (r.ring <= 0) { r.ring = 2; this.noise(r.x, r.z, 30, null); }
      const p = this.living.find(p => p.l === 0 && dist(p.x, p.z, r.x, r.z) < 2.6);
      if (p || r.t <= 0) { this.event('scare', r.x, r.z, { s: 'phone', on: 0 }); if (p) this.playClip(p.n, r.x, r.z, ['normal', 'lost', 'radio'], { rough: 0.35, at: 'phone' }); this.ringing = null; }
    }
  },
  // The ones that make you shout. At most three a night each, well apart, never while something real has you.
  // This end only decides that it may happen. The player's own computer picks the moment.
  tickJump(p, dt) {
    if (p.jumpNight !== this.night) { p.jumpNight = this.night; p.jumps = 0; p.jumpAt = this.r.range(...TUNE.scare.jumpEvery); p.jumped = []; }
    if ((p.jumpAt -= dt) > 0) return;
    const home = inCabin(p.x, p.z), kind = home ? (this.week.upgrades.peephole ? 'eye' : null) : houseAt(this.town, p.x, p.z) ? 'behind' : 'dash';
    if (!kind || !this.jump(p, kind)) p.jumpAt = 8;
  },
  jump(p, j, more = {}) {
    if (!p.conn || !p.alive || (p.jumps || 0) >= TUNE.scare.jumpsPerNight || p.jumped?.at(-1) === j) return false;
    if (this.monsters.some(m => !m.hidden && m.mode !== 'wander' && dist(m.x, m.z, p.x, p.z) < 22)) return false;
    p.jumps = (p.jumps || 0) + 1; p.jumpAt = this.r.range(...TUNE.scare.jumpEvery); (p.jumped ||= []).push(j);
    this.priv(p, 'scare', { s: 'jump', j, ...more }); return true;
  },
  // The real thing, brought a little closer.
  threaten(p) {
    const m = this.closest(p, this.monsters.filter(m => m.k === 'L' && m.mode !== 'flee' && m.cool <= 0), 400);
    if (!m) return;
    const a = this.r.range(0, 6.28); Object.assign(m, { mode: 'hunt', heat: 1, t: 0, to: { x: p.x + Math.cos(a) * 14, z: p.z + Math.sin(a) * 14 }, path: null });
  },
  clear(x, z) { return Math.abs(x) < HALF - 6 && Math.abs(z) < HALF - 6 && !houseAt(this.town, x, z) && !inCabin(x, z, 4); },
  scare(p, k) {
    const f = forward(p.yaw), indoors = houseAt(this.town, p.x, p.z);
    switch (k) {
      case 'voice': { const w = forward(p.yaw + this.r.pick([-1, 1]) * this.r.range(1.2, 2.6)); this.playClip(this.someVoice(p), p.x + w.x * 18, p.z + w.z * 18, ['lost', 'loud', 'normal']); return; }
      case 'fakeCabin': {
        if (this.fake || indoors || dist(p.x, p.z, 0, 0) < 40) return false;
        const a = yawTo(0, 0, p.x, p.z) + this.r.range(-0.9, 0.9), w = forward(a), x = Math.round(p.x + w.x * 55), z = Math.round(p.z + w.z * 55);
        if (Math.abs(x) > HALF - 12 || Math.abs(z) > HALF - 12 || this.town.houses.some(h => dist(h.cx, h.cz, x, z) < 14) || (this.town.places || []).some(q => dist(q.x ?? q.cx, q.z ?? q.cz, x, z) < 22)) return false;
        this.fake = { x, z, t: 75 }; this.all({ t: 'event', e: 'scare', s: 'fakeCabin', x, z, on: 1 }); return;
      }
      case 'figure': if (indoors) return false; this.priv(p, 'scare', { s: 'figure', d: Math.min(16, visibility(this.hour) * 0.8) }); return;
      case 'echo': if (indoors) return false; this.priv(p, 'scare', { s: 'echo', t: 35 }); return;
      case 'table': {
        const h = this.town.houses.filter(h => !this.living.some(q => dist(q.x, q.z, h.cx, h.cz) < 16) && !h.set && h.id !== this.town.haulHouse).sort((a, b) => dist(a.cx, a.cz, p.x, p.z) - dist(b.cx, b.cz, p.x, p.z))[0];
        if (!h) return false; h.set = true; this.all({ t: 'event', e: 'scare', s: 'table', house: h.id }); return;
      }
      case 'phone': {
        const h = this.town.houses.filter(h => dist(h.cx, h.cz, p.x, p.z) < 34 && dist(h.cx, h.cz, p.x, p.z) > 9 && h.id !== this.town.haulHouse)[0];
        if (!h || this.ringing) return false;
        const t = h.furniture[0] || { x: h.cx, z: h.cz }; this.ringing = { x: t.x, z: t.z, t: 40, ring: 0 };
        this.all({ t: 'event', e: 'scare', s: 'phone', x: t.x, z: t.z, on: 1 }); return;
      }
      case 'body': { const x = p.x + f.x * 13 - f.z * 3, z = p.z + f.z * 13 + f.x * 3; if (indoors || !this.clear(x, z)) return false; this.priv(p, 'scare', { s: 'ownBody', x, z }); return; }
      case 'lights': if (this.flags.lights) return false; this.flags.lights = true; this.all({ t: 'event', e: 'scare', s: 'lights' }); return;
      case 'moved': this.all({ t: 'event', e: 'scare', s: 'moved' }); return;
      case 'camself': if (!this.works('cameras')) return false; this.priv(p, 'scare', { s: 'camself' }); return;
      case 'upstairs': this.sound('upstairs', this.r.range(-5, 5), this.r.range(-4, 4), 0); return;
    }
  }
};
