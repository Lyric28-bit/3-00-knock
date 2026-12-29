// The places people steer by, and the junk along the tracks. Layout only: where each
// stands and which square metres of it are solid. Drawn in src/render/places.js.
import { CONFIG } from '../config.js';
import { L, K, SPAN, HALF, SOLID, at, cell } from './town.js';

// Each fills one lattice cell. The plans are 14 m by 14 m, a letter to the metre, with the
// front at the bottom, turned to face the cabin. '#' is solid. Two lanes are kept clear
// through the middle so nobody is ever turned back by one.
export const PLACES = {
  playground: { name: 'playground', from: 46, to: 72, plan: [
    '..............', '........#.....', '..........#...', '.#...#....#...', '..........#...', '..........#...', '..............',
    '..............', '..............', '...##.........', '...##....####.', '..............', '..............', '..............'] },
  chook: { name: 'Big Chook', from: 66, to: 104, plan: [
    '..............', '..............', '..............', '..............', '..............', '..............', '.....#..#.....',
    '.....#..#.....', '..............', '..............', '..##..........', '..##.......##.', '..............', '..............'] },
  petrol: { name: 'petrol station', from: 84, to: 124, plan: [
    '..............', '.#####......#.', '.#####..##....', '.#####........', '..............', '..............', '..............',
    '..............', '..#.#....#.#..', '..............', '..............', '..............', '............#.', '..............'] },
  graveyard: { name: 'graveyard', from: 100, to: 140, plan: [
    '..............', '..............', '.#.#.#..#.#.#.', '..............', '.#...#..#.#...', '..............', '..............',
    '..............', '..............', '.#.#....#.....', '..........##..', '.#.#.#....##..', '..............', '.....#..#.....'] },
  pond: { name: 'pond', from: 116, to: 156, plan: [
    '..............', '..............', '..............', '..............', '..............', '......##......', '......##......',
    '......##......', '......##......', '..............', '..............', '...........#..', '..............', '..............'] },
  church: { name: 'church', from: 138, to: 172, plan: [
    '...########...', '...#......#...', '...#..##..#...', '...#......#...', '...###..###...', '...#..........', '...###..###...',
    '...#......#...', '...#......#...', '...###..###...', '.....#..#.....', '.....#..#.....', '.....#..#.....', '..............'] }
};
export const POND = 5.9;   // how far the water reaches from the middle, about

// From the plan to the town. Turned by whole quarters, as three.js turns things.
export const placePoint = (p, lx, lz) => ({ x: p.x + lx * p.c + lz * p.s, z: p.z - lx * p.s + lz * p.c });
export const placeLocal = (p, x, z) => ({ x: (x - p.x) * p.c - (z - p.z) * p.s, z: (x - p.x) * p.s + (z - p.z) * p.c });

// One of each, spread round the town, never touching another.
export function choosePlaces(r, houses) {
  const out = [], taken = new Set(houses.map(h => h.li + ',' + h.lj));
  for (const kind in PLACES) {
    const P = PLACES[kind], spots = [];
    for (let j = 1; j < SPAN - 1; j++) for (let i = 1; i < SPAN - 1; i++) {
      const d = Math.hypot(i - K, j - K) * L;
      if (d >= P.from && d <= P.to && !taken.has(i + ',' + j)) spots.push([i, j]);
    }
    const list = r.shuffle(spots); let best = null;
    for (let gap = 1; !best; gap *= 0.85) best = list.find(([i, j]) => out.every(q => {
      const a = Math.abs(Math.atan2(j - K, i - K) - Math.atan2(q.lj - K, q.li - K));
      return Math.max(Math.abs(q.li - i), Math.abs(q.lj - j)) > 1 && Math.min(a, Math.PI * 2 - a) > gap;
    }));
    const [li, lj] = best, x = (li - K) * L, z = (lj - K) * L, q = Math.round(Math.atan2(-x, -z) / (Math.PI / 2));
    out.push({ id: out.length, kind, name: P.name, li, lj, x, z, yaw: q * Math.PI / 2, c: Math.round(Math.cos(q * Math.PI / 2)), s: Math.round(Math.sin(q * Math.PI / 2)) });
  }
  return out;
}
export function layPlaces(town) {
  for (const p of town.places) PLACES[p.kind].plan.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch !== '#') return;
    const w = placePoint(p, i - 6.5, j - 6.5);
    town.grid[at(cell(w.x), cell(w.z))] |= SOLID;
  }));
}
export const placeAt = (town, x, z) => town.places.find(p => Math.abs(x - p.x) < 7 && Math.abs(z - p.z) < 7) || null;
// The planks run from the bank to the back of the car, so nobody has to get wet.
export const onJetty = (town, x, z) => town.places.some(p => { if (p.kind !== 'pond') return false; const q = placeLocal(p, x, z); return Math.abs(q.x - 0.5) < 0.62 && q.z > 2.7 && q.z < 6.5; });
export const inPond = (town, x, z) => town.places.some(p => p.kind === 'pond' && Math.hypot(x - p.x, z - p.z) < POND) && !onJetty(town, x, z);

