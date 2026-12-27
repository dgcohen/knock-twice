// Physical models. Each function works out a sound sample by sample and returns
// plain numbers, so it runs in Node and the tests can measure it. sound.js
// decides when to play what.
//
//   strike   a marble hits a bar or plate       modal synthesis
//   pluck    a string on a hollow body          Karplus-Strong
//   chirp    birds, switches, falling           FM synthesis
//   room     the echo of a real space           image sources + Sabine
//
// A "sample" is one number, `rate` of them per second (usually 48000).

import { clamp, golden, lerp, rng, smooth } from './math.js';

const TAU = Math.PI * 2;
// ln(1000): sound has "died away" when it is 1000 times weaker, or -60 dB.
// If amplitude falls as e^(-s t), that takes t60 = ln(1000) / s seconds.
const LN1000 = Math.log(1000);
export const t60 = (loss) => LN1000 / loss;

// ------------------------------------------------------------ one resonator

// DAMPED HARMONIC OSCILLATOR: a weight on a spring, with friction. Everything
// that rings is a set of these. Struck once, it gives  e^(-s t) sin(w t).
//
// Calling Math.sin for each sample of each mode is slow. But a decaying sine
// obeys a rule: every sample follows from the two before it.
//     y[n] = 2 r cos(w) y[n-1] - r² y[n-2] + push[n]
//     w = 2 pi f / rate,   r = e^(-s / rate)
// Two multiplications per sample, and it accepts any push, so we can hit it
// with a soft or a hard force instead of only starting it.
// `gain` sin(w) makes a single push of 1 ring with a height of 1.
// TENSION: a hard hit bends the material so far that it stretches, and a
// stretched thing rings higher until the swing calms down. The extra tension
// grows with the swing SQUARED, so it dies away twice as fast as the sound:
//     f(t) = f (1 + bend e^(-2 s t))
// That little downward "pyow" is how ears recognize a really hard hit.
export function resonate(out, push, freq, loss, gain, rate, bend = 0) {
  const w = (TAU * freq) / rate;
  const r = Math.exp(-loss / rate);
  let a = 2 * r * Math.cos(w);
  const b = -r * r;
  const g = gain * Math.sin(w);
  let y1 = 0;
  let y2 = 0;
  for (let n = 0; n < out.length; n++) {
    // The pitch moves slowly, so correcting it every 32 samples is plenty.
    if (bend > 0 && n % 32 === 0) a = 2 * r * Math.cos(w * (1 + bend * Math.exp((-2 * loss * n) / rate)));
    const y = a * y1 + b * y2 + (n < push.length ? push[n] * g : 0);
    out[n] += y;
    y2 = y1;
    y1 = y;
  }
}

// ----------------------------------------------------------------- materials

// VIBRATION MODES. A string's overtones are 1, 2, 3 ... times its lowest note,
// which ears hear as one pitch. Stiff things don't do that: their overtones lie
// at crooked ratios, and that is what makes them sound like wood or metal.
//
// A bar lying loose bends at 1 : 2.756 : 5.404 : 8.933 (the solutions of
// cos x cosh x = 1, squared). `shape` says how far each spot on the bar moves:
//
//   mode 1   \__      __/     Hit a spot that doesn't move (a node) and that
//               \____/        mode stays silent. So the middle of a brick
//   mode 2   \_    __         really does sound different from its edge.
//              \__/  \_
//
// cos((n+1) pi x) is a close, simple stand-in for the exact bar shapes.
const bar = [1, 2.756, 5.404, 8.933].map((ratio, k) => ({
  ratio,
  shape: (x) => Math.cos((k + 2) * Math.PI * x),
}));

// A flat plate held at its edges bends in two directions at once:
//   f(m, n) ~ (m / width)² + (n / height)²
// Many modes close together: a dull clack rather than a note.
const plate = [[1, 1], [2, 1], [1, 2], [2, 2], [3, 1], [3, 2]].map(([m, n]) => ({
  ratio: (m * m + (n * n) / 0.49) / (1 + 1 / 0.49),
  shape: (x) => Math.sin(m * Math.PI * lerp(0.12, 0.88, x)) * Math.sin(n * Math.PI * 0.4),
}));

