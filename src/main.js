// Starts everything, and decides whether this browser runs the game or joins one.
import { Game } from './sim/game.js';
import { Client } from './client.js';
import { UI } from './ui.js';
import { View } from './render/view.js';
import { Sound } from './sound.js';
import { Voice } from './voice.js';
import { Net } from './net.js';
import { settings, store } from './settings.js';
import { log, report } from './report.js';
import { VERSION } from './version.js';
import { TRICKS } from './tuning.js';

const Q = new URLSearchParams(location.search), DEBUG = Q.has('debug'), WEEK = 'three-knock-week-v1', GRUDGE = 'three-knock-grudge';
const canvas = document.getElementById('view'), ui = new UI(document.getElementById('ui'));
const view = new View(canvas, settings);
let audio, sound, voice, net, game, client, choice = 'rec', room = (Q.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), muted = false, playing = false, code = '', loaded = null, acc = 0, viewAcc = 0, fps = 60, hello = null;
// A page refresh mid-night keeps the same key, so you come back as yourself.
let key = null; try { key = sessionStorage.getItem('three-knock-key') || crypto.randomUUID(); sessionStorage.setItem('three-knock-key', key); } catch { key = String(Math.random()); }

function boot() {
  log('start ' + VERSION);
  ui.consent(room, async c => {
    choice = c;
    audio = new AudioContext(); await audio.resume();
    sound = new Sound(audio); sound.volume(settings.volume);
    let error = '';
    if (c !== 'nomic') {
      ui.busy('Your browser is asking for the microphone.');
      voice = new Voice(audio, sound.out, log); voice.gain(settings.mic); voice.pushToTalk(settings.ptt);
      try {
        await voice.start({ record: c === 'rec' });
        ui.calibrate('Say a sentence or two, the way you would talk to a friend.');
        await voice.calibrate(DEBUG ? 1 : 4);
      } catch (e) {
        log('mic ' + (e.code || e.message));
        error = e.code === 'none' ? 'No microphone was found. You can still play, but nobody will hear you.' : 'The browser blocked the microphone. Allow it from the icon beside the address and reload, or carry on without.';
        choice = 'nomic';
      }
    } else voice = new Voice(audio, sound.out, log);      // still needed to hear the others
    menu(error);
  });
}
function menu(error = '') {
  playing = false; document.exitPointerLock?.();
  ui.main({ error, room, grudge: +store.get(GRUDGE) || 0, week: store.get(WEEK), host, join, solo, settings: () => openMenu() });
}
const me = () => ({ version: VERSION, name: settings.name || 'Nobody', rec: choice === 'rec', mic: choice !== 'nomic', key });

// --- making the two halves ----------------------------------------------------
function makeClient(id, send) {
  client = new Client({ view, sound, voice, ui, send });
  client.id = id;
  client.voiceList = () => client.known || [];
  client.preview = v => voice.playClip(client.idOf(v.n) === id ? 'me' : client.idOf(v.n), v.id, { x: client.me.x, y: client.me.y, z: client.me.z, rough: 0, muffle: 0, radio: 1 });
  client.playBest = b => { const o = client.idOf(b.n); if (o) voice.playClip(o === id ? 'me' : o, b.id, { x: client.me.x, y: client.me.y + 1.6, z: client.me.z, rough: 0.1, muffle: 0, radio: 1 }); };
  client.known = [];
  client.onPeers = ids => net?.setPeers(ids.filter(i => i !== id));
  client.onSave = w => store.set(WEEK, w);
  ui.onGrudge = n => store.set(GRUDGE, (+store.get(GRUDGE) || 0) + n);
  voice.silence(false); voice.tag = () => client.tagNow();
  voice.onClip = (meta, buf) => { keepClip(client.myN, meta); net?.clip({ ...meta, from: undefined }, buf); send({ t: 'act', a: 'clip', id: meta.id, tag: meta.tag, dur: meta.dur, lv: meta.lv }); };
  voice.onDrop = ids => { client.known = client.known.filter(c => !(c.n === client.myN && ids.includes(c.id))); net?.clip({ drop: ids }, new ArrayBuffer(0)); send({ t: 'act', a: 'clipdrop', ids }); };
  ui.onRoom = m => { if (!playing) ui.room({ code, link: location.origin + location.pathname + '?room=' + code, crew: m.crew, host: !!game, week: loaded && m.night, start: () => client.act({ a: 'start' }), practice: (night, money) => client.act({ a: 'practice', night, money }) }); };
  const was = ui.phase.bind(ui); ui.phase = (p, c) => { playing = true; was(p, c); };
  window.knock = DEBUG ? { client, game, net, voice, view, sound, ui } : undefined;
}
const keepClip = (n, meta) => { client.known.push({ n, id: meta.id, tag: meta.tag }); if (client.known.length > 100) client.known.shift(); };
function wireNet() {
  net.onClip = (from, meta, buf) => {
    if (meta.drop) { client.known = client.known.filter(c => !meta.drop.includes(c.id)); return; }
    voice.store(from, meta, buf); const n = client.crew.find(c => c.id === from)?.n; if (n) keepClip(n, meta);
  };
  net.onStream = (from, stream) => voice.addPeer(from, stream);
  net.onLink = from => { for (const c of voice.mine()) net.clipTo(from, c.meta, c.buf); };      // somebody new: give them what they missed
  if (voice.stream && choice !== 'nomic') net.setMic(voice.stream);
}
const newNet = () => new Net({ version: VERSION, server: Q.get('server') || undefined, lag: +Q.get('lag') || 0, log });

