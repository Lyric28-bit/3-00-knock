// One player's side of the game: moving, looking, what can be used, and turning
// the host's messages into pictures and sound. It only knows what it is told.
import { CONFIG } from './config.js';
import { clamp, lerp, dist, angleDiff } from './rng.js';
import { buildTown, setDoor, setBarricade, collide, wallsBetween, inCabin, inPanic, houseAt, forward, yawTo, STATIONS, LEVERS, SPOTS, DOOR_OUT, CAMERAS } from './sim/town.js';
import { murmurs, inPond, onJetty } from './sim/places.js';
import { applyShift } from './sim/paths.js';
import { settings } from './settings.js';
import { log } from './report.js';
import { BOARD, LAPTOP, TABLE, GLASSES, hit, shopRow, shopLine, boardState, haulNote, dollars } from './signs.js';
import { TAPE } from './tape.js';
import { TUNE, UPGRADES } from './tuning.js';
import { Satchel } from './satchel.js';

const EYE = 1.62, LOW = 0.95, DELAY = 110;
export const switchAt = i => ({ x: 0.12, z: -4.36 + i * 0.24, y: 1.32 });

export class Client {
  constructor({ view, sound, voice, ui, send }) {
    Object.assign(this, { view, sound, voice, ui, send });
    this.keys = new Set(); this.snaps = []; this.things = new Map(); this.crew = []; this.lobby = null; this.w = null; this.town = null;
    this.me = { x: 0, y: 0, z: 4, l: 0, h: -1, yaw: 0, pitch: 0, vx: 0, vz: 0, q: 0, torch: false, crouch: false, eye: EYE, wind: CONFIG.player.sprintSeconds, dead: false, walked: 0, bob: 0 };
    this.phase = 'lobby'; this.cam = 0; this.sendT = 0; this.shake = 0; this.target = null; this.steps = new Map(); this.loops = new Set(); this.trick = 'knock'; this.echo = 0; this.scareFigure = null; this.jump = null; this.flick = 0;
    this.upgrades = {}; this.perks = []; this.flareHeld = null; this.camself = 0; this.ringing = null; this.number = 1; this.satchel = new Satchel(this);
  }
  get myN() { return this.crew.find(c => c.id === this.id)?.n || 1; }
  idOf(n) { return this.crew.find(c => c.n === n)?.id; }
  nameOf(n) { return this.crew.find(c => c.n === n)?.name || 'Nobody'; }
  act(a) { this.send({ t: 'act', ...a }); }
  get inside() { return this.me.l === 0 && inCabin(this.me.x, this.me.z); }

  // --- messages -----------------------------------------------------------
  receive(m) {
    switch (m.t) {
      case 'lobby': return this.onLobby(m);
      case 'night': return this.onNight(m);
      case 'world': return this.onWorld(m);
      case 'private': return this.onPrivate(m);
      case 'event': return this.onEvent(m);
    }
  }
  onLobby(m) {
    const was = this.phase, had = this.upgrades;
    this.lobby = m; this.crew = m.crew; this.upgrades = { ...m.upgrades }; this.phase = m.phase;
    if (this.day && this.town && m.phase === 'day' && JSON.stringify(had) !== JSON.stringify(m.upgrades)) this.delivered(had, m.upgrades);
    if (was !== m.phase) log('phase ' + m.phase + ' night ' + m.night);
    this.onPeers?.(m.crew.filter(c => c.conn).map(c => c.id));
    this.ui.lobby(m, this);
  }
  // Something was bought: it is standing in the cabin straight away.
  delivered(had, up) {
    if (had.panicRoom !== up.panicRoom) { this.town = buildTown(this.seed, this.night, up); this.ui.blink(); }      // this one comes with walls; outside the cabin nothing moves
    this.view.upgrade(this.town, up);
  }
  onNight(m) {
    this.seed = m.seed; this.crate = []; this.val = 0; this.sound.tape(null);
    this.town = buildTown(m.seed, m.night, m.upgrades); this.night = m.night; this.upgrades = { ...m.upgrades };      // a copy: the host is handed the game's own list
    this.day = m.phase !== 'night';
    this.things.clear(); this.snaps = []; this.w = null; this.target = null; this.scareFigure = null; this.jump = null; this.fake = null; this.ringing = null; this.echo = 0; this.me.torch = false; this.camself = 0;
    for (const id of this.loops) this.sound.loop(id, null, null); this.loops.clear();
    this.view.setTown(this.town, { upgrades: m.upgrades, names: Object.fromEntries(this.crew.map(c => [c.n, c.name])), day: this.day });
    if (!this.day) { this.me.dead = false; this.voice?.silence(false); if (!m.back) { this.ui.nightCard(m.night, m.keeper === this.myN ? 'You are keeping the cabin.' : this.nameOf(m.keeper) + ' is keeping the cabin.'); this.faceBoard = true; } }
    if (this.day) { if (!m.back) this.faceBoard = true; if (this.me.dead) { this.me.y = EYE - 0.3; setTimeout(() => this.day && this.me.dead && this.ui.say('You are dead. They can bring you back with the book.'), 900); } }
    this.ui.phase(this.day ? 'day' : 'night', this);
  }
  onWorld(w) {
    w.at = performance.now(); this.w = w; this.phase = w.ph;
    this.snaps.push(w); if (this.snaps.length > 12) this.snaps.shift();
    for (const t of w.th || []) this.onThing(t);
    if (w.cab) { this.cab = w.cab; this.cabAt = w.at; } else if (this.cab && w.at - this.cabAt > 1500) this.cab = null;
    if (w.cr) this.crate = w.cr; if (w.cab) this.val = w.cab.val;
    if (w.dbg) this.ui.debug(w.dbg, w.h);
  }
  onThing(t) {
    if (!this.town) return;
    if (t.x === null) { this.things.delete(t.id); this.loop('f' + t.id, null); this.view.thing(t); return; }
    this.things.set(t.id, t);
    const id = +String(t.id).slice(1);
    if (t.k === 'door') { if (this.town.doors[id]) setDoor(this.town, id, !!t.o); }
    else if (t.k === 'gap') setBarricade(this.town, id, !!t.b);
    else if (t.k === 'trap') { if (this.town.traps[id]?.kind === 'music') this.loop('m' + id, t.f === 1 ? 'musicbox' : null, t); }
    else if (t.k === 'flare') this.loop('f' + t.id, 'flareburn', t);
    this.view.thing(t);
  }
  loop(id, kind, at) { if (kind) this.loops.add(id); else if (!this.loops.delete(id)) return; this.sound.loop(id, kind, kind ? { x: at.x, z: at.z, l: at.l || 0 } : null); }

