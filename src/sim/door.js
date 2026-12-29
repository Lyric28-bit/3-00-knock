// The cabin door, and the decision at it.
//
// A "visit" is somebody wanting in: real friends, The Guest, or both at once.
// From 1:00 it is timed. Twelve seconds once anyone inside comes to the door.
// Leaving it shut is a decision too, and if a friend was out there it kills them.
import { CONFIG } from '../config.js';
import { TUNE } from '../tuning.js';
import { dist, clamp } from '../rng.js';
import { STATIONS, DOOR_OUT, inCabin } from './town.js';

const PORCH = 2.8;

export const doorRules = {
  get cabinDoor() { return this.town.doors[this.town.cabinDoor]; },
  onPorch(p) { return p.l === 0 && !inCabin(p.x, p.z) && dist(p.x, p.z, DOOR_OUT.x, DOOR_OUT.z) < PORCH; },

  useCabinDoor(p, d) {
    if (d.open) { if (this.shutDoor(d, p)) d.openT = 0; return; }
    if (p.z > 6 && this.home.length) return this.pressIntercom(p, 'intercomOut');
    this.openCabin(p);
  },
  openCabin(p) {
    const d = this.cabinDoor, v = this.visit;
    this.openDoor(d, p); d.openT = 0;
    if (!v) { if (this.guest.atDoor) this.guestEnters(); return; }
    this.visit = null; this.visitLeft = null;
    this.log.door.push({ hour: this.hour, real: [...v.real].map(id => this.players.get(id)?.n).filter(Boolean), guest: v.guest, voice: v.guest ? this.guest.voice : null, opened: true });
    if (v.guest) this.guestEnters();
  },

  pressIntercom(p, k) {
    if (k === 'intercom') { this.sound('intercom', STATIONS.intercom.x, 6, 0); if (this.visit) this.answer(); return; }
    if (inCabin(p.x, p.z)) return;
    this.sound('intercom', STATIONS.intercom.x, 6, 10, 0, p);
    if (!this.home.length) return;
    this.join(p.id);
  },
  // who: a player's id, or 'guest'
  join(who) {
    if (!this.visit) {
      const timed = this.hour >= TUNE.knock.from || who === 'guest', kept = this.visitLeft && this.time - this.visitLeft.at < 60 ? this.visitLeft : null;
      // Stepping away and ringing again does not buy more time.
      this.visit = { real: new Set(), guest: false, timed, answered: !!kept?.answered && timed, left: kept && timed ? kept.left : TUNE.knock.unanswered, ring: 5, idle: 0, talk: 0, heard: false, say: 1.4 };
      this.visitLeft = null;
    }
    if (who === 'guest') this.visit.guest = true; else this.visit.real.add(who);
  },
  answer() {
    const v = this.visit;
    if (!v || v.answered) return;
    v.answered = true; if (v.timed) v.left = Math.min(v.left, TUNE.knock.decide);
  },
  bulb() {
    const v = this.visit;
    return v?.timed ? Math.round(clamp(v.left / (v.answered ? TUNE.knock.decide : TUNE.knock.unanswered), 0, 1) * 100) / 100 : null;
  },

  tickDoor(dt) {
    const d = this.cabinDoor;
    if (d.open) {
      d.openT = (d.openT || 0) + dt;
      if (d.openT > TUNE.door.closesAfter && this.shutDoor(d, null)) d.openT = 0;
    }
    this.once('knock', CONFIG.time.knock, () => this.theKnock());
    const v = this.visit;
    if (!v) return;
    for (const id of v.real) { const p = this.players.get(id); if (!p?.alive || inCabin(p.x, p.z) || dist(p.x, p.z, DOOR_OUT.x, DOOR_OUT.z) > 6) v.real.delete(id); }
    if (!v.real.size && !v.guest) { this.visitLeft = v.timed ? { left: v.left, answered: v.answered, at: this.time } : null; this.visit = null; return; }
    if (!this.home.length) { this.visit = null; if (v.guest) this.guestLeavesDoor(); return; }
    if (!v.answered && this.home.some(p => dist(p.x, p.z, STATIONS.intercom.x, 5.4) < 3)) this.answer();
    if (!v.answered && (v.ring -= dt) <= 0) { v.ring = 6; this.sound('intercom', STATIONS.intercom.x, 6, 10); }
    if (v.guest) this.guestTalks(v, dt);
    v.left -= dt;
    if (v.left > 0) return;
    if (!v.timed) { this.visit = null; return; }
    this.refuseVisit(v);
  },

  refuseVisit(v) {
    this.visit = null; this.visitLeft = null;
    const real = [...v.real].map(id => this.players.get(id)).filter(p => p?.alive);
    this.log.door.push({ hour: this.hour, real: real.map(p => p.n), guest: v.guest, voice: v.guest ? this.guest.voice : null, opened: false });
    if (v.guest) this.guestLeavesDoor();
    if (real.length) {
      // It takes one. Anybody with them has another twelve seconds.
      const p = this.r.pick(real);
      this.sound('dragged', DOOR_OUT.x, DOOR_OUT.z, 40);
      this.kill(p, 'door', true);
      for (const q of real) if (q !== p && q.alive) { q.safe = 0; this.join(q.id); this.answer(); }
    } else if (this.r.chance(0.5)) this.sound('dragged', DOOR_OUT.x, DOOR_OUT.z, 40);   // it can do that voice, too
    else this.sound('knock', DOOR_OUT.x, 6, 0);
  },

  // Exactly 3:00, every night. Whose knock it is depends on who is nearly home.
  theKnock() {
    const real = this.away.filter(p => this.onPorch(p)), near = this.away.filter(p => p.l === 0 && dist(p.x, p.z, 0, 0) < TUNE.knock.nearHome), g = this.guest;
    if (g.ctrl) this.endWear();
    this.sound('knock3', DOOR_OUT.x, 6, 0);
    if (g.mode === 'inside') { g.mode = 'hunt'; this.cutPower(TUNE.power.cutAtKnock); return; }
    if (g.mode === 'hunt') return;
    if (this.night >= 5 && this.home.length && this.r.chance(0.6)) { this.cupboard = { t: 26, say: 2 }; this.sound('knock3', STATIONS.cupboard.x, STATIONS.cupboard.z, 0); }
    if (real.length) {
      for (const p of real) this.join(p.id);
      if (this.home.length && this.r.chance(0.6)) { this.guestToDoor(); this.join('guest'); }
      return;
    }
    this.guestToDoor();
    if (!this.home.length) return;
    this.join('guest');
    if (near.length && this.r.chance(0.5)) this.visit.say = 0.4;
    // With everybody in, the knock fools nobody. It is there so you don't hear the window.
    if (!this.away.length && this.list.every(p => p.alive)) this.startAttack(this.r.pick(['w0', 'w1', 'w2', 'w3']));
  },

  openCupboard() {
    this.cab.cup = 3; this.sound('creak', STATIONS.cupboard.x, STATIONS.cupboard.z, 0);
    if (!this.cupboard) return;
    this.cupboard = null;
    if (this.visit?.guest) { this.visit.guest = false; }
    this.log.door.push({ hour: this.hour, real: [], guest: true, voice: this.guest.voice, opened: true, cupboard: true });
    this.guestEnters(STATIONS.cupboard.x + 0.9, STATIONS.cupboard.z);
  }
};
