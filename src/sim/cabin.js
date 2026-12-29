// The cabin: power, the things that go wrong, and the attacks after 3:00.
import { CONFIG } from '../config.js';
import { TUNE, SYSTEMS } from '../tuning.js';
import { dist, clamp, lerp } from '../rng.js';
import { STATIONS, LEVERS, SPOTS, inCabin, inPanic, setEdge } from './town.js';
import { round } from './game.js';
import { TAPE } from '../tape.js';


export const cabinRules = {
  resetCabin() {
    this.cab = {
      on: { beacon: true, radio: true, map: true, cameras: false, fence: false }, wait: {}, tank: CONFIG.keeper.tankSeconds, cans: CONFIG.keeper.fuelCans,
      stuck: null, problems: [], next: 35, weak: new Set(), cut: 0, dark: 0, steam: 0, beaconCut: 0, dots: [], lit: true, cup: 0, last: null,
      panic: { left: TUNE.panicSeconds, on: false, used: false }, breaker: null, dog: 0, dogAt: this.r.range(...TUNE.dog.nothingEvery), fenced: new Map()
    };
    this.attacks = []; this.intruders = [];
  },
  // The tape recorder on the table. One machine, so everybody hears the same part at the same moment.
  pressTape(p) {
    const s = STATIONS.tape;
    if (p.l !== 0 || dist(p.x, p.z, s.x, s.z) > 3.6 || !(this.phase === 'day' || (this.phase === 'night' && !this.paused && p.alive && !p.stun && !p.snare))) return;
    this.tape = this.tape ? null : { t: 0 }; this.sound('lever', s.x, s.z, 0);
  },
  tickTape(dt) {
    if (this.tape && (this.tape.t += dt) >= TAPE.len) { this.tape = null; this.taped = true; }
    // On the first night it starts by itself, once everybody is standing in the cabin.
    if (this.taped || this.tape || this.phase !== 'night' || this.night !== 1) return;
    const since = this.time - CONFIG.time.startHour * CONFIG.time.hourSeconds;
    if (since > 10 || (since > 2.5 && this.living.every(p => !p.conn || p.ack === p.q))) { this.tape = { t: 0 }; this.taped = true; this.sound('lever', STATIONS.tape.x, STATIONS.tape.z, 0); }
  },
  units() { return CONFIG.keeper.power + (this.week.upgrades.generator || 0); },
  get powered() { return this.cab.tank > 0 && this.cab.cut <= 0; },
  // Working alone, an empty cabin looks after its own beacon, radio and map.
  get minding() { return this.solo && !this.home.length; },
  works(k) {
    if (this.phase !== 'night') return false;
    if (k === 'beacon' && this.cab.beaconCut > 0) return false;
    if (this.minding && this.cab.cut <= 0 && (k === 'beacon' || k === 'radio' || k === 'map')) return true;
    return this.powered && this.cab.on[k] && this.cab.stuck !== k;
  },
  cutPower(seconds) { this.cab.cut = Math.max(this.cab.cut, seconds); this.sound('poweroff', 5, -3, 0); },
  problem(k) { return this.cab.problems.find(q => q.k === k); },
  fixed(q) { this.cab.problems = this.cab.problems.filter(o => o !== q); },

  useCabin(p, k, id) {
    const c = this.cab, s = k === 'lever' ? LEVERS.find(l => l.k === id) : k === 'spot' ? { x: SPOTS[id]?.ix, z: SPOTS[id]?.iz } : k === 'switch' ? STATIONS.breaker : STATIONS[k];
    if (!s || !this.near(p, s.x, s.z)) return;
    if (k !== 'intercomOut' && !inCabin(p.x, p.z)) return;
    switch (k) {
      case 'crate': return this.bank(p);
      case 'lever':
        if (c.wait[id]) return;
        if (!c.on[id] && SYSTEMS.filter(x => c.on[x] || c.wait[x]).length >= this.units()) return this.sound('buzz', s.x, s.z, 0);
        c.wait[id] = TUNE.power.switchSeconds; c.to = { ...c.to, [id]: !c.on[id] };
        return this.sound('lever', s.x, s.z, 0);
      case 'cans':
        if (p.heavy || p.body || p.can) return;
        if (c.cans <= 0) return this.say(p, 'That was the last of the fuel.');
        c.cans--; p.can = true; p.torch = false; return this.sound('take', s.x, s.z, 0);
      case 'generator':
        if (!p.can) return this.say(p, c.tank > CONFIG.keeper.tankSeconds * 0.9 ? 'Full.' : 'It needs a can of fuel.');
        return this.startHold(p, k, 0, 6, () => { p.can = false; const was = c.tank; c.tank = Math.min(CONFIG.keeper.tankSeconds * 1.2, Math.max(0, c.tank) + CONFIG.keeper.tankSeconds); if (was <= 0) this.sound('poweron', 5, -3, 0); const q = this.problem('fuel'); if (q) this.fixed(q); }, { beat: 'pour', every: 1.5 });
      case 'switch': {
        const b = c.breaker, i = id | 0;
        if (!b || i < 0 || i > 3) return;
        b.have[i] = !b.have[i]; this.sound('lever', s.x, s.z, 0);
        if (b.have.every((v, j) => v === b.want[j])) { c.breaker = null; c.stuck = null; const q = this.problem('breaker'); if (q) this.fixed(q); this.sound('poweron', s.x, s.z, 0); }
        return;
      }
      case 'spot': return this.useSpot(p, id);
      case 'fire': { const q = this.problem('chimney'); this.sound('log', s.x, s.z, 0); if (q) { this.fixed(q); this.sound('groan', s.x, s.z, 0); } return; }
      case 'phone': {
        const q = this.problem('phone'); if (!q) return;
        this.fixed(q); this.sound('answer', s.x, s.z, 0);
        if (this.r.chance(0.5) && this.list.length) this.playClip(this.r.pick(this.list).n, s.x, s.z, ['normal', 'loud'], { rough: 0.4, at: 'phone' });
        return;
      }
      case 'valve': return this.startHold(p, k, 0, 3, () => { const q = this.problem('boiler'); if (q) this.fixed(q); c.steam = 0; }, { beat: 'valve', every: 0.8 });
      case 'camera': return;            // choosing a camera is only on your own screen
      case 'cupboard': return this.openCupboard(p);
      case 'panic':
        if (!this.week.upgrades.panicRoom || !inPanic(p.x, p.z) || c.panic.used) return;
        c.panic.on = true; c.panic.used = true; setEdge(this.town, 4, 1, 'z', true); return this.sound('panic', s.x, s.z, 0);
      case 'intercom': case 'intercomOut': return this.pressIntercom(p, k);
    }
  },

  // One spot can have a loose board and an attack; the attack comes first.
  useSpot(p, id) {
    const a = this.attacks.find(o => o.spot === id);
    if (a) return this.startHold(p, 'spot', id, 0, null, { work: dt => { if (this.attacks.includes(a)) a.held += dt; else p.hold = null; }, share: () => a.held / a.need, beat: 'heave', every: 2.2 });
    const q = this.cab.problems.find(o => o.k === 'board' && o.spot === id);
    if (q || this.cab.weak.has(id)) return this.startHold(p, 'board', id, 5, () => { if (q) this.fixed(q); this.cab.weak.delete(id); }, { beat: 'hammer', every: 0.7 });
    if (id === 'gen') return this.useCabin(p, 'generator');
  },

  tickCabin(dt) {
    const c = this.cab, home = this.home, minding = this.minding;
    for (const k of Object.keys(c.wait)) if ((c.wait[k] -= dt) <= 0) { delete c.wait[k]; c.on[k] = c.to[k]; }
    if (!minding && SYSTEMS.some(k => c.on[k])) {
      const was = c.tank; c.tank = Math.max(0, c.tank - dt);
      if (was > 0 && c.tank <= 0) this.sound('poweroff', 5, -3, 0);
      if (c.tank < CONFIG.keeper.tankSeconds * 0.22 && !this.problem('fuel') && home.length) c.problems.push({ k: 'fuel', t: 0 });
    }
    if (c.cut > 0 && (c.cut -= dt) <= 0 && c.tank > 0) this.sound('poweron', 5, -3, 0);
    for (const k of ['dark', 'steam', 'beaconCut', 'cup']) c[k] = Math.max(0, c[k] - dt);
    c.dots = c.dots.filter(d => (d.t -= dt) > 0);
    if (c.panic.on && (c.panic.left -= dt) <= 0) { c.panic.on = false; setEdge(this.town, 4, 1, 'z', false); this.sound('door', 4, 1.5, 0); }

    // Something new to worry about, faster on later nights.
    if (home.length) c.next -= dt;
    if (c.next <= 0) {
      const [slow, fast] = CONFIG.keeper.problemEvery;
      c.next = lerp(slow, fast, (this.night - 1) / 6) * this.r.range(0.85, 1.15);
      if (this.hour >= CONFIG.time.knock || c.problems.length < 2) this.startProblem();
    }
    for (const q of [...c.problems]) {
      q.t += dt;
      if (q.k === 'phone') { q.ring = (q.ring || 0) - dt; if (q.ring <= 0) { q.ring = 2; this.noise(STATIONS.phone.x, STATIONS.phone.z, 80, null, true); } }
      if (q.k !== 'fuel' && q.t >= CONFIG.keeper.ignoreLimit && !q.late) this.problemWon(q);
    }

    if (this.works('fence')) for (const p of this.living) {
      const m = Math.max(Math.abs(p.x), Math.abs(p.z)), side = m > TUNE.fence.radius, was = c.fenced.get(p.id);
      if (was !== undefined && was !== side && p.stun <= 0 && p.l === 0) { p.stun = 1.4; this.priv(p, 'shock'); this.sound('shock', p.x, p.z, 15, 0, p); }
      c.fenced.set(p.id, side);
    } else c.fenced.clear();

    c.dog = Math.max(0, c.dog - dt);
    if (this.week.upgrades.dog && (c.dogAt -= dt) <= 0) { c.dogAt = this.r.range(...TUNE.dog.nothingEvery); this.bark(); }
    this.tickSiege(dt);
  },
  bark() { this.cab.dog = 3; this.sound('bark', 2, 3.4, 20); },

  startProblem(kind) {
    const c = this.cab, have = new Set(c.problems.map(q => q.k));
    let options = ['breaker', 'board', 'chimney', 'phone', 'boiler'].filter(k => !have.has(k) && !(k === 'breaker' && c.breaker));
    if (options.length > 1) options = options.filter(k => k !== c.last);
    const k = kind || this.r.pick(options);
    if (!k) return;
    c.last = k;
    const q = { k, t: 0 };
    if (k === 'board') { q.spot = this.r.pick(['w0', 'w1', 'w2', 'w3'].filter(s => !c.weak.has(s))); if (!q.spot) return; this.sound('crack', SPOTS[q.spot].x, SPOTS[q.spot].z, 0); }
    if (k === 'breaker') { const want = [0, 1, 2, 3].map(() => this.r.chance(0.5)); c.breaker = { want, have: want.map(v => !v && this.r.chance(0.5) ? !v : v) }; const i = this.r.int(4); c.breaker.have[i] = !want[i]; this.sound('breaker', 0, -4, 0); }
    if (k === 'chimney') this.sound('climb', STATIONS.fire.x, STATIONS.fire.z, 0);
    c.problems.push(q);
  },
  problemWon(q) {
    const c = this.cab; q.late = true;
    if (q.k === 'breaker') { const on = SYSTEMS.filter(k => c.on[k]); c.stuck = this.r.pick(on.length ? on : SYSTEMS); this.sound('poweroff', 0, -4, 0); return; }
    this.fixed(q);
    if (q.k === 'board') { c.weak.add(q.spot); this.sound('crack', SPOTS[q.spot].x, SPOTS[q.spot].z, 0); }
    if (q.k === 'chimney') { c.dark = 25; this.sound('gasp', STATIONS.fire.x, STATIONS.fire.z, 0); this.sound('poweroff', 0, 3, 0); }
    if (q.k === 'boiler') { c.steam = 60; this.sound('burst', STATIONS.valve.x, STATIONS.valve.z, 15); }
  },

  // --- after 3:00 ---------------------------------------------------------
  startAttack(spot) {
    const weak = this.cab.weak.has(spot), t = TUNE.siege;
    const need = CONFIG.siege.holdSeconds * (spot === 'door' && this.week.upgrades.steelDoor ? t.steelHold : 1);
    if (this.attacks.some(a => a.spot === spot)) return;
    this.attacks.push({ spot, held: 0, need, left: (weak ? t.weakDeadline : t.deadline) + (this.works('fence') ? t.fenceBonus : 0), bang: 0 });
  },
  tickSiege(dt) {
    const open = () => Object.keys(SPOTS).filter(s => !this.attacks.some(a => a.spot === s));
    CONFIG.siege.attacksAt.forEach((h, i) => this.once('attack' + i, h, () => this.startAttack(this.r.pick(open()))));
    this.once('attack5', CONFIG.time.lastAttack, () => { this.startAttack(this.r.pick(open())); this.startAttack(this.r.pick(open())); });
    for (const a of [...this.attacks]) {
      const s = SPOTS[a.spot];
      a.left -= dt; a.bang -= dt;
      if (a.bang <= 0) { a.bang = this.r.range(1.4, 2.8); this.sound('bang', s.x, s.z, 0); }
      if (a.held >= a.need) { this.attacks = this.attacks.filter(o => o !== a); this.sound('groan', s.ox, s.oz, 0); }
      else if (a.left <= 0) {
        this.attacks = this.attacks.filter(o => o !== a);
        this.sound('burst', s.x, s.z, 30);
        this.cab.weak.add(a.spot);
        if (a.spot === 'gen') this.cutPower(20);
        if (this.home.length) this.intruders.push({ x: s.ix, z: s.iz, yaw: 0, t: CONFIG.siege.monsterInside, k: 'L', a: 1, id: 'in' + a.spot });
      }
    }
    for (const m of [...this.intruders]) {
      m.t -= dt; m.cool = Math.max(0, (m.cool || 0) - dt);
      // It hunts by ear like the one outside, so holding still can save you.
      const heard = this.home.filter(p => p.quiet < 1.2 && !this.safeInPanic(p)).sort((a, b) => dist(a.x, a.z, m.x, m.z) - dist(b.x, b.z, m.x, m.z))[0];
      if (heard) m.to = { x: heard.x, z: heard.z };
      if (!m.to || dist(m.x, m.z, m.to.x, m.to.z) < 0.6) m.to = { x: this.r.range(-6, 6), z: this.r.range(-5, 5) };
      this.follow(m, m.to.x, m.to.z, m.cool > 0 ? 1 : 3.4, dt, { cabin: true });
      m.a = heard ? 1 : 0;
      if (heard && m.cool <= 0 && dist(heard.x, heard.z, m.x, m.z) < 1.3) { this.strike(heard, 'intruder'); m.cool = 6; m.a = 2; }
      if (m.t <= 0) { this.intruders = this.intruders.filter(o => o !== m); this.sound('clicks', m.x, m.z, 0); }
    }
  },
  safeInPanic(p) { return this.cab.panic.on && inPanic(p.x, p.z); },

  // --- what the cabin looks like to somebody in it ------------------------
  cabinView(p, ghost) {
    const c = this.cab, on = {}, near = ghost || inCabin(p.x, p.z);
    for (const k of SYSTEMS) on[k] = this.works(k) ? 1 : 0;
    const v = { on, lit: (this.powered || this.minding) && c.dark <= 0 ? 1 : 0, tank: round(clamp(c.tank / CONFIG.keeper.tankSeconds, 0, 1)), cans: c.cans, prob: c.problems.map(q => ({ k: q.k, s: q.spot })), bulb: this.bulb(), ic: this.visit ? 1 : 0,
      weak: [...c.weak], atk: this.attacks.map(a => ({ s: a.spot, p: round(a.held / a.need) })), steam: c.steam > 0 ? 1 : 0, dots: null, cams: on.cameras, dog: this.week.upgrades.dog ? (c.dog > 0 ? 2 : 1) : 0,
      cup: c.cup > 0 ? 1 : 0, pan: c.panic.on ? round(c.panic.left / TUNE.panicSeconds) : 0, pu: c.panic.used ? 1 : 0, br: c.breaker ? c.breaker.have.map(Number) : null, bw: c.breaker ? c.breaker.want.map(Number) : null, pile: this.pile.length, val: this.pile.reduce((s, l) => s + l.value, 0), units: this.units() };
    if (near && on.map && !(c.steam > 0 && !ghost)) v.dots = this.dots();
    return v;
  },
  dots() {
    const d = this.living.filter(p => p.l === 0).map(p => [p.x, p.z]);
    const g = this.guest;
    for (const p of this.players.values()) if (!p.alive && p.dot && !p.visitor && g.n !== p.n) d.push([p.dot.x, p.dot.z]);
    if (g.here) d.push([g.x, g.z]);      // at the door it is a dot like anybody else
    for (const m of this.monsters) if (m.k !== 'T' && !m.hidden) d.push([m.x, m.z]);
    for (const f of this.cab.dots) d.push([f.x, f.z]);
    return d.map(([x, z]) => [Math.round(x), Math.round(z)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
};
