// Days, money, votes, perks, the sunrise report, and winning or losing the week.
import { CONFIG } from '../config.js';
import { TUNE, UPGRADES, PERKS } from '../tuning.js';
import { inCabin } from './town.js';

export const weekRules = {
  newWeek() {
    this.week = { serial: (this.week?.serial || 0) + 1, money: 0, earned: 0, upgrades: {}, colour: '#fff1d0', keeper: 0, size: 1, loot: [], crew: {} };
    this.night = 1; this.votes = new Map(); this.report = null; this.practice = false; this.pile = [];
  },
  target() { return CONFIG.money.targetPerSearcher * Math.max(1, this.week.size - 1) + TUNE.haul.value * TUNE.haul.nightsNeeded; },
  price(k) { const c = CONFIG.prices[k], have = this.week.upgrades[k] || 0; return Array.isArray(c) ? c[have] ?? null : have ? null : c; },
  get present() { return this.list.filter(p => p.conn); },

  // Everything that needs more than half the crew goes through here.
  vote(p, key) {
    const v = this.votes.get(key) || new Set();
    if (v.has(p.n)) v.delete(p.n); else v.add(p.n);
    this.votes.set(key, v);
    return this.present.filter(q => v.has(q.n)).length > this.present.length / 2;
  },

  weekAction(p, a) {
    const host = p === this.list.find(q => q.host), w = this.week;
    switch (a.a) {
      case 'start':
        if (!host) return true;
        if (this.phase === 'lobby') this.startDay(true);
        else if (this.phase === 'day' && this.present.every(q => q.ready || q === p)) this.nightfall();
        else if (this.phase === 'won' || this.phase === 'lost') { this.newWeek(); for (const q of this.list) { q.alive = true; q.perks = []; q.reviveCost = 0; } this.startDay(true); }
        return true;
      case 'practice':
        if (!host || this.phase !== 'lobby') return true;
        this.practice = true; this.night = Math.max(1, Math.min(7, a.night | 0)); w.money = Math.max(0, Math.min(9999, a.money | 0)); this.startDay(true); return true;
      case 'week': if (host && this.phase === 'lobby' && a.save) { this.loadWeek(a.save); this.sendLobby(); } return true;
      case 'debug': if (host) this.setDebug(a); return true;
    }
    if (this.phase !== 'day') return false;
    switch (a.a) {
      case 'ready': p.ready = !p.ready; if (this.present.every(q => q.ready)) this.nightfall(); break;
      case 'sell': this.sell(); break;
      case 'keeper': { const q = this.byN(a.n | 0); if (!q || !q.alive) break; for (const [k, v] of this.votes) if (k.startsWith('keeper:') && k !== 'keeper:' + q.n) v.delete(p.n); this.votes.set('keeper:' + q.n, (this.votes.get('keeper:' + q.n) || new Set()).add(p.n)); this.countKeeper(); break; }
      case 'perk': if (p.choices?.includes(a.k)) { p.perks.push(a.k); p.choices = null; this.priv(p, 'perks', { have: p.perks, pick: null }); } break;
      case 'colour': if (w.upgrades.beacon && TUNE.beaconColours.includes(a.c)) w.colour = a.c; break;
      case 'buy': {
        const u = UPGRADES.find(u => u.k === a.k), cost = u && this.price(u.k);
        if (!u || cost == null || cost === undefined) break;
        if (w.money < cost) { this.say(p, 'You cannot afford that yet.'); break; }
        if (this.vote(p, 'buy:' + u.k)) { w.money -= cost; w.upgrades[u.k] = (w.upgrades[u.k] || 0) + 1; this.votes.delete('buy:' + u.k); if (u.k === 'beacon') w.colour = TUNE.beaconColours[0]; this.all({ t: 'event', e: 'snd', k: 'sell', far: 1 }); }
        break;
      }
      case 'revive': {
        const q = this.byN(a.n | 0);
        if (!q || q.alive) break;
        // Allowed on credit: nobody should have to sit out because the crew is broke.
        if (this.vote(p, 'revive:' + q.n)) { this.votes.delete('revive:' + q.n); w.money -= q.reviveCost; this.bringBack(q); }
        break;
      }
      default: return false;
    }
    this.sendLobby();
    return true;
  },
  countKeeper() {
    const n = k => this.present.filter(q => this.votes.get('keeper:' + k)?.has(q.n)).length, able = this.living.filter(p => p.conn);
    const best = able.map(p => ({ n: p.n, v: n(p.n) })).sort((a, b) => b.v - a.v)[0];
    if (best?.v) this.week.keeper = best.n;
  },
  bringBack(q) { q.alive = true; q.reviveCost = 0; q.visitor = false; this.resetPlayer(q); this.teleport(q, -3 + q.n * 1.2, 4.2); this.priv(q, 'alive'); },
  sell() {
    const w = this.week, sum = w.loot.reduce((s, l) => s + l.value, 0);
    if (!w.loot.length) return;
    w.money += sum; w.earned += sum; w.loot = [];
    this.all({ t: 'event', e: 'snd', k: 'sell', far: 1 });
    if (w.earned >= this.target() && !this.practice) this.finish(true);
  },
  finish(won) { this.phase = won ? 'won' : 'lost'; this.all({ t: 'event', e: 'snd', k: won ? 'win' : 'lose', far: 1 }); this.sendLobby(); },
  nightfall() {
    this.sell();
    if (this.phase !== 'day') return;
    this.week.size = Math.max(this.week.size, this.present.length);
    if (!this.byN(this.week.keeper)?.alive) this.week.keeper = this.living[0]?.n || 0;
    this.startNight();
  },

  startDay(first = false) {
    this.phase = 'day'; this.left = CONFIG.time.daySeconds; this.votes = new Map(); this.hour = 0;
    this.week.size = Math.max(this.week.size, this.present.length);
    this.things.clear(); this.gone = []; this.bodies = [];
    for (const q of this.list) if (!q.conn) { this.keepCrew(); this.players.delete(q.id); }
    let i = 0;
    for (const p of this.list) {
      p.known.clear(); p.ready = false; p.choices = null;
      if (p.visitor && !p.reviveCost) p.alive = true;
      this.resetPlayer2(p);
      if (!first && p.alive && !p.wasDead) p.choices = this.r.shuffle(Object.keys(PERKS).filter(k => !p.perks.includes(k))).slice(0, 3);
      this.send(p.id, { t: 'night', seed: this.townSeed, night: this.night, upgrades: this.week.upgrades, phase: 'day' });
      this.teleport(p, -0.6 + (i++) * 0.75, 4.3);      // clear of the laptop, so the board is all in view
      this.priv(p, 'perks', { have: p.perks, pick: p.choices?.length ? p.choices : null });
      if (p.alive) this.priv(p, 'alive');
    }
    // The job goes round, unless somebody is voted in.
    const able = this.living.filter(p => p.conn).sort((a, b) => a.n - b.n), next = able.find(p => p.n > this.week.keeper) || able[0];
    this.week.keeper = next?.n || 0;
    this.keepCrew(); this.sendLobby();
    if (!this.practice) for (const p of this.list) if (p.host) this.priv(p, 'save', { week: this.saveWeek() });
  },
  resetPlayer2(p) { const alive = p.alive, cost = p.reviveCost; this.resetPlayer(p); p.alive = alive; p.reviveCost = cost; },

  tickWeek(dt) {
    this.left -= dt;
    if (this.left > 0) return;
    if (this.phase === 'sunrise') {
      if (this.night > 7) { this.sell(); if (this.phase === 'sunrise') this.finish(this.practice || this.week.earned >= this.target()); return; }
      this.startDay();
    } else this.nightfall();
  },

  sunrise(wipe) {
    const w = this.week, r = this.log;
    if (this.guest.ctrl) this.endWear();
    if (wipe) for (const p of this.list) p.wasDead = true;
    else {
      for (const t of this.things.values()) if (t.k === 'item' && (t.st === 0 || t.st === 3) && t.l === 0 && inCabin(t.x, t.z)) this.stash(t, 1);
      for (const p of this.living) {
        const share = p.l === 0 && inCabin(p.x, p.z) ? 1 : CONFIG.money.outsideAtDawn;
        for (const id of [...p.bag, p.heavy]) { const t = this.things.get(id); if (t && t.st !== 2) this.stash(t, share); }
      }
    }
    const loot = wipe ? [] : this.pile, lost = wipe ? this.pile.reduce((s, l) => s + l.value, 0) : 0;
    w.loot.push(...loot);
    for (const p of this.list) {
      p.wasDead = !p.alive;
      if (p.alive) { p.reviveCost = 0; continue; }
      if (p.visitor && !this.bodyOf(p.n)) { p.reviveCost = 0; p.wasDead = false; continue; }
      const b = this.bodyOf(p.n);
      if (b) p.reviveCost = b.state === 'home' ? CONFIG.money.reviveHome : b.state === 'taken' || wipe ? CONFIG.money.reviveTaken : CONFIG.money.reviveHome;
      p.visitor = false;
    }
    if (wipe) for (const p of this.list) if (!p.alive) { w.money -= CONFIG.money.reviveTaken; p.alive = true; p.reviveCost = 0; }
    const pool = [...this.clips].flatMap(([n, l]) => l.filter(c => c.night === this.night).map(c => ({ n, id: c.id, s: ({ lost: 3, intercom: 2.5, loud: 2, radio: 1 }[c.tag] || 0) + c.loud + c.dur * 0.3 })));
    const best = pool.sort((a, b) => b.s - a.s)[0];
    this.report = { night: this.night, wipe: !!wipe, deaths: r.deaths.map(d => ({ ...d, body: this.bodyOf(d.n)?.state })), door: r.door, ghosts: Object.entries(r.ghosts).map(([n, g]) => ({ n: +n, ...g })), clips: r.clips, best: best ? { n: best.n, id: best.id } : null,
      loot: loot.reduce((s, l) => s + l.value, 0), haul: loot.some(l => l.haul), lost };
    this.tape = null; this.phase = 'sunrise'; this.left = TUNE.sunriseSeconds; this.night++;
    for (const p of this.players.values()) { p.hold = null; p.radio = false; }
    this.all({ t: 'event', e: 'sunrise', r: this.report });
    this.sendLobby();
  },

  // --- everybody's copy of the ledger -------------------------------------
  sendLobby() {
    const w = this.week, day = this.phase !== 'night', m = {
      t: 'lobby', phase: this.phase, night: Math.min(7, this.night), money: w.money, earned: w.earned, target: this.target(), upgrades: w.upgrades, colour: w.colour, keeper: w.keeper, practice: this.practice, solo: this.solo,
      loot: w.loot, votes: Object.fromEntries([...this.votes].map(([k, v]) => [k, [...v]])), prices: Object.fromEntries(UPGRADES.map(u => [u.k, this.price(u.k)])),
      // At night this list says nothing about who is still alive.
      crew: this.list.map(p => ({ n: p.n, id: p.id, name: p.name, conn: p.conn, host: !!p.host, mic: p.mic, ready: p.ready, grudge: p.grudge, bad: p.perks.includes('badLiar'), ...(day && this.phase !== 'sunrise' && this.phase !== 'lobby' ? { dead: !p.alive, cost: p.reviveCost || 0 } : {}) }))
    };
    this.all(m);
  },

  keepCrew() { for (const p of this.list) this.week.crew[p.name] = { perks: p.perks, alive: p.alive, cost: p.reviveCost || 0 }; },
  restorePlayer(p) { const c = this.week.crew[p.name]; if (!c) return; p.perks = [...c.perks]; if (this.phase !== 'night') { p.alive = c.alive; p.reviveCost = c.cost; } },
  saveWeek() { const { money, earned, upgrades, colour, size, crew, serial, loot, keeper } = this.week; return { v: 1, night: this.night, seed: this.seed, money, earned, upgrades, colour, size, crew, serial, loot, keeper }; },
  loadWeek(s) {
    try {
      if (s.v !== 1 || !(s.night >= 1 && s.night <= 7)) return false;
      const n = v => (Number.isFinite(+v) ? +v : 0), up = {};
      for (const u of UPGRADES) if (s.upgrades?.[u.k]) up[u.k] = Math.min(u.levels || 1, n(s.upgrades[u.k]));
      this.night = s.night; this.seed = n(s.seed) >>> 0;
      Object.assign(this.week, { money: n(s.money), earned: n(s.earned), upgrades: up, colour: /^#[0-9a-f]{6}$/i.test(s.colour) ? s.colour : '#fff1d0', size: Math.max(1, Math.min(4, n(s.size))), serial: n(s.serial) || 1, keeper: n(s.keeper), loot: Array.isArray(s.loot) ? s.loot.map(l => ({ name: String(l.name).slice(0, 30), value: n(l.value), haul: !!l.haul })) : [], crew: {} });
      for (const [k, c] of Object.entries(s.crew || {})) this.week.crew[k.slice(0, 12)] = { perks: (c.perks || []).filter(p => PERKS[p]), alive: c.alive !== false, cost: n(c.cost) };
      for (const p of this.list) this.restorePlayer(p);
      return true;
    } catch { return false; }
  }
};
