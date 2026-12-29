// The microphone, everybody's voice in the world, and the clips the monster speaks with.
// Clips are 16 bit, 16 kHz, one channel. They are only ever in memory.

import { voiceLike } from './voicelike.js';

const FUZZ = 0.9;             // how bad the door intercom is: 0 fine, 1 hopeless
const RATE = 16000, MOST = 24;
const KEEP = { normal: 0, loud: 1, radio: 2, lost: 3, intercom: 3 };   // lowest goes first, then oldest
const EVEN = -24;            // dBFS that ordinary speech is brought to, live or copied, so neither stands out
const BAND = 7600;             // Hz. Clips are 16 kHz, so live voices stop here too, or the crisp one is always the real one
const REACH = 25;            // metres
const TICK = 50;             // ms

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const amp = db => 10 ** (db / 20);
const sorted = a => [...a].sort((x, y) => x - y);

// Close to how a voice drops off outdoors, but really gone at 25 m.
const fall = d => d >= REACH ? 0 : (1 - d / REACH) ** 1.2 * 5 / (5 + Math.max(0, d - 1));

const curve = new Float32Array(1025).map((_, i) => Math.tanh(3 * (i / 512 - 1)));

function fail(code, text) {
  const e = new Error(text);
  e.code = code;
  return e;
}

function loudness(an, buf) {
  an.getFloatTimeDomainData(buf);
  let s = 0;
  for (const x of buf) s += x * x;
  return 10 * Math.log10(s / buf.length + 1e-10);
}

export class Voice {
  constructor(ctx, out, log) {
    this.ctx = ctx;
    this.out = out;
    this.log = log || (() => {});
    this.me = '';                       // our own peer id, if the game wants it in meta.from
    this.stream = null;
    this.tag = () => 'normal';
    this.onClip = this.onDrop = null;
    this.talk = -30;                    // dBFS of this player talking normally; calibrate() sets it
    this.measured = false;
    this.level = 0;
    this.record = this.muted = this.silenced = false;
    this.own = new Map();               // id -> { meta, buf }
    this.others = new Map();            // from -> Map(id -> { meta, buf })
    this.peers = new Map();
    this.playing = new Set();
    this.ear = { x: 0, y: 1.62, z: 0 };
    this.fuzz = FUZZ;
    this.node = null;                   // the recorder, only while it may record
    this.sink = ctx.createGain();       // keeps silent branches running
    this.sink.gain.value = 0;
    this.sink.connect(ctx.destination);
    this.buf = new Float32Array(2048);
    this._quietLevels();
    setInterval(() => this._tick(), TICK);
  }

  _quietLevels() {
    this.level = 0;
    this.now = -90;
    this.past = [];                     // loudness numbers of the last five seconds, no sound
    this.towards = 0;
    this.ticks = 0;
  }

  // ---- microphone