// --- running the game here ----------------------------------------------------
function startGame(id, isSolo) {
  game = new Game({ seed: Q.has('seed') ? +Q.get('seed') : (Math.random() * 2 ** 31) | 0, solo: isSolo, debug: DEBUG });
  makeClient(id, m => fromPlayer(id, m));
  const p = game.addPlayer({ id, ...me() }); p.host = true; p.grudge = 0;
  if (loaded) game.handleAction(id, { a: 'week', save: loaded });
  if (window.knock) window.knock.game = game;
  game.sendLobby(); deliver();
}
function fromPlayer(id, m) { if (!m || !game) return; if (m.t === 'move') game.move(id, m); else if (m.t === 'act') { game.handleAction(id, m); deliver(); } }
function deliver() { for (const { to, msg } of game.drain()) if (to === client.id) client.receive(msg); else net?.send(to, msg); }

async function host(week = null) {
  if (!settings.name?.trim()) return menu('Type your name first, so they know whose voice it is.');
  ui.busy('Opening a cabin.'); loaded = week;
  net = newNet();
  try { code = await net.host(); } catch (e) { log('host ' + (e.code || e.message)); net.close(); net = null; return menu('Could not reach the server that connects players. Check your internet and try again.'); }
  net.onJoin = (from, h) => {
    const back = game.list.some(p => p.key === h.key);
    if (!back && game.list.length >= 4) return { ok: false, why: 'full' };
    setTimeout(() => { game.addPlayer({ id: from, name: h.name, rec: h.rec, mic: h.mic, key: h.key }); deliver(); }, 0);
    return { ok: true };
  };
  net.onMessage = fromPlayer;
  net.onLeave = from => { game.dropPlayer(from); voice.removePeer(from); voice.forget(from); deliver(); };
  startGame(net.id, false); wireNet();
}
function solo() { loaded = null; code = ''; net = null; startGame('me', true); client.act({ a: 'start' }); }

async function join(text) {
  if (!settings.name?.trim()) { if (text?.trim().length === 6) room = text.trim().toUpperCase(); return menu('Type your name first, so they know whose voice it is.'); }
  const c = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 6) return menu('A cabin code has six letters and numbers.');
  ui.busy('Walking up to cabin ' + c + '.');
  net = newNet(); code = c; hello = me();
  const early = []; net.onMessage = (_, m) => early.push(m);
  try { await net.join(c, hello); } catch (e) {
    log('join ' + (e.code || e.message)); net.close(); net = null;
    return menu({ 'no-room': 'There is no cabin with that code. Check it with the host.', full: 'That cabin is full. Four is the most it holds.', version: 'You and the host have different versions. Both of you should reload the page.' }[e.code] || 'Could not connect to the host. Some networks block it. A phone hotspot is the quickest thing to try.');
  }
  makeClient(net.id, m => net.toHost(m)); wireNet();
  net.onMessage = (_, m) => client.receive(m);
  net.onLeave = from => { voice.removePeer(from); voice.forget(from); };
  net.onHostGone = () => { quit(); ui.gone('The cabin is gone', () => menu()); };
  for (const m of early) client.receive(m);
}
function quit() { net?.close(); voice?.clear(); if (client) for (const id of client.loops) sound.loop(id, null, null); net = null; game = null; client = null; playing = false; document.exitPointerLock?.(); }

