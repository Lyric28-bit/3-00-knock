// Builds the town from a seed. No drawing in here: the host's rules, every
// player's screen and the automatic tests all use this same description.
//
// Everything solid sits on a 1 m grid. A wall runs along the line between two
// cells; a tree or a table fills a cell. Collision and monster paths both read
// that one grid, so a door that opens is open for everyone.
import { CONFIG } from '../config.js';
import { TUNE } from '../tuning.js';
import { rng } from '../rng.js';
import { choosePlaces, layPlaces, layRoadside, sortLoot, placeLoot } from './places.js';
import { STORIES, dealStories } from './stories.js';
import { nameByWorth } from './goods.js';

export const L = TUNE.lattice.size;
export const K = TUNE.lattice.reach;
export const SPAN = K * 2 + 1;            // lattice cells across
export const HALF = (SPAN * L) / 2;       // metres from the centre to the woods
export const N = HALF * 2;                // grid cells across

export const EW = 1, SW = 2, SOLID = 4, EDOOR = 8, SDOOR = 16, EHEDGE = 32, SHEDGE = 64;

export const CABIN = { x0: -7, x1: 7, z0: -6, z1: 6 };
export const inCabin = (x, z, m = 0) => x > CABIN.x0 - m && x < CABIN.x1 + m && z > CABIN.z0 - m && z < CABIN.z1 + m;
export const inPanic = (x, z) => x > 4 && x < 7 && z > 0 && z < 2;
export const DOOR_OUT = { x: -0.5, z: 7.4 };

// Everything in the cabin that can be used, with where it is.
export const STATIONS = {
  ledger: { x: -2, z: 2.5, y: 0.9 }, crate: { x: 2.5, z: 5.5, y: 0.5 }, fire: { x: -6.4, z: 1.5, y: 0.6 },
  cupboard: { x: -6.4, z: 5.5, y: 1.2 }, phone: { x: 1.2, z: 0.15, y: 1.5 }, intercom: { x: 0.55, z: 5.85, y: 1.4 },
  intercomOut: { x: 0.55, z: 6.15, y: 1.4 }, peephole: { x: -0.5, z: 5.9, y: 1.62 }, cans: { x: 6.5, z: 5.5, y: 0.4 },
  generator: { x: 5.2, z: -3, y: 0.8 }, valve: { x: 1.5, z: -5.2, y: 1.2 }, breaker: { x: 0.12, z: -4, y: 1.5 },
  camera: { x: -1, z: -5.4, y: 1.25 }, map: { x: -6.85, z: -3, y: 1.6 }, panic: { x: 4, z: 1.5, y: 1.2 },
  tape: { x: -1.3, z: 2.6, y: 0.9 }
};
export const LEVERS = ['beacon', 'radio', 'map', 'cameras', 'fence'].map((k, i) => ({ k, x: -0.12, z: -5 + i * 0.6, y: 1.35 }));
export const SPOTS = {
  door: { x: -0.5, z: 6, ix: -0.5, iz: 5.3, ox: -0.5, oz: 7.4 },
  w0: { x: -7, z: 3.5, ix: -6.3, iz: 3.5, ox: -8.3, oz: 3.5 },
  w1: { x: 7, z: 3.5, ix: 6.3, iz: 3.5, ox: 8.3, oz: 3.5 },
  w2: { x: -3.5, z: -6, ix: -3.5, iz: -5.3, ox: -3.5, oz: -7.3 },
  w3: { x: 3.5, z: -6, ix: 3.5, iz: -5.3, ox: 3.5, oz: -7.3 },
  gen: { x: 7, z: -3, ix: 4.6, iz: -2.5, ox: 8.3, oz: -3 }
};
export const CAMERAS = [
  { name: 'NORTH PATH', x: 0, z: -11, y: 3.2, yaw: 0 }, { name: 'EAST PATH', x: 11, z: 0, y: 3.2, yaw: -Math.PI / 2 },
  { name: 'SOUTH PATH', x: 0, z: 13, y: 3.2, yaw: Math.PI }, { name: 'WEST PATH', x: -11, z: 0, y: 3.2, yaw: Math.PI / 2 },
  { name: 'FRONT DOOR', x: 1.8, z: 10, y: 2.7, yaw: 0.45 }
];
// Yaw 0 looks towards -z, and turns left as it grows, as in three.js.
export const forward = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));

const LOOT = {
  small: ['pocket watch', 'silver spoons', 'camera', 'wedding ring', 'jar of coins', 'music tin', 'war medal', 'pearl string',
    'brass compass', 'perfume bottle', 'hip flask', 'china dog', 'opera glasses', 'fountain pen', 'candlestick', 'snow globe',
    'alarm clock', 'china vase', 'porcelain doll', 'black rock', 'warm egg'],
  heavy: ['grandfather clock', 'television', 'marble bust', 'sewing machine', 'gramophone', 'oil painting', 'safe', 'stuffed owl']
};

// --- grid helpers ---------------------------------------------------------

export const cell = v => Math.floor(v + HALF);
export const inside = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
export const at = (i, j) => j * N + i;

