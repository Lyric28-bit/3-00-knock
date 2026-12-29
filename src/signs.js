// Where the things you read in the cabin hang, what is written on them, and which part you are looking at.
// Shared by the drawing and by what E does, so the two can never disagree.
import { UPGRADES, TUNE } from './tuning.js';

// A flat thing facing +z, leaning back by `tilt`. x, y, z is its middle.
export const BOARD = { x: -1.05, y: 1.6, z: 0.135, w: 3.4, h: 1.5, tilt: 0 };
// The control room: what each switch does, over the switches, and what to do when something goes wrong, beside them.
export const OVER = { x: -0.185, y: 2.2, z: -3.8, w: 3.06, h: 0.62 };
export const FIXES = { x: -1.44, y: 1.52, z: -0.16, w: 2.3, h: 1.5 };
export const SWITCHES = key => ({ beacon: ['A LIGHT TO', 'WALK HOME BY'], radio: [`HOLD ${key.radio}`, 'TO TALK'], map: ['DOTS ARE', 'PEOPLE. MOSTLY.'], cameras: ['LOOK OUTSIDE', 'ON THE TV'], fence: ['SLOWS THEM', 'ZAPS US TOO'] });
export const TROUBLE = key => [
  ['KNOCKING', 'DECIDE BEFORE THE BULB DIES'],
  ['LIGHTS OUT', 'FUEL CAN, THEN GENERATOR'],
  ['FUSE BOX', 'SWITCH UP IF ITS LIGHT IS ON'],
  ['HISSING PIPE', 'TURN THE VALVE'],
  ['PHONE', 'JUST ANSWER IT'],
  ['CHIMNEY NOISE', 'LOG ON THE FIRE'],
  ['LOOSE BOARDS', `HOLD ${key.use} TO NAIL THEM`],
  ['BANGING', `HOLD ${key.use} THERE TILL IT STOPS`]
];
export const LAPTOP = { x: -1.93, y: 1.085, z: 2.31, w: 0.6, h: 0.45, tilt: 0.3 };
export const TABLE = { book: { x: -2.6, y: 0.85, z: 2.62 }, tape: { x: -1.3, y: 0.88, z: 2.6 } };
export const GLASSES = TUNE.beaconColours.map((c, i) => ({ c, name: ['amber', 'red', 'green', 'blue', 'violet'][i], x: -6.03, y: 1.76, z: 0.95 + i * 0.275 }));

// Where a look lands on one of them: u and v from 0 to 1, v downwards, d in metres. Null when it misses.
export function hit(s, eye, dir) {
  const c = Math.cos(s.tilt), n = Math.sin(s.tilt), along = dir.y * n + dir.z * c; if (along >= -0.02) return null;
  const d = ((s.y - eye.y) * n + (s.z - eye.z) * c) / along; if (d <= 0) return null;
  const x = eye.x + dir.x * d - s.x, y = eye.y + dir.y * d - s.y, z = eye.z + dir.z * d - s.z, u = x / s.w + 0.5, v = 0.5 - (y * c - z * n) / s.h;
  return u < 0 || u > 1 || v < 0 || v > 1 ? null : { u, v, d };
}

// --- the order screen: two columns, in the order of the list ---------------------
export const SHOP = { w: 1024, h: 768, top: 104, row: 74, rows: 7, pad: 26 };
export function shopRow({ u, v }) {
  const i = Math.floor((v * SHOP.h - SHOP.top) / SHOP.row); if (i < 0 || i >= SHOP.rows) return -1;
  const k = i + (u > 0.5 ? SHOP.rows : 0); return k < UPGRADES.length ? k : -1;
}
// How one line of it stands: what it costs, who wants it, and how many more have to.
export function shopLine(m, u) {
  const cost = m.prices[u.k], here = m.crew.filter(q => q.conn).map(q => q.n), votes = (m.votes['buy:' + u.k] || []).filter(n => here.includes(n));
  return { cost, own: m.upgrades[u.k] || 0, votes, need: Math.floor(here.length / 2) + 1, short: cost == null ? 0 : Math.max(0, cost - m.money) };
}

// --- the whiteboard ----------------------------------------------------------------
// "Got" counts everything that will be sold: what is sold already, last night's loot waiting in the
// crate, and what has gone in tonight. Only a night nobody survives takes any of it away again.
export const HAUL_TIME = Math.floor(TUNE.haul.opens) + ':' + String(Math.round(TUNE.haul.opens % 1 * 60)).padStart(2, '0');
// The house that is nailed shut till late, for tonight's town. done only once the strongbox is in the crate:
// that somebody is carrying it is not for the board to know.
export const haulNote = (town, hour, crate) => ({ house: town.houses[town.haulHouse].number, value: TUNE.haul.value, open: hour >= TUNE.haul.opens, done: crate.includes('strongbox') });
export function boardState(m, night, crate, haul = null) {
  const loot = night ? crate : m.loot.reduce((s, l) => s + l.value, 0), waiting = night ? m.loot.reduce((s, l) => s + l.value, 0) : 0, got = m.earned + waiting + loot, left = 8 - m.night, dead = m.crew.filter(q => q.dead).map(q => q.name);
  const line = m.practice ? (night ? 'JUST PRACTICE. NOTHING HERE COUNTS.' : 'PRACTICE. TICK YOUR NAME TO START.')
    : got >= m.target ? (night ? "THAT'S ENOUGH! STAY ALIVE TILL MORNING." : "THAT'S ENOUGH! SELL IT AND GO.")
    : night ? 'ROB THE HOUSES. BRING IT HERE. FILL THE CRATE.'
    : dead.length ? 'BRING BACK ' + dead.join(' AND ').toUpperCase() + '. LOOK IN THE BOOK.'
    : loot ? 'SELL THE LOOT. SHOP ON THE LAPTOP.' : m.money > 0 ? 'SHOP ON THE LAPTOP.' : 'TONIGHT WE ROB THE HOUSES. FILL THE CRATE.';
  return { need: m.target, got, loot, left, line, haul: night ? haul : null, practice: m.practice, crew: night ? null : m.crew.filter(q => q.conn).map(q => ({ n: q.n, name: q.name, ready: q.ready })) };
}
export const dollars = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-AU');