// --- every frame --------------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000); last = now; fps += (1 / Math.max(dt, 0.001) - fps) * 0.05;
  if (game && !game.paused) {
    acc += dt * (DEBUG ? +(window.knockSpeed || 1) : 1); let n = 0;
    while (acc >= 0.05 && n++ < 40) { game.tick(0.05); acc -= 0.05; } if (n >= 40) acc = 0;
    viewAcc += dt;
    if (viewAcc >= 0.1) { viewAcc %= 0.1; if (game.phase !== 'lobby') { for (const p of game.list) if (p.conn) game.send(p.id, game.view(p.id)); game.gone = []; } }
    deliver();
  }
  if (client) client.frame(Math.min(dt, 0.1), document.pointerLockElement === canvas || DEBUG && window.knockFree); else view.frame(dt, { mode: 'title', hour: 1.5, day: false, me: null, ppl: [], mon: [], bod: [], cab: null, bc: '#fff1d0' });
}
requestAnimationFrame(frame);

// The host's browser is the game, so when it stops, everyone stops.
document.addEventListener('visibilitychange', () => { if (!game || !net || Q.has('nopause')) return; const on = document.hidden; if (game.paused === on) return; game.paused = on; game.all({ t: 'event', e: 'paused', on }); deliver(); log(on ? 'host hidden, paused' : 'host back'); last = performance.now(); });
addEventListener('pagehide', () => net?.close());