function edgeCell(x, z, axis) {
  // axis 'x': a wall along x, on the line z. axis 'z': along z, on the line x.
  return axis === 'x' ? { c: at(x + HALF, z + HALF - 1), bit: SW, door: SDOOR, hedge: SHEDGE }
                      : { c: at(x + HALF - 1, z + HALF), bit: EW, door: EDOOR, hedge: EHEDGE };
}
export function setEdge(town, x, z, axis, on, kind) {
  const e = edgeCell(x, z, axis);
  if (on) town.grid[e.c] |= e.bit; else town.grid[e.c] &= ~e.bit;
  if (kind === 'door') town.grid[e.c] |= e.door;
  if (kind === 'hedge') { if (on) town.grid[e.c] |= e.hedge; else town.grid[e.c] &= ~e.hedge; }
}
export const edgeKey = (x, z, axis) => axis + x + ',' + z;

export function setDoor(town, id, open) {
  const d = town.doors[id];
  d.open = open;
  setEdge(town, d.ex, d.ez, d.axis, !open, 'door');
}
export function setBarricade(town, id, on) {
  const g = town.gaps[id];
  g.blocked = on;
  setEdge(town, g.ex, g.ez, g.axis, on);
}

// Can you step from one cell to a neighbour? Doors are treated as walls while shut.
export function stepOpen(town, i, j, di, dj) {
  const g = town.grid;
  if (!inside(i + di, j + dj)) return false;
  if (g[at(i + di, j + dj)] & SOLID) return false;
  if (di === 1) return !(g[at(i, j)] & EW);
  if (di === -1) return !(g[at(i - 1, j)] & EW);
  if (dj === 1) return !(g[at(i, j)] & SW);
  return !(g[at(i, j - 1)] & SW);
}
export function wallsBetween(town, x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.4));
  let count = 0, pi = cell(x0), pj = cell(z0);
  for (let s = 1; s <= n; s++) {
    const i = cell(x0 + (x1 - x0) * s / n), j = cell(z0 + (z1 - z0) * s / n);
    if (!inside(i, j) || !inside(pi, pj)) return count + 1;
    if (i !== pi && town.grid[at(Math.min(i, pi), pj)] & EW) count++;
    if (j !== pj && town.grid[at(i, Math.min(j, pj))] & SW) count++;
    pi = i; pj = j;
  }
  return count;
}

// Push a circle out of everything solid nearby. Used by players and by nothing else.
export function collide(town, x, z, r, level, houseId) {
  if (level < 0) {
    const h = town.houses[houseId];
    if (!h) return { x, z };
    return { x: Math.max(h.x0 + r, Math.min(h.x1 - r, x)), z: Math.max(h.z0 + r, Math.min(h.z1 - r, z)) };
  }
  const push = (bx0, bz0, bx1, bz1) => {
    const cx = Math.max(bx0, Math.min(bx1, x)), cz = Math.max(bz0, Math.min(bz1, z));
    const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; return; }
    const l = x - bx0, rr = bx1 - x, t = z - bz0, b = bz1 - z, m = Math.min(l, rr, t, b);
    if (m === l) x = bx0 - r; else if (m === rr) x = bx1 + r; else if (m === t) z = bz0 - r; else z = bz1 + r;
  };
  for (let pass = 0; pass < 2; pass++) {
    const ci = cell(x), cj = cell(z);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      if (!inside(i, j)) continue;
      const f = town.grid[at(i, j)];
      if (!f) continue;
      const wx = i - HALF, wz = j - HALF;
      if (f & SOLID) push(wx + 0.12, wz + 0.12, wx + 0.88, wz + 0.88);
      if (f & EW) { const t = f & EHEDGE ? 0.45 : 0.1; push(wx + 1 - t, wz - 0.02, wx + 1 + t, wz + 1.02); }
      if (f & SW) { const t = f & SHEDGE ? 0.45 : 0.1; push(wx - 0.02, wz + 1 - t, wx + 1.02, wz + 1 + t); }
    }
  }
  const lim = HALF - 1;
  return { x: Math.max(-lim, Math.min(lim, x)), z: Math.max(-lim, Math.min(lim, z)) };
}

// --- hedges: the part of the town that moves ------------------------------

