import { describe, expect, it } from 'vitest';
import {
  clamp, decay, dot, golden, limit, overlapCircleBox, ramp, reflect, rng,
  semitone, shuffle, sweepCircleBox,
} from '../src/math.js';

describe('vectors', () => {
  it('reflects like a mirror and keeps the speed', () => {
    const [x, y] = reflect(3, 4, 0, -1);
    expect([x, y]).toEqual([3, -4]);
    const n = [Math.SQRT1_2, Math.SQRT1_2];
    const [a, b] = reflect(-5, 2, ...n);
    expect(Math.hypot(a, b)).toBeCloseTo(Math.hypot(5, 2));
    expect(dot(a, b, ...n)).toBeCloseTo(-dot(-5, 2, ...n));
  });
  it('slides along the wall when there is no bounce', () => {
    expect(reflect(3, 4, 0, -1, 0)).toEqual([3, 0]);
  });
  it('limits length without turning', () => {
    const [x, y] = limit(30, 40, 5);
    expect(x).toBeCloseTo(3);
    expect(y).toBeCloseTo(4);
    expect(limit(1, 1, 5)).toEqual([1, 1]);
  });
});

describe('decay and ramps', () => {
  it('gives the same slowdown however time is cut up', () => {
    let v = 1;
    for (let k = 0; k < 144; k++) v *= decay(1.5, 1 / 144);
    expect(v).toBeCloseTo(decay(1.5, 1), 10);
  });
  it('waits, then runs evenly from 0 to 1 and stays there', () => {
    expect([0, 0.1, 0.35, 0.6, 9].map((t) => ramp(t, 0.1, 0.5))).toEqual([0, 0, expect.closeTo(0.5), 1, 1]);
  });
});

describe('swept collision', () => {
  const touches = (x, y, r, x0, y0, x1, y1) =>
    Math.hypot(x - clamp(x, x0, x1), y - clamp(y, y0, y1)) < r;

  it('agrees with brute force on random shots', () => {
    const random = rng(42);
    let hits = 0;
    for (let n = 0; n < 4000; n++) {
      const box = [40, 40, 40 + 10 + random() * 40, 40 + 10 + random() * 40];
      const r = 3 + random() * 12;
      const [px, py] = [random() * 130, random() * 130];
      if (touches(px, py, r + 0.01, ...box)) continue; // must start outside
      const [dx, dy] = [(random() - 0.5) * 220, (random() - 0.5) * 220];
      const hit = sweepCircleBox(px, py, dx, dy, r, ...box);
      let first = null;
      const N = 1500;
      for (let k = 0; k <= N && first === null; k++)
        if (touches(px + (dx * k) / N, py + (dy * k) / N, r, ...box)) first = k / N;
      if (first === null) {
        // Brute force can step over a graze, so allow only the shallowest ones.
        if (hit) {
          const t = Math.min(1, hit.t + 1.5 / N);
          expect(touches(px + dx * t, py + dy * t, r + 0.02, ...box)).toBe(true);
        }
        continue;
      }
      hits++;
      expect(hit).not.toBeNull();
      expect(Math.abs(hit.t - first)).toBeLessThan(0.002);
      expect(Math.hypot(hit.nx, hit.ny)).toBeCloseTo(1);
      expect(dot(dx, dy, hit.nx, hit.ny)).toBeLessThan(0); // faces the marble
    }
    expect(hits).toBeGreaterThan(500);
  });
  it('catches a marble that would jump clean through a thin wall', () => {
    expect(sweepCircleBox(0, 50, 1000, 0, 5, 100, 0, 101, 100)).toMatchObject({ t: 0.095, nx: -1 });
  });
  it('rounds the corner instead of hitting an invisible square one', () => {
    expect(sweepCircleBox(0, 33, 200, 0, 10, 100, 42, 150, 80).nx).toBeGreaterThan(-0.6);
    expect(sweepCircleBox(91, 0, 0, 31, 10, 100, 40, 150, 80)).toBeNull();
  });
  it('pushes an overlapping circle fully out, even from the middle', () => {
    for (const [x, y] of [[8, 5], [2, 5], [5, 1], [-2, -2]]) {
      const o = overlapCircleBox(x, y, 3, 0, 0, 10, 10);
      expect(overlapCircleBox(x + o.nx * (o.depth + 1e-9), y + o.ny * (o.depth + 1e-9), 3, 0, 0, 10, 10)).toBeNull();
    }
  });
});

describe('numbers that look random', () => {
  it('replays from the same seed', () => {
    const [a, b] = [rng(7), rng(7)];
    for (let k = 0; k < 20; k++) expect(a()).toBe(b());
  });
  it('shuffles fairly: every order of three comes up equally often', () => {
    const random = rng(1);
    const count = {};
    for (let k = 0; k < 60000; k++) {
      const key = shuffle([1, 2, 3], random).join('');
      count[key] = (count[key] ?? 0) + 1;
    }
    expect(Object.keys(count)).toHaveLength(6);
    for (const c of Object.values(count)) expect(Math.abs(c - 10000)).toBeLessThan(400);
  });
  it('spreads golden-ratio values evenly for any count', () => {
    for (const n of [5, 9, 23, 60]) {
      const v = Array.from({ length: n }, (_, k) => golden(k)).sort((a, b) => a - b);
      const gaps = v.map((x, k) => (k + 1 < n ? v[k + 1] : v[0] + 1) - x);
      expect(Math.max(...gaps)).toBeLessThan(2.7 / n);
    }
  });
  it('doubles the pitch every twelve semitones', () => {
    expect(semitone(12)).toBeCloseTo(880);
    expect(semitone(-12)).toBeCloseTo(220);
  });
});