  onPrivate(m) {
    const me = this.me;
    switch (m.k) {
      case 'tp': Object.assign(me, { x: m.x, z: m.z, l: m.l, h: m.h, q: m.q, vx: 0, vz: 0 }); if (!me.dead) me.y = 0; if (this.faceBoard) { this.faceBoard = false; me.pitch = 0; me.yaw = this.day || !me.dead ? yawTo(m.x, m.z, BOARD.x + 0.4, BOARD.z) : 0; } if (this.lastL !== m.l) this.ui.blink(); this.lastL = m.l; break;
      case 'dead': me.dead = true; me.torch = false; me.y = 1.4; this.voice?.silence(true); this.ui.died(m.how, this); if (m.how !== 'still' && m.how !== 'late') this.sound.play('fall', {}); break;
      case 'alive': me.dead = false; me.y = 0; this.voice?.silence(false); break;
      case 'hurt': this.view.scare('flash', { k: 'hurt' }); this.sound.play('hit', {}); this.shake = 1; this.satchel.close(); break;
      case 'shock': this.view.scare('flash', { k: 'shock' }); this.shake = 0.8; break;
      case 'say': this.ui.say(m.m); break;
      case 'face': this.hushT = performance.now() + 1000; this.view.scare('face', { n: m.n }); this.sound.play('scream', { gain: 0.9 }); break;
      case 'scare': this.onScare(m); break;
      case 'wear': this.wearing = !!m.on; this.ui.say(m.on ? 'You are in your own skin again. You cannot speak.' : 'It has you back.'); break;
      case 'grudge': { this.ui.grudge(m.add); break; }
      case 'perks': this.perks = m.have; this.ui.perks(m); this.view.hideTrapSigns = m.have.includes('quickHands'); if (m.pick) setTimeout(() => this.day && this.ui.say('You lived. Open the book and choose what it taught you.'), 1200); break;
      case 'save': this.onSave?.(m.week); break;
    }
  }
  onEvent(m) {
    switch (m.e) {
      case 'snd': if (m.k === 'music') return; if (m.k === 'groan' || m.k === 'burst' || m.k === 'bang') this.bump(m, 0.5); return this.sound.play(m.k, m.far ? { far: true } : { x: m.x, z: m.z, l: m.l || 0 });
      case 'clip': return this.playClip(m);
      case 'shift': applyShift(this.town, m.c); if (m.full) { for (const e of [...this.town.hedges.keys()]) if (!m.c.some(c => c[0] === 'h' && c[1] === e)) applyShift(this.town, [['h', e, 0]]); for (const e of [...this.town.dirt]) if (!m.c.some(c => c[0] === 'd' && c[1] === e)) this.town.dirt.delete(e); this.view.setTown(this.town, { upgrades: this.upgrades, names: Object.fromEntries(this.crew.map(c => [c.n, c.name])), day: this.day }); } else this.view.shift(this.town, m.c); return;
      case 'throw': return this.view.scare('throw', m);
      case 'shot': this.sound.play('shot', { x: m.x, z: m.z, l: 0 }); return this.view.scare('shot', m);
      case 'step': this.bump(m, 1); return this.sound.play('tallstep', { x: m.x, z: m.z, l: 0 });
      case 'flicker': if (m.n === this.myN) this.flick = 1.6; return this.sound.play('flicker', { x: m.x, z: m.z, l: 0 });
      case 'scare': return this.onScare(m);
      case 'sunrise': return this.ui.sunrise(m.r, this);
      case 'paused': return this.ui.paused(m.on);
    }
  }
  // One jump scare, waiting for its moment. `mon` is what is being drawn this frame.
  tickJump(dt, mon) {
    const J = this.jump, me = this.me; if (!J) return;
    J.t += dt;
    const end = () => { if (J.fig) this.view.scare('figure', { on: 0 }); this.jump = null; }, look = forward(me.yaw), sting = (g = 1) => { this.sound.play('sting', { gain: g }); this.shake = Math.max(this.shake, 0.55); };
    if (me.dead || this.day || me.l !== 0) return end();
    if (!J.on) {
      if (J.t > J.wait) return end();
      let go = false;
      if (J.j === 'eye') go = this.peeping && this.inside;
      else if (J.j === 'behind') { go = J.t > 1.5 && Math.abs(Math.atan2(Math.sin(me.yaw - J.yaw), Math.cos(me.yaw - J.yaw))) > 1.9 && !wallsBetween(this.town, me.x, me.z, me.x + look.x * 1.5, me.z + look.z * 1.5); if (!go && J.t % 6 < dt) J.yaw = me.yaw; }
      else if (J.j === 'door') go = J.t > 0.22;
      else go = me.torch && !houseAt(this.town, me.x, me.z) && !this.inside;
      if (!go) return;
      J.on = true; J.t = 0;
      if (J.j === 'eye') { this.view.scare('face', { n: 0 }); this.sound.play('scream', { gain: 0.8 }); this.shake = 0.8; this.hushT = performance.now() + 1000; return end(); }
      if (J.j === 'dash') { const s = Math.random() < 0.5 ? -1 : 1, d = 6.5; J.s = s; J.fx = look.x; J.fz = look.z; J.x = me.x + look.x * d + look.z * 9 * s; J.z = me.z + look.z * d - look.x * 9 * s; this.sound.play('screech', { x: J.x, z: J.z, l: 0, gain: 0.8 }); }
      else {
        if (J.j === 'behind') { J.x = me.x + look.x * 1.15; J.z = me.z + look.z * 1.15; }
        else { const d = Math.max(0.1, dist(me.x, me.z, J.x, J.z)); J.x += (J.x - me.x) / d * 0.75; J.z += (J.z - me.z) / d * 0.75; }
        J.fig = true; sting();
      }
    }
    if (J.j === 'dash') {
      const v = 15 * dt; J.x -= J.fz * v * J.s; J.z += J.fx * v * J.s; if (J.t > 0.35 && !J.hit) { J.hit = 1; sting(0.6); }
      mon.push({ i: 'dash', k: 'L', x: J.x, z: J.z, y: Math.atan2(J.fz * J.s, -J.fx * J.s), a: 1 }); if (J.t > 1.25) end();
    } else {
      this.view.scare('figure', { on: 1, x: J.x, z: J.z, yaw: Math.atan2(J.x - me.x, J.z - me.z) });
      if (J.t > 0.55) { this.flick = 0.9; this.sound.play('flicker', {}); end(); }
    }
  }
  bump(m, k) { const d = dist(this.me.x, this.me.z, m.x, m.z); this.shake = Math.max(this.shake, k * clamp(1 - d / 60, 0, 1)); }