// Lattice edges are numbered: cell (i,j), then 0 for its east side, 1 for its south.
export const hedgeId = (i, j, d) => (j * SPAN + i) * 2 + d;
export function hedgeInfo(id) {
  const d = id & 1, c = id >> 1, i = c % SPAN, j = (c - i) / SPAN;
  const x = (i - K) * L + L / 2, z = (j - K) * L + L / 2;
  return d === 0 ? { i, j, d, axis: 'z', x, z0: z - L, z1: z, cx: x, cz: z - L / 2 }
                 : { i, j, d, axis: 'x', z, x0: x - L, x1: x, cx: x - L / 2, cz: z };
}
export function setHedge(town, id, style) {
  const h = hedgeInfo(id);
  if (style) town.hedges.set(id, style); else town.hedges.delete(id);
  for (let k = 0; k < L; k++) {
    if (h.axis === 'z') setEdge(town, h.x, h.z0 + k, 'z', !!style, 'hedge');
    else setEdge(town, h.x0 + k, h.z, 'x', !!style, 'hedge');
  }
}
// Steps from the cabin to every lattice cell, and which way each one came from.
export function routes(hedges) {
  const from = new Int32Array(SPAN * SPAN).fill(-1), steps = new Int32Array(SPAN * SPAN).fill(-1);
  const start = K * SPAN + K, queue = [start];
  steps[start] = 0; from[start] = start;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q], i = c % SPAN, j = (c - i) / SPAN;
    const go = (ni, nj, e) => {
      if (ni < 0 || nj < 0 || ni >= SPAN || nj >= SPAN || hedges.has(e)) return;
      const n = nj * SPAN + ni;
      if (steps[n] >= 0) return;
      steps[n] = steps[c] + 1; from[n] = c; queue.push(n);
    };
    // Take turns so routes bend in the middle rather than running along one edge.
    const horizontal = () => { go(i + 1, j, hedgeId(i, j, 0)); go(i - 1, j, hedgeId(i - 1, j, 0)); };
    const vertical = () => { go(i, j + 1, hedgeId(i, j, 1)); go(i, j - 1, hedgeId(i, j - 1, 1)); };
    if ((i + j) & 1) { horizontal(); vertical(); } else { vertical(); horizontal(); }
  }
  return { from, steps, reached: queue.length };
}
export const allConnected = hedges => routes(hedges).reached === SPAN * SPAN;
export function dirtFor(town) {
  const { from } = routes(town.hedges), dirt = new Set();
  for (const h of [...town.houses, ...town.places]) {
    let c = (h.lj) * SPAN + h.li;
    while (from[c] !== c && from[c] >= 0) {
      const p = from[c], a = Math.min(c, p), i = a % SPAN, j = (a - i) / SPAN;
      const e = hedgeId(i, j, Math.abs(c - p) === 1 ? 0 : 1);
      if (dirt.has(e)) break;
      dirt.add(e); c = p;
    }
  }
  return dirt;
}
const latticeCell = (x, z) => ({ i: Math.max(0, Math.min(SPAN - 1, Math.floor(x / L + 0.5) + K)), j: Math.max(0, Math.min(SPAN - 1, Math.floor(z / L + 0.5) + K)) });
export function homeAngle(town, x, z) {
  const { i, j } = latticeCell(x, z), c = j * SPAN + i, p = routes(town.hedges).from[c];
  if (p < 0 || p === c) return yawTo(x, z, 0, 0);
  const pi = p % SPAN, pj = (p - pi) / SPAN;
  return yawTo(i, j, pi, pj);
}

// --- houses ---------------------------------------------------------------

