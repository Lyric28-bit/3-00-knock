// Listens to the microphone, keeps the last six seconds at 16 kHz in memory, and hands over a clip each time
// somebody stops talking. It only exists while recording is allowed: voice.js throws it away otherwise.

const RATE = 16000, FRAME = 320, FRAMES = 300;    // 20 ms frames, six seconds of them
const PRE = 13, TAIL = 6, HANG = 18;              // frames kept before and after speech, and the quiet that ends it
const LONGEST = 150, SHORTEST = 30, VOICED = 10;  // 3 s, 0.6 s, and 0.2 s of actual sound
const HISTORY = 200;                              // four seconds, for working out how noisy the room is

class LowPass {
  constructor(f, q) {
    const w = 2 * Math.PI * f / sampleRate, a = Math.sin(w) / (2 * q), c = Math.cos(w), n = 1 + a;
    this.b0 = (1 - c) / 2 / n; this.b1 = (1 - c) / n; this.a1 = -2 * c / n; this.a2 = (1 - a) / n;
    this.z1 = this.z2 = 0;
  }
  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b0 * x - this.a2 * y;
    return y;
  }
}

class Recorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.alive = true;
    this.lp = [new LowPass(6800, 0.541), new LowPass(6800, 1.307)];
    this.step = sampleRate / RATE;
    this.phase = 0; this.prev = 0; this.hx = 0; this.hy = 0;
    this.ring = new Float32Array(FRAME * FRAMES);
    this.db = new Float32Array(FRAMES);
    this.n = 0;                      // samples so far, at 16 kHz
    this.sum = 0;
    this.floor = -60;
    this.hot = 0;
    this.talking = false;
    this.end = -1;                   // last frame already used in a clip
    this.port.onmessage = () => {    // the only message is "stop"
      this.alive = false;
      this.ring.fill(0);
      this.db.fill(0);
    };
  }

  process(inputs) {
    if (!this.alive) return false;
    const chans = inputs[0];
    if (!chans.length) return true;
    for (let i = 0; i < chans[0].length; i++) {
      let x = 0;
      for (const c of chans) x += c[i];
      x = this.lp[1].run(this.lp[0].run(x / chans.length));
      while (this.phase < 1) {
        this.sample(this.prev + (x - this.prev) * this.phase);
        this.phase += this.step;
      }
      this.phase -= 1;
      this.prev = x;
    }
    return true;
  }

  sample(x) {
    const y = 0.955 * (this.hy + x - this.hx);    // takes out rumble below about 120 Hz
    this.hx = x; this.hy = y;
    this.ring[this.n % this.ring.length] = y;
    this.sum += y * y;
    if (++this.n % FRAME === 0) {
      this.frame(this.n / FRAME - 1, 10 * Math.log10(this.sum / FRAME + 1e-10));
      this.sum = 0;
    }
  }

  spot(share, from, to) {            // e.g. 0.1: the level a tenth of those frames are below
    const a = new Float32Array(to - from + 1);
    for (let f = from; f <= to; f++) a[f - from] = this.db[f % FRAMES];
    a.sort();
    return a[Math.min(a.length - 1, Math.floor(a.length * share))];
  }

  frame(f, e) {
    this.db[f % FRAMES] = e;
    // The quietest sixth of the last four seconds is the room. A fan lifts it, talking doesn't.
    if (f % 5 === 0) this.floor = this.spot(0.15, Math.max(0, f - HISTORY + 1), f);
    if (f < 40) return;
    if (!this.talking) {
      this.hot = e > Math.max(this.floor + 9, -56) ? this.hot + 1 : Math.max(0, this.hot - 1);
      if (this.hot < 3) return;
      this.hot = 0;
      this.talking = true;
      this.more = false;
      this.first = f - 2;
      this.from = Math.max(0, this.first - PRE, this.end + 1);
      this.last = f;
      this.voiced = 3;
      this.port.postMessage({ start: true });
      return;
    }
    if (e > Math.max(this.floor + 5, -60)) { this.last = f; this.voiced++; }
    if (f - this.last >= HANG) {
      this.cut(this.last + TAIL, f);
      this.talking = false;
    } else if (f - this.from + 1 >= LONGEST) {
      // Still going after three seconds: split at the quietest moment of the last 0.8 s, not mid-word.
      let dip = f - 3;
      for (let g = f - 40; g < f - 3; g++) if (this.db[g % FRAMES] < this.db[dip % FRAMES]) dip = g;
      this.cut(dip, f);
      this.from = this.first = dip + 1;
      this.voiced = f - dip;
      this.more = true;
      this.port.postMessage({ start: true });
    }
  }

  cut(to, f) {
    let from = this.from;
    this.end = to;
    if (this.voiced < VOICED) return;
    if (to - from + 1 < SHORTEST) to = Math.min(f, from + SHORTEST - 1);
    if (to - from + 1 < SHORTEST) from = Math.max(0, to - SHORTEST + 1);
    if (to - from + 1 < SHORTEST) return;
    const pcm = new Float32Array((to - from + 1) * FRAME);
    for (let i = 0; i < pcm.length; i++) pcm[i] = this.ring[(from * FRAME + i) % this.ring.length];
    const last = Math.max(this.first, Math.min(this.last, to));
    this.port.postMessage({
      pcm,
      top: this.spot(0.8, this.first, last),
      spread: this.spot(0.9, this.first, last) - this.spot(0.1, this.first, last),
      steady: this.spot(0.9, this.first, last) - this.spot(0.5, this.first, last),      // the louder half only, so a dropout doesn't pass for talking
      long: this.more || to - from > 90
    }, [pcm.buffer]);
  }
}
registerProcessor('knock-recorder', Recorder);
