// Words on the screen: title, ledger, prompts, the dead's list of tricks, the report at sunrise.
// Everything a player typed goes in as plain text, never as HTML.
import { CONFIG } from './config.js';
import { COATS, UPGRADES, PERKS, TRICKS, TUNE } from './tuning.js';
import { settings, saveSettings, KEYS, KEY_NAMES, keyName } from './settings.js';
import { VERSION } from './version.js';

export function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e[k] = v; else if (k === 'style') Object.assign(e.style, v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
const clock = h => { const m = Math.floor(h * 60); return (Math.floor(m / 60) || 12) + ':' + String(m % 60).padStart(2, '0'); };
const cell = n => el('span', {}, money(n));
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-AU');
const HOW = { listener: 'found by what listens', tall: 'picked up by something tall', guest: 'left alone with the wrong person', door: 'left on the porch', intruder: 'caught by what got in', left: 'walked off and never came back' };

export class UI {
  constructor(root) {
    this.root = root; this.blocking = true; this.panels = {};
    this.dot = el('.dot'); this.prompt = el('.prompt'); this.sayEl = el('.say'); this.card = el('.card'); this.black = el('.black', { style: { opacity: 0 } });
    this.ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.ring.setAttribute('viewBox', '0 0 46 46'); this.ring.setAttribute('class', 'ring');
    this.arc = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); for (const [k, v] of [['cx', 23], ['cy', 23], ['r', 20], ['pathLength', 100], ['stroke-dasharray', '0 100']]) this.arc.setAttribute(k, v); this.ring.append(this.arc);
    this.fear = el('.fear', {}, el('i')); this.crewEl = el('.crew'); this.wheel = el('.wheel');
    root.append(this.black, this.dot, this.ring, this.prompt, this.sayEl, this.card, this.fear, this.crewEl, this.wheel);
    for (const e of [this.dot, this.ring, this.fear, this.crewEl, this.wheel]) e.style.display = 'none';
  }
  panel(name, node) { this.panels[name]?.remove(); if (node) { this.panels[name] = node; this.root.append(node); } else delete this.panels[name]; this.blocking = !!(this.panels.title || this.panels.ledger || this.panels.menu || this.panels.end); this.onBlock?.(this.blocking); }
  has(name) { return !!this.panels[name]; }

  // --- before the game ----------------------------------------------------
  title(...kids) { this.panel('title', el('.title', {}, el('h1', {}, '3:00 Knock'), ...kids)); if (!this.version) this.root.append(this.version = el('.version', {}, VERSION)); this.version.style.display = ''; }
  consent(room, pick) {
    this.title(
      el('p', {}, 'This game records short clips of your voice while you play and plays them back to your friends. Clips are never saved and disappear when you close the game.'),
      el('p', {}, 'Leave your Discord call. The game only works if you use its voice chat. Wear headphones, or your microphone picks up everyone else.'),
      room && el('p.small', {}, 'You have been invited to cabin ' + room + '.'),
      el('.menu', {}, el('button', { onclick: () => pick('rec') }, 'Play'), el('button', { onclick: () => pick('norec') }, 'Play without being recorded'), el('button', { onclick: () => pick('nomic') }, 'Play without a microphone')));
  }
  main(o) {
    const name = el('input', { type: 'text', maxlength: 12, placeholder: 'your name', 'aria-label': 'Your name', autocomplete: 'off', spellcheck: 'false', oninput: e => { settings.name = e.target.value.trim(); saveSettings(); } }), code = el('input', { type: 'text', maxlength: 6, placeholder: 'code', 'aria-label': 'Room code', autocomplete: 'off', spellcheck: 'false', onkeydown: e => e.key === 'Enter' && o.join(code.value) });
    name.value = settings.name; code.value = o.room || '';
    this.title(
      o.error && el('p.bad', {}, o.error),
      el('.row', {}, name, o.grudge ? el('span.small', {}, 'Grudge: ' + o.grudge) : null),
      el('.menu', {},
        o.room ? el('button', { onclick: () => o.join(code.value) }, 'Join ' + o.room) : null,
        el('button', { onclick: () => o.host() }, 'Open a cabin'),
        o.week ? el('button', { onclick: () => o.host(o.week) }, `Go back to night ${o.week.night} of the last one`) : null,
        el('.row', { style: { margin: 0 } }, el('button', { onclick: () => o.join(code.value) }, 'Join with a code'), code),
        el('button', { onclick: o.solo }, 'Alone, to look around'), el('button', { onclick: () => this.how(() => this.main(o)) }, 'How it works'), el('button', { onclick: o.settings }, 'Settings')));
  }
  how(back) {
    this.title(el('h2', {}, 'How it works'),
      el('p', {}, 'Loot the houses, get home, sell it. Reach the target in seven nights. One of you stays in the cabin as the Keeper and is the only one who can see where everyone is.'),
      el('p', {}, 'Something out there has your voices. It can sound like anyone, at any time. It can only look like someone who is dead, and nobody will tell you who that is.'),
      el('p', {}, 'When somebody wants in, you get as long as the bulb over the door takes to burn out. Leave a friend out there and they are gone. Let the wrong one in and it is in the house with you.'),
      el('p.small', {}, `${keyName(settings.keys.use)} uses things, ${keyName(settings.keys.torch)} is your torch, hold ${keyName(settings.keys.radio)} for the radio, ${keyName(settings.keys.flare)} drops a flare, ${keyName(settings.keys.crew)} shows your watch and bag. The rest is in Settings.`),
      el('.menu', {}, el('button', { onclick: back }, 'Back')));
  }
  busy(text) { this.title(el('p', {}, text)); }
  calibrate(text) { this.title(el('h2', {}, 'Your normal voice'), el('p', {}, text)); }
  room(o) {
    // o: { code, link, crew, host, start, practice, id }
    const night = el('input', { type: 'number', min: 1, max: 7, value: this.pn || 1, 'aria-label': 'Night', style: { width: '2.2em' }, oninput: e => { this.pn = e.target.value; } }), cash = el('input', { type: 'number', min: 0, max: 9999, step: 50, value: this.pm ?? 500, 'aria-label': 'Money', style: { width: '4em' }, oninput: e => { this.pm = e.target.value; } });
    if (document.activeElement?.type === 'number' && this.panels.title?.contains(document.activeElement)) { const c = this.panels.title.querySelector('.crewlist'); if (c) { c.replaceWith(this.crewList(o.crew)); return; } }
    this.title(
      o.code ? el('.row', {}, el('span.code', {}, o.code), el('button', { onclick: e => { navigator.clipboard?.writeText(o.link).then(() => { e.target.textContent = 'Copied'; }, () => this.say(o.link)); } }, 'Copy the link')) : null,
      this.crewList(o.crew),
      o.host ? el('.menu', { style: { marginTop: '1.4rem' } }, el('button', { onclick: o.start }, o.week ? `Start night ${o.week}` : 'Start the week'),
        el('.row', { style: { margin: 0 } }, el('button', { onclick: () => o.practice(+night.value, +cash.value) }, 'Practice night'), night, el('span.small', {}, 'with $'), cash)) : el('p.small', {}, 'Waiting for the host to start.'));
  }
  crewList(crew) { return el('.crewlist', {}, crew.map(c => el('div', { style: { color: this.coat(c.n), fontSize: '27px' } }, c.name + (c.mic ? '' : ', no microphone') + (c.conn ? '' : ', gone')))); }
  coat(n) { return ['#d9b84a', '#cf6a58', '#74ab83', '#7ba6cf'][n - 1] || '#d8d2c0'; }

  // --- in the game --------------------------------------------------------
  phase(p, client) {
    this.panel('title', null); if (this.version) this.version.style.display = 'none'; this.panel('report', null); this.panel('end', null);
    this.dot.style.display = ''; this.wheel.style.display = 'none'; this.fear.style.display = 'none'; this.dead = false;
    if (p === 'day') { this.client = client; this.openLedger(true); } else this.openLedger(false);
  }
  say(text) { this.sayEl.textContent = text; this.sayEl.style.opacity = 1; clearTimeout(this.sayT); this.sayT = setTimeout(() => { this.sayEl.style.opacity = 0; }, 2600 + text.length * 28); }
  nightCard(n, line) { this.card.replaceChildren('Night ' + n, el('span', {}, line)); this.card.style.transition = ''; this.card.style.opacity = 1; clearTimeout(this.cardT); this.cardT = setTimeout(() => { this.card.style.opacity = 0; }, 5200); }
  blink() { this.black.style.transition = 'none'; this.black.style.opacity = 1; requestAnimationFrame(() => requestAnimationFrame(() => { this.black.style.transition = ''; this.black.style.opacity = 0; })); }
  died(how, client) {
    this.dead = true; this.client = client; this.blink();
    const line = { still: 'You are still dead. They can bring you back in the morning.', late: 'They are already out there. You can watch until dawn.' }[how] || 'You are dead. Nobody has been told.';
    this.say(line); this.drawWheel(client);
  }
  grudge(n) { this.onGrudge?.(n); if (n >= 10) this.say('Grudge +' + n); }
  hud(c, w, active) {
    const me = w.me || {}, hold = me.hold, t = c.target, dead = c.me.dead;
    this.dot.style.opacity = t ? 0.95 : 0.4;
    const text = active && t && !c.jump?.on && !(c.hushT > performance.now()) && !this.panels.report && !(dead && !c.day) ? t.label : '';
    if (dead || c.keys.has('crew') || this.panels.report) { this.card.style.transition = 'none'; this.card.style.opacity = 0; } if (this.prompt.textContent !== text) this.prompt.textContent = text;
    this.ring.style.display = hold && active ? '' : 'none'; if (hold) this.arc.setAttribute('stroke-dasharray', Math.round(hold[1] * 100) + ' 100');
    const haunt = dead && !c.day && !this.panels.report; this.fear.style.display = haunt ? '' : 'none'; if (dead) this.fear.firstChild.style.width = (me.fear || 0) + '%';
    if (haunt && this.wheel.style.display === 'none') this.drawWheel(c); if (!haunt) this.wheel.style.display = 'none';
    const show = active && c.keys.has('crew') && !dead; this.crewEl.style.display = show ? '' : 'none';
    if (show) {
      const gear = c.gearList(), names = { rope: 'rope', wedge: 'door wedge', flareGun: 'flare gun (' + (me.gear?.flareGun || 0) + ')', mirror: 'mirror', decoy: 'decoy' };
      this.crewEl.replaceChildren(el('.time', {}, c.day ? 'Morning' : clock(w.h)), ...c.crew.map(p => el('span.who', { style: { color: this.coat(p.n) } }, p.name)),
        el('.bag', {}, me.hv ? 'Carrying ' + (me.hv === 'body' ? 'one of you' : 'the ' + me.hv) : me.bag?.length ? me.bag.join(', ') : 'Empty bag', el('div.small', {}, `${me.bag?.length || 0} of ${me.room || 4} in the bag, ${me.fl ?? 0} flares`), gear.length ? el('div.small', {}, gear.map((g, i) => `${i + 1} ${names[g]}${c.gear === g ? ' (in hand)' : ''}`).join(', ')) : null));
    }
  }
  drawWheel(c) {
    const me = c.w?.me || {}, w = this.wheel; if (me.visitor || c.day) { w.style.display = 'none'; return; }
    w.style.display = 'grid';
    const costs = CONFIG.ghost.cost, dear = me.dear ? CONFIG.ghost.lastAliveCost : 1, own = c.voice ? c.voiceList() : [];
    w.replaceChildren(...TRICKS.filter(t => t.k !== 'wear' || me.own).map((t, i) => el('button' + (c.trick === t.k ? '.on' : ''), { onclick: () => { c.trick = t.k; this.drawWheel(c); } }, el('b', {}, Math.round(costs[t.k] * dear)), t.name)),
      el('button', {}, el('b', {}, me.helped ? '' : 0), me.helped ? 'You have already helped' : `Help them, once (${keyName(settings.keys.use)})`),
      c.trick === 'clip' || c.wearing ? el('.clips', {}, own.map(v => el('button' + (c.clip?.id === v.id ? '.on' : ''), { onclick: () => { c.clip = v; c.preview(v); this.drawWheel(c); } }, `${c.nameOf(v.n)}, ${{ intercom: 'at the door', lost: 'lost', radio: 'on the radio', loud: 'shouting', normal: 'talking' }[v.tag] || 'talking'}`))) : '');
  }

  // --- the ledger ---------------------------------------------------------
  lobby(m, c) { this.m = m; this.client = c; if (m.phase === 'lobby') this.onRoom?.(m); else if (m.phase === 'won' || m.phase === 'lost') this.ending(m, c); else if (this.has('ledger')) this.drawLedger(); }
  perks(p) { this.pick = p.pick; this.have = p.have; if (this.has('ledger')) this.drawLedger(); }
  openLedger(on) { if (!on) { this.panel('ledger', null); return; } this.panel('ledger', el('.ledger', { role: 'dialog', 'aria-label': 'Ledger' })); this.drawLedger(); }
  ticks(key) { return (this.m.votes[key] || []).map(n => el('span.tick', { style: { background: COATS[n - 1] } })); }
  drawLedger() {
    const m = this.m, c = this.client, p = this.panels.ledger; if (!m || !p) return;
    const top = p.scrollTop, act = a => () => c.act(a), sum = m.loot.reduce((s, l) => s + l.value, 0), mine = m.crew.find(q => q.id === c.id), dead = m.crew.filter(q => q.dead), ready = m.crew.filter(q => q.conn && q.ready).length, conn = m.crew.filter(q => q.conn).length;
    const left = [
      el('h3', {}, 'Last night'),
      ...(m.loot.length ? m.loot.map(l => el('.line', {}, l.name + (l.half ? ', damaged' : ''), cell(l.value))) : [el('.note', {}, 'Nothing to sell.')]),
      m.loot.length ? el('button.line.sum', { onclick: act({ a: 'sell' }) }, 'Sell the lot', cell(sum)) : null,
      el('h3', {}, 'The week'),
      m.practice ? el('.note', {}, 'Practice. Nothing here counts.') : el('.line', {}, 'Sold so far', cell(m.earned)), m.practice ? null : el('.line', {}, 'Needed by the seventh sunrise', cell(m.target)),
      el('.line.sum' + (m.money < 0 ? '.red' : ''), {}, m.money < 0 ? 'Owed' : 'To spend', cell(m.money)),
      dead.length ? el('h3', {}, 'Bring back') : null,
      ...dead.map(q => el('button.line', { onclick: act({ a: 'revive', n: q.n }) }, q.name, cell(q.cost), el('span', {}, this.ticks('revive:' + q.n)))),
      el('h3', {}, 'Who keeps the cabin tonight'),
      ...m.crew.filter(q => q.conn && !q.dead).map(q => el('button.line' + (m.keeper === q.n ? '.sum' : ''), { onclick: act({ a: 'keeper', n: q.n }) }, (m.keeper === q.n ? '→ ' : '') + q.name, el('span', {}, this.ticks('keeper:' + q.n)))),
      this.pick?.length ? el('h3', {}, 'You lived. Choose one') : null, ...(this.pick || []).map(k => el('button.line', { onclick: act({ a: 'perk', k }), style: { display: 'block' } }, el('b', {}, PERKS[k].name + '. '), PERKS[k].good + ' ' + PERKS[k].bad)),
      this.have?.length && !this.pick?.length ? el('.note', {}, 'You have: ' + this.have.map(k => PERKS[k].name.toLowerCase()).join(', ') + '.') : null
    ];
    const right = [
      el('h3', {}, 'To buy. More than half of you must tick it'),
      ...UPGRADES.map(u => { const have = m.upgrades[u.k] || 0, cost = m.prices[u.k]; return el('button.line', { disabled: cost == null, title: u.text, onclick: act({ a: 'buy', k: u.k }) }, el('span' + (cost == null ? '.bought' : ''), {}, u.name + (have && cost != null ? ', again' : '')), el('span', {}, this.ticks('buy:' + u.k)), cost == null ? 'have' : money(cost)); }).flatMap((b, i) => [b, el('.note', {}, UPGRADES[i].text)]),
      m.upgrades.beacon ? el('div', {}, 'Beacon colour ', TUNE.beaconColours.map(k => el('button', { 'aria-label': 'Beacon colour ' + k, onclick: act({ a: 'colour', c: k }), style: { display: 'inline-block', width: '20px', height: '14px', marginLeft: '8px', background: k, outline: m.colour === k ? '2px solid #2b2620' : 'none' } }))) : null
    ];
    p.replaceChildren(el('h2', {}, 'Before night ' + m.night), el('.two', {}, el('div', {}, left), el('div', {}, right)),
      el('.note', { style: { marginTop: '28px' } }, m.solo ? 'You are on your own, so the cabin looks after its own beacon, radio and door.' : `Radio check: hold ${keyName(settings.keys.radio)} and tell the others where you are headed.`),
      el('.foot', {}, el('button', { onclick: act({ a: 'ready' }) }, mine?.ready ? 'Ready. Not yet, wait' : 'I am ready'), el('span', {}, `${ready} of ${conn} ready`), mine?.host && conn > 1 && m.crew.every(q => !q.conn || q.ready || q === mine) ? el('button', { onclick: act({ a: 'start' }) }, 'Start the night') : null, el('button', { onclick: () => this.openLedger(false) }, 'Close the book')));
    p.scrollTop = top;
  }

  // --- morning ------------------------------------------------------------
  sunrise(r, c) {
    const N = n => c.nameOf(n), list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0], lines = [];
    for (const d of r.deaths) lines.push(`${N(d.n)} died at ${clock(d.hour)}, ${HOW[d.how] || 'somehow'}.` + (d.body === 'taken' ? ' After that, it was not ' + N(d.n) + '.' : ''));
    if (!r.deaths.length) lines.push('Nobody died.');
    for (const d of r.door.slice(-7)) {
      const real = d.real.length ? list(d.real.map(N)) : '', at = clock(d.hour);
      if (d.cupboard) lines.push(`At ${at} you let it out of the cupboard.`);
      else if (d.guest && real) lines.push(`At ${at} ${real} stood at the door with something beside them. ${d.opened ? 'You let them both in.' : 'You opened for neither.'}`);
      else if (d.guest) lines.push(`At ${at} it stood at the door using ${N(d.voice)}'s voice. ${d.opened ? 'You let it in.' : 'You left it there.'}`);
      else lines.push(`At ${at} it really was ${real}. ${d.opened ? 'You let them in.' : 'You did not open the door.'}`);
    }
    for (const g of r.ghosts) lines.push(`${N(g.n)} did ${g.tricks} thing${g.tricks === 1 ? '' : 's'} to you after dying` + (g.letin ? ', and got it through the door.' : g.turns ? ', and sent somebody the wrong way.' : '.'));
    lines.push(r.wipe ? (r.lost ? `Nobody was left to bring back the ${money(r.lost)} you found.` : 'Nobody was left.') : r.loot ? `You brought home ${money(r.loot)}${r.haul ? ', the strongbox with it' : ''}.` : 'You brought home nothing.');
    this.openLedger(false); this.dot.style.display = 'none';
    this.panel('report', el('.report', {}, el('h2', {}, 'Sunrise'), lines.map((l, i) => el('p', { style: { animationDelay: 0.8 + i * 1.1 + 's' } }, l)), r.best ? el('p', { style: { animationDelay: 1.6 + lines.length * 1.1 + 's' } }, 'Listen.') : null));
    if (r.best) setTimeout(() => c.playBest(r.best), 2600 + lines.length * 1100);
  }
  ending(m, c) {
    const won = m.phase === 'won', host = m.crew.find(q => q.id === c.id)?.host; this.openLedger(false); this.panel('report', null);
    this.panel('end', el('.title', { style: { pointerEvents: 'auto' } }, el('h1', {}, won ? 'You got out' : 'The cabin is gone'), el('p', {}, m.practice ? 'That was practice.' : won ? `${money(m.earned)}, and a car that starts.` : `You needed ${money(m.target)} and sold ${money(m.earned)}. Somebody else will have the cabin by winter.`),
      ...[...m.crew].sort((a, b) => b.grudge - a.grudge).filter(q => q.grudge).map(q => el('p.small', {}, `${q.name} holds a grudge of ${q.grudge}.`)), host ? el('.menu', {}, el('button', { onclick: () => c.act({ a: 'start' }) }, 'Another week')) : el('p.small', {}, 'The host can start another week.')));
  }
  paused(on) { this.panel('paused', on ? el('.title', {}, el('h2', {}, 'Paused'), el('p', {}, 'The host has switched to another window. It carries on when they come back.')) : null); }
  gone(text, back) { this.openLedger(false); for (const k of ['menu', 'report', 'paused', 'end']) this.panel(k, null); this.title(el('h2', {}, text), el('.menu', {}, el('button', { onclick: back }, 'Back to the start'))); }

  // --- Esc ----------------------------------------------------------------
  menu(o) {
    const S = settings, range = (label, k, min, max, step) => [el('label', { for: 's-' + k }, label), el('input', { id: 's-' + k, type: 'range', min, max, step, value: S[k], oninput: e => { S[k] = +e.target.value; saveSettings(); o.apply(); } })], keys = el('.sets');
    const drawKeys = wait => keys.replaceChildren(...Object.keys(KEYS).flatMap(k => [el('span', {}, KEY_NAMES[k]), el('button', { onclick: () => { drawKeys(k); const f = e => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', f, true); if (!/^(Control|Meta|Escape)/.test(e.code)) { for (const j in S.keys) if (S.keys[j] === e.code) S.keys[j] = S.keys[k]; S.keys[k] = e.code; saveSettings(); } drawKeys(); }; addEventListener('keydown', f, true); } }, wait === k ? 'press a key' : keyName(S.keys[k]))]), el('span', {}, 'Use gear or trick'), el('span', {}, 'Left click'), el('span', {}, 'Choose gear'), el('span', {}, '1 to 4')); drawKeys();
    // The line under it moves whenever the microphone hears something, so nobody has to wonder.
    const level = el('i'), says = el('span.small', {}, o.voice ? 'The line moves when it hears you.' : 'You are playing without a microphone. Reload the page to use one.'), test = el('button', { disabled: !o.voice, onclick: async () => {
      if (o.muted) { says.textContent = 'Your microphone is off. Switch it on first.'; return; }
      test.disabled = true; says.textContent = 'Say something. Only you will hear this.';
      const r = await o.voice.test(3, () => { says.textContent = 'This is what your friends hear.'; }).catch(() => null); test.disabled = false;
      says.textContent = r?.heard ? 'It works.' + (r.top < 0.45 ? ' You are quiet, so turn Microphone up.' : '') : r ? 'It heard nothing. Check it is plugged in and not muted, and that the browser is using the right one: click the icon beside the web address.' : 'The test did not work. Reload the page and try again.';
    } }, 'Test my microphone'), mic = el('.mictest', {}, test, el('.miclevel', {}, level), says);
    clearInterval(this.micT); this.micT = setInterval(() => { if (!mic.isConnected) { if (this.panels.menu) return; clearInterval(this.micT); return; } const v = o.voice?.heard || 0; this.micV = Math.max(v, (this.micV || 0) * 0.8); level.style.width = Math.round(this.micV * 100) + '%'; }, 50);
    const tick = (id, label, k) => { const b = el('input', { id, type: 'checkbox', style: { justifySelf: 'start', width: '18px', height: '18px' }, onchange: e => { S[k] = e.target.checked; saveSettings(); o.apply(); } }); b.checked = S[k]; return [el('label', { for: id }, label), b]; };
    this.panel('menu', el('.shade', {}, el('h2', {}, o.playing ? 'Paused for you only' : 'Settings'),
      el('.menu', {}, el('button', { onclick: o.resume }, o.playing ? 'Back to it' : 'Back'), o.playing ? el('button', { onclick: e => { o.muted = o.mute(); e.target.textContent = o.muted ? 'Microphone is off' : 'Mute my microphone'; } }, o.muted ? 'Microphone is off' : 'Mute my microphone') : null, o.stopRec ? el('button', { onclick: e => { o.stopRec(); e.target.textContent = 'You are no longer recorded'; e.target.disabled = true; } }, 'Stop recording my voice') : null,
        el('button', { onclick: async e => { try { await navigator.clipboard.writeText(o.report()); e.target.textContent = 'Copied'; } catch { const t = el('textarea', { readonly: true, style: { width: '30em', height: '8em', color: '#000', pointerEvents: 'auto' } }); t.value = o.report(); e.target.after(t); t.select(); } } }, 'Copy report'), el('span.small', {}, 'For sending when something breaks. It has no voices in it, but it may give away who is dead.'), o.playing ? el('button', { onclick: o.leave }, 'Leave') : null),
      el('.cols', {}, el('div', {}, mic, el('.sets', { style: { alignContent: 'start' } }, ...tick('s-ptt', 'Push to talk', 'ptt'), ...range('Volume', 'volume', 0, 1, 0.01), ...range('Microphone', 'mic', 0.2, 3, 0.05), ...range('Mouse speed', 'mouse', 0.2, 3, 0.05), ...range('Brightness', 'brightness', 0.5, 2, 0.05), ...range('Camera shake', 'shake', 0, 1, 0.05), el('label', { for: 's-flash' }, 'No flashing lights'), (() => { const b = el('input', { id: 's-flash', type: 'checkbox', style: { justifySelf: 'start', width: '18px', height: '18px' }, onchange: e => { S.noFlash = e.target.checked; saveSettings(); o.apply(); } }); b.checked = S.noFlash; return b; })())), keys)));
  }
  debug(d, h) { if (!this.dbg) this.root.append(this.dbg = el('pre', { style: { position: 'absolute', right: '10px', top: '10px', font: '12px monospace', color: '#9c9' } })); this.dbg.textContent = `${clock(h)} (${h.toFixed(2)})\n${JSON.stringify(d.guest)}\n${d.mon.map(m => m.join(' ')).join('\n')}\ndead ${d.dead}\n${JSON.stringify(d.visit)}`; }
}