// Loss per second of a mode at frequency f:   s = b0 + b1 f²
// b0 is loss to the air and the mounting. b1 is friction inside the material,
// which bends more often per second at high notes. That is why a knock starts
// bright and ends mellow. Metal has almost no inner friction, clay has a lot.
export const MATERIALS = {
  clay: { label: 'Clay', modes: plate, b0: 26, b1: 4e-5, contact: 0.0009 },
  wood: { label: 'Wood', modes: bar, b0: 9, b1: 1.6e-5, contact: 0.0007 },
  metal: { label: 'Metal', modes: bar, b0: 2, b1: 6e-7, contact: 0.00025 },
  glass: { label: 'Glass', modes: bar, b0: 4.5, b1: 1.6e-6, contact: 0.00015 },
};
export const lossOf = (material, freq, ring = 1) =>
  (MATERIALS[material].b0 + MATERIALS[material].b1 * freq * freq) / ring;

// The three lowest resonances of a hollow wooden body, like a semi-acoustic
// guitar: the air breathing through the hole (HELMHOLTZ RESONANCE, the note of
// a blown bottle), then the top, then the back.
// Tuned to A, G and G, so that even the box agrees with C Dorian.
const BODY = [[110, 24, 1], [196, 30, 0.8], [392, 42, 0.45]]; // Hz, loss, weight

// HERTZ CONTACT: a hard hit is not only louder, it is SHORTER. The marble
// digs in and is thrown back sooner:  T ~ 1 / speed^(1/5).
// A push lasting T can hardly excite anything faster than about 1/T, so harder
// hits also sound brighter. Merely turning the volume up would miss that.
export const contactTime = (material, speed, bright = 1) =>
  MATERIALS[material].contact / (bright * Math.max(0.05, speed) ** 0.2);

// The force of the hit over time: half a sine wave, up and down again. Scaled
// to add up to 1, so length changes the color of the sound, not its size.
function hitForce(seconds, rate) {
  const n = Math.max(1, Math.round(seconds * rate));
  const push = Float32Array.from({ length: n }, (_, k) => Math.sin((Math.PI * (k + 0.5)) / n));
  const sum = push.reduce((a, b) => a + b, 0);
  return push.map((v) => v / sum);
}

// MODAL SYNTHESIS: hit all modes with the same force and add them up.
//   speed 0..1, at 0..1 (where along the face), ring stretches the decay,
//   bright shortens the contact, body adds the hollow box behind it.
export function strike({
  rate, freq, material = 'wood', speed = 0.5, at = 0.5, ring = 1, bright = 1, body = 0, bend = 0,
}) {
  const { modes } = MATERIALS[material];
  const push = hitForce(contactTime(material, speed, bright), rate);
  const longest = Math.max(t60(lossOf(material, freq, ring)), body > 0 ? 0.3 : 0);
  const out = new Float32Array(Math.ceil(clamp(longest, 0.05, 3) * rate));
  modes.forEach((m, k) => {
    const f = freq * m.ratio;
    // Above half the sample rate a tone would fold back down as a wrong note.
    if (f > rate * 0.45) return;
    resonate(out, push, f, lossOf(material, f, ring), m.shape(at) / (1 + k * 0.6), rate, bend);
  });
  for (const [f, loss, weight] of BODY)
    if (body > 0) resonate(out, push, f, loss, body * weight * 0.8, rate);
  return finish(out, rate);
}

// ------------------------------------------------------------------- string