  playClip(m) {
    const at = m.at === 'intercom' && this.inside ? { x: STATIONS.intercom.x, y: 1.4, z: 5.8 } : { x: m.x, y: (m.l || 0) * 3 + 1.5, z: m.z };
    const walls = m.at === 'intercom' && this.inside ? 0 : this.muffle(at.x, at.z, m.l || 0), id = this.idOf(m.n);
    const s = m.id && id && this.voice ? this.voice.playClip(id === this.id ? 'me' : id, m.id, { ...at, rough: m.rough, muffle: walls, radio: m.at === 'intercom' ? 2 : m.at ? 1 : 0, gain: m.at ? this.speaker(at.x, at.z) : 1 }) : 0;
    if (!s) this.sound.mimic({ x: at.x, z: at.z, l: m.l || 0, seed: m.s });
  }
  // The radio path has no distance of its own, so a speaker on a wall has to fade by hand.
  speaker(x = STATIONS.intercom.x, z = 5.8) { return clamp(1.15 - dist(this.me.x, this.me.z, x, z) / 13, 0.05, 1); }
  muffle(x, z, l) { const me = this.me; if (l !== me.l) return 0.9; return me.l < 0 ? 0 : Math.min(1, wallsBetween(this.town, me.x, me.z, x, z) * 0.4); }

  onScare(m) {
    const me = this.me, f = forward(me.yaw);
    switch (m.s) {
      case 'fakeCabin': this.view.scare('fakeCabin', m); break;
      case 'figure': this.scareFigure = { d: m.d, seen: 0, step: 0, x: me.x - f.x * m.d, z: me.z - f.z * m.d, t: 60 }; break;
      case 'echo': this.echo = m.t; break;
      case 'table': this.view.scare('table', { house: m.house, names: this.crew.map(c => c.name) }); break;
      case 'phone': this.ringing = m.on ? { x: m.x, z: m.z } : null; this.loop('phone2', m.on ? 'phone' : null, m); break;
      case 'ownBody': this.ownBody = { x: m.x, z: m.z, seen: false }; this.view.scare('ownBody', { x: m.x, z: m.z, on: 1, number: this.myN }); break;
      case 'lights': this.view.scare('lights', {}); this.sound.play('poweron', { far: true }); break;
      case 'moved': this.view.scare('moved', {}); this.sound.play('drag', { x: 2, z: 3, l: 0, gain: 0.5 }); break;
      case 'camself': this.camself = 6; break;
      case 'jump': this.jump = { j: m.j, t: 0, wait: m.j === 'eye' ? 120 : 25, yaw: me.yaw, x: m.x, z: m.z }; break;
    }
  }

  // --- every frame --------------------------------------------------------
  frame(dt, locked) {
    if (!this.town) { this.view.frame(dt, { mode: 'title', hour: 1.5, me: null, ppl: [], mon: [], bod: [], cab: null, bc: 0 }); return; }
    const me = this.me, w = this.w || { h: 0, ph: this.phase, me: {}, ppl: [], mon: [], bod: [] };
    this.hour = w.h;
    const active = locked && !this.ui.blocking; this.locked = locked;
    this.moveMe(dt, active, w.me || {});
    const s = this.smooth();
    this.lean = false;
    if (!me.dead || this.day) this.findTarget(s, w.me || {}); else this.target = this.wearing ? this.guestTarget() : null;
    this.satchel.tick(); if (this.satchel.open) this.target = null;
    this.ui.hud(this, w, active);
    this.runScares(dt, s);
    this.listen(dt, s, w);
    this.shake = Math.max(0, this.shake - dt * 1.6); this.flick = Math.max(0, this.flick - dt); this.camself = Math.max(0, this.camself - dt);
    if ((this.sendT += dt) >= 1 / 15) {
      this.sendT = 0;
      this.send({ t: 'move', q: me.q, x: +me.x.toFixed(2), z: +me.z.toFixed(2), y: +me.y.toFixed(2), yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(2), crouch: me.crouch ? 1 : 0, torch: me.torch ? 1 : 0, loud: this.voice && !this.muted ? this.voice.level : 0, radio: active && this.keys.has('radio') ? 1 : 0 });
    }
    const wob = settings.shake, hv = w.me?.hv || 0, flick = this.flick > 0 && Math.sin(this.flick * 37) > 0.1;
    const rig = me.dead && !this.wearing ? me.y + 0.3 : me.l * 3 + (w.me?.sn ? 2 : me.eye) + Math.sin(me.bob * 2) * 0.035 * wob;
    this.tickJump(dt, s.mon);
    const peep = this.peeping && this.inside;
    let cam = this.cam; if (this.camself > 0) cam = 5; else if (cam === 4 && this.cab?.ic) cam = -1;     // the door camera never works when you want it to
    this.view.frame(dt, {
      hour: w.h, day: this.day || w.ph === 'sunrise', mode: peep ? 'peephole' : 'play', lean: this.lean && !this.ui.blocking, shopAt: this.target?.k === 'shop' ? this.target.id : -1, tape: this.tapeAt(), ledger: this.lobby, board: this.lobby && boardState(this.lobby, w.ph === 'night', this.val, haulNote(this.town, w.h, this.crate)), crate: w.ph === 'night' ? this.crate : (this.lobby?.loot || []).map(l => l.name), cam, cab: this.cab, bc: w.bc || 0, mon: s.mon, bod: s.bod, bag: this.satchel.view(),
      ppl: s.ppl.filter(p => !(this.lean && dist(p.x, p.z, me.x, me.z) < 0.7) && (p.n !== 0 || peep || !this.inside || this.cab?.bulb == null)),
      me: { x: me.x + (Math.random() - 0.5) * this.shake * 0.12 * wob, y: rig + (Math.random() - 0.5) * this.shake * 0.12 * wob, z: me.z, l: me.l, h: me.h, yaw: me.yaw, pitch: me.pitch, roll: w.me?.sn ? Math.PI : 0, torch: me.torch && !hv && !flick && !w.me?.dm, torchReach: CONFIG.player.torch * (this.upgrades.torch ? 1.5 : 1), ghost: me.dead && !this.wearing && !this.day, number: this.myN, carry: hv || (w.me?.bag?.length ? 'bag' : 0), hurt: w.me?.hp === 1, crouch: me.crouch, nightEyes: this.perks.includes('nightEyes'), moving: Math.hypot(me.vx, me.vz) }
    });
  }

