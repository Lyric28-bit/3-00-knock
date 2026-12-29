// Who is connected to whom. No game rules in here, and nothing about what is inside a message.
//
// Every friend has a `game` and a `clips` connection to the host. Friends also have a `clips` connection and one
// media call to each other. `from` always comes from the connection itself, never from what a message says.
// On the wire each `game` message is one of
//   { m: message }   { p: [id, index, count, text] } a piece of a long message   { c: 'ping' | 'hello' | ... } our own

const PREFIX = 'three-knock-';
const LETTERS = 'ACDEFGHJKMNPQRTUVWXY3479';
const HOST_ID = /^three-knock-[A-Z0-9]{6}$/;
const BEAT = 1000, SILENT_FOR = 6000;             // a heartbeat every second; gone after six quiet ones
const OPEN_FOR = 15000, TRY_AGAIN = 2000;         // how long a link may take to open, and the wait before another go
const WHOLE = 15500, PIECE = 7800, LONGEST = 4e6; // characters
const BIGGEST_CLIP = 1 << 20;
const WAITING = 30;                               // clips kept for a link that isn't open yet

const now = () => performance.now();
const tail = id => id.slice(-4);

function fail(code, text) {
  const e = new Error(text);
  e.code = code;
  return e;
}

// Runs things in order, `ms` late.
class Pipe {
  constructor(ms) { this.ms = ms; this.q = []; this.timer = 0; }
  push(fn) {
    if (!this.ms) return fn();
    this.q.push([now() + this.ms, fn]);
    if (!this.timer) this.timer = setTimeout(() => this.run(), this.ms);
  }
  run() {
    this.timer = 0;
    while (this.q.length && this.q[0][0] <= now()) this.q.shift()[1]();
    if (this.q.length) this.timer = setTimeout(() => this.run(), Math.max(1, this.q[0][0] - now()));
  }
  flush() { for (const [, fn] of this.q.splice(0)) fn(); this.clear(); }
  clear() { clearTimeout(this.timer); this.timer = 0; this.q = []; }
}

export class Net {
  constructor({ version, server, lag = 0, log } = {}) {
    this.version = version;
    this.server = server;
    this.lag = lag;
    this.log = log || (() => {});
    this.onMessage = this.onClip = this.onJoin = this.onLeave = this.onHostGone = this.onStream = null;
    this.onLink = null;       // (from): a clips link opened, so older clips can be sent with clipTo
    this.mic = null;
    this.quiet = null;
    this._reset();
    addEventListener('pagehide', () => this.close(true));
  }

  _reset() {
    this.role = null; this.peer = null; this.id = null; this.code = null; this.hostId = null;
    this.links = new Map();   // id -> { game, clips, call, ... }
    this.want = new Set();    // the people we should be linked to
    this.joining = null;
    this.in = new Pipe(this.lag);
    this.out = new Pipe(this.lag);
    clearInterval(this.timer);
    this.timer = 0;
  }

  // ---- starting

  newCode() {
    const r = crypto.getRandomValues(new Uint32Array(6));
    return Array.from(r, n => LETTERS[n % LETTERS.length]).join('');
  }

  async host() {
    if (this.role) throw fail('failed', 'Already in a room.');
    this.role = 'host';
    for (let i = 0; i < 8; i++) {
      const code = this.newCode();
      try {
        await this._open(PREFIX + code);
        this.code = code;
        this.log('room open');
        return code;
      } catch (e) {
        if (e.type === 'unavailable-id') { this.log('room code taken, trying another'); continue; }
        this._reset();
        throw e.code ? e : fail('failed', 'Could not reach the connection server.');
      }
    }
    this._reset();
    throw fail('failed', 'Could not get a room code.');
  }