// KARPLUS-STRONG: a plucked string in a few lines. A pluck sends a ripple
// along the string; it runs to the end, comes back, and repeats. So keep one
// round trip of samples in a loop and feed it back:
//
//     burst of noise --> [ delay of one period ] --+--> sound
//                              ^                   |
//                              +--- average two ---+
//                                   neighbors, x g
//
// Averaging neighbors rubs off the highest tones on each trip, just as a real
// string does. g sets the overall decay: f trips per second must shrink the
// sound 1000 times in t60 seconds, so  g = 1000^(-1 / (f t60)).
export function pluck({ rate, freq, seconds = 1.2, ring = 1, bright = 1, at = 0.3, body = 0, seed = 1 }) {
  const decayTime = seconds * ring;
  const g = Math.pow(1000, -1 / (freq * decayTime));
  const period = rate / freq;
  // A whole number of samples is too coarse: at high notes it is audibly out
  // of tune. The averaging delays by half a sample, and an ALL-PASS FILTER
  // supplies the remaining fraction without changing the tone color.
  const N = Math.floor(period - 0.5 - 0.1);
  const part = period - 0.5 - N;
  const c = (1 - part) / (1 + part);

  const random = rng(seed);
  const loop = new Float32Array(N);
  let soft = 0;
  const open = clamp(0.35 * bright, 0.08, 1); // a soft thumb or a hard pick
  for (let k = 0; k < N; k++) loop[k] = soft += open * (random() * 2 - 1 - soft);
  // Plucking at a point mutes every overtone that has a node there. Subtracting
  // a copy shifted by that distance does exactly this (a COMB FILTER).
  const shift = Math.max(1, Math.round(N * at));
  const burst = loop.map((v, k) => v - loop[(k + N - shift) % N]);
  const mean = burst.reduce((a, b) => a + b, 0) / N;
  const peak = burst.reduce((a, b) => Math.max(a, Math.abs(b - mean)), 1e-9);
  burst.forEach((v, k) => (loop[k] = (v - mean) / peak));

  const out = new Float32Array(Math.ceil(clamp(decayTime, 0.1, 3) * rate));
  let last = 0;
  let inBefore = 0;
  let outBefore = 0;
  for (let n = 0, k = 0; n < out.length; n++, k = (k + 1) % N) {
    const now = loop[k];
    out[n] = now * 0.6;
    const mixed = g * 0.5 * (now + last);
    last = now;
    outBefore = c * mixed + inBefore - c * outBefore;
    inBefore = mixed;
    loop[k] = outBefore;
  }
  // A string alone is faint; you mostly hear the box it shakes. So the string's
  // motion becomes the push for the body. Near resonance pushes pile up, about
  // rate / loss of them, so the gain is scaled down by that.
  if (body > 0) {
    const string = out.slice();
    for (const [f, loss, weight] of BODY) resonate(out, string, f, loss, (body * weight * 4 * loss) / rate, rate);
  }
  return finish(out, rate);
}

// ----------------------------------------------------------------------- FM

// FREQUENCY MODULATION: one wave (the modulator) wobbles the pitch of another
// (the carrier), so fast that we hear a new tone color instead of a wobble.
//     y = sin(p + I sin(R p))        p = running angle of the carrier
// New tones appear on both sides of the carrier, one modulator step apart:
//     f - 2Rf,  f - Rf,  f,  f + Rf,  f + 2Rf ...
// R = 2 gives clean, hollow tones; R = 1.41 gives bells and clanks. The index I
// says how many of them are loud, so letting I fade makes a bright start
// melt into a pure tone. Building that from separate sines would take dozens.
//
// CHIRP: the pitch glides by equal RATIOS, f(t) = from (to/from)^(t/T), which
// ears hear as an even slide. Mind that p is the running SUM of f, not f times
// t: f(t) * t would overshoot, because it applies the newest pitch to all of
// the past as well.
export function chirp({ rate, from, to = from, seconds = 0.15, ratio = 2, index = 2, flutter = 0 }) {
  const out = new Float32Array(Math.ceil(seconds * rate));
  let p = 0;
  for (let n = 0; n < out.length; n++) {
    const t = n / out.length;
    const f = from * (to / from) ** t * (1 + flutter * Math.sin(TAU * 28 * (n / rate)));
    p += (TAU * f) / rate;
    // Rise in the first tenth, then decay to 1/1000 over the rest.
    const loud = Math.min(1, t / 0.08) * Math.exp(-LN1000 * Math.max(0, t - 0.08));
    out[n] = loud * Math.sin(p + index * (1 - t) ** 2 * Math.sin(ratio * p));
  }
  return finish(out, rate);
}