  moveMe(dt, active, mine) {
    const me = this.me, k = this.keys, on = n => active && k.has(n);
    let fx = 0, fz = 0;
    if (on('forward')) fz += 1; if (on('back')) fz -= 1; if (on('left')) fx -= 1; if (on('right')) fx += 1;
    const len = Math.hypot(fx, fz) || 1, f = forward(me.yaw); fx /= len; fz /= len;
    const wx = f.x * fz - f.z * fx, wz = f.z * fz + f.x * fx, going = fx || fz;
    if (me.dead && !this.wearing) {
      const sp = on('sprint') ? 16 : 7;
      me.vx = lerp(me.vx, wx * sp, Math.min(1, dt * 5)); me.vz = lerp(me.vz, wz * sp, Math.min(1, dt * 5));
      const vy = (on('up') ? 1 : 0) - (on('crouch') ? 1 : 0) + (fz ? Math.sin(me.pitch) * fz : 0);
      me.vy = lerp(me.vy || 0, vy * sp * 0.7, Math.min(1, dt * 5));
      me.x = clamp(me.x + me.vx * dt, -195, 195); me.z = clamp(me.z + me.vz * dt, -195, 195); me.y = clamp(me.y + me.vy * dt, 0.3, 28); me.l = 0; return;
    }
    const stuck = mine.sn || mine.st, hold = mine.hold && mine.hold[0] !== 'snare';
    me.crouch = on('crouch') && !this.wearing;
    let run = on('sprint') && fz > 0 && !me.crouch && !mine.slow && !mine.two && me.wind > 0 && !this.wearing;
    if (run && going) me.wind = Math.max(0, me.wind - dt); else me.wind = Math.min(CONFIG.player.sprintSeconds, me.wind + dt * (going ? 0.45 : 0.9));
    if (me.wind <= 0) this.winded = true; if (me.wind > 2) this.winded = false; if (this.winded || this.satchel.open) run = false;
    const P = CONFIG.player;
    let sp = this.wearing ? P.walk : me.crouch ? P.crouch : mine.slow ? (mine.two ? P.walk : P.heavy) : run ? P.sprint : P.walk;
    if (mine.hp === 1) sp *= P.hurtSpeed; if (mine.bog) sp *= mine.bog; if (stuck) sp = 0;
    if (hold && going) sp *= 0.6; if (this.satchel.open) sp *= TUNE.bag.walk;
    const k2 = Math.min(1, dt * 10); me.vx = lerp(me.vx, wx * sp, k2); me.vz = lerp(me.vz, wz * sp, k2);
    let x = me.x + me.vx * dt, z = me.z + me.vz * dt;
    if (mine.rope) { const d = dist(x, z, ...mine.rope); if (d > 6) { x = mine.rope[0] + (x - mine.rope[0]) / d * 6; z = mine.rope[1] + (z - mine.rope[1]) / d * 6; } }
    const c = collide(this.town, x, z, 0.3, me.l, me.h), moved = dist(c.x, c.z, me.x, me.z);
    me.x = c.x; me.z = c.z; me.y = 0;
    me.eye = lerp(me.eye, me.crouch ? LOW : EYE, Math.min(1, dt * 9));
    me.bob += moved * 1.9; me.walked += moved;
    this.still = moved < 0.002 ? (this.still || 0) + dt : 0;
    if (me.walked > (run ? 1.9 : me.crouch ? 1.1 : 1.45)) { me.walked = 0; this.footstep(me.x, me.z, me.l, (me.crouch ? 0.15 : run ? 0.9 : 0.45) * (this.perks.includes('lightFeet') ? 0.5 : 1), mine.bog); this.stepped = performance.now(); }
    if (this.echo > 0) {
      // Two more steps, just after you stop.
      this.echo -= dt; const since = performance.now() - (this.stepped || 0), g = forward(me.yaw);
      if (this.still > 0.35 && !this.echoed) { this.echoed = true; for (const [i, t] of [250, 760].entries()) setTimeout(() => this.footstep(me.x - g.x * (4 - i), me.z - g.z * (4 - i), me.l, 0.6), t); }
      if (this.still === 0 && since < 600) this.echoed = false;
    }
  }
  footstep(x, z, l, gain, bog) { const wood = l < 0 || inCabin(x, z) || houseAt(this.town, x, z) || onJetty(this.town, x, z); this.sound.play(bog || (l === 0 && inPond(this.town, x, z)) ? 'stepmud' : wood ? 'stepwood' : 'step', { x, z, l, gain }); }

