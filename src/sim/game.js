// The whole game, run by the host. No drawing, no network, no browser: it takes
// actions in, and hands out one view per player holding only what that player may know.
import { CONFIG, visibility } from '../config.js';
import { TUNE, COATS } from '../tuning.js';
import { rng, dist, clamp, angleDiff } from '../rng.js';
import { buildTown, setDoor, inCabin, houseAt, wallsBetween, yawTo, forward, STATIONS } from './town.js';
import { shiftPaths } from './paths.js';
import { trapRules } from './traps.js';
import { cabinRules } from './cabin.js';
import { doorRules } from './door.js';
import { monsterRules } from './monsters.js';
import { guestRules } from './guest.js';
import { scareRules } from './scares.js';
import { ghostRules } from './ghosts.js';
import { weekRules } from './week.js';
import { HAUL_TIME } from '../signs.js';
import { bagRules } from './bag.js';

export const round = v => Math.round(v * 100) / 100;
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 12) || 'Nobody';
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

export class Game {
  constructor({ seed = 1, solo = false, debug = false } = {}) {
    this.seed = seed >>> 0; this.r = rng(this.seed ^ 0x9e3779b9);
    this.solo = solo; this.debug = debug; this.paused = false;
    this.phase = 'lobby'; this.night = 1; this.hour = 0; this.time = 0; this.left = 0;
    this.players = new Map(); this.out = []; this.things = new Map(); this.gone = []; this.bodies = []; this.clips = new Map();
    this.newWeek();
    this.townSeed = this.seed; this.tape = null; this.taped = false;
    this.town = buildTown(this.seed, 1, {});
    this.resetCabin(); this.resetMonsters(); this.resetGuest(); this.resetScares();
  }

  // --- messages -----------------------------------------------------------
  send(to, msg) { this.out.push({ to, msg }); }
  all(msg) { for (const p of this.players.values()) if (p.conn) this.send(p.id, msg); }
  priv(p, k, data = {}) { if (p.conn) this.send(p.id, { t: 'private', k, ...data }); }
  // Something that happens at a place. Only people near enough are told, so an
  // event far away can't give anything away.
  event(e, x, z, data = {}, range = TUNE.hearing) {
    const msg = { t: 'event', e, x: round(x), z: round(z), ...data };
    for (const p of this.players.values()) if (p.conn && (!p.alive || dist(p.x, p.z, x, z) <= range)) this.send(p.id, msg);
  }
  sound(k, x, z, noise = 0, l = 0, who = null) {
    this.event('snd', x, z, { k, l }, Math.max(TUNE.hearing, noise));
    if (noise && l === 0) this.noise(x, z, noise, who);
  }
  say(p, m) { this.priv(p, 'say', { m }); }
  drain() { const o = this.out; this.out = []; return o; }

  // --- people -------------------------------------------------------------
  get list() { return [...this.players.values()]; }
  get living() { return this.list.filter(p => p.alive); }
  get home() { return this.living.filter(p => p.conn && p.l === 0 && inCabin(p.x, p.z)); }
  get away() { return this.living.filter(p => p.l !== 0 || !inCabin(p.x, p.z)); }
  byN(n) { return this.list.find(p => p.n === n); }