// A BUBBLE rings because its air is a spring and the water around it a weight.
// MINNAERT'S FORMULA: frequency times radius is always about 3.26 m/s, so a
// bubble of 3 mm sings at 1100 Hz and one of 10 mm at 330. As it rises to the
// surface the water around it gets thinner, a lighter weight, so the pitch slides
// up. That upward "bloop" is what makes it sound wet: the same tone without
// the slide is just a plink.
export const bubbleSize = (freq) => 3.26 / freq; // radius in meters
export function bubble({ rate, freq, rise = 0.5 }) {
  // Small bubbles lose their energy sooner, roughly in step with their pitch.
  const loss = 12 + freq * 0.035;
  const out = new Float32Array(Math.ceil(Math.min(0.5, t60(loss)) * rate));
  let p = 0;
  for (let n = 0; n < out.length; n++) {
    const t = n / rate;
    p += (TAU * freq * (1 + rise * (n / out.length) ** 1.5)) / rate;
    out[n] = Math.min(1, t / 0.004) * Math.exp(-loss * t) * Math.sin(p);
  }
  return finish(out, rate);
}

// Gravel: noise through a falling low-pass, in grains. For breaking and sliding.
export function rubble({ rate, seconds = 0.4, bright = 1, seed = 1 }) {
  const random = rng(seed);
  const out = new Float32Array(Math.ceil(seconds * rate));
  let low = 0;
  let grain = 0;
  for (let n = 0; n < out.length; n++) {
    const t = n / out.length;
    // POISSON PROCESS: each instant has the same small chance of a crumb
    // landing. Evenly spaced crumbs would buzz like a motor.
    if (random() < (90 * (1 - t)) / rate) grain = 0.4 + random() * 0.6;
    grain *= 1 - 140 / rate;
    low += clamp(0.22 * bright * (1 - 0.7 * t), 0.01, 1) * (random() * 2 - 1 - low);
    out[n] = low * (grain + 0.5 * (1 - t) ** 3) * 1.6;
  }
  return finish(out, rate);
}

// The last few milliseconds slide to zero. Cutting a wave off mid-swing clicks.
function finish(out, rate) {
  const n = Math.min(out.length, Math.round(rate * 0.006));
  for (let k = 0; k < n; k++) out[out.length - 1 - k] *= k / n;
  return out;
}

// --------------------------------------------------------------------- room

// SABINE'S FORMULA: how long does a room ring?
//     RT60 = 0.161 V / (S a)
// V is the volume, S the wall area, and a the share of sound that the walls
// swallow per bounce. Volume grows with size³ and area with size², so doubling
// a room doubles its echo: bigger rooms are bounced around in less often.
export const roomShape = (size) => [size, size * 0.8, size * 0.42];
export function reverbTime(size, absorb) {
  const [x, y, z] = roomShape(size);
  return (0.161 * x * y * z) / (2 * (x * y + y * z + x * z) * absorb);
}