// --- things beside the tracks ---------------------------------------------
// [how many, metres across, metres deep, metres it needs round it]
const ROADSIDE = { hoist: [9, 1, 1, 2], car: [6, 2, 4, 0], phonebox: [3, 1, 1, 0], trolley: [6, 1, 1, 0], bath: [4, 1, 2, 0], fridge: [4, 1, 1, 0], lounge: [4, 2, 3, 0], letters: [6, 2, 1, 0], scarecrow: [5, 1, 1, 0] };

// On the corners of cells a track runs through, so people pass them. Never on the track.
export function layRoadside(town, r) {
  const busy = new Set([...town.houses, ...town.places].map(h => h.li + ',' + h.lj)), cells = new Set();
  for (const e of town.dirt) { const c = e >> 1, i = c % SPAN, j = (c - i) / SPAN; for (const [a, b] of [[i, j], e & 1 ? [i, j + 1] : [i + 1, j]]) if (!busy.has(a + ',' + b) && Math.max(Math.abs(a - K), Math.abs(b - K)) > 1) cells.add(a + ',' + b); }
  const spots = r.shuffle([...cells]).map(s => s.split(',').map(Number)), todo = r.shuffle(Object.entries(ROADSIDE).flatMap(([k, v]) => Array(v[0]).fill(k)));
  for (const [i, j] of spots) {
    const kind = todo[todo.length - 1]; if (!kind) break;
    const [, w, d, room] = ROADSIDE[kind], turn = r.chance(0.5), a = turn ? d : w, b = turn ? w : d;
    for (const [sx, sz] of r.shuffle([[1, 1], [1, -1], [-1, 1], [-1, -1]])) {
      // The near corner of its footprint, 3 m or so off the track.
      const x0 = (i - K) * L + (sx > 0 ? 3 : -3 - a), z0 = (j - K) * L + (sz > 0 ? 3 : -3 - b), list = []; let ok = true;
      for (let z = z0 - room; z < z0 + b + room; z++) for (let x = x0 - room; x < x0 + a + room; x++) {
        if (town.grid[at(x + HALF, z + HALF)]) ok = false;
        if (x >= x0 && x < x0 + a && z >= z0 && z < z0 + b) list.push(at(x + HALF, z + HALF));
      }
      if (!ok) continue;
      for (const c of list) town.grid[c] |= SOLID;
      // Turned so its front, -z, looks at the track.
      const yaw = turn ? (sx > 0 ? Math.PI / 2 : -Math.PI / 2) : (sz > 0 ? 0 : Math.PI);
      town.props.push({ x: x0 + a / 2, z: z0 + b / 2, kind, yaw }); todo.pop(); break;
    }
  }
  // And what somebody has hung in the trees.
  for (const t of town.trees) if (t.dead && cells.has((Math.floor(t.x / L + 0.5) + K) + ',' + (Math.floor(t.z / L + 0.5) + K)) && r.chance(0.3)) t.hang = r.pick(['boots', 'doll', 'spoons']);
}

// The nastier the house, the better what is in it: the same finds as before, handed out in order of dread.
export function sortLoot(town, r, base, dread) {
  for (const ring in CONFIG.town.rings) {
    const mine = town.items.filter(i => !i.haul && town.houses[i.house].ring === ring), score = new Map(mine.map(i => [i, dread(i) + r.range(0, 0.5)]));
    const values = mine.map(i => base.get(i)).sort((a, b) => b - a);
    mine.sort((a, b) => score.get(b) - score.get(a) || a.id - b.id).forEach((i, k) => { i.value = Math.round(values[k] * i.times); delete i.times; });
  }
}

