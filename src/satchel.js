// Your side of the bag: opening it, moving your hand along it, and what a click does.
// The host decides everything. This only guesses for half a second so it feels immediate.
import { settings, keyName } from './settings.js';
import { sizeOf } from './sim/goods.js';
import { clamp } from './rng.js';

const now = () => performance.now(), learnt = { hold: false, drop: false };

export class Satchel {
  constructor(client) { this.c = client; this.open = false; this.at = 0.5; this.gone = new Map(); this.want = null; this.since = 0; }
  get mine() { return this.c.w?.me || {}; }
  get able() { const m = this.mine; return !!m.things && !this.c.me.dead && !this.c.day && !m.hv && !m.sn && !m.grip; }
  get room() { return this.mine.room || 4; }
  get items() {
    const t = now(); let x = 0; for (const [id, until] of this.gone) if (until < t) this.gone.delete(id);
    return (this.mine.things || []).filter(i => !this.gone.has(i[0])).map(([id, name, worth, mood]) => { const size = sizeOf(name), o = { id, name, worth: 'about $' + worth, mood, x: x + size / 2, from: x, to: x + size }; x += size; return o; });
  }
  get held() { if (this.want && (this.want.id === (this.mine.held || 0) || this.want.until < now())) this.want = null; return this.want ? this.want.id : this.mine.held || 0; }
  get holding() { return this.able ? this.items.find(i => i.id === this.held) : undefined; }
  get pick() { return this.items.findIndex(i => this.at >= i.from && this.at < i.to); }

  show() {
    const l = this.items, bad = [...l].sort((a, b) => b.mood - a.mood)[0];      // the hand goes straight to whatever is making trouble
    this.at = (bad?.mood ? bad : l.find(i => i.id === this.held) || l.at(-1) || { x: 0.5 }).x; this.open = true; this.since = now(); this.c.sound.play('canvas', { gain: 0.6 });
  }
  close() { if (!this.open) return false; this.open = false; this.c.sound.play('canvas', { gain: 0.35 }); return true; }
  // Sideways moves the hand. Past the end of the bag it turns you round instead.
  nudge(dx) { const k = 0.0105 * settings.mouse, x = this.at + dx * k, end = this.room - 0.05; this.at = clamp(x, 0.05, end); return (x - this.at) / k; }
  step(d) { if (!this.open) return; const l = this.items, i = this.pick; if (l.length) this.at = l[i < 0 ? (d > 0 ? 0 : l.length - 1) : clamp(i + d, 0, l.length - 1)].x; }
  digit(d) { const i = this.items[d - 1]; if (!i) return; if (this.pick === d - 1) this.take(); else this.at = i.x; }

  take() {
    const i = this.items[this.pick]; if (!i) return;
    const id = this.held === i.id ? 0 : i.id; this.hold(id); if (id) { learnt.hold = true; this.close(); }
  }
  hold(id) { this.want = { id, until: now() + 900 }; this.c.act({ a: 'hold', id: id || null }); }
  drop() { const i = this.items[this.pick]; if (!i) return; learnt.drop = true; this.gone.set(i.id, now() + 900); this.c.act({ a: 'drop', id: i.id }); const l = this.items; if (l.length && this.pick < 0) this.at = l.at(-1).x; }

  // True when the bag has dealt with it.
  press(name) {
    if (name === 'crew') { if (this.open) this.close(); else if (this.able) this.show(); return true; }
    if (!this.open) return false;
    if (name === 'use') { this.take(); return true; }
    if (name === 'drop') { this.drop(); return true; }
    return false;
  }
  // A tap leaves it open. Holding the key down closes it when you let go.
  release(name) { if (name === 'crew' && this.open && now() - this.since > 320) this.close(); }
  click() {
    if (this.open) { this.take(); return true; }
    const i = this.holding; if (!i) return false;
    if (i.name === 'alarm clock' && i.mood) { this.slap = now(); this.c.act({ a: 'smack' }); } else this.hold(0);
    return true;
  }
  tick() { if (this.open && !this.able) this.close(); }
  hint() {
    const i = this.items[this.pick]; if (!i) return this.items.length ? '' : 'Nothing in it yet';
    return learnt.hold && learnt.drop ? '' : `Click to hold it, ${keyName(settings.keys.drop)} to drop it`;
  }
  view() { if (this.c.me.dead || this.c.day) return null; const items = this.items, pick = this.open ? this.pick : -1; return { open: this.open ? 1 : 0, room: this.room, items, pick, held: this.holding?.id || 0, at: pick < 0 ? this.at : items[pick].x, slap: this.slap ? (now() - this.slap) / 1000 : 9 }; }
}
