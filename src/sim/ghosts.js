// The dead. They fly, they hear everything, and they spend fear on tricks.
import { CONFIG } from '../config.js';
import { dist } from '../rng.js';
import { STATIONS, inCabin, houseAt, homeAngle, yawTo, forward, DOOR_OUT } from './town.js';

export const ghostRules = {
  ghostView(p) {
    const g = this.guest;
    return { dead: 1, fear: Math.floor(p.fear), cool: +p.cool.toFixed(1), ctrl: g.ctrl === p.id ? 1 : 0, wearT: g.ctrl === p.id ? Math.ceil(g.wearT) : 0, own: g.bodies.includes(p.n) ? 1 : 0, busy: g.ctrl && g.ctrl !== p.id ? 1 : 0,
      helped: p.helped ? 1 : 0, dear: this.living.length === 1 ? 1 : 0, visitor: p.visitor ? 1 : 0 };
  },
  earn(p, amount, why) {
    p.grudge += amount;
    const l = this.log.ghosts[p.n] = this.log.ghosts[p.n] || { tricks: 0, scares: 0, letin: 0, turns: 0, grudge: 0 };
    l.grudge += amount;
    if (why === 'letin') l.letin++; else if (why === 'turn') l.turns++; else l.scares++;
    this.priv(p, 'grudge', { add: amount, why });
  },
  tickGhosts(dt) {
    for (const p of this.players.values()) {
      if (p.alive || !p.conn) continue;
      p.cool = Math.max(0, p.cool - dt);
      const feeding = this.living.some(q => dist(q.x, q.z, p.x, p.z) < 15 && (q.speed > 4.2 || (!q.torch && !inCabin(q.x, q.z)) || !this.living.some(o => o !== q && dist(o.x, o.z, q.x, q.z) < 15)));
      p.fear = Math.min(100, p.fear + (CONFIG.ghost.perSecond + (feeding ? CONFIG.ghost.nearFear : 0)) * dt);
    }
    for (const s of this.town.signs) if (s.by) for (const q of this.living) if (dist(q.x, q.z, s.x, s.z) < 6) { const g = this.players.get(s.by); s.by = null; if (g) this.earn(g, 10, 'turn'); break; }
  },
  ghostAction(p, a) {
    const g = this.guest;
    if (a.a === 'help') return this.help(p);
    if (g.ctrl === p.id) {
      if (a.a === 'wave') { g.wave = 2; return; }
      if (a.a === 'say') { if (p.cool > 0) return; p.cool = 2; const n = a.n | 0 || p.n; this.playClip(n, g.x, g.z, ['intercom', 'normal'], { clip: this.clipById(n, a.id), at: this.visit?.guest ? 'intercom' : null }); return; }
      if (a.a === 'use' && (a.k === 'intercomOut' || a.k === 'door') && dist(g.x, g.z, DOOR_OUT.x, DOOR_OUT.z) < 3 && this.home.length) {
        if (this.visit?.guest) return;
        g.atDoor = true; g.voice = p.n; this.join('guest'); this.visit.say = 1e9;       // the talking is up to them
        this.sound('intercom', STATIONS.intercom.x, 6, 0);
      }
      return;
    }
    if (a.a === 'trick') this.trick(p, String(a.k), a);
  },
  clipById(n, id) { return (this.clips.get(n) || []).find(c => c.id === id); },

  trick(p, k, a) {
    const base = CONFIG.ghost.cost[k];
    if (!base || p.cool > 0 || p.visitor) return;
    const cost = base * (this.living.length === 1 ? CONFIG.ghost.lastAliveCost : 1);
    if (p.fear < cost) return this.say(p, 'Not enough fear yet.');
    const no = m => { this.say(p, m); return false; }, near = r => this.closest(p, this.living, r);
    const done = {
      knock: () => { const h = houseAt(this.town, p.x, p.z) || inCabin(p.x, p.z, 2) || this.town.houses.some(o => p.x > o.x0 - 2 && p.x < o.x1 + 2 && p.z > o.z0 - 2 && p.z < o.z1 + 2); this.sound(h ? 'knock' : 'branch', p.x, p.z, 14); },
      flicker: () => { const q = this.closest(p, this.living.filter(o => o.torch), 16); if (!q) return no('Nobody near has a light on.'); this.event('flicker', q.x, q.z, { n: q.n }); },
      clip: () => { const n = a.n | 0 || p.n; this.playClip(n, p.x, p.z, ['lost', 'normal'], { clip: this.clipById(n, a.id) }); },
      sign: () => {
        const s = this.closest(p, this.town.signs, 7);
        if (s) { s.yaw = homeAngle(this.town, s.x, s.z) + this.r.range(1.6, 4.6); s.by = p.id; this.all({ t: 'event', e: 'shift', c: [['s', s.id, s.yaw]] }); return true; }
        const f = this.closest(p, [...this.things.values()].filter(t => t.k === 'flare' && t.l === 0), 7);
        if (!f) return no('No signpost or flare close enough.');
        const w = forward(yawTo(0, 0, f.x, f.z) + this.r.range(-1, 1)); let x = f.x + w.x * 9, z = f.z + w.z * 9;
        if (houseAt(this.town, x, z)) { x = f.x - w.x * 9; z = f.z - w.z * 9; }
        f.x = x; f.z = z; this.touch(f);
      },
      slam: () => {
        const t = this.closest(p, this.town.traps.filter(t => !t.fired && t.kind !== 'bog' && this.living.some(q => q.l === 0 && dist(q.x, q.z, t.x, t.z) < 3.2)), 8);
        if (t) { const q = this.closest(t, this.living, 3.2); if (this.fireTrap(t, q)) return true; }
        const d = this.closest(p, this.town.doors.filter(d => d.open && d.kind !== 'cabin' && !d.wedged), 6);
        if (!d || !this.shutDoor(d, null, true)) return no('No open door, and no trap with somebody beside it.');
      },
      dot: () => { this.cab.dots.push({ x: p.x, z: p.z, t: 20 }); },
      beacon: () => { if (!this.works('beacon')) return no('The beacon is already out.'); this.cab.beaconCut = 10; this.sound('poweroff', 0, 0, 0); },
      call: () => {
        const m = this.closest(p, this.monsters.filter(m => (m.k === 'L' || m.k === 'T') && m.mode !== 'flee'), 400);
        if (!m) return no('Nothing is out there yet.');
        if (m.k === 'L') Object.assign(m, { mode: 'hunt', to: { x: p.x, z: p.z }, heat: 50, t: 0, path: null }); else Object.assign(m, { mode: 'seek', last: { x: p.x, z: p.z }, dark: -8, t: 0 });
      },
      wear: () => (this.startWear(p) ? true : no(this.guest.bodies.includes(p.n) ? 'It is busy.' : 'It has not got your body.'))
    }[k]();
    if (done === false) return;
    p.fear -= cost; p.cool = CONFIG.ghost.cooldown; p.tricks++;
    const l = this.log.ghosts[p.n] = this.log.ghosts[p.n] || { tricks: 0, scares: 0, letin: 0, turns: 0, grudge: 0 };
    l.tricks++;
    if (['knock', 'flicker', 'clip', 'slam'].includes(k) && near(12)) this.earn(p, Math.round(cost / 5), 'scare');
  },

  // Once a night, for nothing. The living are never told it was kindness.
  help(p) {
    if (p.helped || p.visitor) return;
    const s = this.closest(p, this.town.signs, 7), q = this.closest(p, this.living.filter(o => o.torch), 10);
    p.helped = true;
    if (s) { s.yaw = homeAngle(this.town, s.x, s.z); s.by = null; this.all({ t: 'event', e: 'shift', c: [['s', s.id, s.yaw]] }); }
    else if (q) this.event('flicker', q.x, q.z, { n: q.n });
    else this.sound('knock', p.x, p.z, 0);
  }
};