function planHouse(r, id, ring, li, lj, story) {
  const S = STORIES[story];
  const W = 8 + r.int(4), D = 7 + r.int(3), s = 4 + r.int(W - 7), t = 3 + r.int(D - 5);
  const rot = r.int(4), flip = r.chance(0.5);
  const sizeX = rot & 1 ? D : W, sizeZ = rot & 1 ? W : D;
  const cx = (li - K) * L, cz = (lj - K) * L;
  const ox = cx - Math.floor(sizeX / 2), oz = cz - Math.floor(sizeZ / 2);
  const map = (u, v) => {
    if (flip) u = W - u;
    if (rot === 0) return { x: ox + u, z: oz + v };
    if (rot === 1) return { x: ox + D - v, z: oz + u };
    if (rot === 2) return { x: ox + W - u, z: oz + D - v };
    return { x: ox + v, z: oz + W - u };
  };
  // A one-metre piece of wall, from plan to world. 'h' runs along u, 'v' along v.
  const edge = (u, v, o) => {
    const a = map(u, v), b = o === 'h' ? map(u + 1, v) : map(u, v + 1);
    const axis = a.z === b.z ? 'x' : 'z';
    return { ex: Math.min(a.x, b.x), ez: Math.min(a.z, b.z), axis, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, u, v, o };
  };
  const h = { id, ring, story, li, lj, W, D, s, t, rot, flip, x0: ox, z0: oz, x1: ox + sizeX, z1: oz + sizeZ, cx: ox + sizeX / 2, cz: oz + sizeZ / 2, number: id + 1 };
  h.roomOf = (u, v) => (u < s ? 0 : v < t ? 1 : 2);
  h.map = map;

  const key = (u, v, o) => o + u + ',' + v, walls = new Map();
  for (let u = 0; u < W; u++) { walls.set(key(u, 0, 'h'), 'wall'); walls.set(key(u, D, 'h'), 'wall'); }
  for (let v = 0; v < D; v++) { walls.set(key(0, v, 'v'), 'wall'); walls.set(key(W, v, 'v'), 'wall'); walls.set(key(s, v, 'v'), 'wall'); }
  for (let u = s; u < W; u++) walls.set(key(u, t, 'h'), 'wall');

  const openings = [];
  const open = (u, v, o, kind, extra = {}) => { walls.set(key(u, v, o), kind); openings.push({ kind, ...edge(u, v, o), ...extra }); };
  const uF = 1 + r.int(s - 2);
  open(uF, D, 'h', 'front', { locked: false });
  // Ways between rooms. There is always a chain through all three; sometimes a loop.
  open(s, t + r.int(D - t), 'v', 'gap', { rooms: [0, 2] });
  const second = r.int(3);
  if (second !== 1) open(s, r.int(t), 'v', 'gap', { rooms: [0, 1] });
  if (second !== 0) open(s + 1 + r.int(W - s - 1), t, 'h', 'gap', { rooms: [1, 2] });
  let uB = -1;
  if (r.chance(0.7)) {
    uB = r.int(W);
    open(uB, 0, 'h', 'back', { locked: r.chance(0.35) });
  }
  const spots = [];
  for (let v = 1; v < D - 1; v++) { spots.push([0, v, 'v', 0]); spots.push([W, v, 'v', v < t ? 1 : 2]); }
  for (let u = 1; u < W - 1; u++) { if (Math.abs(u - uB) > 1) spots.push([u, 0, 'h', u < s ? 0 : 1]); if (u >= s) spots.push([u, D, 'h', 2]); }
  const perRoom = [0, 0, 0];
  for (const [u, v, o, room] of r.shuffle(spots)) {
    if (perRoom[room] >= (room === 0 ? 2 : 1)) continue;
    perRoom[room]++;
    open(u, v, o, 'window', { boarded: r.chance(0.42) });
  }
  h.walls = [];
  for (const [k, kind] of walls) if (kind === 'wall') {
    const o = k[0], [u, v] = k.slice(1).split(',').map(Number);
    h.walls.push(edge(u, v, o));
  }
  h.openings = openings;
  h.cellar = r.chance(0.65);
  const keep = new Set();   // cells that furniture must leave clear
  for (const o of openings) {
    if (o.o === 'h') { keep.add(o.u + ',' + (o.v - 1)); keep.add(o.u + ',' + o.v); }
    else { keep.add((o.u - 1) + ',' + o.v); keep.add(o.u + ',' + o.v); }
  }
  const cells = [];
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) cells.push([u, v]);
  const centre = (u, v) => { const p = map(u + 0.5, v + 0.5); return { x: p.x, z: p.z }; };
  h.centre = centre;
  if (h.cellar) {
    const p = map(1.5 + r.int(W - 3), -1.2);
    h.hatch = { x: p.x, z: p.z };
    const q = map(1.5, 1.2);
    h.hatchIn = { x: q.x, z: q.z };
    if (r.chance(0.6)) {
      const [u, v] = r.pick(cells.filter(([u, v]) => !keep.has(u + ',' + v) && u > 0 && v > 0 && u < W - 1 && v < D - 1 && u !== s - 1 && u !== s));
      keep.add(u + ',' + v);
      h.trapdoor = centre(u, v);
    }
  }
  // Furniture goes against walls, and never cuts a room in two.
  const solid = new Set();
  const passable = (u, v, du, dv) => {
    const nu = u + du, nv = v + dv;
    if (nu < 0 || nv < 0 || nu >= W || nv >= D || solid.has(nu + ',' + nv)) return false;
    const w = walls.get(du ? key(Math.max(u, nu), v, 'v') : key(u, Math.max(v, nv), 'h'));
    return !w || w === 'gap';
  };
  const flood = (u, v) => {
    const seen = new Set([u + ',' + v]), q = [[u, v]];
    for (const [a, b] of q) for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (passable(a, b, du, dv) && !seen.has((a + du) + ',' + (b + dv))) { seen.add((a + du) + ',' + (b + dv)); q.push([a + du, b + dv]); }
    return seen;
  };
  h.furniture = [];
  const wantRoom = S.want.slice();
  const wallSideOf = (u, v) => ((u === 0 || u === s) ? [-1, 0] : (u === W - 1 || u === s - 1) ? [1, 0] : v === 0 ? [0, -1] : v === D - 1 ? [0, 1] : null);
  // Stand one thing in a cell, unless that would shut part of the house off.
  const stand = (u, v, kind, tu, tv) => {
    if (keep.has(u + ',' + v) || solid.has(u + ',' + v)) return null;
    solid.add(u + ',' + v);
    if (flood(uF, D - 1).size + solid.size !== W * D) { solid.delete(u + ',' + v); return null; }
    const c = centre(u, v), q = map(u + 0.5 + tu, v + 0.5 + tv), f = { x: c.x, z: c.z, kind, yaw: yawTo(q.x, q.z, c.x, c.z), room: h.roomOf(u, v), u, v };
    h.furniture.push(f); return f;
  };
  // Chairs in rows, every one looking at the same bare wall.
  if (S.rows) { const far = r.chance(0.5) ? 0 : D - 1; for (let v = 1; v < D - 1; v++) if ((v & 1) === (far & 1)) for (let u = 0; u < s; u++) if (r.chance(0.86)) stand(u, v, 'chair', 0, far ? -1 : 1); h.faces = far ? 1 : -1; }
  if (S.mid) { const mid = cells.filter(([u, v]) => u > 0 && u < s - 1 && v > 1 && v < D - 2).sort((a, b) => Math.hypot(a[0] + 0.5 - s / 2, a[1] + 0.5 - D / 2) - Math.hypot(b[0] + 0.5 - s / 2, b[1] + 0.5 - D / 2)); for (const [u, v] of mid) if ((h.mid = stand(u, v, S.mid, 0, 1))) break; }
  // A laid table goes in the open, with its chairs drawn up to it.
  if (S.table) for (const [u, v] of r.shuffle(cells.filter(([u, v]) => u > 0 && u < s - 1 && v > 0 && v < D - 1))) {
    const t = stand(u, v, 'table', 0, 1); if (!t) continue;
    for (const [du, dv] of r.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]])) if (wantRoom[0] > 0 && stand(u + du, v + dv, S.rooms[0][0], du, dv)) wantRoom[0]--;
    break;
  }
  for (const [u, v] of r.shuffle(cells)) {
    const room = h.roomOf(u, v), plain = !S.rows && !S.table && !S.mid && room === 0 && S.rooms[0].includes('sofa') && !h.furniture.some(f => f.kind === 'table');
    if (wantRoom[room] <= 0 || keep.has(u + ',' + v)) continue;
    const wallSide = wallSideOf(u, v);
    if (!wallSide && !plain) continue;
    if (stand(u, v, plain ? 'table' : r.pick(S.rooms[room]), ...(wallSide || [0, 1]))) wantRoom[room]--;
  }
  // The one thing the story does not work without takes somebody else's spot if it has to.
  if (S.must && !h.furniture.some(f => f.kind === S.must)) { const f = h.furniture.filter(f => f.kind !== 'table').sort((a, b) => b.room - a.room)[0]; if (f) f.kind = S.must; }
  h.set = !!S.table || !h.furniture.some(f => f.kind === 'table');   // nothing for the table scare to lay
  h.free = cells.filter(([u, v]) => !solid.has(u + ',' + v));
  h.solid = solid;
  h.flood = flood;
  h.keep = keep;
  return h;
}

