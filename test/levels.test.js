// The proof that the game is fair: the autopilot plays every level to the end,
// in several window shapes and with several shuffles.
import { describe, expect, it } from 'vitest';
import { MECHANICS, RANGES } from '../src/config.js';
import { LEVELS, fitLevel, parse, transpose } from '../src/levels.js';
import { play } from './play.js';

const SHAPES = { wide: [1440, 850], ultrawide: [2560, 1000], tablet: [1024, 720], phone: [390, 780], 'small phone': [360, 560] };

describe.each(LEVELS)('$name', (level) => {
  const rows = parse(level.map);
  const all = rows.join('');

  it('is drawn correctly', () => {
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    expect(rows[0] + rows.at(-1) + rows.map((r) => r[0] + r.at(-1)).join('')).toMatch(/^#+$/);
    expect(all.split('@')).toHaveLength(2);
    expect((all.match(/O/g) ?? []).length % 2).toBe(0);
    for (const c of new Set(all.match(/[a-h]/g))) expect(all.split(c)).toHaveLength(3);
    for (const c of new Set(all.match(/[ABC]/g))) expect(all).toContain(String(c.charCodeAt(0) - 64));
    expect(all).toMatch(/^[#.:,~=<>^v@Oa-h1-3A-C$%+\-*_&w69!]+$/);
  });

  it('fits any window without changing the puzzle', () => {
    for (const [w, h] of Object.values(SHAPES)) {
      const fit = fitLevel(level, w, h);
      expect(h > w).toBe(fit.length > fit[0].length);
      const special = (s) => s.replace(/[#.~=:<>^vw&]/g, '').replace(/9/g, '6').split('').sort().join('');
      expect(special(fit.join(''))).toBe(special(all));
    }
    expect(transpose(transpose(rows))).toEqual(rows);
  });

  it.each(Object.entries(SHAPES))('can be finished: %s', (_, shape) => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = play(level, shape, seed);
      expect(r.escaped).toBe(false);
      expect(r.won, `seed ${seed}`).toBe(true);
    }
  });

  it.each(Object.keys(MECHANICS))('can be finished without: %s', (name) => {
    for (const shape of [SHAPES.wide, SHAPES.phone])
      for (let seed = 1; seed <= 3; seed++)
        expect(play(level, shape, seed, { mech: { [name]: false } }).won, `seed ${seed}`).toBe(true);
  });

  it('can be finished at both ends of the size and delay sliders', () => {
    for (const key of ['ballSize', 'echoDelay'])
      for (const value of RANGES[key].slice(0, 2))
        for (const shape of [SHAPES.wide, SHAPES.phone])
          for (let seed = 1; seed <= 3; seed++) {
            const r = play(level, shape, seed, { [key]: value });
            expect(r.escaped).toBe(false);
            expect(r.won, `${key} ${value} seed ${seed}`).toBe(true);
          }
  });
});