// --- keys and mouse -----------------------------------------------------------
const nameOf = codeName => Object.keys(settings.keys).find(k => settings.keys[k] === codeName);
// Esc closes what is open. While it is held the mouse stays free: taking it back then makes the browser
// see Esc as "let go of the mouse", and that would open the menu.
let bagShut = -1e9, escHeld = false, escClosed = -1e9, menuAt = 0;
const lock = () => { if (playing && !escHeld && !ui.blocking && document.pointerLockElement !== canvas) canvas.requestPointerLock()?.catch?.(() => {}); };
addEventListener('keydown', e => {
  if (e.code === 'Escape') {
    escHeld = true;
    const open = ui.has('menu') ? 'menu' : ui.has('ledger') ? 'ledger' : '';
    if (!open && (client?.satchel.close() || performance.now() - bagShut < 300)) return;
    if (!open) { if (!e.repeat && client && playing && !ui.blocking && !ui.has('report')) openMenu(); return; }      // only arrives here when the mouse is already free
    if (e.repeat || open === 'menu' && performance.now() - menuAt < 250) return;      // the same press that opened it
    escClosed = performance.now();
    if (open === 'menu') ui.panel('menu', null); else ui.openLedger(false);
    return;
  }
  if (!client || !playing || e.target.tagName === 'INPUT') return;
  const n = nameOf(e.code);
  if (n === 'crew' || n === 'up') e.preventDefault();
  if (n === 'radio') client.keys.add(n);          // the radio check works with the book open
  if (ui.blocking || e.repeat) return;
  if (n) { client.keys.add(n); client.press(n); }
  if (n && !client.keys.has('crew')) lock();      // after Esc the browser wants a key or a click before it gives the mouse back
  if (n === 'crew' && client.me.dead && !client.day) { if (document.pointerLockElement) letGo = true; document.exitPointerLock(); ui.drawWheel(client); }
  const d = /^Digit([1-9])$/.exec(e.code)?.[1];
  if (d) { if (client.me.dead) { const t = TRICKS.filter(t => t.k !== 'wear' || client.w?.me?.own)[d - 1]; if (t) { client.trick = t.k; ui.drawWheel(client); } } else if (client.satchel.open) client.satchel.digit(+d); else { const g = client.gearList()[d - 1]; client.gear = client.gear === g ? null : g; if (client.gear) ui.say({ rope: 'Rope', wedge: 'Door wedge', flareGun: 'Flare gun', mirror: 'Mirror', decoy: 'Decoy' }[g]); } }
});
addEventListener('keyup', e => { if (e.code === 'Escape') { escHeld = false; lock(); return; } if (!client) return; const n = nameOf(e.code); if (!n) return; if (client.keys.delete(n) && playing) client.release(n); if (n === 'crew' && client.me.dead) lock(); });
addEventListener('blur', () => { escHeld = false; if (client) { for (const n of [...client.keys]) client.release(n); client.keys.clear(); } });
canvas.addEventListener('mousedown', e => { if (!client || !playing) return; if (document.pointerLockElement !== canvas) return lock(); if (e.button === 0) client.click(); });
addEventListener('mousemove', e => { if (client && document.pointerLockElement === canvas) client.look(e.movementX, e.movementY); });
addEventListener('resize', () => view.resize());
addEventListener('wheel', e => { if (client && playing && !ui.blocking) client.satchel.step(Math.sign(e.deltaY)); }, { passive: true });
// Push to talk works everywhere: in the lobby, with the book open, in the menu. The radio key counts as well.
const talking = new Set(), talkKey = e => e.code === settings.keys.talk || e.code === settings.keys.radio;
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox' || !talkKey(e)) return; talking.add(e.code); voice?.hold(true); });
addEventListener('keyup', e => { if (talking.delete(e.code) && !talking.size) voice?.hold(false); });
addEventListener('blur', () => { talking.clear(); voice?.hold(false); });
let lockedOnce = false, letGo = false;      // letGo: the dead free the mouse on purpose, to use their list
document.addEventListener('pointerlockchange', () => {
  const on = document.pointerLockElement === canvas; if (on) { lockedOnce = true; return; }
  if (client) { for (const n of [...client.keys]) if (n !== 'crew') client.release(n); client.keys.clear(); }
  if (letGo) { letGo = false; return; }
  if (client?.satchel.close()) { bagShut = performance.now(); return; }      // Esc with the bag open only closes the bag
  if (playing && lockedOnce && !ui.blocking && !ui.has('report') && performance.now() - escClosed > 400) openMenu();
});
ui.onBlock = b => { if (b) document.exitPointerLock?.(); else setTimeout(lock, 0); };

function openMenu() {
  menuAt = performance.now();
  ui.menu({
    playing, muted, resume: () => { ui.panel('menu', null); lock(); }, leave: () => { ui.panel('menu', null); quit(); menu(); },
    apply: () => { sound?.volume(settings.volume); voice?.gain(settings.mic); voice?.pushToTalk(settings.ptt); view.resize(); }, voice: choice === 'nomic' ? null : voice,
    mute: () => { muted = !muted; if (client) client.muted = muted; voice?.mute(muted); return muted; },
    stopRec: choice === 'rec' && voice ? () => { choice = 'norec'; voice.setRecord(false); client?.act({ a: 'rec', on: 0 }); } : null,
    report: () => report({ 'room size': client?.crew.length || 0, host: !!game, night: client?.lobby?.night ?? '-', phase: client?.phase ?? 'title', hour: client?.hour?.toFixed(2) ?? '-', fps: Math.round(fps), draws: view.stats?.calls, microphone: choice, clips: JSON.stringify(voice?.counts?.() || {}), connection: '\n' + (net?.state() || 'none') })
  });
}
if (DEBUG) window.knockDebug = o => client?.act({ a: 'debug', ...o });
if (DEBUG) { for (const k of ['hour', 'night', 'money']) if (Q.has(k)) window['knock_' + k] = +Q.get(k); const t = setInterval(() => { if (game?.phase === 'day' && Q.has('night')) { game.setDebug({ night: +Q.get('night') }); Q.delete('night'); } if (game?.phase === 'day' && Q.has('money')) { game.setDebug({ money: +Q.get('money') }); Q.delete('money'); } if (game?.phase === 'night' && Q.has('hour')) { game.setDebug({ hour: +Q.get('hour') }); clearInterval(t); } }, 300); }
boot();
