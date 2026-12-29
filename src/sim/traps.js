// The seven traps. They slow people down and split them up. They never kill,
// and buildTown has already checked that each one leaves another way out.
import { CONFIG } from '../config.js';
import { TUNE } from '../tuning.js';
import { dist, angleDiff } from '../rng.js';
import { setBarricade, houseAt, roomAt, wallsBetween, yawTo } from './town.js';

export const trapRules = {
  trapTime(p, seconds) { return p.perks.includes('quickHands') ? seconds / 2 : seconds; },
  sprung(t, p) { t.fired = true; t.v++; if (p) p.lastTrap = this.time; },

  tickTraps(dt) {
    for (const p of this.living) {
      p.bog = 0;
      if (p.l !== 0 || !p.conn) continue;
      const ready = this.time - p.lastTrap >= CONFIG.traps.playerCooldown;
      for (const t of this.town.traps) {
        const d = dist(p.x, p.z, t.x, t.z);
        if (t.kind === 'bog') {
          if (d < TUNE.traps.bogRadius) {
            p.bog = p.heavy || p.body ? CONFIG.traps.bogSpeed : TUNE.traps.bogLight;
            if (ready && !t.fired) { this.sprung(t, p); this.sound('bog', t.x, t.z, 6, 0, p); }
          }
          continue;
        }
        if (t.fired) { if (t.kind === 'barricade' || t.kind === 'wrong') t.was?.delete(p.id); continue; }
        if (!ready || d > 14) continue;
        if (t.kind === 'snare') { if (d < TUNE.traps.snareRadius) this.fireTrap(t, p); continue; }
        const h = this.town.houses[t.house], within = houseAt(this.town, p.x, p.z) === h;
        if (t.kind === 'slam') { if (within && d > 1.3 && this.town.doors[t.door].open && !this.town.doors[t.door].wedged) this.fireTrap(t, p); }
        else if (t.kind === 'rotten') { if (d < 0.6) this.fireTrap(t, p); }
        else if (t.kind === 'music') { if (within && roomAt(h, p.x, p.z) === roomAt(h, t.x, t.z)) this.fireTrap(t, p); }
        else if (t.kind === 'wrong' || t.kind === 'barricade') {
          // Both wait for somebody to walk through one particular doorway.
          t.was = t.was || new Map();
          if (!within) { t.was.delete(p.id); t.through?.delete(p.id); continue; }
          const room = roomAt(h, p.x, p.z), before = t.was.get(p.id);
          t.was.set(p.id, room);
          const crossed = before !== undefined && before !== room && d < 1.3;
          if (t.kind === 'wrong') { if (crossed) this.fireTrap(t, p); continue; }
          t.through = t.through || new Set();
          if (crossed) t.through.add(p.id);
          if (t.through.has(p.id) && d > 1.9 && !this.living.some(q => dist(q.x, q.z, t.x, t.z) < 1.2 ||
              (dist(q.x, q.z, t.x, t.z) < 9 && Math.abs(angleDiff(q.yaw, yawTo(q.x, q.z, t.x, t.z))) < 1 && wallsBetween(this.town, q.x, q.z, t.x, t.z) === 0))) this.fireTrap(t, p);
        }
      }
    }
    for (const t of this.town.traps) if (t.kind === 'music') {
      if (!t.fired) { t.tick = (t.tick || 0) - dt; if (t.tick <= 0) { t.tick = 1; this.event('snd', t.x, t.z, { k: 'tick', l: 0 }, 9); } }
      else if (!t.done) { t.tick -= dt; if (t.tick <= 0) { t.tick = 1.5; this.noise(t.x, t.z, CONFIG.noise.musicBox, null); } }
    }
    for (const p of this.living) if (p.snare > 0) { p.snare += dt; if (Math.floor(p.snare / 3) !== Math.floor((p.snare - dt) / 3)) this.sound('creak', p.x, p.z, 8, 0, p); }
  },

  fireTrap(t, p) {
    if (t.fired) return false;
    if (t.kind === 'slam') {
      const d = this.town.doors[t.door];
      if (!d.open || d.wedged || !this.shutDoor(d, p, true)) return false;
      d.locked = true;
    } else if (t.kind === 'barricade') {
      if (this.living.some(q => dist(q.x, q.z, t.x, t.z) < 0.7)) return false;
      const g = this.town.gaps[t.gap];
      setBarricade(this.town, g.id, true); g.v++; g.work = 0;     // silent: that is the point
    } else if (t.kind === 'rotten') {
      this.sound('fall', t.x, t.z, CONFIG.noise.sprint, 0, p);
      this.dropHeavy(p); this.jolt(p); this.teleport(p, t.x, t.z, -1, t.house);
      p.stun = 1.2;
    } else if (t.kind === 'wrong') {
      const to = this.town.gaps[t.to], from = this.town.gaps[t.gap], h = this.town.houses[t.toHouse];
      const side = to.axis === 'x' ? { x: 0, z: 0.75 } : { x: 0.75, z: 0 };
      const ok = s => houseAt(this.town, to.x + side.x * s, to.z + side.z * s) === h;
      const s = ok(1) ? 1 : -1;
      this.sound('door', from.x, from.z, 5, 0, p);
      this.dropHeavyIfPiano(p);
      this.teleport(p, to.x + side.x * s, to.z + side.z * s);
    } else if (t.kind === 'snare') {
      this.sound('snare', t.x, t.z, 20, 0, p);
      this.teleport(p, t.x, t.z);
      this.spill(p); p.snare = 0.01; p.snareT = 0; p.hold = null;
    } else if (t.kind === 'music') {
      t.tick = 0; this.event('snd', t.x, t.z, { k: 'music', l: 0, t: t.id });
    } else return false;
    this.sprung(t, p);
    return true;
  },
  dropHeavyIfPiano(p) { if (this.things.get(p.heavy)?.st === 3 || p.body) this.dropHeavy(p); },
  freeSnare(p) { p.snare = 0; p.snareT = 0; if (p.hold?.k === 'snare') p.hold = null; this.sound('thud', p.x, p.z, 10, 0, p); },

  shove(p, g) {
    if (!g?.blocked || !this.near(p, g.x, g.z)) return;
    const need = this.week.upgrades.crowbar ? 2 : this.trapTime(p, CONFIG.traps.shove);
    this.startHold(p, 'gap', g.id, 0, null, { beat: 'heave', every: 1.6, share: () => (g.work || 0) / need, work: dt => {
      g.work = (g.work || 0) + dt;
      if (g.work >= need) { setBarricade(this.town, g.id, false); g.v++; this.sound('crack', g.x, g.z, CONFIG.noise.kick, 0, p); for (const q of this.living) if (q.hold?.k === 'gap' && q.hold.id === g.id) q.hold = null; }
    } });
  },
  smashMusic(p, t) {
    if (t?.kind !== 'music' || !t.fired || t.done || !this.near(p, t.x, t.z)) return;
    this.startHold(p, 'music', t.id, this.trapTime(p, 0.8), () => { t.done = true; t.v++; this.sound('smash', t.x, t.z, 12, 0, p); });
  },

  // Down by the trapdoor, up by the ladder outside the back wall.
  useCellar(p, k, h) {
    if (!h?.cellar) return;
    if (k === 'trapdoor' && h.trapdoor && this.near(p, h.trapdoor.x, h.trapdoor.z))
      return this.startHold(p, k, h.id, 0.8, () => { this.sound('creak', p.x, p.z, 8, 0, p); this.dropHeavyIfPiano(p); this.teleport(p, h.trapdoor.x, h.trapdoor.z, -1, h.id); });
    if (k === 'hatch' && this.near(p, h.hatch.x, h.hatch.z))
      return this.startHold(p, k, h.id, 0.8, () => { this.sound('creak', h.hatch.x, h.hatch.z, 10, 0, p); this.dropHeavyIfPiano(p); this.teleport(p, h.hatchIn.x, h.hatchIn.z, -1, h.id); });
    if (k === 'ladder' && this.near(p, h.hatchIn.x, h.hatchIn.z, -1) && p.h === h.id)
      return this.startHold(p, k, h.id, 1, () => { this.dropHeavyIfPiano(p); this.teleport(p, h.hatch.x, h.hatch.z); this.sound('slam', h.hatch.x, h.hatch.z, 14, 0, p); });
  }
};