// Every cell of the house must still lead out with this door shut or that way blocked.
export function canLeave(h, blockedDoor, blockedGap) {
  const start = new Map();
  const outs = [];
  for (const o of h.openings) {
    const out = (o.kind === 'front' && o !== blockedDoor) || (o.kind === 'back' && !o.locked && o !== blockedDoor) || (o.kind === 'window' && !o.boarded);
    if (!out) continue;
    let u = o.u, v = o.v;
    if (o.o === 'h' && v === h.D) v--;
    if (o.o === 'v' && u === h.W) u--;
    outs.push([u, v]);
  }
  if (h.trapdoor) for (const [u, v] of h.free) { const c = h.centre(u, v); if (c.x === h.trapdoor.x && c.z === h.trapdoor.z) outs.push([u, v]); }
  const wall = new Set();
  for (let v = 0; v < h.D; v++) wall.add('v' + h.s + ',' + v);
  for (let u = h.s; u < h.W; u++) wall.add('h' + u + ',' + h.t);
  for (const o of h.openings) if (o.kind === 'gap' && o !== blockedGap) wall.delete(o.o + o.u + ',' + o.v);
  const q = outs.slice();
  for (const [u, v] of q) start.set(u + ',' + v, 1);
  for (const [u, v] of q) for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nu = u + du, nv = v + dv, k = nu + ',' + nv;
    if (nu < 0 || nv < 0 || nu >= h.W || nv >= h.D || h.solid.has(k) || start.has(k)) continue;
    if (wall.has(du ? 'v' + Math.max(u, nu) + ',' + v : 'h' + u + ',' + Math.max(v, nv))) continue;
    start.set(k, 1); q.push([nu, nv]);
  }
  return start.size === h.free.length;
}

// --- the town -------------------------------------------------------------

