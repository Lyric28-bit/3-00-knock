// The Listener, The Tall One, The Undertaker, and how everything finds its way.
import { CONFIG } from '../config.js';
import { TUNE } from '../tuning.js';
import { dist, clamp } from '../rng.js';
import { findPath, cell, stepOpen, edgeKey, wallsBetween, yawTo, inCabin, houseAt, forward, HALF } from './town.js';
import { round } from './game.js';

export const monsterRules = {
  resetMonsters() { this.monsters = []; this.decoy = null; this.serialM = 0; },
  get pace() { return this.night >= 4 ? 1.12 : 1; },
  spawn(k, x, z, extra = {}) {
    const m = { id: 'm' + (++this.serialM), k, x, z, yaw: 0, a: 0, mode: 'wander', t: 0, cool: 0, heat: 0, ...extra };
    this.monsters.push(m); return m;
  },
  farSpot(min = 60, max = 150) {
    for (let i = 0; i < 40; i++) {
      const a = this.r.range(0, 6.28), d = this.r.range(min, max), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!houseAt(this.town, x, z) && this.living.every(p => dist(p.x, p.z, x, z) > 40)) return { x, z };
    }
    return { x: this.r.pick([-1, 1]) * 150, z: this.r.range(-150, 150) };
  },

  // Something made a noise. Whoever made it is no longer silent.
  noise(x, z, radius, who, indoors = false) {
    if (who) { who.quiet = 0; if (inCabin(who.x, who.z)) indoors = true; }
    if (!this.monsters) return;
    if (indoors && !this.cabinDoor.open) radius *= 0.4;
    for (const m of this.monsters) {
      if (m.k !== 'L' || m.mode === 'flee' || m.cool > 0) continue;
      const d = dist(m.x, m.z, x, z);
      if (d > radius) continue;
      // A closer, louder noise wins over the one it was already following.
      const pull = radius - d;
      if (m.mode === 'hunt' && m.heat > pull && m.t < 1.5) continue;
      // It stops dead and listens before it comes. That silence is the only warning there is.
      if (m.mode !== 'hunt') { const [slow, quick] = TUNE.hunt.hark; m.hark = m.mode === 'lurk' ? 0.15 : slow + (quick - slow) * clamp((this.night - 1) / 5, 0, 1); m.sniff = null; }
      m.mode = 'hunt'; m.to = { x, z }; m.heat = pull; m.t = 0;
    }
  },

  // Walk towards a point, opening ordinary doors on the way. True once there.
  follow(m, tx, tz, speed, dt, opts = {}) {
    if (this.works('fence') && !inCabin(m.x, m.z) && Math.max(Math.abs(m.x), Math.abs(m.z)) < TUNE.fence.radius + 2) speed *= TUNE.fence.slow;
    m.rep = (m.rep || 0) - dt;
    if (!m.path || (m.rep <= 0 && dist(m.px, m.pz, tx, tz) > 0.7)) {
      m.path = findPath(this.town, m.x, m.z, tx, tz, { doors: true, ...opts }); m.pi = 1; m.px = tx; m.pz = tz; m.rep = 0.5;
    }
    let left = speed * dt;
    while (m.path && m.pi < m.path.length && left > 0) {
      const w = m.path[m.pi], d = dist(m.x, m.z, w.x, w.z), i = cell(m.x), j = cell(m.z), di = cell(w.x) - i, dj = cell(w.z) - j;
      if (Math.abs(di) + Math.abs(dj) === 1 && !stepOpen(this.town, i, j, di, dj)) {
        const key = di ? edgeKey(Math.max(i, i + di) - HALF, j - HALF, 'z') : edgeKey(i - HALF, Math.max(j, j + dj) - HALF, 'x'), id = this.town.doorAt.get(key), door = this.town.doors[id];
        if (door && !door.open && !door.locked && !door.sealed && (door.kind !== 'cabin' || opts.cabin)) this.openDoor(door, null, 'door');
        else { m.path = null; m.rep = 0.5; return false; }     // a hedge moved, or a door was locked
      }
      if (d > 0.01) m.yaw = yawTo(m.x, m.z, w.x, w.z);
      if (d <= left) { m.x = w.x; m.z = w.z; m.pi++; left -= d; } else { m.x += (w.x - m.x) / d * left; m.z += (w.z - m.z) / d * left; left = 0; }
    }
    return !m.path || m.pi >= m.path.length;
  },

  tickMonsters(dt) {
    this.once('out', 1, () => {
      const pairs = this.night >= 6 ? this.r.pick(['L', 'T']) : '';
      for (let i = 0; i < (pairs === 'L' ? 2 : 1); i++) this.spawn('L', ...Object.values(this.farSpot(70, 140)));
      if (this.night >= 2) for (let i = 0; i < (pairs === 'T' ? 2 : 1); i++) this.spawn('T', ...Object.values(this.farSpot(110, 165)));
    });
    for (const m of [...this.monsters]) {
      m.t += dt; m.cool = Math.max(0, m.cool - dt);
      if (m.k === 'L') this.tickListener(m, dt); else if (m.k === 'T') this.tickTall(m, dt); else this.tickUndertaker(m, dt);
    }
    const c = this.decoy;
    if (c) {
      c.t -= dt; c.say -= dt;
      const nx = c.x + c.fx * 1.3 * dt, nz = c.z + c.fz * 1.3 * dt;
      if (wallsBetween(this.town, c.x, c.z, nx + c.fx * 0.4, nz + c.fz * 0.4)) { const f = c.fx; c.fx = -c.fz; c.fz = f; } else { c.x = nx; c.z = nz; }
      if (c.say <= 0) { c.say = this.playClip(c.n, c.x, c.z, ['loud', 'normal'], { rough: 0.2 }) + this.r.range(0.4, 1.2); this.noise(c.x, c.z, CONFIG.noise.shout, null); }
      if (c.t <= 0) { this.sound('smash', c.x, c.z, 10); this.decoy = null; }
    }
  },

  tickListener(m, dt) {
    const c = CONFIG.monsters.listener;
    m.clickT = (m.clickT || 0) - dt;
    if (m.clickT <= 0 && !(m.hark > 0) && m.mode !== 'lurk' && !m.sniff) { m.clickT = this.r.range(1.2, 3.5) * (m.mode === 'hunt' ? 0.4 : 1); this.event('snd', m.x, m.z, { k: 'clicks', l: 0 }, 22); }
    // Touching somebody who has made a sound in the last moment. Silent and still is safe at any distance.
    if (m.cool <= 0 && m.mode !== 'flee') for (const p of this.living) {
      if (p.l !== 0 || p.quiet > 0.65 || dist(p.x, p.z, m.x, m.z) > c.attackRange + 0.3 || wallsBetween(this.town, p.x, p.z, m.x, m.z)) continue;
      if (this.strike(p, 'listener')) { m.a = 2; m.cool = 9; m.mode = 'wander'; m.to = this.farSpot(40, 150); m.path = null; return; }
    }
    if (m.mode === 'flee') { m.a = 3; if (this.follow(m, m.to.x, m.to.z, c.speed * 1.2, dt) || m.t > TUNE.flareGun.fleeSeconds) { m.mode = 'wander'; m.to = null; } return; }
    if (m.mode === 'hunt') {
      if (m.hark > 0) {
        m.a = 4; m.t = 0; if (dist(m.x, m.z, m.to.x, m.to.z) > 0.5) m.yaw = yawTo(m.x, m.z, m.to.x, m.to.z);
        if ((m.hark -= dt) <= 0) this.sound('screech', m.x, m.z, 0);
        return;
      }
      m.a = 1;
      const there = this.follow(m, m.to.x, m.to.z, c.speed * this.pace, dt);
      if (there || dist(m.x, m.z, m.to.x, m.to.z) < 0.8) { m.mode = 'search'; m.at = m.to; m.t = 0; m.to = null; }
      return;
    }
    if (m.mode === 'search') {
      m.a = 1;
      if (this.sniffs(m, dt)) return;
      if (m.t > c.giveUp) {
        // Sometimes it only walks off far enough for you to think so. No clicks: that is how you tell.
        m.sniffed = null; m.to = null; m.mode = 'wander';
        if (this.r.chance(TUNE.hunt.lurkChance)) { const a = yawTo(m.x, m.z, 0, 0) + this.r.range(-0.6, 0.6), f = forward(a); m.mode = 'lurk'; m.t = 0; m.path = null; m.to = { x: m.x + f.x * 13, z: m.z + f.z * 13 }; }
        return;
      }
      if (!m.to || this.follow(m, m.to.x, m.to.z, c.wander, dt)) m.to = { x: m.at.x + this.r.range(-4, 4), z: m.at.z + this.r.range(-4, 4) };
      return;
    }
    if (m.mode === 'lurk') { m.a = 4; if (m.t > TUNE.hunt.lurkFor) { m.mode = 'wander'; m.to = null; } else if (m.to && this.follow(m, m.to.x, m.to.z, c.wander * 1.3, dt)) m.to = null; return; }
    if (m.cool <= 6) m.a = 0;
    if (!m.to || this.follow(m, m.to.x, m.to.z, c.wander * this.pace, dt)) {
      // It drifts towards wherever people are, without knowing exactly where.
      const p = this.r.pick(this.away.length ? this.away : [{ x: 0, z: 0 }]), spread = 45;
      m.to = this.r.chance(0.6) ? { x: clamp(p.x + this.r.range(-spread, spread), -175, 175), z: clamp(p.z + this.r.range(-spread, spread), -175, 175) } : this.farSpot(20, 150);
      m.path = null;
    }
  },

  // It has lost you, but it is close. It comes right up and smells the air in front of your face.
  // Keep still and quiet and it goes. It never does it twice to the same person in one search.
  sniffs(m, dt) {
    const s = m.sniff;
    if (!s) {
      const p = this.living.find(p => p.l === 0 && p.quiet > 0.65 && !m.sniffed?.includes(p.id) && dist(p.x, p.z, m.x, m.z) < TUNE.hunt.sniffAt && !wallsBetween(this.town, p.x, p.z, m.x, m.z));
      if (!p) return false;
      m.sniff = { id: p.id, t: 0, breath: 0 }; (m.sniffed ||= []).push(p.id); m.path = null; return true;
    }
    const p = this.players.get(s.id); s.t += dt;
    if (!p?.alive || p.l !== 0 || s.t > TUNE.hunt.sniffFor || dist(p.x, p.z, m.x, m.z) > 5) { m.sniff = null; m.to = null; return false; }
    m.a = 5; m.yaw = yawTo(m.x, m.z, p.x, p.z);
    const d = dist(m.x, m.z, p.x, p.z); if (d > 1.75) { const k = Math.min(d - 1.75, 0.8 * dt) / d; m.x += (p.x - m.x) * k; m.z += (p.z - m.z) * k; }
    if ((s.breath -= dt) <= 0) { s.breath = 1.1; this.event('snd', m.x, m.z, { k: 'sniff', l: 0 }, 12); }
    return true;
  },

  // Anything bright out of doors. Roofs hide you.
  lights() {
    const out = [];
    for (const p of this.living) if (p.torch && p.l === 0 && !houseAt(this.town, p.x, p.z) && !inCabin(p.x, p.z)) out.push({ x: p.x, z: p.z, p, far: this.week.upgrades.torch ? 1.4 : 1 });
    for (const t of this.things.values()) if (t.k === 'flare' && t.l === 0 && !houseAt(this.town, t.x, t.z)) out.push({ x: t.x, z: t.z, far: 1 });
    return out;
  },
  lit(p) { return p.l === 0 && !houseAt(this.town, p.x, p.z) && !inCabin(p.x, p.z) && (p.torch || [...this.things.values()].some(t => t.k === 'flare' && t.l === 0 && dist(t.x, t.z, p.x, p.z) < 4)); },
  tickTall(m, dt) {
    const c = CONFIG.monsters.tall, speed = c.speed * this.pace, go = (x, z, s) => { const d = dist(m.x, m.z, x, z); if (d < 0.3) return true; m.yaw = yawTo(m.x, m.z, x, z); m.x += (x - m.x) / d * Math.min(d, s * dt); m.z += (z - m.z) / d * Math.min(d, s * dt); m.stride = (m.stride || 0) + s * dt; return false; };
    if (m.mode === 'flee' || m.mode === 'leave') {
      m.a = m.mode === 'flee' ? 3 : 0;
      if (go(m.to.x, m.to.z, speed * (m.mode === 'flee' ? 1.6 : 1)) || m.t > TUNE.flareGun.fleeSeconds) { m.mode = 'wander'; m.to = null; m.dark = 0; }
    } else if (m.mode === 'reach') {
      // It stoops for a second and a half. Get dark, or get under a roof.
      m.a = 2;
      if (m.t > 1.5) {
        const p = this.players.get(m.prey);
        if (p?.alive && this.lit(p) && dist(p.x, p.z, m.x, m.z) < c.reach + 1) { this.strike(p, 'tall'); m.mode = 'leave'; m.to = this.farSpot(80, 160); } else m.mode = 'seek';
        m.t = 0; m.prey = null;
      }
    } else {
      const seen = this.lights().map(l => ({ ...l, d: dist(l.x, l.z, m.x, m.z) })).filter(l => l.d < c.sees * l.far).sort((a, b) => a.d - b.d)[0];
      const prey = this.living.filter(p => p.safe <= 0 && this.lit(p) && dist(p.x, p.z, m.x, m.z) < c.reach)[0];
      if (prey && m.cool <= 0) { m.mode = 'reach'; m.t = 0; m.prey = prey.id; m.cool = 4; m.yaw = yawTo(m.x, m.z, prey.x, prey.z); this.sound('groan', m.x, m.z, 0); }
      else if (seen) { m.mode = 'seek'; m.a = 1; m.dark = 0; m.last = { x: seen.x, z: seen.z }; if (seen.d > 7) go(seen.x, seen.z, speed); }
      else if (m.mode === 'seek') {
        m.a = 1; m.dark = (m.dark || 0) + dt;
        if (dist(m.x, m.z, m.last.x, m.last.z) > 6) go(m.last.x, m.last.z, speed);
        if (this.away.some(p => dist(p.x, p.z, m.x, m.z) < 14 && p.quiet < 0.6)) m.dark = Math.min(m.dark, 2);   // it felt you move
        if (m.dark > c.darkSeconds) { m.mode = 'leave'; m.to = this.farSpot(60, 160); m.t = 0; }
      } else if (this.works('beacon')) {
        m.a = 0; const a = Math.atan2(m.z, m.x) + 0.004;
        if (dist(m.x, m.z, 0, 0) > 26) go(0, 0, speed * 0.7); else go(Math.cos(a) * 22, Math.sin(a) * 22, speed * 0.3);
      } else { m.a = 0; if (!m.to || go(m.to.x, m.to.z, speed * 0.6)) m.to = this.farSpot(40, 160); }
    }
    if ((m.stride || 0) > 5) { m.stride = 0; this.event('step', m.x, m.z, {}, 95); }
  },

  callUndertaker(b) {
    if (this.night < 2 || this.monsters.some(m => m.k === 'U' && m.body === b.n)) return;
    this.spawn('U', b.x, b.z, { hidden: true, mode: 'wait', body: b.n, due: this.time + this.r.range(...CONFIG.monsters.undertaker.arrives) });
  },
  tickUndertaker(m, dt) {
    const c = CONFIG.monsters.undertaker, b = this.bodyOf(m.body);
    if (!b || b.state === 'taken' || b.state === 'home') { if (m.mode !== 'gone') { m.mode = 'gone'; m.to = this.farSpot(100, 160); m.t = 0; } }
    if (m.mode === 'gone') { m.a = 0; if (m.hidden || this.follow(m, m.to.x, m.to.z, 3, dt) || m.t > 40) this.monsters = this.monsters.filter(o => o !== m); return; }
    if (m.mode === 'wait' || m.mode === 'stunned') {
      if (m.mode === 'stunned' && !m.hidden) { m.a = 3; if (this.follow(m, m.to.x, m.to.z, 4.5, dt) || m.t > 12) m.hidden = true; }
      if (this.time < m.due || b.l !== 0) return;
      for (let i = 0; i < 12; i++) {
        const a = this.r.range(0, 6.28), x = b.x + Math.cos(a) * 15, z = b.z + Math.sin(a) * 15;
        if (i < 11 && (houseAt(this.town, x, z) || inCabin(x, z, 2) || this.watchedNow(x, z))) continue;
        Object.assign(m, { x, z, hidden: false, mode: 'fetch', path: null, t: 0 }); return;
      }
      return;
    }
    // Two people standing in its way, or a flare close by, and it lets go.
    const block = this.living.filter(p => p.l === 0 && dist(p.x, p.z, m.x, m.z) < 2.6).length >= 2;
    if (block) return this.scareUndertaker(m);
    if (m.mode === 'fetch') {
      m.a = 1;
      if (b.by) { if (dist(m.x, m.z, b.x, b.z) > 7) this.follow(m, b.x, b.z, c.speed, dt); return; }
      this.follow(m, b.x, b.z, c.speed * this.pace, dt);
      if (dist(m.x, m.z, b.x, b.z) < 1.2) {
        m.mode = 'drag'; b.state = 'drag'; m.path = null;
        const side = Math.abs(b.x) > Math.abs(b.z) ? { x: Math.sign(b.x || 1) * (HALF - 2), z: b.z } : { x: b.x, z: Math.sign(b.z || 1) * (HALF - 2) };
        m.to = side; this.sound('drag', b.x, b.z, 0);
      }
      return;
    }
    m.a = 2;
    if (b.by) { m.mode = 'fetch'; m.path = null; return; }
    const there = this.follow(m, m.to.x, m.to.z, c.speed, dt);
    const dx = Math.sin(m.yaw), dz = Math.cos(m.yaw); b.x = m.x + dx * 1.1; b.z = m.z + dz * 1.1; b.t = 0; b.state = 'drag';
    m.dragT = (m.dragT || 0) - dt; if (m.dragT <= 0) { m.dragT = 2.2; this.event('snd', b.x, b.z, { k: 'drag', l: 0 }, 25); }
    if (there && dist(m.x, m.z, m.to.x, m.to.z) < 6) { b.state = 'taken'; this.guestTakes(b); }
    else if (there) m.path = null;
  },
  scareUndertaker(m) {
    const b = this.bodyOf(m.body); if (b?.state === 'drag') { b.state = 'down'; b.t = 0; }
    m.mode = 'stunned'; m.t = 0; m.due = this.time + CONFIG.monsters.undertaker.stunned; m.to = this.farSpot(80, 160); m.path = null; this.sound('groan', m.x, m.z, 0);
  },

  // A thrown flare works on The Guest and The Undertaker. The gun works on everything.
  flareHits(x, z, reach) {
    for (const m of this.monsters) if (m.k === 'U' && !m.hidden && m.mode !== 'stunned' && dist(m.x, m.z, x, z) < reach) this.scareUndertaker(m);
    if (this.guest.here && dist(this.guest.x, this.guest.z, x, z) < reach && wallsBetween(this.town, x, z, this.guest.x, this.guest.z) === 0) this.expose();
  },
  shootFlare(p) {
    const g = this.guest, targets = [...this.monsters.filter(m => !m.hidden), ...this.intruders, ...(g.here ? [g] : [])];
    const hit = targets.map(m => ({ m, d: dist(m.x, m.z, p.x, p.z) })).filter(({ m, d }) => {
      let a = yawTo(p.x, p.z, m.x, m.z) - p.yaw; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      return d < TUNE.flareGun.range && a < TUNE.flareGun.aim + 0.8 / Math.max(1, d) && (m.k === 'T' || wallsBetween(this.town, p.x, p.z, m.x, m.z) === 0);
    }).sort((a, b) => a.d - b.d)[0]?.m;
    if (!hit) return;
    if (hit === g) return this.expose();
    if (this.intruders.includes(hit)) { hit.t = 0; return; }
    if (hit.k === 'U') return this.scareUndertaker(hit);
    hit.mode = 'flee'; hit.t = 0; hit.to = this.farSpot(100, 165); hit.path = null; hit.cool = 5; this.sound('scream', hit.x, hit.z, 0);
  },

  monsterViews(p, ghost) {
    const out = [], add = (m, k = m.k) => out.push({ i: m.id, k, x: round(m.x), z: round(m.z), y: +(m.yaw || 0).toFixed(2), a: m.a || 0 });
    for (const m of this.monsters) if (!m.hidden && (ghost || dist(m.x, m.z, p.x, p.z) < (m.k === 'T' ? 95 : TUNE.sight))) add(m);
    for (const m of this.intruders) if (ghost || dist(m.x, m.z, p.x, p.z) < TUNE.sight) add(m, 'L');
    const c = this.decoy;
    if (c && (ghost || dist(c.x, c.z, p.x, p.z) < TUNE.sight)) out.push({ i: 'decoy', k: 'D', x: round(c.x), z: round(c.z), y: +yawTo(0, 0, c.fx, c.fz).toFixed(2), a: 0 });
    return out;
  }
};