// Where each of them keeps its one find: in plain sight from the way in, right where nobody wants to stand.
// y: how high it sits. Within a ring the worst place is served first.
export const FINDS = {
  church: { ring: 'deep', x: 0.24, y: 1.06, z: -4.3 },          // on the altar, at the far end
  pond: { ring: 'deep', x: 0.5, y: 0.135, z: 3.15 },            // the last plank, beside the car
  graveyard: { ring: 'mid', x: 2.62, y: 0.05, z: 3.75 },        // on a cloth at the lip of the open grave
  chook: { ring: 'mid', x: 0, y: 0.06, z: 0.35 },               // in the straw between its feet
  petrol: { ring: 'mid', x: -2.5, y: 0.935, z: -2.76 },         // on the counter, by the bell
  playground: { ring: 'near', x: -2.5, y: 0.5, z: -3.5 }        // on the swing that is not moving
};
// The best small thing out of a house in the same ring, one from any house, none from the nailed-up one.
// Moved, not made, so a night holds as many finds as before and they are worth the same.
export function placeLoot(town) {
  const used = new Set([town.haulHouse]);
  for (const kind in FINDS) {
    const S = FINDS[kind], p = town.places.find(p => p.kind === kind);
    const it = town.items.filter(i => i.house >= 0 && !i.heavy && !i.haul && !used.has(i.house) && town.houses[i.house].ring === S.ring).sort((a, b) => b.value - a.value || a.id - b.id)[0];
    if (!it) continue;
    used.add(it.house); Object.assign(it, placePoint(p, S.x, S.z), { y: S.y, from: it.house, house: -1, place: p.id });
  }
}

// --- what a place does over and over -------------------------------------
// Timed off the clock on the wall, so what you hear and what you see are the same swing.
// far: how many metres off it can still be made out. hush: closer than this, it stops.
export const BEATS = {
  playground: { every: 3.4, kind: 'swing', x: -4.5, y: 2.3, z: -3.5, far: 60 },
  chook: { every: 11, kind: 'crank', x: 0, y: 6, z: 1, far: 80 },
  graveyard: { every: 2.7, kind: 'dig', x: 3.5, y: 0.2, z: 4, far: 70, hush: 13, odds: 0.8 },
  pond: { every: 0.86, kind: 'relay', x: 0, y: 0.5, z: 0, far: 45 },
  church: { every: 6.5, kind: 'toll', x: 0, y: 9, z: 4, far: 130, odds: 0.62 }
};
export const HUMS = { petrol: { kind: 'tubes', x: 0, y: 3.8, z: 1.5, far: 60 }, pond: { kind: 'lap', x: 0, y: 0, z: 0, far: 45 } };
// Which beat it is, how long since it fell, and whether this one happens at all.
export function beat(kind, t) {
  const b = BEATS[kind], n = Math.floor(t / b.every), h = Math.sin(n * 91.7 + b.every) * 9973;
  return { n, since: t - n * b.every, on: !b.odds || h - Math.floor(h) < b.odds };
}
// What can be heard from where somebody stands: loops to keep going or stop, and any beat that has just fallen.
const fell = {};
export function murmurs(town, x, z, l, t = performance.now() / 1000) {
  const out = [];
  for (const p of town.places) {
    const H = HUMS[p.kind], b = BEATS[p.kind], from = o => placePoint(p, o.x, o.z), off = w => (l < 0 ? 1e9 : Math.hypot(w.x - x, w.z - z));
    if (H) { const w = from(H); out.push({ id: 'place' + p.id, loop: H.kind, near: off(w) < H.far, ...w, l: 0 }); }
    if (!b) continue;
    const w = from(b), d = off(w), q = beat(p.kind, t), late = fell[p.kind] !== q.n; fell[p.kind] = q.n;
    if (late && q.since < 0.4 && q.on && d < b.far && !(b.hush && d < b.hush)) out.push({ kind: b.kind, ...w, y: b.y, l: 0 });
  }
  town.props.forEach((p, i) => { if (p.kind === 'lounge') out.push({ id: 'telly' + i, loop: 'telly', near: l === 0 && Math.hypot(p.x - x, p.z - z) < 16, x: p.x, z: p.z, l: 0 }); });
  return out;
}