export function buildTown(seed, night = 1, upgrades = {}) {
  const r = rng(seed ^ 0x5bd1e995);
  const town = {
    seed, night, grid: new Uint8Array(N * N), houses: [], doors: [], windows: [], gaps: [], items: [], traps: [],
    hedges: new Map(), signs: [], trees: [], props: [], dirt: new Set(), doorAt: new Map(), panicRoom: !!upgrades.panicRoom
  };

  // Where the houses stand.
  const taken = [], stories = dealStories(r);
  for (const ring of ['near', 'mid', 'deep']) {
    const c = CONFIG.town.rings[ring], spots = [];
    for (let j = 0; j < SPAN; j++) for (let i = 0; i < SPAN; i++) {
      const d = Math.hypot((i - K) * L, (j - K) * L);
      if (d >= c.min && d <= c.max) spots.push([i, j]);
    }
    let gap = 1.1;   // spread them round the ring, relaxing if it can't be done
    let chosen = [];
    while (chosen.length < c.houses) {
      chosen = [];
      for (const [i, j] of r.shuffle(spots)) {
        const a = Math.atan2(j - K, i - K);
        const clear = taken.concat(chosen).every(([p, q]) => Math.max(Math.abs(p - i), Math.abs(q - j)) > 1);
        const spread = chosen.every(([p, q]) => { const b = Math.abs(Math.atan2(q - K, p - K) - a); return Math.min(b, Math.PI * 2 - b) > gap; });
        if (clear && spread) chosen.push([i, j]);
        if (chosen.length === c.houses) break;
      }
      gap *= 0.9;
    }
    for (const [i, j] of chosen) { taken.push([i, j]); town.houses.push(planHouse(r, town.houses.length, ring, i, j, stories[ring].pop())); }
  }
  town.places = choosePlaces(r, town.houses);

  // One deep house stays sealed until late, with the night's best haul inside.
  // No cellar and no open windows, so nobody gets in early or gets stuck there.
  const late = r.pick(town.houses.filter(h => h.ring === 'deep'));
  town.haulHouse = late.id;
  late.cellar = false; late.hatch = late.hatchIn = late.trapdoor = undefined;
  for (const o of late.openings) if (o.kind === 'window') o.boarded = true;

  const base = new Map();
  for (const h of town.houses) {
    for (const w of h.walls) setEdge(town, w.ex, w.ez, w.axis, true);
    for (const o of h.openings) {
      if (o.kind === 'front' || o.kind === 'back') {
        o.id = town.doors.length;
        town.doors.push({ id: o.id, house: h.id, kind: o.kind, ex: o.ex, ez: o.ez, axis: o.axis, x: o.x, z: o.z, open: false, locked: o.locked, sealed: h === late });
        town.doorAt.set(edgeKey(o.ex, o.ez, o.axis), o.id);
        setDoor(town, o.id, false);
      } else if (o.kind === 'gap') {
        o.id = town.gaps.length;
        town.gaps.push({ id: o.id, house: h.id, ex: o.ex, ez: o.ez, axis: o.axis, x: o.x, z: o.z, rooms: o.rooms, blocked: false });
      } else {
        o.id = town.windows.length;
        setEdge(town, o.ex, o.ez, o.axis, true);
        town.windows.push({ id: o.id, house: h.id, ex: o.ex, ez: o.ez, axis: o.axis, x: o.x, z: o.z, boarded: o.boarded });
      }
    }
    for (const f of h.furniture) town.grid[at(cell(f.x), cell(f.z))] |= SOLID;
    // Loot
    const ring = CONFIG.town.rings[h.ring], places = r.shuffle(h.free.filter(([u, v]) => !h.keep.has(u + ',' + v)));
    for (let k = 0; k < ring.items; k++) {
      const [u, v] = places[k % places.length], c = h.centre(u, v), heavy = r.chance(CONFIG.town.heavyChance);
      const piano = heavy && r.chance(TUNE.piano.chance);
      const it = { id: town.items.length, name: piano ? 'piano' : r.pick(heavy ? LOOT.heavy : LOOT.small), value: 0, times: (heavy ? CONFIG.town.heavyValue : 1) * (piano ? TUNE.piano.value : 1),
        heavy, piano, x: c.x + (heavy ? 0 : r.range(-0.3, 0.3)), z: c.z + (heavy ? 0 : r.range(-0.3, 0.3)), house: h.id };
      base.set(it, r.range(ring.value[0], ring.value[1])); town.items.push(it);
    }
  }
  // Worse houses, and the far end of each one, hold the better finds.
  sortLoot(town, r, base, i => {
    const h = town.houses[i.house], f = h.openings.find(o => o.kind === 'front');
    const bad = town.places.some(p => ['graveyard', 'pond', 'church', 'chook'].includes(p.kind) && Math.max(Math.abs(p.li - h.li), Math.abs(p.lj - h.lj)) <= 2);
    return STORIES[h.story].dread + Math.hypot(i.x - f.x, i.z - f.z) / 10 + (bad ? 0.3 : 0);
  });

  {
    const [u, v] = r.pick(late.free.filter(([u, v]) => !late.keep.has(u + ',' + v) && late.roomOf(u, v) !== 0)), c = late.centre(u, v);
    town.items.push({ id: town.items.length, name: 'strongbox', value: TUNE.haul.value, heavy: true, piano: false, haul: true, x: c.x, z: c.z, house: late.id });
    placeLoot(town);
  }

  // The cabin
  const wall = (x, z, axis, n) => { for (let k = 0; k < n; k++) setEdge(town, axis === 'x' ? x + k : x, axis === 'x' ? z : z + k, axis, true); };
  const gap = (x, z, axis) => setEdge(town, x, z, axis, false);
  wall(-7, -6, 'x', 14); wall(-7, 6, 'x', 14); wall(-7, -6, 'z', 12); wall(7, -6, 'z', 12);
  wall(-7, 0, 'x', 14); wall(0, -6, 'z', 6);
  gap(-4, 0, 'x'); gap(3, 0, 'x'); gap(0, -2, 'z');
  if (town.panicRoom) { wall(4, 0, 'z', 2); wall(4, 2, 'x', 3); gap(4, 1, 'z'); }
  town.cabinDoor = town.doors.length;
  town.doors.push({ id: town.cabinDoor, house: -1, kind: 'cabin', ex: -1, ez: 6, axis: 'x', x: -0.5, z: 6, open: false, locked: false });
  town.doorAt.set(edgeKey(-1, 6, 'x'), town.cabinDoor);
  setDoor(town, town.cabinDoor, false);
  for (const [x, z] of [[-3, 2], [-2, 2], [2, 5], [-7, 1], [-7, 5], [6, 5], [5, -4], [6, -4], [5, -3], [6, -3], [1, -6], [-2, -6], [-1, -6]])
    town.grid[at(x + HALF, z + HALF)] |= SOLID;

  // Hedges and fences on the lattice. The clearing round the cabin stays open.
  const candidates = [];
  for (let j = 0; j < SPAN; j++) for (let i = 0; i < SPAN; i++) for (let d = 0; d < 2; d++) {
    if ((d === 0 && i === SPAN - 1) || (d === 1 && j === SPAN - 1)) continue;
    const near = Math.max(Math.abs(i - K), Math.abs(j - K)) <= 1 && Math.max(Math.abs(i + (d === 0) - K), Math.abs(j + (d === 1) - K)) <= 1;
    if (!near) candidates.push(hedgeId(i, j, d));
  }
  town.lattice = candidates;
  const wanted = new Map();
  for (const e of candidates) if (r.chance(TUNE.lattice.hedgeChance)) wanted.set(e, r.chance(0.62) ? 1 : 2);
  while (!allConnected(wanted)) {
    const { steps } = routes(wanted);
    for (const e of r.shuffle([...wanted.keys()])) {
      const h = hedgeInfo(e), a = h.j * SPAN + h.i, b = a + (h.d ? SPAN : 1);
      if ((steps[a] < 0) !== (steps[b] < 0)) { wanted.delete(e); break; }
    }
  }
  for (const [e, style] of wanted) setHedge(town, e, style);
  layPlaces(town);
  town.dirt = dirtFor(town);

  // Trees keep off the tracks, which run through the middle of each lattice cell.
  const isHouse = new Set([...town.houses, ...town.places].map(h => h.li + ',' + h.lj));
  for (let j = 0; j < SPAN; j++) for (let i = 0; i < SPAN; i++) {
    if (isHouse.has(i + ',' + j) || Math.max(Math.abs(i - K), Math.abs(j - K)) === 0) continue;
    const n = 1 + r.int(4);
    for (let k = 0; k < n; k++) {
      const x = (i - K) * L + r.pick([-1, 1]) * (3 + r.int(4)), z = (j - K) * L + r.pick([-1, 1]) * (3 + r.int(4));
      const c = at(x + HALF, z + HALF);
      if (Math.max(Math.abs(x), Math.abs(z)) < 15 || town.grid[c] & SOLID) continue;
      town.grid[c] |= SOLID;
      const kind = r();
      if (kind < 0.86) town.trees.push({ x: x + 0.5, z: z + 0.5, s: r.range(0.8, 1.5), yaw: r.range(0, 6.28), dead: r.chance(0.55) });
      else town.props.push({ x: x + 0.5, z: z + 0.5, kind: r.pick(['lamp', 'well', 'grave', 'post']), yaw: r.int(4) * Math.PI / 2 });
    }
  }

  layRoadside(town, r);

  // Signposts, true at first.
  const junctions = r.shuffle([...town.dirt]).slice(0, TUNE.signs);
  for (const e of junctions) {
    const h = hedgeInfo(e), x = (h.i - K) * L + 2.5, z = (h.j - K) * L + 2.5;
    if (isHouse.has(h.i + ',' + h.j) || town.signs.some(s => s.x === x && s.z === z) || Math.max(Math.abs(x), Math.abs(z)) < 15 || town.grid[at(cell(x), cell(z))] & SOLID) continue;
    town.grid[at(cell(x), cell(z))] |= SOLID;
    town.signs.push({ id: town.signs.length, x, z, yaw: homeAngle(town, x, z) });
  }

  placeTraps(town, r, night);
  nameByWorth(town);
  return town;
}