  join(code, hello) {
    if (this.role) return Promise.reject(fail('failed', 'Already in a room.'));
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) return Promise.reject(fail('no-room', 'A room code has six letters and numbers.'));
    this.role = 'friend';
    this.hostId = PREFIX + code;
    return new Promise((resolve, reject) => {
      const end = (fn, arg) => {
        clearTimeout(j.timer);
        this.joining = null;
        fn(arg);
      };
      const j = this.joining = {
        held: [],
        ok: () => { this.code = code; end(resolve); },
        no: e => { this.log('could not join: ' + e.code); this.close(); end(reject, e); },
        timer: setTimeout(() => this.joining === j && j.no(fail('timeout', 'The host took too long to answer.')), 25000)
      };
      const bytes = crypto.getRandomValues(new Uint8Array(10));
      this._open('knocker-' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')).then(() => {
        if (this.joining !== j) return;
        const conn = this.peer.connect(this.hostId, { label: 'game', reliable: true, serialization: 'json' });
        const l = this._link(this.hostId);
        l.game = conn;
        this._wireGame(l, conn, () => {
          l.last = now();
          this._post(conn, { c: 'hello', version: this.version, name: hello?.name, rec: hello?.rec, mic: hello?.mic, key: hello?.key });
        });
      }).catch(e => {
        if (this.joining === j) j.no(e.code ? e : fail('failed', 'Could not reach the connection server.'));
      });
    });
  }

  _open(id) {
    const o = { debug: 0 };
    if (this.server) {
      const [, host, port, path] = this.server.match(/^([^:/]+)(?::(\d+))?(\/.*)?$/) || [];
      Object.assign(o, { host, port: +port || 9000, path: path || '/', secure: false });
    }
    if (typeof Peer === 'undefined') return Promise.reject(fail('failed', 'The connection script did not load.'));
    const peer = this.peer = new Peer(id, o);
    peer.on('connection', c => peer === this.peer ? this._incoming(c) : c.close());
    peer.on('call', c => peer === this.peer ? this._incomingCall(c) : c.close());
    return new Promise((resolve, reject) => {
      let open = false;
      const t = setTimeout(() => { peer.destroy(); reject(fail('timeout', 'The connection server took too long.')); }, 15000);
      peer.on('open', () => {
        if (open) return this.log('connection server back');
        open = true;
        clearTimeout(t);
        if (peer !== this.peer) { peer.destroy(); return reject(fail('failed', 'Stopped.')); }
        this.id = id;
        this.beatAt = now();
        this.beats = 0;
        clearInterval(this.timer);
        this.timer = setInterval(() => this._beat(), BEAT);
        resolve();
      });
      peer.on('error', e => {
        if (!open) { clearTimeout(t); peer.destroy(); return reject(e); }
        if (peer !== this.peer) return;
        if (e.type === 'peer-unavailable') {
          if (this.joining) this.joining.no(fail('no-room', 'No room has that code.'));
          return;
        }
        this.log('connection server: ' + e.type);
      });
    });
  }

  // ---- links

  _link(id) {
    let l = this.links.get(id);
    if (!l) {
      l = { id, since: now(), last: now(), joined: false, game: null, clips: null, call: null, waiting: [], early: [],
        clipsAt: 0, callAt: 0, answered: false, part: null, ping: 0, route: '' };
      this.links.set(id, l);
    }
    return l;
  }

  _incoming(conn) {
    const id = conn.peer;
    if (conn.label === 'clips') return this._wireClips(this._link(id), conn);
    if (conn.label !== 'game' || this.role !== 'host' || this.links.get(id)?.game) return conn.close();
    const l = this._link(id);
    l.game = conn;
    this._wireGame(l, conn, () => { l.last = now(); });
  }

  _wireGame(l, conn, opened) {
    conn.on('open', opened);
    conn.on('data', d => { l.last = now(); this.in.push(() => l.game === conn && this._game(l, d)); });
    const gone = () => l.game === conn && this.in.push(() => l.game === conn && this._gone(l, 'closed'));
    conn.on('close', gone);
    conn.on('error', gone);
  }

  // One message off a `game` connection. `l` is the connection it came down, so that is who sent it.
  _game(l, d) {
    if (!d || typeof d !== 'object') return;
    if (d.c) return this._own(l, d);
    if (this.role === 'host' && !l.joined) return;
    if (d.p) {
      const [id, i, n, text] = d.p;
      if (typeof text !== 'string' || !(n > 0 && n * PIECE <= LONGEST + PIECE)) return;
      if (i === 0) l.part = { id, n, got: [] };
      if (!l.part || l.part.id !== id || l.part.got.length !== i) { l.part = null; return; }
      l.part.got.push(text);
      if (l.part.got.length < l.part.n) return;
      const whole = l.part.got.join('');
      l.part = null;
      try { d = { m: JSON.parse(whole) }; } catch { return; }
    }
    if (!('m' in d)) return;
    if (this.joining) this.joining.held.push(d.m);
    else if (l.held) l.held.push(d.m);
    else this._tell('onMessage', l.id, d.m);
  }

  _own(l, d) {
    if (d.c === 'ping') return this._post(l.game, { c: 'pong', t: d.t });
    if (d.c === 'pong') { l.ping = Math.round(now() - d.t); return; }
    if (d.c === 'bye') return this._gone(l, 'left');
    if (this.role === 'host') {
      if (d.c === 'hello' && !l.joined) this._hello(l, d);
      return;
    }
    const j = this.joining;
    if (!j) return;
    if (d.c === 'no') return j.no(fail(d.code, d.why));
    if (d.c === 'welcome') {
      l.joined = true;
      this.want.add(this.hostId);
      // Anything the host sent while letting us in is handed over after join() has resolved, in order.
      l.held = j.held;
      this.log('joined');
      j.ok();
      setTimeout(() => {
        const held = l.held;
        l.held = null;
        for (const m of held) this._tell('onMessage', l.id, m);
      });
      this._tend();
    }
  }

  _hello(l, d) {
    const refuse = (code, why) => {
      this.log('turned someone away: ' + code);
      this._post(l.game, { c: 'no', code, why });
      const conn = l.game;
      l.game = null;
      this._dropLink(l);
      this.out.push(() => setTimeout(() => conn.close(), 800));
    };
    if (d.version !== this.version) return refuse('version', `The host has version ${this.version}, and you have ${String(d.version).slice(0, 12)}. Reload the page.`);
    if (HOST_ID.test(l.id)) return refuse('failed', 'This room already has a host.');
    const hello = { version: d.version, name: String(d.name ?? '').trim().slice(0, 12), rec: !!d.rec, mic: !!d.mic, key: String(d.key ?? '').slice(0, 64) };
    l.joined = true;
    this.want.add(l.id);
    const a = this.onJoin ? this._tell('onJoin', l.id, hello) : { ok: true };
    if (!a?.ok) {
      l.joined = false;
      this.want.delete(l.id);
      const known = ['full', 'version', 'failed', 'no-room'].includes(a?.why);
      return refuse(known ? a.why : 'full', !a?.why || known ? 'That room is full.' : String(a.why));
    }
    this._post(l.game, { c: 'welcome' });
    this.log(`friend ${tail(l.id)} joined`);
    this._tend();
  }

  // Somebody's `game` connection is finished.
  _gone(l, why) {
    if (this.role === 'friend') {
      if (this.joining) return this.joining.no(fail('failed', 'Could not connect to the host.'));
      this.log('host gone: ' + why);
      this.close();
      return this._tell('onHostGone');
    }
    const joined = l.joined;
    l.joined = false;
    this._dropLink(l);
    if (!joined) return;
    this.log(`friend ${tail(l.id)} gone: ${why}`);
    this._tell('onLeave', l.id);
  }

  _dropLink(l) {
    if (this.links.get(l.id) === l) this.links.delete(l.id);
    this.want.delete(l.id);
    for (const k of ['call', 'clips', 'game']) {
      const c = l[k];
      l[k] = null;
      if (c) c.close();
    }
  }

  setPeers(ids) {
    if (!this.role) return;
    const want = new Set(ids.filter(id => id && id !== this.id));
    if (this.role === 'friend') want.add(this.hostId);
    else for (const id of want) if (!this.links.get(id)?.joined) want.delete(id);
    this.want = want;
    for (const l of [...this.links.values()]) {
      if (want.has(l.id)) {
        for (const [meta, buf] of l.early.splice(0)) this._tell('onClip', l.id, meta, buf);
      } else if (!l.game && now() - l.since > 5000) this._dropLink(l);   // newer ones may just be ahead of the news
    }
    this._tend();
  }

  // Opens what is missing, answers who may be answered, and gives up on what is stuck.
  _tend() {
    if (!this.id) return;
    const t = now();
    for (const id of this.want) {
      const l = this._link(id);
      if (!l.clips && t >= l.clipsAt && (id === this.hostId || (this.role === 'friend' && this.id < id))) {
        this._wireClips(l, this.peer.connect(id, { label: 'clips', reliable: true, serialization: 'binary' }));
      }
      if (l.clips && !l.clips.open && t - l.clipsAt > OPEN_FOR) this._closed(l, 'clips');
      if (l.call && !l.answered) {
        l.answered = true;
        l.callAt = t;
        l.call.answer(new MediaStream([this._track()]));
      }
      if (!l.call && this.id < id && t >= l.callAt) {
        const call = this.peer.call(id, new MediaStream([this._track()]));
        if (call) { l.answered = true; this._wireCall(l, call); } else l.callAt = t + TRY_AGAIN;
      }
      const pc = l.call?.peerConnection;
      if (pc?.connectionState === 'connected') l.callAt = t;
      else if (l.call && t - l.callAt > OPEN_FOR) {
        this.log(`voice link to ${tail(id)} stuck, trying again`);
        this._closed(l, 'call');
      }
    }
    for (const l of [...this.links.values()]) {
      if (!this.want.has(l.id) && t - l.since > OPEN_FOR && !l.joined && !this.joining) this._dropLink(l);
    }
    this._useMic();
  }

  _closed(l, k) {
    const c = l[k];
    l[k] = null;
    l[k + 'At'] = now() + TRY_AGAIN;
    if (c) c.close();
  }

  _wireClips(l, conn) {
    const old = l.clips;
    l.clips = conn;
    l.clipsAt = now();
    if (old) old.close();
    conn.on('open', () => {
      if (l.clips !== conn) return;
      for (const [meta, buf] of l.waiting.splice(0)) this._sendClip(l, meta, buf);
      this._tell('onLink', l.id);
    });
    conn.on('data', d => this.in.push(() => {
      if (l.clips !== conn || typeof d?.meta !== 'string') return;
      let buf = d.buf, meta;
      if (ArrayBuffer.isView(buf)) buf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      if (!(buf instanceof ArrayBuffer) || buf.byteLength > BIGGEST_CLIP) return;
      try { meta = JSON.parse(d.meta); } catch { return; }
      if (this.want.has(l.id)) this._tell('onClip', l.id, meta, buf);
      else if (l.early.length < WAITING) l.early.push([meta, buf]);
    }));
    const gone = () => l.clips === conn && this._closed(l, 'clips');
    conn.on('close', gone);
    conn.on('error', gone);
  }

  _incomingCall(call) {
    if (!(call.peer < this.id)) return call.close();     // that side should have waited for ours
    const l = this._link(call.peer);
    const old = l.call;
    l.answered = false;
    this._wireCall(l, call);
    if (old) old.close();
    if (this.want.has(l.id)) this._tend();
  }

  _wireCall(l, call) {
    l.call = call;
    l.callAt = now();
    let heard = null;
    call.on('stream', s => {
      if (l.call !== call || heard === s.id) return;
      heard = s.id;
      this._tell('onStream', l.id, s);
    });
    const gone = () => {
      if (l.call !== call) return;
      this.log(`voice link to ${tail(l.id)} closed`);
      this._closed(l, 'call');
    };
    call.on('close', gone);
    call.on('error', gone);
  }

  // ---- the microphone

  setMic(stream) { this.mic = stream || null; this._useMic(); }

  // With no microphone the call still needs a track, or it carries nothing the other way.
  _track() {
    const t = this.mic?.getAudioTracks()[0];
    if (t && t.readyState === 'live') return t;
    this.quiet ||= new AudioContext().createMediaStreamDestination().stream.getAudioTracks()[0];
    return this.quiet;
  }

  _useMic() {
    for (const l of this.links.values()) {
      if (!l.call || !l.answered) continue;
      const track = this._track();
      const s = l.call.peerConnection?.getSenders().find(s => s.track?.kind === 'audio');
      if (s && s.track !== track) s.replaceTrack(track).catch(() => this.log('could not change the microphone on a voice link'));
    }
  }

  // ---- sending

  send(id, msg) {
    const l = this.links.get(id);
    if (this.role === 'host' && l?.joined) this._send([l], msg);
  }
  all(msg) { if (this.role === 'host') this._send([...this.links.values()].filter(l => l.joined), msg); }
  toHost(msg) {
    const l = this.links.get(this.hostId);
    if (this.role === 'friend' && l?.joined) this._send([l], msg);
  }

  _send(links, msg) {
    const text = JSON.stringify(msg);
    if (!links.length || text === undefined) return;
    let out = [{ m: this.lag ? JSON.parse(text) : msg }];
    if (text.length > WHOLE / 3) {
      // PeerJS refuses 16,300 bytes and up. Plain ASCII makes a character a byte, two at most once quoted again.
      const plain = text.replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
      if (plain.length > LONGEST) return this.log('a message was far too long to send');
      if (plain.length > WHOLE) {
        const id = this.partId = (this.partId || 0) + 1, n = Math.ceil(plain.length / PIECE);
        out = Array.from({ length: n }, (_, i) => ({ p: [id, i, n, plain.slice(i * PIECE, (i + 1) * PIECE)] }));
      }
    }
    for (const l of links) for (const d of out) this._post(l.game, d);
  }

  _post(conn, d) {
    if (conn) this.out.push(() => { if (conn.open) conn.send(d); });
  }

  clip(meta, buf) { for (const id of this.want) this.clipTo(id, meta, buf); }
  clipTo(id, meta, buf) {
    if (!this.want.has(id)) return;
    const l = this._link(id);
    if (l.clips?.open) return this._sendClip(l, meta, buf);
    l.waiting.push([meta, buf]);
    if (l.waiting.length > WAITING) l.waiting.shift();
  }
  _sendClip(l, meta, buf) {
    const conn = l.clips, text = JSON.stringify(meta);
    this.out.push(() => { if (conn.open) conn.send({ meta: text, buf }); });
  }

  _tell(name, ...args) {
    if (!this[name]) return;
    try { return this[name](...args); } catch (e) { console.error(e); this.log('error in ' + name); }
  }

  // ---- keeping watch

  _beat() {
    const t = now(), gap = t - this.beatAt;
    this.beatAt = t;
    this.beats++;
    for (const l of [...this.links.values()]) {
      if (!l.game) continue;
      if (gap > 2500) l.last = t;        // we were the ones asleep, so nobody is late yet
      if (this.role === 'friend' && this.joining) continue;
      if (t - l.last > (l.joined ? SILENT_FOR : OPEN_FOR)) { this._gone(l, 'went quiet'); continue; }
      if (l.joined) this._post(l.game, { c: 'ping', t: Math.round(t) });
    }
    if (!this.peer) return;
    if (this.peer.disconnected && !this.peer.destroyed && this.beats % 4 === 0) {
      try { this.peer.reconnect(); } catch { /* next time */ }
    }
    this._tend();
    if (this.beats % 5 === 2) this._routes();
  }

  // Straight there or through a relay: the first thing to ask when somebody can't hear somebody.
  async _routes() {
    for (const l of this.links.values()) {
      const pc = l.call?.peerConnection;
      if (pc?.connectionState !== 'connected') { l.route = ''; continue; }
      try {
        const all = await pc.getStats();
        let pair;
        all.forEach(s => { if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') pair = s; });
        const kinds = pair ? [all.get(pair.localCandidateId)?.candidateType, all.get(pair.remoteCandidateId)?.candidateType] : [];
        l.route = kinds.includes('relay') ? 'relay' : pair ? 'direct' : '';
      } catch { l.route = ''; }
    }
  }

  state() {
    if (!this.role) return 'not connected';
    const lines = [`${this.role}, server ${this.peer?.open ? 'connected' : 'not connected'}, ${this.want.size} other${this.want.size === 1 ? '' : 's'}${this.lag ? `, ${this.lag} ms added` : ''}`];
    for (const l of this.links.values()) {
      const bits = [];
      if (l.game) bits.push(`game ${l.game.open ? 'open' : 'opening'}`, `heard ${((now() - l.last) / 1000).toFixed(1)} s ago`, `ping ${l.ping} ms`);
      bits.push(`clips ${l.clips ? (l.clips.open ? 'open' : 'opening') : 'none'}`);
      bits.push(`voice ${l.call?.peerConnection?.connectionState || 'none'}${l.route ? ' ' + l.route : ''}`);
      lines.push(`${l.id === this.hostId ? 'host' : tail(l.id)}: ${bits.join(', ')}`);
    }
    return lines.join('\n');
  }

  close(atOnce = false) {
    if (!this.role) return;
    const { peer, links, out } = this;
    for (const l of links.values()) if (l.joined) this._post(l.game, { c: 'bye' });
    this.in.clear();
    out.flush();
    const waiting = this.joining;
    this._reset();
    if (waiting) clearTimeout(waiting.timer);
    // From here the old connections belong to nobody: their handlers look for themselves in a link and find nothing.
    const games = [...links.values()].map(l => { const c = [l.call, l.clips]; l.game = l.clips = l.call = null; return c; }).flat();
    for (const c of games) if (c) c.close();
    if (!peer) return;
    if (atOnce) peer.destroy(); else setTimeout(() => peer.destroy(), 200);
  }
}