  look(dx, dy) { if (this.satchel.open) { dx = this.satchel.nudge(dx); dy = 0; } const me = this.me, k = 0.0022 * settings.mouse * (this.lean ? 0.5 : 1); me.yaw -= dx * k * (this.w?.me?.sn ? -1 : 1); me.pitch = clamp(me.pitch - dy * k * (this.w?.me?.sn ? -1 : 1), -1.5, 1.5); }

  // Everybody else is drawn a tenth of a second ago, sliding between two updates.
  smooth() {
    const now = performance.now() - DELAY, S = this.snaps;
    if (!S.length) return { ppl: [], mon: [], bod: [] };
    let i = S.length - 1; while (i > 0 && S[i].at > now) i--;
    const a = S[i], b = S[Math.min(i + 1, S.length - 1)], span = Math.max(1, b.at - a.at), t = a === b ? 0 : clamp((now - a.at) / span, 0, 1);
    const mix = (list, prev, key) => (list || []).map(o => {
      const p = (prev || []).find(q => q[key] === o[key]);
      if (!p || dist(p.x, p.z, o.x, o.z) > 4 || (p.l || 0) !== (o.l || 0)) return { ...o };
      return { ...o, x: lerp(p.x, o.x, t), z: lerp(p.z, o.z, t), y: o.y === undefined ? undefined : p.y + angleDiff(o.y, p.y) * t };
    });
    return { ppl: mix(b.ppl, a.ppl, 'n'), mon: mix(b.mon, a.mon, 'i'), bod: mix(b.bod, a.bod, 'n') };
  }