function placeTraps(town, r, night) {
  const add = t => { t.id = town.traps.length; t.fired = false; town.traps.push(t); return t; };
  for (const h of town.houses) {
    if (!r.chance(CONFIG.traps.houseChance(night))) continue;
    const front = h.openings.find(o => o.kind === 'front'), gaps = h.openings.filter(o => o.kind === 'gap');
    for (const kind of r.shuffle(['slam', 'barricade', 'rotten', 'wrong', 'music'])) {
      if (kind === 'slam' && canLeave(h, front, null)) { h.trap = add({ kind, house: h.id, door: front.id, x: front.x, z: front.z }); break; }
      if (kind === 'barricade') {
        const g = r.shuffle(gaps).find(o => canLeave(h, null, o));
        if (g) { h.trap = add({ kind, house: h.id, gap: g.id, x: g.x, z: g.z }); break; }
      }
      if (kind === 'rotten' && h.cellar) {
        const spot = r.pick(h.free.filter(([u, v]) => !h.keep.has(u + ',' + v)));
        const c = h.centre(...spot); h.trap = add({ kind, house: h.id, x: c.x, z: c.z }); break;
      }
      if (kind === 'wrong') {
        const other = r.pick(town.houses.filter(o => o !== h && o.id !== town.haulHouse && canLeave(o, null, null))), g = r.pick(gaps), to = other.openings.find(o => o.kind === 'gap');
        h.trap = add({ kind, house: h.id, gap: g.id, to: to.id, toHouse: other.id, x: g.x, z: g.z }); break;
      }
      if (kind === 'music') {
        const c = h.centre(...r.pick(h.free.filter(([u, v]) => !h.keep.has(u + ',' + v))));
        h.trap = add({ kind, house: h.id, x: c.x, z: c.z }); break;
      }
    }
  }
  const away = [...town.dirt].map(hedgeInfo).filter(h => Math.hypot(h.cx, h.cz) > 34 && !town.places.some(p => Math.abs(p.x - h.cx) < 9 && Math.abs(p.z - h.cz) < 9));
  for (const h of r.shuffle(away).slice(0, CONFIG.traps.pathTraps(night)))
    add({ kind: r.chance(0.5) ? 'snare' : 'bog', x: h.cx + r.range(-1, 1), z: h.cz + r.range(-1, 1) });
}