  addPlayer({ id, name, rec = true, mic = true, key = id }) {
    const back = this.list.find(p => p.key === key);      // a quick refresh can beat the old connection's goodbye
    if (back) {
      this.players.delete(back.id);
      const was = back.id;
      Object.assign(back, { id, conn: true, gone: 0, rec, mic, name: cleanName(name) });
      this.players.set(id, back);
      for (const q of this.players.values()) if (q.rope === was) q.rope = id;
      this.catchUp(back); this.sendLobby();
      return back;
    }
    const used = new Set(this.list.map(p => p.n)), n = [1, 2, 3, 4].find(k => !used.has(k));
    if (!n) return null;
    const p = {
      id, key, n, name: cleanName(name), rec, mic, conn: true, gone: 0, colour: COATS[n - 1],
      alive: true, x: -4 + n * 1.3, z: 4.2, y: 0, l: 0, h: -1, yaw: 0, pitch: 0, known: new Map(), perks: [], grudge: 0, ready: false, vote: null, q: 0
    };
    this.resetPlayer(p);
    this.players.set(id, p);
    this.restorePlayer(p);
    if (this.phase === 'night') { p.alive = false; p.visitor = true; p.dot = null; }
    if (this.phase !== 'lobby') this.catchUp(p);
    this.sendLobby();
    return p;
  }
  resetPlayer(p) {
    Object.assign(p, {
      hp: CONFIG.player.hits, hurt: false, crouch: false, torch: false, loud: 0, radio: false, bag: [], held: null, dim: 0, heavy: null, grip: null, body: null, can: false,
      flares: CONFIG.player.flares, gear: {}, hold: null, snare: 0, snareT: 0, stun: 0, quiet: 0, stepT: 0, lastTrap: -99, safe: 0, rope: null, budget: 6, moved: 0, speed: 0, bog: 0,
      fear: 0, cool: 0, helped: false, ctrl: false, wave: 0, visitor: false, scares: new Set(), scareAt: this.r.range(30, 70), gut: false, gutAt: 0,
      deadAt: null, how: '', dot: null, tricks: 0
    });
  }
  catchUp(p) {
    p.known.clear();
    this.send(p.id, { t: 'night', seed: this.townSeed, night: this.night, upgrades: this.week.upgrades, keeper: this.week.keeper, phase: this.phase, back: true });
    this.send(p.id, { t: 'event', e: 'shift', full: true, c: [...this.town.hedges].map(([e, s]) => ['h', e, s]).concat([...this.town.dirt].map(e => ['d', e, 1]), this.town.signs.map(s => ['s', s.id, s.yaw])) });
    this.teleport(p, p.x, p.z, p.l, p.h);
    if (!p.alive) this.priv(p, 'dead', { how: p.visitor ? 'late' : p.how || 'still' });
  }
  // The connection dropped. They sit down where they were for a minute.
  dropPlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (this.phase === 'lobby') { this.players.delete(id); this.sendLobby(); return; }
    Object.assign(p, { conn: false, gone: 0, loud: 0, radio: false, torch: false, vote: null, ready: false });
    p.hold = null; this.dropHeavy(p); this.clips.delete(p.n);
    if (this.guest.ctrl === p.id) this.endWear();
    this.sendLobby();
  }

  teleport(p, x, z, l = 0, h = -1) {
    p.x = x; p.z = z; p.l = l; p.h = h; p.q++; p.budget = 6; p.moved = 0;
    this.priv(p, 'tp', { x: round(x), z: round(z), l, h, q: p.q });
  }

  move(id, m) {
    const p = this.players.get(id);
    if (!p || !m) return;
    p.yaw = num(m.yaw); p.pitch = clamp(num(m.pitch), -1.6, 1.6);
    p.loud = p.alive ? clamp(num(m.loud) | 0, 0, 3) : 0;
    p.radio = p.alive && !!m.radio;
    if (m.q !== p.q) return;      // sent before they were moved by something
    p.ack = p.q;
    const x = num(m.x, p.x), z = num(m.z, p.z);
    if (!p.alive) {
      if (this.guest.ctrl === p.id) return this.driveGuest(p, x, z, p.yaw);
      p.x = clamp(x, -200, 200); p.z = clamp(z, -200, 200); p.y = clamp(num(m.y), -3, 40);
      return;
    }
    p.crouch = !!m.crouch;
    p.torch = !!m.torch && !p.heavy && !p.body && !p.can && !(p.dim > 0);
    if (p.snare > 0) return;
    const d = dist(x, z, p.x, p.z);
    if (d > p.budget) { this.teleport(p, p.x, p.z, p.l, p.h); return; }
    p.budget -= d; p.moved += d; p.x = x; p.z = z;
  }

  // --- the one way in for everything a player does ------------------------
  handleAction(id, a) {
    const p = this.players.get(id);
    if (!p || !a || typeof a.a !== 'string') return;
    switch (a.a) {
      case 'clip': return this.addClip(p, a);
      case 'clipdrop': return this.dropClips(p, a);
      case 'rec': p.rec = !!a.on; if (!p.rec) this.clips.delete(p.n); return;
      case 'mic': p.mic = !!a.on; return this.sendLobby();
    }
    if (a.a === 'use' && a.k === 'tape') return this.pressTape(p);
    if (this.weekAction(p, a)) return;
    if (this.phase !== 'night' || this.paused) return;
    if (!p.alive) return this.ghostAction(p, a);
    switch (a.a) {
      case 'use': return this.use(p, String(a.k), a.id, a.it);
      case 'rel': if (p.hold?.k === 'snare') p.snareT = p.hold.t; p.hold = null; return;
      case 'drop': return this.dropCarried(p, a.id);
      case 'hold': return this.holdThing(p, a.id == null ? null : String(a.id));
      case 'smack': return this.smack(p);
      case 'flare': return this.throwFlare(p, clamp(num(a.pow), 0, 1));
      case 'gear': return this.useGear(p, String(a.k));
      case 'wave': p.wave = 2; return;
    }
  }

  near(p, x, z, l = 0, reach = CONFIG.player.reach + 0.9) { return p.l === l && dist(p.x, p.z, x, z) <= reach; }
  sees(p, x, z, cone = 0.9, range = visibility(this.hour) + 4) {
    const d = dist(p.x, p.z, x, z);
    return p.l === 0 && d < range && (d < 0.6 || Math.abs(angleDiff(p.yaw, yawTo(p.x, p.z, x, z))) < cone) && wallsBetween(this.town, p.x, p.z, x, z) === 0;
  }
  watchedNow(x, z, range) { return this.living.some(p => p.conn && this.sees(p, x, z, 1.0, range)); }

  // Holding E. Either it takes `need` seconds, or `work` is called while it's held.
  startHold(p, k, id, need, done, extra = {}) { p.hold = { k, id, t: 0, need, done, x: p.x, z: p.z, ...extra }; }

  use(p, k, id, it) {
    if (p.stun > 0) return;
    if (p.snare > 0) {
      if (k === 'struggle') p.hold = { k: 'snare', t: p.snareT, need: this.trapTime(p, CONFIG.traps.snareAlone), done: () => this.freeSnare(p) };
      return;
    }
    if (k === 'item') return this.grab(p, this.things.get(String(id)));
    if (k === 'gear') return this.takeGear(p, this.things.get(String(id)));
    if (k === 'give') return this.giveTo(p, id | 0, it && String(it));
    if (k === 'body') return this.grabBody(p, id);
    if (k === 'door') return this.useDoor(p, this.town.doors[id | 0]);
    if (k === 'window') return this.climb(p, this.town.windows[id | 0]);
    if (k === 'trapdoor' || k === 'hatch' || k === 'ladder') return this.useCellar(p, k, this.town.houses[id | 0]);
    if (k === 'gap') return this.shove(p, this.town.gaps[id | 0]);
    if (k === 'music') return this.smashMusic(p, this.town.traps[id | 0]);
    if (k === 'free') {
      const q = this.byN(id | 0);
      if (!q?.snare || !this.near(p, q.x, q.z)) return;
      return this.startHold(p, k, id, CONFIG.traps.snareHelped, () => q.snare > 0 && this.freeSnare(q));
    }
    if (k === 'flare') {
      const f = this.things.get(String(id));
      if (f?.k === 'flare' && this.near(p, f.x, f.z, f.l)) this.stampFlare(f);
      return;
    }
    this.useCabin(p, k, id);
  }
  climb(p, w) {
    if (!w || !this.near(p, w.x, w.z)) return;
    if (w.boarded) return this.say(p, 'Boarded over from both sides.');
    if (p.heavy || p.body) return this.say(p, 'Not while carrying that.');
    this.startHold(p, 'window', w.id, 1.1, () => {
      const flat = w.axis === 'x', side = Math.sign(flat ? p.z - w.z : p.x - w.x) || 1;
      this.sound('climb', w.x, w.z, 8, 0, p);
      this.teleport(p, flat ? w.x : w.x - side * 0.7, flat ? w.z - side * 0.7 : w.z);
    });
  }

  // --- carrying -----------------------------------------------------------
  room(p) { return (CONFIG.player.bag - (p.perks.includes('lightFeet') ? 1 : 0)) * (p.perks.includes('packMule') ? 2 : 1); }
  thing(t) { this.things.set(t.id, t); t.v = (this.version = (this.version || 0) + 1); return t; }
  touch(t) { t.v = (this.version = (this.version || 0) + 1); }
  discard(id) { if (this.things.delete(id)) this.gone.push(id); }

  // Everything that picks something up goes through here, one action at a time,
  // so two people can never both end up with it.
  grab(p, it) {
    if (!it || it.k !== 'item' || it.st !== 0 || !this.near(p, it.x, it.z, it.l)) return this.refuse(p, it);
    if (it.piano) {
      if (p.heavy || p.body || p.can || p.grip === it.id) return;
      p.grip = it.id;
      const other = this.living.find(q => q !== p && q.grip === it.id && this.near(q, it.x, it.z, it.l, 3));
      if (!other) return this.say(p, 'Too heavy alone. Somebody has to take the other end.');
      it.st = 3; it.by = [p.id, other.id]; p.heavy = other.heavy = it.id; p.torch = other.torch = false;
      this.touch(it); this.sound('heave', it.x, it.z, 12, it.l, p);
      return;
    }
    if (it.heavy) {
      if (p.heavy || p.body || p.can) { this.refuse(p, it); return this.say(p, 'Your hands are full.'); }
      p.heavy = it.id; p.torch = false;
      if (it.haul) this.log.haul = true;
    } else {
      const full = this.bagFull(p, it); if (full) { this.refuse(p, it); return this.say(p, full); }
      p.bag.push(it.id);
    }
    it.st = 1; it.by = [p.id]; this.touch(it);
    this.sound(it.heavy ? 'heave' : 'take', it.x, it.z, it.heavy ? 10 : 3, it.l, p);
  }
  refuse(p, it) { if (it) p.known.delete(it.id); }     // send it again, so their screen puts it back
  put(it, x, z, l, h = -1) { it.st = 0; it.x = x; it.y = 0; it.z = z; it.l = l; it.h = h; it.by = null; this.touch(it); }
  spotNear(p, x, z) { return p.l < 0 || wallsBetween(this.town, p.x, p.z, x, z) ? { x: p.x, z: p.z } : { x, z }; }
  dropHeavy(p) {
    if (p.body) this.dropBody(p);
    p.grip = null;
    const it = this.things.get(p.heavy);
    if (!it) { p.heavy = null; return; }
    for (const q of this.players.values()) if (q.heavy === it.id) { q.heavy = null; q.grip = null; }
    if (it.st === 3) this.put(it, it.x, it.z, it.l, it.h);
    else { const f = forward(p.yaw), c = this.spotNear(p, p.x + f.x * 0.7, p.z + f.z * 0.7); this.put(it, c.x, c.z, p.l, p.h); }
    this.sound('thud', it.x, it.z, 18, it.l, p);
  }
  dropCarried(p, id) {
    if (p.heavy || p.body || p.grip) return this.dropHeavy(p);
    if (p.can) { p.can = false; this.cab.cans++; return this.sound('thud', p.x, p.z, 8, p.l, p); }
    const i = p.bag.lastIndexOf(id == null ? this.inHand(p) ?? p.bag.at(-1) : String(id)), it = i < 0 ? null : this.things.get(p.bag.splice(i, 1)[0]);
    if (it) { const f = forward(p.yaw), c = this.spotNear(p, p.x + f.x * 0.6, p.z + f.z * 0.6); this.put(it, c.x, c.z, p.l, p.h); this.sound('take', it.x, it.z, 4, it.l, p); }
  }
  spill(p) {
    this.dropHeavy(p); this.jolt(p);
    for (const [i, id] of p.bag.entries()) { const it = this.things.get(id), c = this.spotNear(p, p.x + Math.sin(i * 2.1) * 0.7, p.z + Math.cos(i * 2.1) * 0.7); this.put(it, c.x, c.z, p.l, p.h); }
    p.bag = [];
    if (p.can) { p.can = false; this.cab.cans++; }
    for (const k of Object.keys(p.gear)) this.dropGear(p, k);
  }
  bank(p) {
    const ids = [...p.bag, p.heavy].filter(Boolean);
    if (!ids.length) return;
    for (const id of ids) this.stash(this.things.get(id), 1);
    p.bag = [];
    for (const q of this.players.values()) if (q.heavy && this.things.get(q.heavy)?.st === 2) { q.heavy = null; q.grip = null; }
    this.sound('stash', STATIONS.crate.x, STATIONS.crate.z, 6, 0, p);
  }
  stash(it, share) { it.st = 2; it.by = null; this.touch(it); this.pile.push({ name: it.name, value: Math.round(it.value * share), haul: !!it.haul, half: share < 1 }); }

  // --- town doors ---------------------------------------------------------
  useDoor(p, d) {
    if (!d || !this.near(p, d.x, d.z)) return;
    if (d.kind === 'cabin') return this.useCabinDoor(p, d);
    if (d.open) { this.shutDoor(d, p); return; }
    if (d.sealed) { this.say(p, `Nailed shut till ${HAUL_TIME}. Something inside is ticking.`); return this.sound('rattle', d.x, d.z, 12, 0, p); }
    if (d.locked) {
      const crowbar = this.week.upgrades.crowbar, within = houseAt(this.town, p.x, p.z)?.id === d.house;
      if (within && !crowbar) { this.say(p, 'It will not open from this side.'); return this.sound('rattle', d.x, d.z, 12, 0, p); }
      return this.startHold(p, 'door', d.id, crowbar ? 2 : this.trapTime(p, CONFIG.traps.kick), () => { d.locked = false; this.openDoor(d, p, crowbar ? 'crack' : 'burst'); }, crowbar ? {} : { beat: 'kick', every: 0.9 });
    }
    this.openDoor(d, p);
  }
  openDoor(d, p, snd = 'door') {
    if (d.open) return;
    setDoor(this.town, d.id, true); this.touch(d);
    if (p && d.house >= 0 && snd === 'door' && p.jumpAt < 110 && this.r.chance(TUNE.scare.doorJump)) this.jump(p, 'door', { x: d.x, z: d.z });
    const armed = this.town.traps.some(t => t.kind === 'slam' && t.door === d.id && !t.fired);
    this.sound(armed && snd === 'door' ? 'creak' : snd, d.x, d.z, snd === 'door' ? 8 : CONFIG.noise.kick, 0, p);
  }
  shutDoor(d, p, slam = false) {
    if (!d.open || this.living.some(q => q.l === 0 && dist(q.x, q.z, d.x, d.z) < 0.55)) return false;
    setDoor(this.town, d.id, false); this.touch(d);
    this.sound(slam ? 'slam' : 'doorshut', d.x, d.z, slam ? CONFIG.noise.doorSlam : 8, 0, p);
    return true;
  }

  // --- flares and gear ----------------------------------------------------
  throwFlare(p, pow) {
    if (p.flares <= 0 || p.snare > 0) return;
    p.flares--;
    const f = forward(p.yaw), reach = pow < 0.12 ? 0.6 : TUNE.flare.throwMin + pow * (TUNE.flare.throwMax - TUNE.flare.throwMin);
    let x = p.x, z = p.z;
    if (p.l === 0) for (let d = 0.3; d <= reach; d += 0.3) {
      const nx = p.x + f.x * d, nz = p.z + f.z * d;
      if (wallsBetween(this.town, x, z, nx, nz)) break;
      x = nx; z = nz;
      if (this.guest.seen && dist(x, z, this.guest.x, this.guest.z) < 0.9) break;
    }
    this.thing({ id: 'f' + (this.serial = (this.serial || 0) + 1), k: 'flare', x, z, l: p.l, h: p.h, until: this.time + TUNE.flare.burns });
    this.event('throw', p.x, p.z, { tx: round(x), tz: round(z), l: p.l });
    this.sound('flare', x, z, CONFIG.noise.flare * (pow < 0.12 ? 0.4 : 1), p.l, p);
    if (p.l === 0) this.flareHits(x, z, TUNE.flare.hits);
  }
  stampFlare(f) { this.discard(f.id); this.sound('stamp', f.x, f.z, 4, f.l); }
  dropGear(p, k) {
    const g = this.things.get('r' + k);
    if (g?.st === 1) { g.left = p.gear[k]; delete p.gear[k]; this.put(g, p.x, p.z, p.l, p.h); }
  }
  takeGear(p, g) {
    if (!g || g.k !== 'gear' || g.st !== 0 || !this.near(p, g.x, g.z, g.l)) return;
    g.st = 1; p.gear[g.name] = g.left; this.touch(g);
    this.sound('take', g.x, g.z, 3, g.l, p);
  }
  closest(p, list, reach) { return list.filter(o => o !== p && dist(o.x, o.z, p.x, p.z) < reach).sort((a, b) => dist(a.x, a.z, p.x, p.z) - dist(b.x, b.z, p.x, p.z))[0]; }
  useGear(p, k) {
    if (p.stun > 0 || p.snare > 0) return;
    if (k === 'rope' && this.week.upgrades.rope) {
      const q = p.rope ? this.players.get(p.rope) : this.closest(p, this.living.filter(o => o.l === p.l && !o.rope), 4);
      if (!q) return this.say(p, 'Nobody close enough to clip to.');
      const on = !p.rope; p.rope = on ? q.id : null; q.rope = on ? p.id : null;
      return this.sound('clip', p.x, p.z, 0, p.l);
    }
    if (k === 'wedge' && p.gear.wedge) {
      const d = this.closest(p, this.town.doors.filter(d => d.kind !== 'cabin' && d.open), 3);
      if (!d) return this.say(p, 'It needs an open door.');
      d.wedged = true; p.gear.wedge = 0; return this.sound('clip', d.x, d.z, 3, 0, p);
    }
    if (k === 'flareGun' && p.gear.flareGun > 0) {
      p.gear.flareGun--;
      this.event('shot', p.x, p.z, { yaw: +p.yaw.toFixed(2) }, 90); this.noise(p.x, p.z, CONFIG.noise.flare, p);
      return this.shootFlare(p);
    }
    if (k === 'mirror' && p.gear.mirror) return this.mirror(p);
    if (k === 'decoy' && p.gear.decoy) {
      const f = forward(p.yaw);
      delete p.gear.decoy; this.discard('rdecoy');
      this.decoy = { x: p.x + f.x, z: p.z + f.z, fx: f.x, fz: f.z, n: p.n, t: 30, say: 0 };
    }
  }

  // --- getting hurt -------------------------------------------------------
  strike(p, how) {
    if (!p.alive || p.safe > 0) return false;
    p.hp--; p.safe = 6; p.hold = null;
    if (p.hp <= 0) { this.kill(p, how); return true; }
    p.hurt = true; this.dropHeavy(p); this.jolt(p); this.priv(p, 'hurt', { how });
    this.sound('hit', p.x, p.z, 0, p.l);
    return true;
  }
  // The only person told about a death is the one who died.
  kill(p, how, taken = false) {
    if (!p.alive || this.phase !== 'night') return;
    p.hold = null; p.snare = 0;
    if (p.rope) { const q = this.players.get(p.rope); if (q) q.rope = null; p.rope = null; }
    this.jolt(p, true); this.spill(p);      // silently, or the crash would say who really died on the porch
    Object.assign(p, { alive: false, deadAt: this.hour, how, torch: false, radio: false, loud: 0, fear: 0, y: 1.5, hurt: false, bog: 0, gut: false });
    p.dot = { x: p.x, z: p.z, yaw: this.r.range(0, 6.28), rest: 0 };
    const b = { n: p.n, x: p.x, z: p.z, l: p.l, h: p.h, state: taken ? 'taken' : inCabin(p.x, p.z) && p.l === 0 ? 'home' : 'down', t: 0, by: null, two: null };
    this.bodies = this.bodies.filter(o => o.n !== p.n); this.bodies.push(b);
    this.log.deaths.push({ n: p.n, hour: this.hour, how });
    this.priv(p, 'dead', { how });
    if (taken) this.guestTakes(b); else if (b.state === 'down') this.callUndertaker(b);
    if (!this.living.length) this.wipe = 7;
  }
  bodyOf(n) { return this.bodies.find(b => b.n === n); }
  grabBody(p, n) {
    const b = this.bodyOf(n | 0);
    if (!b || p.heavy || p.body || p.can || b.two || b.by === p.id || (b.state !== 'down' && b.state !== 'drag') || !this.near(p, b.x, b.z, b.l)) return;
    if (b.by) b.two = p.id; else { b.by = p.id; b.state = 'down'; }
    p.body = b.n; p.torch = false; this.sound('drag', b.x, b.z, 6, b.l, p);
  }
  dropBody(p) {
    const b = this.bodyOf(p.body); p.body = null;
    if (!b) return;
    if (b.by === p.id) { b.by = b.two; b.two = null; } else if (b.two === p.id) b.two = null;
  }

  // --- the clock ----------------------------------------------------------
  startNight() {
    this.phase = 'night'; this.hour = CONFIG.time.startHour; this.time = this.hour * CONFIG.time.hourSeconds;
    this.townSeed = (this.seed + this.night * 7919 + this.week.serial * 104729) >>> 0;
    this.town = buildTown(this.townSeed, this.night, this.week.upgrades);
    this.things.clear(); this.gone = []; this.bodies = []; this.pile = []; this.wipe = 0; this.decoy = null; this.shiftAt = CONFIG.time.hourSeconds;
    this.flags = {}; this.log = { deaths: [], door: [], ghosts: {}, clips: 0, haul: false };
    for (const it of this.town.items) this.thing({ ...it, id: 'i' + it.id, k: 'item', l: 0, h: -1, st: 0, by: null });
    for (const d of this.town.doors) { d.k = 'door'; d.l = 0; this.touch(d); this.things.set('d' + d.id, d); }
    for (const g of this.town.gaps) { g.k = 'gap'; g.l = 0; this.touch(g); this.things.set('g' + g.id, g); }
    for (const t of this.town.traps) { t.k = 'trap'; t.l = 0; this.touch(t); this.things.set('t' + t.id, t); }
    ['flareGun', 'mirror', 'decoy'].forEach((k, i) => { if (this.week.upgrades[k]) this.thing({ id: 'r' + k, k: 'gear', name: k, left: k === 'flareGun' ? TUNE.flareGun.shots : 1, x: 4.6 + i * 0.6, z: 5.3, l: 0, h: -1, st: 0 }); });
    this.resetCabin(); this.resetMonsters(); this.resetGuest(); this.resetScares();
    let i = 0;
    for (const p of this.list) {
      const alive = p.alive;
      this.resetPlayer(p); p.alive = alive; p.known.clear(); p.ready = false;
      if (this.week.upgrades.wedge) p.gear.wedge = 1;
      if (p.conn) this.send(p.id, { t: 'night', seed: this.townSeed, night: this.night, upgrades: this.week.upgrades, keeper: this.week.keeper, phase: 'night' });
      if (alive) this.teleport(p, -0.6 + (i++) * 0.75, 4.2);
      else { p.fear = 20; p.y = 2; p.how = 'still'; p.dot = { x: this.r.range(-60, 60), z: this.r.range(20, 60), yaw: 0, rest: 0 }; this.priv(p, 'dead', { how: 'still' }); }
    }
    if (!this.living.length) this.wipe = 7;
    this.sendLobby();
  }

  tick(dt) {
    if (this.paused) return;
    dt = Math.min(dt, 0.25);
    for (const p of this.players.values()) p.budget = Math.min(6, p.budget + dt * 7.5);
    this.tickTape(dt);
    if (this.phase === 'day' || this.phase === 'sunrise') return this.tickWeek(dt);
    if (this.phase !== 'night') return;
    this.time += dt; this.hour = this.time / CONFIG.time.hourSeconds;
    for (const p of this.list) this.tickPlayer(p, dt);
    this.tickBodies(dt);
    this.tickTraps(dt); this.tickCabin(dt); this.tickDoor(dt); this.tickMonsters(dt); this.tickGuest(dt); this.tickScares(dt); this.tickGhosts(dt); this.tickBag(dt);
    for (const [id, t] of this.things) if (t.k === 'flare' && t.until < this.time) this.discard(id);
    if (this.time >= this.shiftAt) {
      this.shiftAt += CONFIG.town.pathShiftSeconds;
      const c = shiftPaths(this.town, this.r, this.living.filter(p => p.l === 0), visibility(this.hour));
      if (c.length) this.all({ t: 'event', e: 'shift', c });
    }
    this.once('haul', TUNE.haul.opens, () => {
      for (const d of this.town.doors) if (d.sealed) { d.sealed = false; this.touch(d); }
      this.all({ t: 'event', e: 'snd', k: 'bell', far: 1 });
    });
    this.once('siren', CONFIG.time.siren, () => this.all({ t: 'event', e: 'snd', k: 'siren', far: 1 }));
    if (this.wipe > 0 && (this.wipe -= dt) <= 0) return this.sunrise(true);
    if (this.hour >= CONFIG.time.endHour) this.sunrise(!this.living.length);
  }
  once(key, hour, fn) { if (this.hour >= hour && !this.flags[key]) { this.flags[key] = true; fn(); } }

  tickPlayer(p, dt) {
    if (!p.conn) {
      p.gone += dt;
      if (p.alive && p.gone > TUNE.reconnect) { this.kill(p, 'left'); p.visitor = true; }
      return;
    }
    if (p.wave > 0) p.wave -= dt;
    if (!p.alive) return;
    p.safe = Math.max(0, p.safe - dt); p.stun = Math.max(0, p.stun - dt); p.quiet += dt; p.stepT += dt;
    if (p.stepT >= 0.4) {
      p.speed = p.moved / p.stepT; p.moved = 0; p.stepT = 0;
      if (p.l === 0) {
        const soft = p.perks.includes('lightFeet') ? 0.5 : 1;
        if (p.speed > 0.4) this.noise(p.x, p.z, (p.crouch ? CONFIG.noise.crouch : p.speed > 4.2 ? CONFIG.noise.sprint : CONFIG.noise.walk) * soft, p);
        if (p.speed > 0.4 && p.perks.includes('packMule') && this.load(p.bag) > CONFIG.player.bag) this.noise(p.x, p.z, 8, p);
        if (p.loud) this.noise(p.x, p.z, [0, CONFIG.noise.whisper, CONFIG.noise.talk, CONFIG.noise.shout][p.loud], p);
      }
      if (p.radio && this.works('radio')) for (const q of this.away) if (q !== p && q.l === 0) this.noise(q.x, q.z, CONFIG.noise.radio, q);
    }
    const h = p.hold;
    if (h) {
      if (h.k !== 'snare' && dist(p.x, p.z, h.x, h.z) > 1.4) p.hold = null;
      else {
        const before = h.t; h.t += dt;
        if (h.beat && Math.floor(before / h.every) !== Math.floor(h.t / h.every)) this.sound(h.beat, p.x, p.z, h.beat === 'kick' ? CONFIG.noise.kick : 12, p.l, p);
        if (h.k === 'snare') p.snareT = h.t;
        if (h.work) h.work(dt); else if (h.t >= h.need) { p.hold = null; h.done(); }
      }
    }
    if (!p.alive) return;
    if (p.grip && !p.heavy) { const it = this.things.get(p.grip); if (!it || it.st !== 0 || !this.near(p, it.x, it.z, it.l, 3)) p.grip = null; }
    const it = this.things.get(p.heavy);
    if (it?.st === 3 && it.by[0] === p.id) {
      const q = this.players.get(it.by[1]);
      if (!q || q.l !== p.l || dist(p.x, p.z, q.x, q.z) > TUNE.piano.split) this.dropHeavy(p);
      else { const x = (p.x + q.x) / 2, z = (p.z + q.z) / 2; if (dist(x, z, it.x, it.z) > 0.03) { it.x = x; it.z = z; it.l = p.l; it.h = p.h; this.touch(it); } }
    }
    if (p.perks.includes('gutFeeling') && this.time > p.gutAt) {
      p.gutAt = this.time + 6;
      const real = this.guest.here && dist(p.x, p.z, this.guest.x, this.guest.z) < 15;
      p.gut = this.r.chance(0.2) ? !real : real;
    }
  }

  tickBodies(dt) {
    for (const b of this.bodies) {
      if (b.state === 'taken' || b.state === 'home') continue;
      const p = this.players.get(b.by), q = this.players.get(b.two);
      if (p && p.body === b.n) {
        if (q && (q.l !== p.l || dist(p.x, p.z, q.x, q.z) > TUNE.piano.split)) this.dropBody(q);
        const f = forward(p.yaw), c = this.spotNear(p, p.x - f.x * 0.7, p.z - f.z * 0.7);
        b.x = c.x; b.z = c.z; b.l = p.l; b.h = p.h; b.t = 0;
        if (p.l === 0 && inCabin(p.x, p.z, -0.4)) {
          b.state = 'home'; b.x = -5.4; b.z = 2.5 + (b.n - 1) * 0.7;
          p.body = null; if (q) q.body = null;
          b.by = b.two = null;
        }
        continue;
      }
      if (b.state !== 'down') continue;
      b.t += dt;
      if (b.t > CONFIG.bodyTakenAfter && !this.watchedNow(b.x, b.z)) { b.state = 'taken'; this.guestTakes(b); }
    }
    for (const p of this.players.values()) if (!p.alive && p.dot) {
      // The dead keep wandering about on the Keeper's map.
      const d = p.dot;
      if (this.r.chance(dt * 0.25)) d.yaw += this.r.range(-1.6, 1.6);
      if (this.r.chance(dt * 0.12)) d.rest = this.r.range(1, 6);
      if (d.rest > 0) { d.rest -= dt; continue; }
      const f = forward(d.yaw); d.x += f.x * 1.9 * dt; d.z += f.z * 1.9 * dt;
      if (Math.hypot(d.x, d.z) > 170 || Math.hypot(d.x, d.z) < 14) d.yaw = yawTo(d.x, d.z, d.x > 0 ? 60 : -60, d.z > 0 ? 60 : -60);
    }
  }

  // --- clips --------------------------------------------------------------
  addClip(p, a) {
    if (!p.rec || typeof a.id !== 'string' || !p.alive) return;
    const list = this.clips.get(p.n) || [];
    list.push({ id: a.id.slice(0, 24), tag: String(a.tag), dur: clamp(num(a.dur), 0.2, 4), loud: num(a.lv), night: this.night });
    while (list.length > 24) list.shift();
    this.clips.set(p.n, list);
  }
  dropClips(p, a) { const list = this.clips.get(p.n); if (list && Array.isArray(a.ids)) this.clips.set(p.n, list.filter(c => !a.ids.includes(c.id))); }
  pickClip(n, tags = []) {
    const list = this.clips.get(n) || [];
    for (const t of tags) { const m = list.filter(c => c.tag === t); if (m.length) return this.r.pick(m); }
    return list.length ? this.r.pick(list) : null;
  }
  // Every stolen voice goes out the same way, whoever is behind it.
  playClip(n, x, z, tags = [], style = {}) {
    const p = this.byN(n), clip = style.clip || this.pickClip(n, tags);
    // At the door the cheap speaker does the hiding, for friends too, so the copy itself stays clean there.
    const rough = (style.at === 'intercom' ? 0.03 : clamp(0.5 - this.night * 0.09, 0.03, 0.5)) + (p?.perks.includes('badLiar') ? 0.45 : 0) + (style.rough || 0);
    this.log.clips++;
    this.event('clip', x, z, { n, id: clip?.id || null, rough: +Math.min(1, rough).toFixed(2), l: style.l || 0, at: style.at || null, s: this.r.int(1e6) });
    return clip?.dur || 1.2;
  }

  // --- what one player is allowed to see ----------------------------------
  view(id) {
    const p = this.players.get(id), ghost = !p.alive, w = { t: 'world', h: +this.hour.toFixed(4), ph: this.phase, q: p.q };
    if (this.phase === 'day' || this.phase === 'sunrise') w.left = Math.ceil(this.left);
    const range = ghost ? 1e9 : TUNE.sight, close = (x, z, r = range) => dist(p.x, p.z, x, z) <= r;
    w.ppl = [];
    for (const o of this.players.values()) if (o !== p && (o.alive || this.phase !== 'night') && !(o.visitor && this.phase === 'night') && close(o.x, o.z)) w.ppl.push(this.person(o));
    if (this.phase === 'night') {
      const g = this.guest;
      if (g.seen && g.ctrl !== p.id && close(g.x, g.z)) w.ppl.push(this.guestPerson(g));
      const shape = this.peepShape(p); if (shape) w.ppl.push(shape);
      w.ppl.sort((a, b) => a.n - b.n);     // so the order gives nothing away
      w.mon = this.monsterViews(p, ghost);
      w.bod = this.bodies.filter(b => b.state !== 'taken' && close(b.x, b.z)).map(b => ({ n: b.n, x: round(b.x), z: round(b.z), l: b.l, h: b.h, c: b.by ? 1 : 0 }));
      w.bc = this.works('beacon') ? this.week.colour : 0; w.rd = this.works('radio') ? 1 : 0;
      w.ra = w.rd ? this.living.filter(o => o.radio && o !== p).map(o => o.n) : [];
      if (ghost || inCabin(p.x, p.z, 9)) {
        w.cab = this.cabinView(p, ghost);
        // what is in the crate, by name, only when it has changed
        if (p.known.get('crate') !== this.pile.length) { p.known.set('crate', this.pile.length); w.cr = this.pile.map(l => l.name); }
      }
    }
    if (this.tape && p.l === 0 && close(STATIONS.tape.x, STATIONS.tape.z, 24)) w.tp = round(this.tape.t);
    const th = [];
    for (const [tid, t] of this.things) {
      if (!close(t.x, t.z) || p.known.get(tid) === t.v) continue;
      p.known.set(tid, t.v); th.push(this.thingView(tid, t));
    }
    for (const tid of this.gone) if (p.known.delete(tid)) th.push({ id: tid, x: null });
    if (th.length) w.th = th;
    w.me = ghost ? this.ghostView(p) : this.selfView(p);
    if (this.debug) w.dbg = this.debugView();
    return w;
  }
  selfView(p) {
    const it = this.things.get(p.heavy), rope = p.rope && this.players.get(p.rope);
    return {
      hp: p.hp, bag: p.bag.map(i => this.things.get(i).name), things: this.bagView(p), held: this.inHand(p) || 0, dm: p.dim > 0 ? 1 : 0, room: this.room(p), hv: it?.name || (p.body ? 'body' : p.can ? 'fuel can' : 0),
      two: it?.st === 3 || (p.body && this.bodyOf(p.body)?.two) ? 1 : 0, slow: p.heavy || p.body ? 1 : 0, grip: p.grip && !p.heavy ? 1 : 0,
      fl: p.flares, gear: { ...p.gear }, sn: p.snare > 0 ? 1 : 0, bog: p.bog, st: p.stun > 0 ? 1 : 0, gut: p.gut ? 1 : 0,
      hold: p.hold ? [p.hold.k, +(p.hold.share ? p.hold.share() : p.hold.t / (p.hold.need || 1)).toFixed(2)] : 0, rope: rope ? [round(rope.x), round(rope.z)] : 0
    };
  }
  person(o) {
    const it = this.things.get(o.heavy);
    return { n: o.n, x: round(o.x), z: round(o.z), l: o.l, h: o.h, y: +o.yaw.toFixed(2), p: +o.pitch.toFixed(2), c: o.crouch ? 1 : 0, t: o.torch ? 1 : 0, v: o.loud,
      ca: it ? (it.piano ? 'end' : it.name) : o.body ? 'end' : o.can ? 'fuel can' : o.bag.length ? 'bag' : 0, hd: this.things.get(this.inHand(o))?.name || 0, po: !o.conn ? 2 : o.snare > 0 ? 1 : o.wave > 0 ? 3 : 0, r: o.radio && this.works('radio') ? 1 : 0, lk: 15 };
  }
  thingView(id, t) {
    const v = { id, k: t.k, x: round(t.x), z: round(t.z), l: t.l };
    if (t.y) v.y = t.y;   // still up on whatever it was left on
    if (t.k === 'item') Object.assign(v, { n: t.name, st: t.st, hv: t.heavy ? 1 : 0, pi: t.piano ? 1 : 0, ha: t.haul ? 1 : 0, h: t.h });
    else if (t.k === 'gear') Object.assign(v, { n: t.name, st: t.st, h: t.h });
    else if (t.k === 'door') v.o = t.open ? 1 : 0;
    else if (t.k === 'gap') v.b = t.blocked ? 1 : 0;
    else if (t.k === 'trap') v.f = t.fired ? (t.done ? 2 : 1) : 0;
    else if (t.k === 'flare') v.h = t.h;
    return v;
  }
  debugView() {
    const g = this.guest;
    return { guest: { x: round(g.x), z: round(g.z), mode: g.mode, n: g.n, here: g.here }, mon: this.monsters.map(m => [m.k, round(m.x), round(m.z), m.mode]),
      dead: this.list.filter(p => !p.alive).map(p => p.n), visit: this.visit && { left: +this.visit.left.toFixed(1), guest: this.visit.guest, real: [...this.visit.real] } };
  }
  setDebug({ hour, night, money }) {
    if (!this.debug) return;
    if (money != null) { this.week.money = +money || 0; this.sendLobby(); }
    if (night != null) { this.night = clamp(night | 0, 1, 7); if (this.phase === 'night') this.startNight(); else this.sendLobby(); }
    if (hour != null && this.phase === 'night') { this.time = clamp(+hour || 0, 0, 5.999) * CONFIG.time.hourSeconds; this.hour = this.time / CONFIG.time.hourSeconds; this.shiftAt = Math.max(this.shiftAt, this.time); }
  }
}
for (const part of [trapRules, cabinRules, doorRules, monsterRules, guestRules, scareRules, ghostRules, weekRules, bagRules])
  Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(part));
