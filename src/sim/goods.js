// What a thing is like to carry, by its name: how many spaces it takes, and whether it misbehaves.
import { TUNE } from '../tuning.js';
const B = TUNE.bag;
export const sizeOf = name => (B.big.includes(name) ? 2 : 1);
export const oddOf = name => B.odd[name] || null;
const rank = name => { const i = B.prized.indexOf(name); return i < 0 ? (name === B.humble ? 9e3 : 1e3) : i; };
// What each find is worth is settled already. This only decides which is which: near or far, the awkward
// things are the ones worth having, and the egg is the one that looks like nothing.
export function nameByWorth(town) {
  const rings = new Map();
  for (const i of town.items) if (!i.heavy && town.houses[i.house]) { const k = town.houses[i.house].ring; rings.set(k, [...(rings.get(k) || []), i]); }
  for (const l of rings.values()) { const names = l.map(i => i.name).sort((a, b) => rank(a) - rank(b)); [...l].sort((a, b) => b.value - a.value || a.id - b.id).forEach((i, k) => { i.name = names[k]; }); }
}