export function houseAt(town, x, z) {
  for (const h of town.houses) if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) return h;
  return null;
}
export function roomAt(h, x, z) {
  // Undo the plan's turn and flip to find which room a point is in.
  let u, v;
  if (h.rot === 0) { u = x - h.x0; v = z - h.z0; }
  else if (h.rot === 1) { u = z - h.z0; v = h.D - (x - h.x0); }
  else if (h.rot === 2) { u = h.W - (x - h.x0); v = h.D - (z - h.z0); }
  else { u = h.W - (z - h.z0); v = x - h.x0; }
  if (h.flip) u = h.W - u;
  return h.roomOf(u, v);
}

// --- monster paths --------------------------------------------------------

const gCost = new Float64Array(N * N), closed = new Int32Array(N * N), stamp = new Int32Array(N * N), came = new Int32Array(N * N);
let run = 0;
const heap = [], keys = [];
function pushHeap(c, k) {
  let i = heap.length; heap.push(c); keys.push(k);
  while (i > 0) { const p = (i - 1) >> 1; if (keys[p] <= k) break; heap[i] = heap[p]; keys[i] = keys[p]; i = p; }
  heap[i] = c; keys[i] = k;
}
function popHeap() {
  const top = heap[0], c = heap.pop(), k = keys.pop(), n = heap.length;
  if (n) {
    let i = 0;
    for (;;) { let m = 2 * i + 1; if (m >= n) break; if (m + 1 < n && keys[m + 1] < keys[m]) m++; if (keys[m] >= k) break; heap[i] = heap[m]; keys[i] = keys[m]; i = m; }
    heap[i] = c; keys[i] = k;
  }
  return top;
}
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

// opts.doors: can open unlocked town doors. opts.cabin: may go in by an open cabin door.
export function findPath(town, sx, sz, tx, tz, opts = {}) {
  const si = cell(sx), sj = cell(sz);
  let ti = cell(tx), tj = cell(tz);
  if (!inside(si, sj) || !inside(ti, tj)) return null;
  const g = town.grid;
  const cross = (c, wall, door, x, z, axis) => {
    if (!(g[c] & wall)) return 0;
    if (!opts.doors || !(g[c] & door)) return -1;
    const d = town.doors[town.doorAt.get(edgeKey(x, z, axis))];
    if (d.kind === 'cabin') return opts.cabin ? 4 : -1;
    return d.locked || d.sealed ? -1 : 4;
  };
  const step = (i, j, di, dj) => {
    if (!inside(i + di, j + dj) || g[at(i + di, j + dj)] & SOLID) return -1;
    if (di === 1) return cross(at(i, j), EW, EDOOR, i + 1 - HALF, j - HALF, 'z');
    if (di === -1) return cross(at(i - 1, j), EW, EDOOR, i - HALF, j - HALF, 'z');
    if (dj === 1) return cross(at(i, j), SW, SDOOR, i - HALF, j + 1 - HALF, 'x');
    return cross(at(i, j - 1), SW, SDOOR, i - HALF, j - HALF, 'x');
  };
  run++; heap.length = 0; keys.length = 0;
  const start = at(si, sj), goal = at(ti, tj), max = opts.max || 30000;
  const guess = (i, j) => { const a = Math.abs(i - ti), b = Math.abs(j - tj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
  gCost[start] = 0; stamp[start] = run; came[start] = -1;
  pushHeap(start, guess(si, sj));
  let best = start, bestH = guess(si, sj), count = 0;
  while (heap.length && count++ < max) {
    const c = popHeap(), i = c % N, j = (c - i) / N, h = guess(i, j);
    if (closed[c] === run) continue;
    closed[c] = run;
    if (h < bestH) { bestH = h; best = c; }
    if (c === goal) { best = c; break; }
    for (const [di, dj, len] of DIRS) {
      let extra;
      if (di && dj) {
        if (step(i, j, di, 0) !== 0 || step(i, j, 0, dj) !== 0 || step(i + di, j, 0, dj) !== 0 || step(i, j + dj, di, 0) !== 0) continue;
        extra = 0;
      } else { extra = step(i, j, di, dj); if (extra < 0) continue; }
      const n = at(i + di, j + dj), cost = gCost[c] + len + extra;
      if (stamp[n] === run && gCost[n] <= cost) continue;
      stamp[n] = run; gCost[n] = cost; came[n] = c;
      pushHeap(n, cost + guess(i + di, j + dj) * 1.02);
    }
  }
  const path = [];
  for (let c = best; c !== -1; c = came[c]) { const i = c % N, j = (c - i) / N; path.push({ x: i - HALF + 0.5, z: j - HALF + 0.5 }); }
  path.reverse();
  path.complete = best === goal;
  path.length2 = gCost[best];
  if (path.complete) path[path.length - 1] = { x: tx, z: tz };
  return path;
}
