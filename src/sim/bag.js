// The bag: how much fits, what is in your hand, handing things over, and the loot that causes trouble.
// A thing in the hand never leaves p.bag, so it can't be in two places or none.
import { TUNE } from '../tuning.js';
import { dist, clamp, lerp } from '../rng.js';
import { inCabin, wallsBetween } from './town.js';
import { sizeOf, oddOf } from './goods.js';

const B = TUNE.bag, PLAIN = ['pocket watch', 'silver spoons', 'camera', 'music tin', 'brass compass', 'perfume bottle', 'hip flask', 'opera glasses', 'candlestick', 'china dog', 'snow globe', 'jar of coins'];

export const bagRules = {
  load(ids) { return ids.reduce((n, id) => n + sizeOf(this.things.get(id)?.name), 0); },
  inHand(p) { return !p.heavy && !p.body && !p.can && p.bag.includes(p.held) ? p.held : null; },
  bagFull(p, it, them = 'Your') {
    const left = this.room(p) - this.load(p.bag);
    return sizeOf(it.name) <= left ? '' : left > 0 ? them + ' bag has one space left, and that takes two.' : them + ' bag is full.';
  },
  // Into the hand, or back in the bag.
  holdThing(p, id) {
    if (p.heavy || p.body || p.can) return this.say(p, 'Your hands are full.');
    if (id == null || id === p.held || !p.bag.includes(id)) p.held = null; else p.held = id;
    this.sound('take', p.x, p.z, 0, p.l);
  },
  // Hitting whatever is in your hand. It only helps with one of them.
  smack(p) {
    const it = this.things.get(this.inHand(p)); if (!it || oddOf(it.name) !== 'clock') return;
    this.sound('smack', p.x, p.z, 3, p.l, p); this.windClock(it);
  },
  windClock(it) { it.t = this.r.range(...B.clock.every); it.ring = 0; },

  // --- handing over -------------------------------------------------------
  // One step: out of one bag and into the other. The Guest takes things exactly as a person would.
  // `which` is what they meant to give, in case something was put in their hand on the way.
  giveTo(p, n, which) {
    const id = which && this.inHand(p) && p.bag.includes(which) ? which : this.inHand(p), it = this.things.get(id), g = this.guest; if (!it) return;
    const q = this.byN(n), real = q?.alive && q.conn && q !== p ? q : null, fake = !real && g.seen && g.n === n && n && !(g.exposed > 0) ? g : null, to = real || fake;
    if (!to || !this.near(p, to.x, to.z, to.l || 0, B.giveReach) || !p.bag.includes(id) || (p.l === 0 && wallsBetween(this.town, p.x, p.z, to.x, to.z))) return;
    const name = this.byN(n).name, full = fake ? this.guestFull(it, name + "'s") : this.bagFull(real, it, name + "'s");
    if (full) return this.say(p, full);
    p.bag.splice(p.bag.indexOf(id), 1); if (p.held === id) p.held = null;
    if (real) { real.bag.push(id); if (!this.inHand(real) && !real.heavy && !real.body && !real.can) real.held = id; it.by = [real.id]; this.say(real, p.name + ' gives you the ' + it.name + '.'); }
    else { g.loot.push(id); g.bag = true; if (!this.guestHand()) { g.held = id; g.heldT = this.r.range(8, 40); } it.by = ['guest']; }
    this.touch(it); this.sound('take', to.x, to.z, 3, to.l || 0, p);
  },
  guestFull(it, whose) { const g = this.guest, left = 4 - g.stuffed - this.load(g.loot); return sizeOf(it.name) <= left ? '' : left > 0 ? whose + ' bag has one space left, and that takes two.' : whose + ' bag is full.'; },
  // What it carries in its hand: what it was given, or something ordinary. People do that too.
  guestDress(g) { g.stuffed = g.bag ? this.r.int(4) : 0; g.show = null; g.heldT = this.r.range(5, 40); },
  guestHand() {
    const g = this.guest; if (!g.bag || g.exposed > 0) return 0;
    return this.things.get(g.held)?.name || g.show || 0;
  },
  guestDrops() {
    const g = this.guest;
    g.loot.forEach((id, i) => this.put(this.things.get(id), g.x + Math.sin(i * 2.1) * 0.6, g.z + Math.cos(i * 2.1) * 0.6, 0)); g.loot = []; g.held = g.show = null;
  },

  // --- things with something wrong with them ------------------------------
  tickBag(dt) {
    const g = this.guest;
    for (const p of this.living) {
      p.dim = Math.max(0, (p.dim || 0) - dt); if (!p.conn) continue;
      const hand = this.inHand(p), porch = this.visit && this.onPorch(p);
      for (const id of [...p.bag]) this.trouble(this.things.get(id), { p, who: p, x: p.x, z: p.z, l: p.l, hand: id === hand, speed: p.speed, light: p.torch, still: p.crouch || p.quiet > 2, porch }, dt);
      if (p.dim > 0) p.torch = false;
    }
    if (g.n) {
      g.pace = lerp(g.pace || 0, dt > 0 ? dist(g.x, g.z, g.wasX ?? g.x, g.wasZ ?? g.z) / dt : 0, Math.min(1, dt * 4)); g.wasX = g.x; g.wasZ = g.z; g.dim = Math.max(0, (g.dim || 0) - dt);
      if ((g.heldT -= dt) <= 0) { g.heldT = this.r.range(12, 60); g.show = !g.held && !g.show && g.bag && g.stuffed && this.r.chance(0.6) ? this.r.pick(PLAIN) : null; if (sizeOf(g.show) > g.stuffed) g.show = null; g.held = null; }
      for (const id of [...g.loot]) this.trouble(this.things.get(id), { g, who: null, x: g.x, z: g.z, l: 0, hand: id === g.held, speed: Math.min(g.pace, 12), light: g.torch, still: false, porch: g.atDoor }, dt);
    }
    // Put down, a clock keeps going, and an egg goes cold.
    for (const it of this.things.values()) if (it.k === 'item' && it.st === 0 && it.woke) {
      const odd = oddOf(it.name);
      if (odd === 'clock') this.trouble(it, { who: null, x: it.x, z: it.z, l: it.l, speed: 0 }, dt);
      else if (odd === 'egg') { it.age = Math.max(0, it.age - dt * 1.5); this.eggWorth(it); it.mood = it.age > B.egg.ripe * B.egg.cracks ? 1 : 0; }
      else { it.t = 0; it.mood = 0; it.fill = 0; }
    }
  },
  // Small noises stay on their own side of the cabin wall, so a ticking bag never proves who is at the door.
  small(k, c, reach) {
    const home = c.l === 0 && inCabin(c.x, c.z);
    for (const q of this.players.values()) if (q.conn && dist(q.x, q.z, c.x, c.z) <= reach && (!q.alive || (q.l === c.l && (q.l !== 0 || inCabin(q.x, q.z) === home)))) this.send(q.id, { t: 'event', e: 'snd', k, x: +c.x.toFixed(2), z: +c.z.toFixed(2), l: c.l });
  },
  eggWorth(it) { it.value = Math.max(1, Math.round(it.base * lerp(1, B.egg.best, clamp(it.age / B.egg.ripe, 0, 1)))); },
  spoil(it, name, value) { it.name = name; it.value = value; it.mood = 0; it.woke = false; this.touch(it); },
  crackVase(it, c, quiet) { this.spoil(it, 'broken vase', Math.max(1, Math.round(it.value * B.vase.left))); if (!quiet) this.sound('chinabreak', c.x, c.z, B.vase.noise, c.l, c.who || null); },
  // Knocked about: hit, dropped through a floor, hung up by the ankle.
  jolt(p, quiet = false) { for (const id of p.bag) { const it = this.things.get(id); if (oddOf(it.name) === 'vase') this.crackVase(it, { x: p.x, z: p.z, l: p.l, who: p }, quiet); } },

  trouble(it, c, dt) {
    const odd = it && oddOf(it.name); if (!odd) return;
    if (!it.woke) { it.woke = true; it.mood = 0; it.t = 0; it.base = it.value; it.age = 0; it.fill = 0; if (odd === 'clock') this.windClock(it); if (odd === 'doll') it.t = this.r.range(...B.doll.every); }
    // At the door while somebody is being let in or not, everything in every bag behaves. Otherwise it would prove who has it.
    if (c.porch && odd !== 'clock' && odd !== 'doll') { it.mood = 0; if (odd === 'vase') it.t = 0; return; }
    if (odd === 'clock') {
      if (it.ring > 0 && c.porch) return this.windClock(it);
      if (it.ring > 0) {
        it.mood = 2; it.ring -= dt; it.beat -= dt;
        if (it.beat <= 0) { it.beat = 1; this.sound('alarm', c.x, c.z, B.clock.noise, c.l, c.who); }
        if (it.ring <= 0 || (c.g && it.ring < it.hush)) this.windClock(it);
        return;
      }
      if (c.porch && it.t < 3) it.t = 3; else it.t -= dt;
      it.mood = it.t < B.clock.fast ? 1 : 0; it.beat = (it.beat || 0) - dt;
      if (it.beat <= 0) { it.beat = it.mood ? 0.36 : 1; this.small('clocktick', c, 8); }
      if (it.t <= 0) { it.ring = B.clock.rings; it.beat = 0; it.hush = B.clock.rings - this.r.range(2, 6); }
    } else if (odd === 'vase') {
      const run = c.speed > 4.2; it.t = run ? it.t + dt : Math.max(0, it.t - dt * 0.8); it.mood = it.t > 0.25 ? 1 : 0; it.beat = (it.beat || 0) - dt;
      if (run && it.beat <= 0) { it.beat = 0.45; this.small('clink', c, 9); }
      if (it.t > B.vase.run) this.crackVase(it, c);
    } else if (odd === 'doll') {
      // It wants to be held. In the bag it bides its time, and it can tell when you are trying to be quiet.
      if (c.hand) { it.t = Math.max(it.t, B.doll.every[0]); it.mood = 0; return; }
      const near = !c.g && c.l === 0 && this.monsters.some(m => m.k === 'L' && dist(m.x, m.z, c.x, c.z) < B.doll.near), was = it.t;
      it.t -= dt * (near && c.still ? 3 : near || c.still ? 1.6 : 1); if (c.porch && it.t < B.doll.stare + 1) it.t = B.doll.stare + 1;
      it.mood = it.t < B.doll.stare ? 1 : 0; if (it.mood && was >= B.doll.stare) this.small('dollwake', c, 7);
      if (it.t <= 0) { it.t = this.r.range(...B.doll.every); this.sound('doll', c.x, c.z, B.doll.noise, c.l, c.who); }
    } else if (odd === 'rock') {
      it.fill = clamp(it.fill + (c.light ? dt / B.rock.fills : -dt / B.rock.settles), 0, 1); it.mood = it.fill > 0.88 ? 2 : it.fill > 0.6 ? 1 : 0; it.beat = (it.beat || 0) - dt;
      if (it.mood && it.beat <= 0) { it.beat = 2.4 - it.fill * 1.6; this.small('crackle', c, 6); }
      if (it.fill >= 1) { it.fill = 0; const o = c.p || c.g; o.dim = B.rock.dark; o.torch = false; this.event('flicker', c.x, c.z, { n: o.n }, 25); }
    } else if (odd === 'egg') {
      const p0 = it.age / B.egg.ripe; it.age += dt; const q = it.age / B.egg.ripe; this.eggWorth(it); it.mood = q > 0.9 ? 2 : q > B.egg.cracks ? 1 : 0; it.beat = (it.beat || 0) - dt;
      if (q > 0.35 && it.beat <= 0) { it.beat = lerp(9, 2.2, q) * this.r.range(0.7, 1.3); this.sound('egg', c.x, c.z, lerp(...B.egg.noise, q), c.l, c.who); }
      if (p0 < 1 && q >= 1) { this.spoil(it, 'eggshell', 1); this.sound('hatch', c.x, c.z, B.egg.hatch, c.l, c.who); if (c.p) this.say(c.p, 'It has hatched. It is not in the bag.'); }
    }
  },
  // What the owner can see of it. The worth is a guess: near enough to argue over.
  bagView(p) {
    return p.bag.map(id => { const it = this.things.get(id), off = 0.85 + ((Math.imul(+id.slice(1) + 7, 2654435761) >>> 0) % 100) / 100 * 0.3, v = it.value * off; return [id, it.name, v < 8 ? Math.round(v) : Math.round(v / 5) * 5, it.mood || 0]; });
  }
};
