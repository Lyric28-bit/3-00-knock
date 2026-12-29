// Hedges, fences and signposts that swap places while nobody is looking.
import { CONFIG } from '../config.js';
import { hedgeInfo, setHedge, allConnected, dirtFor, homeAngle, forward, L } from './town.js';

// Somebody can see it, or is close enough to notice.
export function watched(eyes, x, z, view, half = 0) {
  for (const e of eyes) {
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) - half;
    if (d < CONFIG.town.pathSafeDistance) return true;
    if (d < view + 10) {
      const f = forward(e.yaw), dot = (dx * f.x + dz * f.z) / Math.hypot(dx, dz);
      if (dot > 0.4) return true;
    }
  }
  return false;
}

// Returns a list of changes that every other screen can replay.
export function shiftPaths(town, r, eyes, view, tries = 14) {
  const changes = [], free = id => { const h = hedgeInfo(id); return !watched(eyes, h.cx, h.cz, view, L / 2); };
  const full = r.shuffle([...town.hedges.keys()]).filter(free).slice(0, tries);
  const empty = r.shuffle(town.lattice.filter(e => !town.hedges.has(e))).filter(free);
  for (const from of full) {
    const style = town.hedges.get(from), to = empty.pop();
    if (to === undefined) break;
    const next = new Map(town.hedges);
    next.delete(from); next.set(to, style);
    if (!allConnected(next)) continue;
    setHedge(town, from, 0); setHedge(town, to, style);
    changes.push(['h', from, 0], ['h', to, style]);
  }
  if (changes.length) {
    const want = dirtFor(town);
    for (const e of new Set([...want, ...town.dirt])) {
      if (want.has(e) === town.dirt.has(e) || !free(e)) continue;
      changes.push(['d', e, want.has(e) ? 1 : 0]);
    }
  }
  for (const s of town.signs) if (r.chance(0.3) && !watched(eyes, s.x, s.z, view))
    changes.push(['s', s.id, r.chance(0.35) ? homeAngle(town, s.x, s.z) : r.range(0, Math.PI * 2)]);
  applyShift(town, changes.filter(c => c[0] !== 'h'));
  return changes;
}
export function applyShift(town, changes) {
  for (const [k, id, v] of changes) {
    if (k === 'h') setHedge(town, id, v);
    else if (k === 'd') { if (v) town.dirt.add(id); else town.dirt.delete(id); }
    else town.signs[id].yaw = v;
  }
}
