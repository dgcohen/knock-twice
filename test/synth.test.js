// The sounds are only numbers, so they can be measured like any other result.
import { describe, expect, it } from 'vitest';
import {
  MATERIALS, bubble, bubbleSize, chirp, contactTime, lossOf, pluck, rattle, resonate, reverbTime, room, rubble, strike, t60, touch,
} from '../src/synth.js';

const rate = 48000;

// How strong is one frequency in a sound? Compare it with a sine and a cosine
// of that frequency (one term of a Fourier transform).
function strength(data, freq, from = 0, count = data.length - from) {
  let re = 0;
  let im = 0;
  for (let n = 0; n < count; n++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / count);
    const a = (2 * Math.PI * freq * n) / rate;
    re += data[from + n] * window * Math.cos(a);
    im += data[from + n] * window * Math.sin(a);
  }
  return Math.hypot(re, im) / count;
}
const loudest = (data, lo, hi, step, ...where) => {
  let best = [0, 0];
  for (let f = lo; f <= hi; f += step) {
    const s = strength(data, f, ...where);
    if (s > best[1]) best = [f, s];
  }
  return best[0];
};
// Center of the spectrum: higher means brighter. Uses energy of the slope.
const brightness = (d) => {
  let slope = 0;
  let size = 0;
  for (let n = 1; n < d.length; n++) {
    slope += (d[n] - d[n - 1]) ** 2;
    size += d[n] ** 2;
  }
  return Math.sqrt(slope / size);
};

describe('resonator', () => {
  it('equals the decaying sine it stands for', () => {
    const out = new Float32Array(4800);
    resonate(out, [1], 440, 20, 1, rate);
    for (let n = 0; n < out.length; n += 37)
      expect(out[n]).toBeCloseTo(Math.exp((-20 * n) / rate) * Math.sin((2 * Math.PI * 440 * (n + 1)) / rate), 2);
  });
});

describe('struck materials', () => {
  it('ring at the crooked overtones of a bar', () => {
    const d = strike({ rate, freq: 400, material: 'metal', at: 0, speed: 1 });
    expect(loudest(d, 380, 420, 1)).toBeCloseTo(400, -0.5);
    expect(Math.abs(loudest(d, 1070, 1140, 1) - 400 * 2.756)).toBeLessThan(3);
    expect(strength(d, 800)).toBeLessThan(strength(d, 1102) / 20); // no octave
  });
  it('fade 60 dB in the time the formula promises', () => {
    const loss = lossOf('metal', 400);
    const d = new Float32Array(rate * 2);
    resonate(d, [1], 400, loss, 1, rate);
    const a = strength(d, 400, 0, 9600);
    const b = strength(d, 400, rate, 9600);
    expect((3 / Math.log10(a / b))).toBeCloseTo(t60(loss), 1);
  });
  it('leave a mode silent when hit on its node', () => {
    const f = 400 * 2.756;
    const edge = strength(strike({ rate, freq: 400, material: 'metal', at: 0 }), f);
    const node = strength(strike({ rate, freq: 400, material: 'metal', at: 0.5 }), f);
    expect(node).toBeLessThan(edge / 50);
  });
  it('touch for a shorter time and sound brighter when hit harder', () => {
    expect(contactTime('wood', 1)).toBeLessThan(contactTime('wood', 0.1));
    const soft = strike({ rate, freq: 300, at: 0, speed: 0.05 });
    const hard = strike({ rate, freq: 300, at: 0, speed: 1 });
    expect(brightness(hard)).toBeGreaterThan(brightness(soft) * 1.03);
  });
  it('gain low resonance from a hollow body', () => {
    const solid = strength(strike({ rate, freq: 600, body: 0 }), 110);
    const hollow = strength(strike({ rate, freq: 600, body: 1 }), 110);
    expect(hollow).toBeGreaterThan(solid * 5);
  });
});

