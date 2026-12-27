import { describe, expect, it } from 'vitest';
import { hapticFor, tooSlow } from '../src/phone.js';

describe('haptics', () => {
  it('get stronger with the hit, and leave gentle touches alone', () => {
    const at = (speed) => hapticFor({ type: 'bounce', speed });
    expect([40, 150, 300, 500].map(at)).toEqual([null, 'light', 'medium', 'heavy']);
  });
  it('stay quiet for things heard all the time', () => {
    for (const type of ['grit', 'bubble', 'sizzle', 'plate']) expect(hapticFor({ type, speed: 300 })).toBeNull();
  });
});

describe('drawing speed', () => {
  it('counts as too slow only if most frames are, not after one hiccup', () => {
    expect(tooSlow([...Array(89).fill(1 / 60), 0.2])).toBe(false);
    expect(tooSlow(Array(90).fill(1 / 30))).toBe(true);
    expect(tooSlow(Array(90).fill(1 / 120))).toBe(false);
  });
});