// The room's answer to a single clap, for the left and right ear. Web Audio
// then applies it to every sound (CONVOLUTION: treat a sound as a long row of
// claps of different loudness, and add up all their echoes).
export function room({ rate, size = 9, absorb = 0.24, seed = 3 }) {
  const rt = clamp(reverbTime(size, absorb), 0.1, 3);
  const loss = LN1000 / rt;
  const dims = roomShape(size);
  const from = dims.map((d, k) => d * [0.37, 0.61, 0.45][k]);
  const length = Math.ceil(rt * 1.1 * rate);
  const c = 343; // speed of sound, m/s

  return [-0.1, 0.1].map((ear, side) => {
    const out = new Float32Array(length);
    const to = dims.map((d, k) => d * [0.68, 0.33, 0.45][k] + (k === 0 ? ear : 0));

    // IMAGE SOURCES: a wall acts as a mirror. Its echo sounds as if it came
    // straight from a mirror copy of the source behind the wall:
    //
    //     source *        | wall |        * image
    //              \      |    /
    //               \     |  /            path via the wall = straight
    //                \    |/              line from the image
    //              listener
    //
    // So draw copies of the room in all directions; distance / 343 is each
    // echo's delay and 1 / distance its loudness.
    const order = 3;
    const keep = Math.sqrt(1 - absorb); // amplitude left after one bounce
    const axis = dims.map((d, k) => {
      const list = [];
      for (let m = -order; m <= order; m++) {
        list.push([2 * m * d + from[k] - to[k], Math.abs(2 * m)]);
        list.push([2 * m * d - from[k] - to[k], Math.abs(2 * m - 1)]);
      }
      return list;
    });
    const direct = Math.hypot(...from.map((v, k) => v - to[k]));
    for (const [x, bx] of axis[0])
      for (const [y, by] of axis[1])
        for (const [z, bz] of axis[2]) {
          const bounces = bx + by + bz;
          if (bounces === 0 || bounces > order) continue; // the dry sound is separate
          const d = Math.hypot(x, y, z);
          const n = Math.round(((d - direct) / c) * rate);
          if (n < length) out[n] += (direct / d) * keep ** bounces;
        }

    // Later echoes are too many to draw and too dense to tell apart, so noise
    // with the same decay is just as good. Air and walls eat high tones first,
    // hence a low-pass that closes with time. Each ear gets different noise:
    // the same noise in both would sound like a point inside your head.
    const random = rng(seed + side);
    const start = (size * 1.2) / c; // one crossing of the room, roughly
    let low = 0;
    for (let n = 0; n < length; n++) {
      const t = n / rate;
      const open = 0.12 + 0.6 * Math.exp((-3 * t) / rt);
      low += open * (random() * 2 - 1 - low);
      const fadeIn = clamp((t - start * 0.3) / start, 0, 1);
      // Undo the loudness the low-pass took away, or the tail dies too early.
      out[n] += (low / Math.sqrt(open / (2 - open))) * 0.14 * fadeIn * Math.exp(-loss * t);
    }
    // Scale to the same total energy, so a bigger room is longer, not louder.
    const energy = Math.sqrt(out.reduce((a, v) => a + v * v, 0));
    return finish(out.map((v) => v / energy), rate);
  });
}

// ------------------------------------------------------------ how hard a hit

// One number, the speed, becomes several, because a hard knock is not a loud
// soft knock. Each layer of a sound fades in or out over its own range of power:
//
//   power  0 ....... 0.25 ....... 0.5 ....... 0.75 ....... 1
//   tap    #########=====---..                              felt, a fingertip
//   full        ..---=====############################      body and shimmer
//   slam                            ..---=====##########    clank, grit, bend
//
// Loudness follows power^0.7: ears judge loudness by ratio, so a straight line
// would make every gentle touch vanish.
export function touch(speed) {
  const power = clamp(speed / 480, 0.04, 1);
  return {
    power,
    loud: power ** 0.7,
    tap: 1 - smooth(power / 0.45),
    full: smooth((power - 0.12) / 0.4),
    slam: smooth((power - 0.5) / 0.4),
  };
}

// RATTLE: a loose thing bounces to rest. Each hop starts with a share e of the
// speed before it, and flight time grows with speed, so the gaps shrink by e
// each time: T, T e, T e² ... The hops never stop, yet all together take only
// T / (1 - e), a GEOMETRIC SERIES. That is the sound of a dropped coin.
export function rattle(first, e = 0.6, count = 5) {
  const hops = [];
  for (let k = 0, at = first; k < count; k++) {
    hops.push({ at, strength: e ** (k + 1) });
    at += first * e ** (k + 1);
  }
  return hops;
}

// Every wall cell gets its own steady pitch, evenly spread by the golden ratio.
// (tuning.js then moves it to the nearest note of the scale.)
export const wallPitch = (i) => 170 * 2 ** golden(i);
