import { describe, expect, it } from 'vitest';
import { lean, tiltPush } from '../src/tilt.js';

const G = 9.81;
const FLAT = { side: 0, front: 0 };
const rad = (deg) => (deg * Math.PI) / 180;
// Gravity on a device that lies flat and then dips one edge by some degrees.
const dip = (deg, x, y) => [G * Math.sin(rad(deg)) * x, G * Math.sin(rad(deg)) * y, -G * Math.cos(rad(deg))];
const push = (down, turn = 0, rest = FLAT, power = 1) => tiltPush(lean(down, turn), rest, power);
const near = ([x, y], [a, b]) => {
  expect(x).toBeCloseTo(a);
  expect(y).toBeCloseTo(b);
};

describe('tilting', () => {
  it('rolls towards the edge that is lower', () => {
    near(push(dip(20, 1, 0)), [1, 0]);
    near(push(dip(20, -1, 0)), [-1, 0]);
    near(push(dip(20, 0, 1)), [0, -1]); // the top edge: up the screen
    near(push(dip(20, 0, -1)), [0, 1]);
  });
  it('follows the screen when the picture is turned', () => {
    // At 90 the device is turned counterclockwise: its right edge is now on top.
    near(push(dip(20, 1, 0), 90), [0, -1]);
    near(push(dip(20, 0, -1), 90), [1, 0]);
    near(push(dip(20, 1, 0), 270), [0, 1]);
    near(push(dip(20, 0, 1), 270), [1, 0]);
    near(push(dip(20, 1, 0), 180), [-1, 0]);
  });
  it('counts from the way you hold it, even lying on your back', () => {
    for (const held of [45, 80, 175]) {
      const rest = lean(dip(held, 0, -1), 0);
      near(push(dip(held, 0, -1), 0, rest), [0, 0]);
      near(push(dip(held + 20, 0, -1), 0, rest), [0, 1]);
      near(push(dip(held - 20, 0, -1), 0, rest), [0, -1]);
    }
  });
  it('ignores a trembling hand, grows with the angle and never exceeds full', () => {
    near(push(dip(0.8, 1, 0)), [0, 0]);
    expect(push(dip(5, 1, 0))[0]).toBeLessThan(push(dip(10, 1, 0))[0]);
    expect(push(dip(10, 1, 0), 0, FLAT, 2)[0]).toBeGreaterThan(push(dip(10, 1, 0))[0]);
    near(push(dip(60, 1, 0)), [1, 0]);
  });
});