  async start({ record = false } = {}) {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) throw fail('blocked', 'The microphone only works on https or localhost.');
    let stream;
    try {
      // Automatic gain would lift a whisper up to a shout, and the monsters need to know which it was.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 }, video: false
      });
    } catch (e) {
      this.log('microphone: ' + e.name);
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw fail('blocked', 'The browser is not allowed to use the microphone.');
      throw fail('none', 'No working microphone was found.');
    }
    this.raw = stream;
    this.record = !!record;
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      if (this.raw === stream) { this.log('microphone stopped by itself'); this._quietLevels(); }
    });
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    // Everything after this point hears the microphone at the level set in the menu.
    this.source = this.ctx.createMediaStreamSource(stream);
    this.mic = new GainNode(this.ctx, { gain: this.micGain ?? 1 });
    const sent = this.ctx.createMediaStreamDestination();
    // Shut while push to talk is on and the key is up, and during a microphone test. Everything that listens
    // to this player (friends, monsters, the recorder) is behind it. The test looks at the microphone in front of it.
    this.gate = new GainNode(this.ctx, { gain: this._open() ? 1 : 0 });
    this.probe = new AnalyserNode(this.ctx, { fftSize: 1024 });
    this.mic.connect(this.probe).connect(this.sink);
    this.source.connect(this.mic).connect(this.gate).connect(sent);
    this.stream = sent.stream;
    this.cut = new BiquadFilterNode(this.ctx, { type: 'highpass', frequency: 120 });
    this.meter = new AnalyserNode(this.ctx, { fftSize: 2048 });
    this.gate.connect(this.cut).connect(this.meter).connect(this.sink);
    this._quietLevels();
    this._gate();
    await this._recorder();
    this.log('microphone on, recording ' + (this.record ? 'on' : 'off'));
    return true;
  }

  stop() {
    if (!this.stream) return;
    for (const t of [...this.raw.getTracks(), ...this.stream.getTracks()]) t.stop();
    this.source.disconnect();
    this.mic.disconnect();
    this.gate.disconnect();
    this.probe.disconnect();
    this.cut.disconnect();
    this.meter.disconnect();
    this.stream = this.raw = this.source = this.mic = this.gate = this.probe = this.meter = null;
    this._recorder();
    this._quietLevels();
  }

  gain(v) { this.micGain = v; this.mic?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  _open() { return !this.testing && (!this.ptt || !!this.held); }
  _swing() { this.gate?.gain.setTargetAtTime(this._open() ? 1 : 0, this.ctx.currentTime + (this._open() || this.testing ? 0 : 0.2), 0.008); }      // the last word gets out after the key is up
  pushToTalk(on) { this.ptt = !!on; this._swing(); }
  hold(on) { if (this.held === !!on) return; this.held = !!on; this.gate?.gain.cancelScheduledValues(this.ctx.currentTime); this._swing(); }

  // How loud the microphone is right now, 0 to 1, whoever may or may not be hearing it.
  get heard() {
    if (!this.probe || this.muted || this.silenced) return 0;
    const b = this.probeBuf ||= new Float32Array(1024); this.probe.getFloatTimeDomainData(b);
    let e = 0; for (const x of b) e += x * x;
    return clamp((10 * Math.log10(e / b.length + 1e-10) + 65) / 50, 0, 1);
  }
  // Three seconds of you, played back to you and nobody else. Kept in memory, then thrown away.
  async test(seconds = 3, on = () => {}) {
    if (!this.mic || this.testing) return null;
    this.testing = true; this._swing();
    const tap = this.ctx.createMediaStreamDestination(), bits = []; let top = 0;
    const look = setInterval(() => { top = Math.max(top, this.heard); }, 40);
    try {
      this.mic.connect(tap);
      const r = new MediaRecorder(tap.stream), done = new Promise(ok => { r.onstop = ok; });
      r.ondataavailable = e => bits.push(e.data);
      r.start(); await new Promise(ok => setTimeout(ok, seconds * 1000)); r.stop(); await done;
      if (top < 0.22) return { heard: false, top };
      on('back');
      const buffer = await this.ctx.decodeAudioData(await new Blob(bits, { type: r.mimeType }).arrayBuffer());
      const s = new AudioBufferSourceNode(this.ctx, { buffer }); s.connect(this.out);
      await new Promise(ok => { s.onended = ok; s.start(); setTimeout(ok, buffer.duration * 1000 + 500); });
      return { heard: true, top };
    } finally { clearInterval(look); try { this.mic?.disconnect(tap); } catch { /* stopped meanwhile */ } this.testing = false; this._swing(); }
  }
  mute(on) { this.muted = !!on; this._gate(); }

  // Dead: a disabled track sends true silence, and there is no recorder at all.
  silence(on) { this.silenced = !!on; this._gate(); return this._recorder(); }

  _gate() {
    const on = !this.muted && !this.silenced;
    for (const t of [...(this.raw?.getAudioTracks() || []), ...(this.stream?.getAudioTracks() || [])]) t.enabled = on;
    if (!on) this._quietLevels();
  }

  setRecord(on) {
    this.record = !!on;
    if (!on) {
      const ids = [...this.own.keys()];
      this.own.clear();
      if (ids.length) this._tell('onDrop', ids);
    }
    return this._recorder();
  }

  // Makes the recorder exist exactly when it should.
  async _recorder() {
    const wanted = () => this.record && this.mic && !this.silenced;
    if (!wanted()) {
      const n = this.node;
      this.node = null;
      if (!n) return;
      n.port.postMessage('stop');       // wipes its memory and ends it
      n.port.onmessage = null;
      try { n.from.disconnect(n); } catch { /* the microphone went first */ }
      n.disconnect();
      return;
    }
    if (this.node?.from === this.gate) return;
    try {
      await (this.loaded ||= this.ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url)));
    } catch {
      this.loaded = null;
      return this.log('the recorder did not load, so there will be no clips');
    }
    if (!wanted() || this.node?.from === this.gate) return;
    const n = this.node = new AudioWorkletNode(this.ctx, 'knock-recorder', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    n.from = this.gate;
    n.port.onmessage = e => {
      if (this.node !== n) return;
      if (e.data.start) n.tag = this._askTag(); else this._made(e.data, n.tag);
    };
    this.gate.connect(n).connect(this.sink);
  }

  // ---- how loud

  _tick() {
    for (const p of this.peers.values()) this._even(p);
    if (!this.meter || this.muted || this.silenced || this.ctx.state !== 'running') return;
    const db = loudness(this.meter, this.buf);
    this.now += (db - this.now) * (db > this.now ? 0.6 : 0.25);
    this.past.push(this.now);
    if (this.past.length > 100) this.past.shift();
    if (this.listening) this.listening.push(this.now);
    if (this.ticks++ % 10 === 0) this.room = sorted(this.past)[Math.floor(this.past.length * 0.15)];
    // Calibration skipped: lean towards however loudly they usually speak.
    if (!this.measured && this.now > Math.max(-54, this.room + 12)) this.talk = clamp(this.talk + (this.now - this.talk) * 0.004, -44, -18);
    const steps = [Math.max(this.talk - 22, Math.min(this.room + 6, this.talk - 11)), this.talk - 9, this.talk + 9];
    let to = 0;
    steps.forEach((s, i) => { if (this.now > (i < this.level ? s - 2.5 : s)) to = i + 1; });
    // Up after two readings in a row, down after a quarter of a second, so gaps between words don't count.
    this.towards = to === this.level ? 0 : Math.sign(to - this.level) === Math.sign(this.towards) ? this.towards + Math.sign(to - this.level) : Math.sign(to - this.level);
    if (this.towards >= 2 || this.towards <= -5) { this.level = to; this.towards = 0; }
  }

  // Resolves with the typical level in dBFS, or 0 if nobody spoke (the old level is kept then).
  async calibrate(seconds = 4) {
    const heard = this.listening = [];
    await new Promise(r => setTimeout(r, seconds * 1000));
    if (this.listening === heard) this.listening = null;
    const top = Math.max(-90, ...heard), low = Math.min(0, ...heard);
    if (top < -58 || top - low < 6) return 0;
    const said = sorted(heard.filter(v => v > top - 15));
    this.talk = clamp(said[said.length >> 1], -52, -12);
    this.measured = true;
    return this.talk;
  }

  // ---- making clips

  _askTag() {
    try { const t = this.tag(); return t in KEEP ? t : 'normal'; } catch { return 'normal'; }
  }

  _made({ pcm, top, spread, steady, long }, early) {
    const shouted = top > this.talk + 9;
    if (!voiceLike({ pcm, spread, steady, long: long && !shouted })) return;
    // Asked when they started as well: people let go of the intercom before the clip is finished.
    let tag = this._askTag();
    if (early && KEEP[early] > KEEP[tag]) tag = early;
    if (tag === 'normal' && shouted) tag = 'loud';

    let peak = 0;
    for (const x of pcm) peak = Math.max(peak, Math.abs(x));
    if (!peak) return;
    const g = Math.min(amp(clamp((EVEN + (shouted ? 6 : 0) - top) * 0.7, -12, 18)), 0.9 / peak);
    const n = pcm.length, a = RATE * 0.008, b = RATE * 0.02, out = new Int16Array(n);
    for (let i = 0; i < n; i++) out[i] = Math.round(pcm[i] * g * Math.min(1, i / a, (n - 1 - i) / b) * 32767);

    const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), v => v.toString(16).padStart(2, '0')).join('');
    const lv = shouted ? 3 : top > this.talk - 9 ? 2 : 1;
    const meta = { id, tag, dur: n / RATE, lv, sr: RATE, from: this.me };
    this.own.set(id, { meta, buf: out.buffer });
    const gone = this._trim(this.own);
    if (gone.includes(id)) return;
    this._tell('onClip', meta, out.buffer);
    if (gone.length) this._tell('onDrop', gone);
  }

  _trim(map) {
    const gone = [];
    while (map.size > MOST) {
      let worst = null;
      for (const c of map.values()) if (!worst || KEEP[c.meta.tag] < KEEP[worst.meta.tag]) worst = c;
      map.delete(worst.meta.id);
      gone.push(worst.meta.id);
    }
    return gone;
  }

  _tell(name, ...args) {
    if (!this[name]) return;
    try { this[name](...args); } catch (e) { console.error(e); this.log('error in ' + name); }
  }

  // ---- keeping other people's clips

  store(from, meta, buf) {
    if (Array.isArray(meta?.drop)) {                  // { drop: [ids] } instead of a clip
      for (const id of meta.drop) this.others.get(from)?.delete(id);
      return;
    }
    if (typeof meta?.id !== 'string' || !(buf instanceof ArrayBuffer) || buf.byteLength % 2) return;
    const dur = buf.byteLength / 2 / RATE;
    if (dur < 0.3 || dur > 3.5) return;
    if (!this.others.has(from)) this.others.set(from, new Map());
    const map = this.others.get(from);
    map.set(meta.id, { meta: { id: meta.id, tag: meta.tag in KEEP ? meta.tag : 'normal', dur, lv: clamp(meta.lv | 0, 0, 3), sr: RATE, from }, buf });
    this._trim(map);
  }

  forget(from) { this.others.delete(from); }

  clear() {
    this.own.clear();
    this.others.clear();
    for (const p of [...this.playing]) p.end();
  }

  // Our own clips again, for somebody who has just connected.
  mine() { return [...this.own.values()]; }

  counts() {
    let others = 0;
    for (const m of this.others.values()) others += m.size;
    return { own: this.own.size, others };
  }

  // ---- putting voices in the world

  _ease(param, v, tc = 0.05) {
    if (param.to === v) return;
    param.to = v;
    param.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  // Two ways out for one voice: through the air, or over the radio.
  _path() {
    const c = this.ctx;
    const p = {
      in: c.createGain(),
      wall: new BiquadFilterNode(c, { type: 'lowpass', frequency: 18000, Q: 0.3 }),
      pan: new PannerNode(c, { panningModel: 'HRTF', rolloffFactor: 0 }),   // direction only, distance is `air`
      air: new GainNode(c, { gain: 0 }),
      low: new BiquadFilterNode(c, { type: 'highpass', frequency: 350 }),
      high: new BiquadFilterNode(c, { type: 'lowpass', frequency: 3000 }),
      drive: new GainNode(c, { gain: 0.8 }),
      shape: new WaveShaperNode(c, { curve }),
      crackle: new GainNode(c, { gain: 0.05 }),
      radio: new GainNode(c, { gain: 0 }),
      at: null
    };
    p.in.connect(p.wall).connect(p.pan).connect(p.air).connect(this.out);
    p.in.connect(p.low).connect(p.high).connect(p.drive).connect(p.shape).connect(p.radio).connect(this.out);
    this._crackle().connect(p.crackle).connect(p.radio);
    p.gone = () => {
      p.box?.gone();
      try { this._crackle().disconnect(p.crackle); } catch { /* never joined */ }
      for (const k of ['in', 'wall', 'pan', 'air', 'low', 'high', 'drive', 'shape', 'crackle', 'radio']) p[k].disconnect();
    };
    return p;
  }

  // The door intercom: a cheap box on a wall. Everyone at the door comes through this one, friend or not,
  // so what it hides, it hides for both. You get the words. Whose they are is harder.
  _box(p) {
    const c = this.ctx, f = this.fuzz, B = p.box = {};
    B.low = new BiquadFilterNode(c, { type: 'highpass', frequency: 450 + 300 * f, Q: 0.8 });
    B.low2 = new BiquadFilterNode(c, { type: 'highpass', frequency: 400 + 260 * f, Q: 0.7 });     // takes the chest out of a voice, which is most of how you know it
    B.honk = new BiquadFilterNode(c, { type: 'peaking', frequency: 1350, Q: 1.6, gain: 4 + 7 * f });
    B.high = new BiquadFilterNode(c, { type: 'lowpass', frequency: 3300 - 1100 * f, Q: 0.8 });
    B.high2 = new BiquadFilterNode(c, { type: 'lowpass', frequency: 3500 - 1000 * f, Q: 0.7 });
    // The line wanders a little in pitch, slowly and never the same way twice.
    B.line = new DelayNode(c, { delayTime: 0.012, maxDelayTime: 0.05 });
    B.w1 = new OscillatorNode(c, { frequency: 1.1 + Math.random() * 0.9 }); B.w2 = new OscillatorNode(c, { frequency: 4.3 + Math.random() * 2 });
    B.d1 = new GainNode(c, { gain: 0.0052 * f }); B.d2 = new GainNode(c, { gain: 0.0011 * f });
    B.w1.connect(B.d1).connect(B.line.delayTime); B.w2.connect(B.d2).connect(B.line.delayTime);
    B.squash = new DynamicsCompressorNode(c, { threshold: -42, ratio: 14, knee: 6, attack: 0.002, release: 0.09 });
    // Mains buzz gets into the voice itself, not only underneath it.
    B.buzz = new GainNode(c, { gain: 1 }); B.buzzUp = new GainNode(c, { gain: 0.34 * f });
    B.drive = new GainNode(c, { gain: 1.2 + 3.2 * f });
    // Overdriven, then rounded to a few steps, like the cheapest chip that would do.
    const steps = Math.round(40 - 27 * f), n = 2049, bend = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = Math.tanh(2.2 * (i / (n - 1) * 2 - 1) + 0.12) - Math.tanh(0.12); bend[i] = Math.round(v * steps) / steps; }
    B.fuzz = new WaveShaperNode(c, { curve: bend });
    B.cone = new BiquadFilterNode(c, { type: 'lowpass', frequency: 3600 - 900 * f, Q: 0.7 });
    B.tin = new DelayNode(c, { delayTime: 0.0065, maxDelayTime: 0.05 });       // the ring of the metal case
    B.back = new GainNode(c, { gain: 0.25 + 0.2 * f });
    B.hum = new OscillatorNode(c, { type: 'sawtooth', frequency: 100 });
    B.out = new GainNode(c, { gain: 0 });
    p.in.connect(B.low).connect(B.low2).connect(B.honk).connect(B.high).connect(B.high2).connect(B.line).connect(B.squash).connect(B.buzz).connect(B.drive).connect(B.fuzz).connect(B.cone).connect(B.out).connect(this.out);
    B.cone.connect(B.tin).connect(B.back).connect(B.tin); B.back.connect(B.out);
    B.hum.connect(B.buzzUp).connect(B.buzz.gain); for (const o of [B.hum, B.w1, B.w2]) o.start();
    B.gone = () => { for (const o of [B.hum, B.w1, B.w2]) o.stop(); for (const k of ['low', 'low2', 'honk', 'high', 'high2', 'line', 'w1', 'w2', 'd1', 'd2', 'squash', 'buzz', 'buzzUp', 'drive', 'fuzz', 'cone', 'tin', 'back', 'hum', 'out']) B[k].disconnect(); };
    return B;
  }
  // The static belongs to the box on the wall, not to whoever is talking. It runs for as long as the
  // line is open and never changes with who is there, or the quiet between words would give The Guest away.
  wire(gain) {
    const c = this.ctx, f = this.fuzz;
    if (!this.bed) {
      if (!gain) return;
      const W = this.bed = { hiss: new GainNode(c, { gain: 0.12 + 0.2 * f }), hum: new OscillatorNode(c, { type: 'sawtooth', frequency: 100 }), humUp: new GainNode(c, { gain: 0.012 + 0.014 * f }), cone: new BiquadFilterNode(c, { type: 'lowpass', frequency: 3600 - 900 * f, Q: 0.7 }), out: new GainNode(c, { gain: 0 }) };
      this._crackle().connect(W.hiss).connect(W.cone).connect(W.out).connect(this.out); W.hum.connect(W.humUp).connect(W.cone); W.hum.start();
    }
    this._ease(this.bed.out.gain, gain * 0.2 * 1.4, 0.03);
  }
  _crackle() {
    if (this.noise) return this.noise;
    const n = this.ctx.sampleRate * 3, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0, pop = 0; i < n; i++) {
      if (Math.random() < 14 / this.ctx.sampleRate) pop = 0.5 + Math.random();
      d[i] = (Math.random() * 2 - 1) * (0.09 + pop);
      pop *= 0.985;
    }
    this.noise = new AudioBufferSourceNode(this.ctx, { buffer: b, loop: true });
    this.noise.start();
    return this.noise;
  }

  _set(p, at, quick) {
    p.at = at;
    const { x = 0, y = 0, z = 0, gain = 1, muffle = 0, radio = 0, bad = false } = at;
    const m = clamp(muffle, 0, 1), tc = quick ? 0.001 : 0.05;
    this._ease(p.pan.positionX, x, tc);
    this._ease(p.pan.positionY, y, tc);
    this._ease(p.pan.positionZ, z, tc);
    this._ease(p.wall.frequency, 18000 * (450 / 18000) ** m, tc);
    const d = Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z);
    this._ease(p.air.gain, radio ? 0 : gain * fall(d) * (1 - 0.5 * m), tc);
    this._ease(p.low.frequency, bad ? 650 : 350, tc);
    this._ease(p.high.frequency, bad ? 1900 : 3000, tc);
    this._ease(p.drive.gain, bad ? 2.2 : 0.8, tc);
    this._ease(p.crackle.gain, bad ? 0.2 : 0.05, tc);
    // A bad radio keeps cutting out.
    const now = performance.now();
    if (radio && bad && now > (p.dipAt || 0)) {
      p.dipTill = now + 70 + Math.random() * 160;
      p.dipAt = p.dipTill + 200 + Math.random() * 1200;
    }
    const dip = bad && now < p.dipTill ? 0.06 : 1;
    const box = radio === 2;                            // 1 is the handset, 2 is the door intercom
    if (box && !p.box) this._box(p);
    if (p.box) {
      // The wire is bad. It sags for a moment now and then, never for a whole word.
      if (now > (p.sagAt || 0)) { p.sagTill = now + 18 + Math.random() * 45; p.sagAt = p.sagTill + 180 + Math.random() * 900; }
      this._ease(p.box.out.gain, box ? gain * 0.2 * (now < p.sagTill ? 1 - 0.95 * this.fuzz : 1) : 0, 0.006);
    }
    this._ease(p.radio.gain, radio && !box ? gain * (bad ? 0.35 : 0.5) * dip : 0, dip < 1 ? 0.01 : tc);
  }

  addPeer(id, stream) {
    this.removePeer(id);
    const p = this._path();
    // Chrome gives Web Audio nothing unless the stream is also playing in an element.
    p.el = new Audio();
    p.el.muted = true;
    p.el.srcObject = stream;
    p.el.play().catch(() => {});
    p.src = this.ctx.createMediaStreamSource(stream);
    p.boost = this.ctx.createGain();
    p.meter = new AnalyserNode(this.ctx, { fftSize: 2048 });
    p.band = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: BAND, Q: 0.5 });
    p.src.connect(p.boost).connect(p.band).connect(p.in);
    p.src.connect(p.meter).connect(this.sink);
    p.usual = EVEN;
    p.heard = 0;
    this.peers.set(id, p);
  }

  // Everyone's microphone is a different strength. Bring each to the same level, slowly enough that
  // a whisper is still a whisper and a shout a shout.
  _even(p) {
    if (p.at?.radio && p.at.bad) this._set(p, p.at);
    const db = loudness(p.meter, this.buf);
    if (db < Math.max(-58, p.usual - 16)) { p.usual -= db > -58 ? 0.02 : 0; return; }
    p.heard++;
    p.usual += (db - p.usual) * Math.max(0.004, 1 / (p.heard + 20));
    if (p.heard > 20) this._ease(p.boost.gain, amp(clamp(EVEN - p.usual, -9, 18)), 1);
  }

  removePeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    this._ease(p.air.gain, 0, 0.02);
    this._ease(p.radio.gain, 0, 0.02);
    setTimeout(() => {
      p.src.disconnect();
      p.boost.disconnect();
      p.band.disconnect();
      p.meter.disconnect();
      p.gone();
      p.el.srcObject = null;
    }, 150);
  }

  place(id, at) {
    const p = this.peers.get(id);
    if (p) this._set(p, at);
  }

  listen(x, y, z, yaw) {
    this.ear = { x, y, z };
    const l = this.ctx.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) {
      const set = { positionX: x, positionY: y, positionZ: z, forwardX: fx, forwardY: 0, forwardZ: fz, upX: 0, upY: 1, upZ: 0 };
      for (const k in set) this._ease(l[k], set[k], 0.02);
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
    for (const p of this.peers.values()) if (p.at) this._set(p, p.at);
    for (const p of this.playing) this._set(p, p.at);
  }

  // ---- the copy

  playClip(from, id, { x = 0, y = 0, z = 0, rough = 0, muffle = 0, radio = 0, gain = 1 } = {}) {
    const clip = this.others.get(from)?.get(id) || this.own.get(id);
    if (!clip) return 0;
    const c = this.ctx, r = clamp(rough, 0, 1), pcm = new Int16Array(clip.buf);
    const buffer = c.createBuffer(1, pcm.length, RATE), d = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32767;

    // Astra listened to these blind: any change of pitch or speed gives a copy away at once.
    // So ordinary copies are only a little dull, and it takes a Bad Liar (past 0.45) to sound wrong.
    const wrong = clamp((r - 0.45) / 0.55, 0, 1), rate = 1 - 0.006 * r - 0.11 * wrong;
    const src = new AudioBufferSourceNode(c, { buffer, playbackRate: rate });
    const dull = new BiquadFilterNode(c, { type: 'lowpass', frequency: BAND * (1100 / BAND) ** (r * 0.75), Q: 0.5 });
    const wow = new OscillatorNode(c, { frequency: 3.5 + Math.random() * 2.5 });
    const deep = new GainNode(c, { gain: 0.0006 + 0.035 * wrong });
    wow.connect(deep).connect(src.playbackRate);
    const p = this._path();
    src.connect(dull).connect(p.in);
    const off = () => (Math.random() * 2 - 1) * 2.5 * r;   // not quite where it should be
    this._set(p, { x: x + off(), y, z: z + off(), muffle, radio, gain: gain * (1 + 0.12 * r) }, true);
    p.end = () => {
      if (!this.playing.delete(p)) return;
      src.onended = null;
      this._ease(p.air.gain, 0, 0.01);
      this._ease(p.radio.gain, 0, 0.01);
      if (p.box) this._ease(p.box.out.gain, 0, 0.01);
      setTimeout(() => {
        for (const n of [src, wow]) { n.stop(); n.disconnect(); }
        dull.disconnect();
        deep.disconnect();
        p.gone();
      }, 80);
    };
    src.onended = p.end;
    this.playing.add(p);
    const t = c.currentTime + 0.02;                   // lets the path settle first
    src.start(t);
    wow.start(t);
    return pcm.length / RATE / rate;
  }
}
