import { describe, expect, it } from 'vitest';
import { rng } from '../src/math.js';
import { CHORD, detune, nearest, note } from '../src/tuning.js';

const cents = (a, b) => 1200 * Math.log2(a / b);

describe('C Dorian', () => {
  it('is C D Eb F G A Bb, in every octave', () => {
    const hz = [261.63, 293.66, 311.13, 349.23, 392, 440, 466.16, 523.25];
    hz.forEach((f, k) => expect(Math.abs(cents(note(k), f))).toBeLessThan(0.1));
    for (let k = -20; k < 20; k++) expect(note(k + 7) / note(k)).toBeCloseTo(2);
  });
  it('moves any pitch to the nearest note, and leaves notes alone', () => {
    for (let k = -20; k < 20; k++) expect(nearest(note(k) * 1.0001)).toBe(k);
    for (let f = 50; f < 4000; f *= 1.013) {
      const best = Math.min(...Array.from({ length: 90 }, (_, k) => Math.abs(cents(f, note(k - 40)))));
      expect(Math.abs(cents(f, note(nearest(f))))).toBeCloseTo(best, 6);
    }
  });
  it('builds its chord from a pure root, fifth and octave', () => {
    expect(cents(note(CHORD[1]), note(CHORD[0]))).toBeCloseTo(700);
    expect(cents(note(CHORD[2]), note(CHORD[0]))).toBeCloseTo(1200);
  });
  it('gives the eight stones pitches you can tell apart, even fully detuned', () => {
    const random = rng(4);
    for (let round = 0; round < 200; round++) {
      const heard = Array.from({ length: 8 }, (_, k) => note(k) * detune(k, 40, random));
      for (let k = 1; k < 8; k++) expect(cents(heard[k], heard[k - 1])).toBeGreaterThan(25);
    }
  });
});

it('detunes by no more than asked, differently each time, and not at all at zero', () => {
  const all = Array.from({ length: 300 }, (_, k) => cents(detune(k % 9, 12), 1));
  expect(Math.max(...all.map(Math.abs))).toBeLessThanOrEqual(12);
  expect(detune(3, 12)).not.toBe(detune(3, 12));
  expect(detune(3, 0)).toBe(1);
});