describe('touch', () => {
  it('moves from tap to full to slam without gaps or jumps', () => {
    expect(touch(20)).toMatchObject({ full: 0, slam: 0 });
    expect(touch(480)).toMatchObject({ power: 1, tap: 0, full: 1, slam: 1 });
    for (let v = 0; v < 620; v += 10) {
      const [a, b] = [touch(v), touch(v + 10)];
      expect(b.loud).toBeGreaterThanOrEqual(a.loud);
      for (const k of ['tap', 'full', 'slam']) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.1);
      expect(a.tap + a.full).toBeGreaterThan(0.5);
    }
  });
  it('bends the pitch up at first, then lets it settle', () => {
    const d = new Float32Array(rate);
    resonate(d, [1], 400, 5, 1, rate, 0.1);
    expect(loudest(d, 380, 450, 1, 0, 2400)).toBeGreaterThan(425);
    expect(Math.abs(loudest(d, 380, 450, 1, 38000, 9600) - 400)).toBeLessThan(2);
  });
  it('rattles in ever shorter hops that add up to T / (1 - e)', () => {
    const hops = rattle(0.1, 0.6, 60);
    expect(hops[1].at - hops[0].at).toBeCloseTo(0.06);
    expect(hops.at(-1).at).toBeCloseTo(0.1 / 0.4, 5);
  });
});

describe('string', () => {
  it.each([110, 262, 523, 1047, 1319])('is in tune at %i Hz', (freq) => {
    const d = pluck({ rate, freq, seconds: 1.5 });
    const heard = loudest(d, freq * 0.97, freq * 1.03, freq * 0.0005, 2000, 24000);
    expect(Math.abs(1200 * Math.log2(heard / freq))).toBeLessThan(6); // hundredths of a semitone
  });
});

describe('FM', () => {
  it('puts new tones exactly one modulator step to each side', () => {
    const d = chirp({ rate, from: 1000, seconds: 0.5, ratio: 0.25, index: 2 });
    for (const f of [750, 1000, 1250]) expect(strength(d, f)).toBeGreaterThan(strength(d, f + 125) * 10);
  });
  it('glides from one pitch to the other', () => {
    const d = chirp({ rate, from: 500, to: 2000, seconds: 0.4, index: 0 });
    expect(Math.abs(loudest(d, 400, 2200, 10, 0, 2400) / 545 - 1)).toBeLessThan(0.08);
    expect(loudest(d, 400, 2200, 10, 14400, 2400)).toBeGreaterThan(1350);
  });
});

describe('bubble', () => {
  it('has the size Minnaert gives it, and slides upward', () => {
    expect(bubbleSize(1087)).toBeCloseTo(0.003, 4);
    const d = bubble({ rate, freq: 440, rise: 0.5 });
    const early = loudest(d, 350, 800, 5, 0, 2400);
    const late = loudest(d, 350, 800, 5, 8000, 2400);
    expect(late).toBeGreaterThan(early * 1.05);
    expect(Math.abs(d.at(-1))).toBeLessThan(1e-3);
  });
});

describe('room', () => {
  it('rings as long as Sabine says', () => {
    for (const size of [5, 9, 20]) {
      const [left] = room({ rate, size });
      // Schroeder's method: energy still to come, read off from -5 to -25 dB.
      const rest = new Float64Array(left.length + 1);
      for (let n = left.length - 1; n >= 0; n--) rest[n] = rest[n + 1] + left[n] ** 2;
      const when = (dB) => rest.findIndex((e) => 10 * Math.log10(e / rest[0]) < dB) / rate;
      const measured = (when(-25) - when(-5)) * 3;
      expect(Math.abs(measured / reverbTime(size, 0.24) - 1)).toBeLessThan(0.2);
    }
  });
  it('is louder nowhere, only longer, when it grows', () => {
    for (const size of [3, 30])
      for (const ear of room({ rate, size })) expect(ear.reduce((a, v) => a + v * v, 0)).toBeCloseTo(1, 2);
  });
  it('sends different echoes to each ear', () => {
    const [l, r] = room({ rate });
    expect(Math.abs(l.reduce((a, v, k) => a + v * r[k], 0))).toBeLessThan(0.7);
  });
});

it('no setting makes a sound explode, click at the end or turn into NaN', () => {
  for (const ring of [0.3, 3])
    for (const bright of [0.3, 3])
      for (const body of [0, 1.5]) {
        const all = [pluck({ rate, freq: 1319, ring, bright, body }), pluck({ rate, freq: 98, ring, bright, body }), rubble({ rate, bright })];
        for (const material of Object.keys(MATERIALS))
          for (const freq of [73, 660])
            for (const at of [0, 0.5, 1]) all.push(strike({ rate, freq, material, ring, bright, body, at, speed: 1, bend: 0.12 }));
        for (const d of all) {
          expect(d.every(Number.isFinite)).toBe(true);
          expect(d.reduce((a, v) => Math.max(a, Math.abs(v)), 0)).toBeLessThan(6);
          expect(Math.abs(d.at(-1))).toBeLessThan(1e-3);
        }
      }
});