  // --- what E would do ----------------------------------------------------
  guestTarget() { return dist(this.me.x, this.me.z, DOOR_OUT.x, DOOR_OUT.z) < 3 ? { k: 'intercomOut', label: 'Ring the bell' } : null; }
  findTarget(s, mine) {
    const me = this.me, list = [], T = this.town, add = (k, id, x, y, z, label, reach = 2.4, ease = 1) => { if (dist(me.x, me.z, x, z) <= reach) list.push({ k, id, x, y, z, label, ease }); };
    this.target = null;
    if (mine.sn) { this.target = { k: 'struggle', label: 'Hold to struggle free' }; return; }
    if (this.day) { if (this.phase === 'day') this.dayTargets(add, list); return; }
    const g = me.l * 3;
    for (const t of this.things.values()) {
      if (t.l !== me.l || dist(t.x, t.z, me.x, me.z) > 3) continue;
      if (t.k === 'item' && t.st === 0) add('item', t.id, t.x, g + (t.y || 0) + (t.hv ? 0.6 : 0.2), t.z, t.pi ? (mine.grip ? 'Wait for the other end' : 'Lift one end of the piano') : (t.hv ? 'Lift the ' : 'Take the ') + t.n, 2.4, 1.2);
      else if (t.k === 'gear' && t.st === 0) add('gear', t.id, t.x, g + 1, t.z, 'Take the ' + { flareGun: 'flare gun', mirror: 'mirror', decoy: 'decoy' }[t.n]);
      else if (t.k === 'gap' && t.b) add('gap', +t.id.slice(1), t.x, 1.1, t.z, 'Shove it out of the way');
      else if (t.k === 'flare') add('flare', t.id, t.x, g + 0.05, t.z, 'Stamp it out', 1.8, 0.6);
      else if (t.k === 'trap' && t.f === 1 && T.traps[+t.id.slice(1)].kind === 'music') add('music', +t.id.slice(1), t.x, 0.4, t.z, 'Smash it');
    }
    const mineNow = this.satchel.holding; if (mineNow) for (const p of s.ppl) if (p.n && (p.l || 0) === me.l && (p.po === 0 || p.po === 3)) add('give', p.n, p.x, g + 1.25, p.z, `Give ${this.nameOf(p.n)} the ${mineNow.name}`, 2.5, 1.3);
    if (me.l < 0) { const h = T.houses[me.h]; if (h) add('ladder', h.id, h.hatchIn.x, -1.8, h.hatchIn.z, 'Climb out', 2.2, 1.5); return this.choose(list); }
    for (const d of T.doors) if (dist(d.x, d.z, me.x, me.z) < 2.4) {
      if (d.kind === 'cabin') { const out = me.z > 6; add('door', d.id, d.x, 1.1, d.z, d.open ? 'Close the door' : out && this.cab && this.homeKnown(s) ? 'Knock' : 'Open the door', 2.2); }
      else add('door', d.id, d.x, 1.1, d.z, d.open ? 'Close the door' : 'Open the door', 2.2);
    }
    for (const v of T.windows) if (!v.boarded) add('window', v.id, v.x, 1.3, v.z, 'Climb through', 1.8);
    for (const h of T.houses) if (dist(h.cx, h.cz, me.x, me.z) < 14 && h.cellar) { add('hatch', h.id, h.hatch.x, 0.1, h.hatch.z, 'Climb down', 2); if (h.trapdoor) add('trapdoor', h.id, h.trapdoor.x, 0, h.trapdoor.z, 'Climb down', 2); }
    for (const p of s.ppl) if (p.po === 1 && p.l === 0) add('free', p.n, p.x, 1.7, p.z, 'Cut them down', 2.6, 1.5);
    for (const b of s.bod) if (b.l === me.l && !(inCabin(b.x, b.z))) add('body', b.n, b.x, g + 0.2, b.z, b.c ? 'Take the legs' : 'Pick them up');
    if (this.inside && this.cab) this.cabinTargets(add, mine);
    else add('intercomOut', 0, STATIONS.intercomOut.x, 1.4, 6.15, 'Press the intercom', 2.2, 1.3);
    this.choose(list);
  }
  get eyeY() { const me = this.me; return me.dead && !this.wearing ? me.y + 0.3 : me.l * 3 + me.eye; }
  reading(surface, reach) { const me = this.me, f = forward(me.yaw), c = Math.cos(me.pitch), h = hit(surface, { x: me.x, y: this.eyeY, z: me.z }, { x: f.x * c, y: Math.sin(me.pitch), z: f.z * c }); return h && h.d < reach ? h : null; }
  dayTargets(add, list) {
    const m = this.lobby, mine = m.crew.find(q => q.id === this.id), small = s => s[0].toLowerCase() + s.slice(1);
    // The order screen: the line you are looking at is the one you mean.
    const shop = this.reading(LAPTOP, 2.3);
    if (shop) {
      this.lean = true; const i = shopRow(shop), u = UPGRADES[i]; if (!u) return;
      const s = shopLine(m, u), voted = s.votes.includes(this.myN), name = small(u.name);
      this.target = { k: 'shop', id: i, x: LAPTOP.x, z: LAPTOP.z, idle: s.cost == null || s.short > 0, label: s.cost == null ? 'You already have the ' + name : s.short ? `You are ${dollars(s.short)} short of the ${name}` : voted ? `Take back your vote for the ${name}` : s.need - s.votes.length <= 1 ? `Buy the ${name}` : `Vote for the ${name}` }; return;
    }
    // Looking straight at the board beats anything on the table in front of it.
    if (this.reading(BOARD, 6)) { this.target = { k: 'ready', x: BOARD.x, z: BOARD.z, label: mine?.ready ? 'Rub out your tick, you are not ready' : m.crew.filter(q => q.conn).length > 1 ? 'Tick your name, you are ready' : 'Tick your name and start the night' }; return; }
    const dead = m.crew.filter(q => q.dead).map(q => q.name), sum = m.loot.reduce((s, l) => s + l.value, 0);
    add('ledger', 0, TABLE.book.x, TABLE.book.y, TABLE.book.z, this.ui.pick?.length ? 'Open the book and choose what you learnt' : dead.length ? 'Open the book to bring back ' + dead.join(' and ') : 'Open the book', 2.6);
    add('tape', 0, TABLE.tape.x, TABLE.tape.y, TABLE.tape.z, this.w?.tp != null ? 'Stop the tape' : 'Play the message', 2.4);
    if (sum) add('crate', 0, STATIONS.crate.x, 0.6, STATIONS.crate.z, 'Sell the lot for ' + dollars(sum), 2.8, 1.3);
    if (m.upgrades.beacon) for (const q of GLASSES) if (q.c !== m.colour) add('glass', q.c, q.x, q.y, q.z, `Put the ${q.name} glass in the beacon`, 2.6, 0.5);
    add('shut', 0, -0.5, 1.1, 6, 'It opens tonight, once you have all ticked your names', 2.2, 0.8); this.choose(list); if (this.target?.k === 'shut') this.target.idle = true;
  }
  homeKnown() { return !!this.cab; }
  cabinTargets(add, mine) {
    const c = this.cab, S = STATIONS, at = (k, id, s, label, reach, ease) => add(k, id, s.x, s.y, s.z, label, reach, ease), prob = k => c.prob.find(p => p.k === k);
    if (mine.bag?.length || (mine.hv && mine.hv !== 'body' && mine.hv !== 'fuel can')) at('crate', 0, S.crate, mine.hv ? `Put the ${mine.hv} in the crate` : 'Put your loot in the crate', 2.8, 1.3);
    add('tape', 0, TABLE.tape.x, TABLE.tape.y, TABLE.tape.z, this.w?.tp != null ? 'Stop the tape' : 'Play the message', 2.2, 0.8);
    for (const l of LEVERS) at('lever', l.k, l, (c.on[l.k] ? 'Turn off the ' : 'Turn on the ') + { beacon: 'beacon', radio: 'radio', map: 'map', cameras: 'cameras', fence: 'fence' }[l.k], 2);
    if (!mine.hv) at('cans', 0, S.cans, c.cans ? 'Take a fuel can' : 'No fuel left', 2.4);
    if (mine.hv === 'fuel can') at('generator', 0, S.generator, 'Fill it up', 2.8, 1.6); else if (prob('fuel') || c.tank <= 0) at('generator', 0, S.generator, 'It needs fuel', 2.8);
    if (c.br) for (let i = 0; i < 4; i++) at('switch', i, switchAt(i), 'Flip', 1.9);
    for (const a of c.atk) { const p = SPOTS[a.s]; add('spot', a.s, p.x, 1.3, p.z, 'Hold it', 3.2, 2.2); }
    for (const p of c.prob) if (p.k === 'board') add('spot', p.s, SPOTS[p.s].x, 1.4, SPOTS[p.s].z, 'Nail it back', 2.4, 1.3);
    for (const w of c.weak) if (w[0] === 'w' && !c.atk.some(a => a.s === w)) add('spot', w, SPOTS[w].x, 1.4, SPOTS[w].z, 'Nail it back', 2.4);
    at('fire', 0, S.fire, 'Throw a log on', 2.3); if (prob('phone')) at('phone', 0, S.phone, 'Answer it', 2.3, 1.5); if (prob('boiler') || c.steam) at('valve', 0, S.valve, 'Turn the valve', 2.3, 1.4);
    if (c.on.cameras) at('camera', 0, S.camera, 'Change camera', 2.4); at('cupboard', 0, S.cupboard, 'Open the cupboard', 2.2);
    if (this.upgrades.panicRoom && !c.pu && inPanic(this.me.x, this.me.z)) at('panic', 0, S.panic, 'Shut yourself in', 3, 1.5);
    if (this.upgrades.peephole) at('peephole', 0, S.peephole, 'Look out', 1.6, 1.1);
    at('intercom', 0, S.intercom, c.ic ? 'Answer' : 'Talk to the porch', 2);
  }
  choose(list) {
    const me = this.me, ey = this.eyeY, cp = Math.cos(me.pitch), f = forward(me.yaw), dx = f.x * cp, dy = Math.sin(me.pitch), dz = f.z * cp;
    let best = null, score = 1e9;
    for (const t of list) {
      const x = t.x - me.x, y = t.y - ey, z = t.z - me.z, d = Math.hypot(x, y, z) || 0.01, a = Math.acos(clamp((x * dx + y * dy + z * dz) / d, -1, 1));
      const wide = (0.3 + 0.35 / Math.max(0.6, d)) * t.ease; if (a > wide) continue;
      const v = a / t.ease + d * 0.05; if (v < score) { score = v; best = t; }
    }
    this.target = best;
  }

