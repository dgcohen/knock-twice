import { describe, expect, it } from 'vitest';
import { MOTIONS, phaseOf } from '../src/motions.js';
import { DAY_SECONDS, declination, hourAfter, lightAt, sunArrow } from '../src/sun.js';

const elevation = (hour, season) => (Math.asin(sunArrow(hour, season).z) * 180) / Math.PI;

describe('sun', () => {
  it('rises on the left, stands at the top at noon and sets on the right', () => {
    expect(sunArrow(8).x).toBeLessThan(-0.5);
    expect(sunArrow(12).x).toBeCloseTo(0);
    expect(sunArrow(12).y).toBeLessThan(0);
    expect(sunArrow(16).x).toBeGreaterThan(0.5);
  });
  it('stands as high as an almanac says, at 40 degrees north', () => {
    expect(elevation(12, 0)).toBeCloseTo(50); //           equinox: 90 - 40
    expect(elevation(12, 23.44)).toBeCloseTo(73.44); //    midsummer
    expect(elevation(12, -23.44)).toBeCloseTo(26.56); //   midwinter
    expect(elevation(6, 0)).toBeCloseTo(0); //             equinox sunrise at six
    expect(declination(172)).toBeGreaterThan(23.4);
    expect(declination(355)).toBeLessThan(-23.4);
  });
  it('always gives a usable light, day and night, in every season', () => {
    for (const season of [-23.44, 0, 12, 23.44])
      for (let hour = 0; hour < 24; hour += 0.05) {
        const l = lightAt(hour, season);
        expect(Math.hypot(l.x, l.y, l.z)).toBeCloseTo(1);
        expect(l.z).toBeGreaterThanOrEqual(0.55); // no endless shadows
        expect(l.strength).toBeGreaterThanOrEqual(0);
        expect(l.strength).toBeLessThanOrEqual(1);
        for (const c of l.tint) expect(c > 0.8 && c <= 1).toBe(true); // the page stays light
      }
  });
  it('never lets a visible shadow jump', () => {
    for (let hour = 0; hour < 24; hour += 0.02) {
      const [a, b] = [lightAt(hour), lightAt(hour + 0.02)];
      expect(Math.hypot(a.x - b.x, a.y - b.y) * Math.min(a.strength, b.strength)).toBeLessThan(0.03);
      expect(Math.abs(a.strength - b.strength)).toBeLessThan(0.05);
    }
  });
  it('makes shadows long in the morning and short at noon', () => {
    const length = (h) => Math.hypot(lightAt(h).x, lightAt(h).y) / lightAt(h).z;
    expect(length(7)).toBeGreaterThan(length(9));
    expect(length(9)).toBeGreaterThan(length(12));
  });
  it('runs through a whole day and starts over', () => {
    expect(hourAfter(0)).toBeCloseTo(8);
    expect(hourAfter(DAY_SECONDS)).toBeCloseTo(8);
    const seen = new Set(Array.from({ length: 2400 }, (_, k) => Math.floor(hourAfter((k / 2400) * DAY_SECONDS))));
    expect(seen.size).toBe(24);
  });
});

describe('motions', () => {
  it('give each of the eight symbols its own name and pose', () => {
    expect(MOTIONS).toHaveLength(8);
    expect(new Set(MOTIONS.map((m) => m.name)).size).toBe(8);
  });
  it('start in their pose, run in rounds and hold still when asked', () => {
    MOTIONS.forEach((m, k) => {
      expect(phaseOf(k, 0)).toBeCloseTo(m.pose);
      expect(phaseOf(k, m.seconds * 3)).toBeCloseTo(m.pose);
      expect(phaseOf(k, 0.37, true)).toBe(m.pose);
      for (let t = 0; t < 5; t += 0.03) expect(phaseOf(k, t) >= 0 && phaseOf(k, t) < 1).toBe(true);
    });
  });
});
