// Is a clip somebody, or a fan? Speech goes up and down in level. A steady sound only counts if it is short
// and has a pitch, like a held "aah"; anything that drones on is a hum.
export function voiceLike({ pcm, spread, steady = 9, long }) {
  const flat = steady < 0.7;                                     // the loud half never changes: noise with holes in it, unless it has a pitch
  if (spread >= 5 && !flat) return true;
  if (spread < 5 && long) return false;
  const n = 1600, s = Math.max(0, (pcm.length >> 1) - n);        // a tenth of a second from the middle, at 16 kHz
  if (pcm.length < s + n + 230) return false;
  let best = 0;
  for (let lag = 40; lag < 230; lag++) {                         // 70 to 400 Hz
    let ab = 0, aa = 0, bb = 0;
    for (let i = s; i < s + n; i++) { const a = pcm[i], b = pcm[i + lag]; ab += a * b; aa += a * a; bb += b * b; }
    best = Math.max(best, ab / Math.sqrt(aa * bb + 1e-12));
  }
  return best > 0.6;
}