  press(name) {
    const me = this.me, t = this.target;
    if (!me.dead && this.satchel.press(name)) return;
    if (name === 'use') {
      if (this.wearing) { if (t) this.act({ a: 'use', k: t.k }); return; }
      if (me.dead && !this.day) return this.act({ a: 'help' });
      if (!t || t.idle) return;
      if (t.k === 'shop') { this.shopped = performance.now(); this.sound.play('clip', { x: t.x, z: t.z, l: 0, gain: 0.6 }); return this.act({ a: 'buy', k: UPGRADES[t.id].k }); }
      if (t.k === 'ready') { if (performance.now() - (this.shopped || 0) < 700) return; this.sound.play('clip', { x: t.x, z: t.z, l: 0, gain: 0.5 }); return this.act({ a: 'ready' }); }      // a second press at the shop must never start the night
      if (t.k === 'glass') { this.sound.play('clip', { x: t.x, z: t.z, l: 0 }); return this.act({ a: 'colour', c: t.id }); }
      if (t.k === 'crate' && this.day) return this.act({ a: 'sell' });
      if (t.k === 'ledger') return this.ui.openLedger(true);
      if (t.k === 'camera') { this.cam = (this.cam + 1) % CAMERAS.length; return this.sound.play('lever', { x: t.x, z: t.z, l: 0 }); }
      if (t.k === 'peephole') { this.peeping = true; return; }
      if (t.k === 'item') { const it = this.things.get(t.id); if (it && !it.pi) { this.view.thing({ ...it, st: 1 }); this.things.set(t.id, { ...it, st: 1 }); } }   // gone from sight at once; put back if somebody else had it
      return this.act({ a: 'use', k: t.k, id: t.id, ...(t.k === 'give' ? { it: this.satchel.held } : {}) });
    }
    if (name === 'wave') return this.act({ a: 'wave' });
    if (me.dead) return;
    if (name === 'torch' && !this.day) { if (this.w?.me?.hv) return this.ui.say('Your hands are full.'); me.torch = !me.torch; this.sound.play('clip', { gain: 0.5 }); }
    if (name === 'drop') this.act({ a: 'drop' });
    if (name === 'flare') this.flareHeld = performance.now();
  }
  release(name) {
    this.satchel.release(name);
    if (name === 'use') { this.peeping = false; if (!this.me.dead) this.act({ a: 'rel' }); }
    if (name === 'flare' && this.flareHeld !== null) { const t = (performance.now() - this.flareHeld) / 1000; this.flareHeld = null; if (!this.me.dead && this.w?.me?.fl > 0) this.act({ a: 'flare', pow: t < 0.22 ? 0 : clamp(t / 1.2, 0.15, 1) }); else if (!this.me.dead && !this.day) this.ui.say('No flares left.'); }
  }
  gearList() { const g = this.w?.me?.gear || {}, out = []; if (this.upgrades.rope) out.push('rope'); if (g.wedge) out.push('wedge'); for (const k of ['flareGun', 'mirror', 'decoy']) if (g[k]) out.push(k); return out.slice(0, 4); }
  click() {
    if (this.wearing) return this.act({ a: 'say', n: this.myN, id: this.clip?.n === this.myN ? this.clip.id : undefined });
    if (this.me.dead) return this.act({ a: 'trick', k: this.trick, n: this.clip?.n, id: this.clip?.id });
    if (this.satchel.open) return this.satchel.click();
    const g = this.gearList(); if (this.gear && g.includes(this.gear)) this.act({ a: 'gear', k: this.gear }); else this.satchel.click();
  }

  // --- small frights that live only on this screen ------------------------
  runScares(dt, s) {
    const me = this.me, F = this.scareFigure, looking = (x, z, c = 0.55) => Math.abs(angleDiff(me.yaw, yawTo(me.x, me.z, x, z))) < c;
    if (F) {
      F.t -= dt; const see = looking(F.x, F.z) && !wallsBetween(this.town, me.x, me.z, F.x, F.z);
      if (see) F.seen += dt; else if (F.seen > 0.25) {
        F.seen = 0; F.step++; F.d *= 0.62; const f = forward(me.yaw + Math.PI + (Math.random() - 0.5) * 0.7);
        F.x = me.x + f.x * F.d; F.z = me.z + f.z * F.d;
      }
      const over = F.step >= 3 || F.t <= 0 || dist(me.x, me.z, F.x, F.z) < 2 || this.inside;
      this.view.scare('figure', { x: F.x, z: F.z, yaw: yawTo(F.x, F.z, me.x, me.z), on: over ? 0 : 1 }); if (over) this.scareFigure = null;
    }
    const B = this.ownBody;
    if (B) { const see = looking(B.x, B.z, 0.9) && dist(me.x, me.z, B.x, B.z) < 14; if (see) B.seen = true; if ((B.seen && !see) || dist(me.x, me.z, B.x, B.z) > 45) { this.view.scare('ownBody', { x: B.x, z: B.z, on: 0 }); this.ownBody = null; } }
    if (this.perks.includes('nightEyes') && !me.dead) { for (const p of s.ppl) if (p.t && dist(p.x, p.z, me.x, me.z) < 9 && looking(p.x, p.z, 0.4) && Math.abs(angleDiff(p.y, yawTo(p.x, p.z, me.x, me.z))) < 0.3 && !(this.blind > performance.now())) { this.blind = performance.now() + 9000; this.view.scare('flash', { k: 'blind' }); } }
  }

