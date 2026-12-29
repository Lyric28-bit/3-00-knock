// The Guest. It can use anyone's voice at any time, but can only wear the body of somebody dead.
import { CONFIG, visibility } from '../config.js';
import { TUNE } from '../tuning.js';
import { dist } from '../rng.js';
import { DOOR_OUT, STATIONS, inCabin, houseAt, wallsBetween, yawTo, forward } from './town.js';
import { round } from './game.js';

export const guestRules = {
  resetGuest() {
    this.guest = { n: 0, mode: 'voice', x: 0, z: -160, yaw: 0, here: false, pathless: 0, t: 0, alone: new Map(), exposed: 0, flaw: 15, torch: false, bag: false, voice: null, ctrl: null, wave: 0, loot: [], held: null, show: null, stuffed: 0, heldT: 20, dim: 0,
      sayAt: this.r.range(...TUNE.guestVoice.every), visitAt: null, bodies: [], atDoor: false, a: 0 };
    this.visit = null; this.visitLeft = null; this.cupboard = null; this.wearQueue = [];
  },

  guestTakes(b) {
    const g = this.guest;
    b.state = 'taken'; g.bodies.push(b.n);
    this.monsters = this.monsters.filter(m => m.k !== 'U' || m.body !== b.n);
    if (g.n || g.mode === 'hunt') return;
    this.wearBody(b.n, b.x, b.z);
  },
  wearBody(n, x, z) {
    const g = this.guest, r = this.r;
    g.n = n; g.here = g.seen = true; g.voice = n;
    if (!g.atDoor) { g.x = x; g.z = z; g.mode = 'idle'; g.t = 0; }
    // Its breath never shows. It gets one other thing wrong, and less obviously each night.
    const flaws = this.night <= 2 ? [2 | 4, 2] : this.night <= 4 ? [2, 4, 8] : [4, 8];
    g.flaw = 14 & ~r.pick(flaws);
    g.bag = g.loot.length > 0 || r.chance(0.6); this.guestDress(g); g.path = null; g.alone.clear();
  },

  tickGuest(dt) {
    const g = this.guest;
    g.t += dt; g.a = 0;
    if (g.wave > 0) g.wave -= dt;
    this.tickCupboard(dt);
    if (g.ctrl) { this.tickWear(dt); return; }
    if (g.exposed > 0) {
      g.exposed -= dt; g.a = 3;
      if (!g.away || this.follow(g, g.away.x, g.away.z, 5.2, dt, { cabin: true })) g.away = this.farSpot(90, 160);
      if (g.exposed <= 0) { g.mode = g.n ? 'idle' : 'voice'; g.t = 0; g.path = null; if (!g.n) g.here = g.seen = false; }
      return;
    }
    if (this.hour >= TUNE.knock.from && g.visitAt === null) g.visitAt = this.time + this.r.range(10, 70);

    if (g.mode === 'hunt') return this.guestHunts(dt);
    if (g.mode === 'inside') { this.guestInside(dt); return; }
    if (g.mode === 'door') { if (!this.visit?.guest) this.guestLeavesDoor(); g.yaw = this.night >= 3 ? 0 : 0.9; this.takeIfAlone(dt); return; }

    // Now and then, from 1:00, it tries the door. Not in the last minute before 3:00.
    const soon = this.hour > CONFIG.time.knock - 0.45 && this.hour < CONFIG.time.knock;
    if (this.home.length && g.visitAt !== null && this.time > g.visitAt && !this.visit && !soon) {
      if (!g.n) { if (this.away.some(p => dist(p.x, p.z, DOOR_OUT.x, DOOR_OUT.z) < 30)) g.visitAt = this.time + 8; else { this.guestToDoor(); this.join('guest'); this.sound('knock', DOOR_OUT.x, 6, 0); return; } }
      else if (g.mode !== 'coming') { g.mode = 'coming'; g.path = null; g.t = 0; }
    }
    if (g.mode === 'coming') {
      this.guestLooks();
      if (this.follow(g, DOOR_OUT.x, DOOR_OUT.z, CONFIG.player.walk, dt)) {
        if (dist(g.x, g.z, DOOR_OUT.x, DOOR_OUT.z) > 2) { g.path = null; if (g.t > 60) { g.mode = 'idle'; g.visitAt = this.time + 40; } return; }
        if (!this.home.length) { g.mode = 'idle'; g.visitAt = this.time + 40; return; }
        g.mode = 'door'; g.atDoor = true; this.join('guest'); this.sound('intercom', STATIONS.intercom.x, 6, 0);
      }
      this.takeIfAlone(dt);
      return;
    }
    this.guestVoice(dt);
    if (g.n) this.guestFollows(dt); else if (this.hour >= CONFIG.time.knock) this.guestStalks(dt);
  },

  // --- only a voice -------------------------------------------------------
  someVoice(notNear) {
    // Best if it is somebody who isn't standing next to the person hearing it.
    const all = this.list.filter(p => !p.visitor), far = all.filter(p => !notNear || (p !== notNear && (!p.alive || dist(p.x, p.z, notNear.x, notNear.z) > 12)));
    return this.r.pick(far.length ? far : all).n;
  },
  guestVoice(dt) {
    const g = this.guest;
    g.sayAt -= dt;
    if (g.sayAt > 0) return;
    g.sayAt = this.r.range(...TUNE.guestVoice.every);
    const out = this.away.filter(p => p.conn && p.l === 0);
    if (!out.length) return;
    if (g.n) { if (out.some(p => dist(p.x, p.z, g.x, g.z) < 20)) this.playClip(g.n, g.x, g.z, ['normal', 'lost']); return; }
    const lonely = out.filter(p => out.every(q => q === p || dist(p.x, p.z, q.x, q.z) > 15)), p = this.r.pick(lonely.length ? lonely : out);
    const [lo, hi] = CONFIG.monsters.guest.voiceRange, a = yawTo(0, 0, p.x, p.z) + this.r.range(-1.2, 1.2), f = forward(a), d = this.r.range(lo, Math.min(hi, 26));
    this.playClip(this.someVoice(p), p.x + f.x * d, p.z + f.z * d, ['lost', 'loud', 'normal']);
  },

  // --- in the cabin's doorway ---------------------------------------------
  guestToDoor() {
    const g = this.guest;
    if (g.exposed > 0) g.exposed = 0;
    Object.assign(g, { mode: 'door', atDoor: true, here: true, seen: !!g.n, x: DOOR_OUT.x, z: DOOR_OUT.z, yaw: 0, path: null, t: 0, torch: false });
    if (!g.n) {
      const out = this.away.filter(p => !this.onPorch(p));
      g.voice = out.length ? this.r.pick(out).n : this.someVoice(null);
      if (this.night === 2 && this.r.chance(0.35)) g.voice = this.r.pick(this.list).n;     // it hasn't quite learnt you all yet
    }
  },
  guestTalks(v, dt) {
    const g = this.guest;
    // It listens for a gap, then answers as if it had understood.
    const talking = this.home.some(p => p.loud >= 2 && dist(p.x, p.z, STATIONS.intercom.x, 5.4) < 4);
    if (talking) { v.heard = true; v.gap = this.r.range(...TUNE.knock.answerGap); }
    else if (v.heard && (v.gap -= dt) <= 0) { v.heard = false; v.say = 0; }
    v.say -= dt;
    if (talking || v.say > 0) return;
    const dur = this.playClip(g.voice, STATIONS.intercomOut.x, 6.4, this.night === 1 ? ['normal'] : ['intercom', 'lost', 'radio', 'normal'], { at: 'intercom', rough: this.night === 1 ? 0.12 : 0 });
    v.say = dur + this.r.range(2.5, 4.5);
  },
  guestLeavesDoor() {
    const g = this.guest;
    g.atDoor = false; if (this.visit) this.visit.guest = false;
    g.visitAt = this.time + this.r.range(...TUNE.knock.guestVisits); g.t = 0; g.path = null;
    if (g.n) g.mode = 'idle'; else { g.mode = 'voice'; g.here = g.seen = false; }
  },
  // Somebody opened up. Before 3:00, in a body, it walks in and carries on pretending.
  guestEnters(x = DOOR_OUT.x, z = 5.2) {
    const g = this.guest;
    if (g.ctrl) this.endWear();
    g.atDoor = false; if (this.visit) this.visit.guest = false;
    Object.assign(g, { x, z, here: true, seen: true, path: null, t: 0 });
    for (const p of this.list) if (!p.alive && p.tricks) this.earn(p, 50, 'letin');
    if (g.n && this.hour < CONFIG.time.knock && x === DOOR_OUT.x) { g.mode = 'inside'; g.alone.clear(); return; }
    g.mode = 'hunt'; g.cool = 1.5;
    this.cutPower(TUNE.power.cutAtKnock);
    this.sound('scream', x, z, 0);
  },
  tickCupboard(dt) {
    const c = this.cupboard;
    if (!c) return;
    c.t -= dt; c.say -= dt;
    if (c.say <= 0) { c.say = this.playClip(this.someVoice(null), STATIONS.cupboard.x, STATIONS.cupboard.z, ['intercom', 'lost', 'normal'], { rough: 0.3 }) + 3; this.sound('knock', STATIONS.cupboard.x, STATIONS.cupboard.z, 0); }
    if (c.t <= 0) this.cupboard = null;
  },

  // --- in the house -------------------------------------------------------
  guestInside(dt) {
    const g = this.guest, p = this.closest({ x: g.x, z: g.z }, this.home, 30);
    if (!p) { g.mode = 'idle'; g.path = null; return; }
    g.torch = false;
    if (g.t > (g.shift || 4)) { g.t = 0; g.shift = this.r.range(4, 11); g.to = { x: this.r.range(-5.5, 5.5), z: this.r.chance(0.6) ? this.r.range(0.8, 5) : this.r.range(-4.5, -0.8) }; }
    if (!g.to || this.follow(g, g.to.x, g.to.z, 1.6, dt)) g.yaw = yawTo(g.x, g.z, p.x, p.z);
    g.sayAt -= dt; if (g.sayAt <= 0) { g.sayAt = this.r.range(14, 28); this.playClip(g.n, g.x, g.z, ['normal']); }
    this.takeIfAlone(dt, 7);
  },
  guestHunts(dt) {
    const g = this.guest; g.a = 1; g.cool = Math.max(0, (g.cool || 0) - dt);
    const prey = this.living.filter(p => p.conn && p.l === 0 && !this.safeInPanic(p) && (inCabin(p.x, p.z) || dist(p.x, p.z, 0, 0) < 24));
    const p = this.closest(g, prey, 60);
    if (!p) { if (g.t > 6 && !this.home.length) { g.mode = g.n ? 'idle' : 'voice'; g.here = g.seen = !!g.n; g.path = null; } return; }
    if (g.cool > 0) return;
    this.follow(g, p.x, p.z, CONFIG.monsters.guest.indoorSpeed, dt, { cabin: true });
    g.gaspT = (g.gaspT || 0) - dt; if (g.gaspT <= 0) { g.gaspT = 2.5; this.sound('gasp', g.x, g.z, 0); }
    if (dist(p.x, p.z, g.x, g.z) < 1.15 && wallsBetween(this.town, p.x, p.z, g.x, g.z) === 0) { this.priv(p, 'face', { n: g.n }); this.kill(p, 'guest'); g.cool = 9; g.path = null; }
  },
  expose() {
    const g = this.guest;
    if (g.exposed > 0) return;
    if (g.ctrl) this.endWear();
    if (this.visit?.guest) { this.visit.guest = false; }
    Object.assign(g, { exposed: CONFIG.monsters.guest.exposed, here: true, seen: true, atDoor: false, path: null, away: this.farSpot(90, 160), visitAt: this.time + CONFIG.monsters.guest.exposed + 60 });
    this.guestDrops(); this.sound('scream', g.x, g.z, 0);
  },
  mirror(p) {
    const g = this.guest;
    this.sound('clip', p.x, p.z, 0, p.l);
    if (g.seen && g.exposed <= 0 && this.sees(p, g.x, g.z, 0.35, 9)) { this.priv(p, 'face', { n: g.n }); this.expose(); }
    else this.say(p, 'A face looks back, the way it should.');
  },

  // --- out in the fog, in somebody's coat ---------------------------------
  guestLooks() {
    // Copies whoever is nearest: light on if theirs is.
    const g = this.guest, p = this.closest(g, this.away.filter(q => q.l === 0), 40);
    g.torch = p ? p.torch : !this.monsters.some(m => m.k === 'T' && dist(m.x, m.z, g.x, g.z) < 50);
  },
  guestFollows(dt) {
    const g = this.guest, out = this.away.filter(p => p.conn && p.l === 0);
    this.guestLooks();
    if (!out.length) { if (!g.to || this.follow(g, g.to.x, g.to.z, 2.4, dt)) { g.to = this.farSpot(30, 90); g.path = null; } return; }
    // The back of a group: the person with fewest eyes behind them.
    if (!g.prey || g.t > 25 || !out.some(p => p.id === g.prey)) {
      g.t = 0;
      g.prey = out.map(p => ({ p, s: dist(p.x, p.z, g.x, g.z) + out.filter(q => this.sees(q, p.x, p.z)).length * 15 })).sort((a, b) => a.s - b.s)[0].p.id;
    }
    const p = this.players.get(g.prey), d = dist(p.x, p.z, g.x, g.z), f = forward(p.yaw), nearly = (g.alone.get(p.id) || 0) > CONFIG.monsters.guest.aloneSeconds - 4;
    const gap = nearly ? 1.3 : 3.6, bx = p.x - f.x * gap, bz = p.z - f.z * gap;
    if (d > gap + 1 || d < 1 || (nearly && d > 1.6)) this.follow(g, bx, bz, d > 16 ? 4.6 : p.speed > 4 && d > 5 ? 5 : CONFIG.player.walk, dt);
    else g.yaw += Math.atan2(Math.sin(yawTo(g.x, g.z, p.x, p.z) - g.yaw), Math.cos(yawTo(g.x, g.z, p.x, p.z) - g.yaw)) * Math.min(1, dt * 3);
    this.takeIfAlone(dt);
  },
  // After 3:00 it doesn't need a body to come for whoever is still outside.
  guestStalks(dt) {
    const g = this.guest, out = this.away.filter(p => p.conn && p.l === 0);
    if (!out.length) { g.here = g.seen = false; return; }
    const p = this.closest(g.here ? g : { x: 0, z: 0 }, out, 1e9);
    if (!g.here) {
      const f = forward(p.yaw), d = visibility(this.hour) + 6; let x = p.x - f.x * d, z = p.z - f.z * d;
      if (houseAt(this.town, x, z)) { x = p.x - f.x * d * 1.6; z = p.z - f.z * d * 1.6; }
      Object.assign(g, { here: true, seen: true, x, z, path: null }); g.alone.clear();
    }
    // It only comes on while nobody is looking. Stare too long and it isn't there any more, which is worse.
    if (this.watchedNow(g.x, g.z)) {
      g.yaw = yawTo(g.x, g.z, p.x, p.z); g.stared = (g.stared || 0) + dt;
      if (g.stared > 7 && dist(p.x, p.z, g.x, g.z) > 5) { g.stared = 0; g.here = g.seen = false; }
    } else { g.stared = Math.max(0, (g.stared || 0) - dt * 0.5); this.follow(g, p.x, p.z, dist(p.x, p.z, g.x, g.z) > 9 ? 4.2 : 2, dt); }
    this.takeIfAlone(dt, 12);
  },
  // Alone with it for twenty seconds, and not looking at it.
  takeIfAlone(dt, range = 9) {
    const g = this.guest;
    const near = this.living.filter(p => p.l === 0 && dist(p.x, p.z, g.x, g.z) < range + 6);
    for (const id of g.alone.keys()) if (near.length !== 1 || near[0].id !== id) g.alone.delete(id);
    if (near.length !== 1) return;
    const p = near[0], d = dist(p.x, p.z, g.x, g.z);
    if (d > range) return;
    const t = (g.alone.get(p.id) || 0) + dt * (this.hour >= CONFIG.time.knock && !inCabin(p.x, p.z) ? 1.6 : 1);
    g.alone.set(p.id, t);
    if (t < CONFIG.monsters.guest.aloneSeconds || d > 2 || !p.conn || this.safeInPanic(p) || this.sees(p, g.x, g.z, 0.95) || wallsBetween(this.town, p.x, p.z, g.x, g.z)) return;
    g.alone.clear(); this.priv(p, 'face', { n: g.n });
    if (g.mode === 'inside') this.kill(p, 'guest'); else this.kill(p, 'guest', true);
  },

  // --- what everyone else is shown ----------------------------------------
  guestPerson(g) {
    const walking = g.exposed > 0;
    return { n: g.n, x: round(g.x), z: round(g.z), l: 0, h: -1, y: +(g.yaw || 0).toFixed(2), p: 0, c: 0, t: g.torch && !walking && !(g.dim > 0) ? 1 : 0, v: 0, ca: g.bag ? 'bag' : 0, hd: this.guestHand(), po: walking ? 4 : g.wave > 0 ? 3 : 0, r: 0, lk: g.n ? g.flaw : 8 };
  },
  // Through the peephole, even with no body to wear, there is a shape.
  peepShape(p) {
    const g = this.guest;
    return this.visit?.guest && !g.seen && inCabin(p.x, p.z) ? this.guestPerson(g) : null;
  },

  // --- worn by its owner: the ghost trick ---------------------------------
  driveGuest(p, x, z, yaw) {
    const g = this.guest;
    g.yaw = yaw;
    const d = dist(x, z, g.x, g.z);
    if (d > 1.6 || wallsBetween(this.town, g.x, g.z, x, z)) { if (d > 0.4) this.teleport(p, g.x, g.z); return; }
    g.x = x; g.z = z; p.x = x; p.z = z; p.y = 0;
  },
  startWear(p) {
    const g = this.guest;
    if (!g.bodies.includes(p.n) || g.ctrl || g.exposed > 0 || g.mode === 'hunt' || g.mode === 'inside' || g.mode === 'door') return false;
    if (g.n !== p.n) this.wearBody(p.n, g.x, g.z);
    g.ctrl = p.id; g.wearT = CONFIG.ghost.wearSeconds; g.mode = 'worn'; g.path = null; g.torch = false;
    this.teleport(p, g.x, g.z); this.priv(p, 'wear', { on: 1, s: CONFIG.ghost.wearSeconds });
    return true;
  },
  tickWear(dt) {
    const g = this.guest; g.wearT -= dt;
    // Standing at the door keeps it yours until the door is answered or not.
    if (g.wearT <= 0 && !this.visit?.guest) return this.endWear();
    if (g.atDoor && !this.visit?.guest) return this.endWear();
  },
  endWear() {
    const g = this.guest, p = this.players.get(g.ctrl);
    g.ctrl = null; if (g.mode === 'worn') g.mode = 'idle'; g.t = 0; g.path = null;
    if (this.visit?.guest && g.mode === 'idle') { g.mode = 'door'; g.atDoor = true; }
    if (p) { this.priv(p, 'wear', { on: 0 }); p.y = 2; this.teleport(p, g.x, g.z); }
  }
};