  // --- ears ---------------------------------------------------------------
  // How far into the tape we are, or null. The host's word, carried on by our own clock between updates.
  tapeAt() { const w = this.w; if (w?.tp == null) return null; const t = w.tp + (performance.now() - w.at) / 1000; return t - w.tp > 1.2 || t >= TAPE.len ? null : t; }
  hearTape(dt, s) {
    const me = this.me, t = this.tapeAt(), d = Math.hypot(TABLE.tape.x - me.x, TABLE.tape.z - me.z);
    // It gets out of the way of anybody talking.
    const talk = this.voice?.level > 0 && !me.dead || s.ppl.some(p => p.v > 0 && dist(p.x, p.z, me.x, me.z) < 14); this.duck = lerp(this.duck ?? 1, talk ? 0.32 : 1, clamp(dt * (talk ? 9 : 1.6), 0, 1));
    this.sound.tape(t, TABLE.tape, this.duck); this.ui.sub(t !== null && me.l === 0 && d < 11 ? TAPE.lines.find(l => t >= l[0] - 0.1 && t < l[1] + 0.35)?.[2] : '');
  }
  listen(dt, s, w) {
    const me = this.me, ey = me.dead && !this.wearing ? me.y : me.l * 3 + me.eye, V = this.voice, c = this.cab;
    this.sound.listen(me.x, ey, me.z, me.yaw); V?.listen(me.x, ey, me.z, me.yaw);
    for (const p of s.ppl) {
      const st = this.steps.get(p.n) || { x: p.x, z: p.z, d: 0 }, d = dist(p.x, p.z, st.x, st.z);
      st.d = d > 3 ? 0 : st.d + d; st.x = p.x; st.z = p.z; if (st.d > 1.45) { st.d = 0; if (dist(p.x, p.z, me.x, me.z) < 22) this.footstep(p.x, p.z, p.l, p.c ? 0.15 : 0.5); } this.steps.set(p.n, st);
    }
    V?.wire(c?.ic && !me.dead ? this.speaker() : 0);
    this.hearTape(dt, s);
    if (V) for (const m of this.crew) {
      if (m.id === this.id || !m.conn) continue;
      const p = s.ppl.find(q => q.n === m.n), radio = !me.dead && w.rd && (w.ra || []).includes(m.n), bad = !!m.bad;
      if (radio && !(p && dist(p.x, p.z, me.x, me.z) < 6)) { V.place(m.id, { x: me.x, y: ey, z: me.z, gain: 1, muffle: 0, radio: 1, bad }); continue; }
      if (!p) { V.place(m.id, { x: me.x, y: ey, z: me.z, gain: 0, muffle: 0, radio: 0 }); continue; }
      const them = p.l === 0 && inCabin(p.x, p.z), out = them ? me : p, inn = them ? p : me;
      if (c?.ic && !me.dead && them !== this.inside && dist(out.x, out.z, DOOR_OUT.x, DOOR_OUT.z) < 3.2 && dist(inn.x, inn.z, STATIONS.intercom.x, 5.4) < 5) { V.place(m.id, { x: STATIONS.intercom.x, y: 1.4, z: 5.8, gain: this.speaker(), muffle: 0, radio: 2 }); continue; }      // the same speaker The Guest's copies come out of
      V.place(m.id, { x: p.x, y: p.l * 3 + (p.c ? 1 : 1.55), z: p.z, gain: 1, muffle: me.dead ? 0 : this.muffle(p.x, p.z, p.l), radio: 0 });
    }
    if (c) {
      const ring = c.prob.some(q => q.k === 'phone'); this.loop('phone', ring ? 'phone' : null, STATIONS.phone);
      this.loop('gen', c.lit && !this.day ? 'generator' : null, STATIONS.generator); this.loop('fence', c.on.fence ? 'fence' : null, { x: 12, z: 0 });
    } else for (const k of ['phone', 'gen', 'fence']) this.loop(k, null);
    if (!this.day && this.town.traps.some(t => t.kind === 'music')) for (const t of this.town.traps) if (t.kind === 'music' && !this.perks.includes('quickHands')) this.loop('t' + t.id, !t.done && (this.things.get('t' + t.id)?.f ?? 0) === 0 && dist(t.x, t.z, me.x, me.z) < 12 ? 'tick' : null, t);
    // The places people steer by, each on its own clock (src/sim/places.js), the same one the drawing swings by.
    for (const e of murmurs(this.town, this.day ? 1e9 : me.x, me.z, me.l)) if (e.loop) this.loop(e.id, e.near ? e.loop : null, e); else this.sound.play(e.kind, e);
    const L = s.mon.filter(m => m.k === 'L').map(m => dist(m.x, m.z, me.x, me.z)).sort((a, b) => a - b)[0] ?? 99;
    this.sound.ambient({ hour: w.h, day: this.day, inside: me.l < 0 ? 1 : this.inside || houseAt(this.town, me.x, me.z) ? 1 : 0, fuel: c?.tank ?? 1, ghost: me.dead && !this.wearing && !this.day, steam: c?.steam || 0, heart: w.me?.gut ? 1 : L < 9 ? 0.7 : c?.bulb != null && this.inside ? 0.6 * (1 - c.bulb) : 0, breath: clamp(1 - me.wind / CONFIG.player.sprintSeconds, 0, 1), tension: clamp((w.h - 1) / 2, 0, 1) });
  }

  // How this player's next recorded clip should be labelled.
  tagNow() {
    const me = this.me;
    if (me.l === 0 && !this.inside && dist(me.x, me.z, DOOR_OUT.x, DOOR_OUT.z) < 3) return 'intercom';
    if (this.keys.has('radio')) return 'radio';
    if (this.voice?.level >= 3) return 'loud';
    if (!this.day && Math.hypot(me.x, me.z) > 55 && !(this.w?.ppl || []).some(p => dist(p.x, p.z, me.x, me.z) < 14)) return 'lost';
    return 'normal';
  }
}
