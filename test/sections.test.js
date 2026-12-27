import { describe, expect, it } from 'vitest';
import { Game } from '../src/game.js';
import { LEVELS, fitLevel } from '../src/levels.js';
import { dressSections, findSections } from '../src/sections.js';
import { FLOORS, FLOOR_COUNT, WALLS, WALL_COUNT, tileTable } from '../src/tiles.js';

describe('tiles', () => {
  it.each([...Object.entries(FLOORS), ...Object.entries(WALLS)])('%s is a real pattern of three tones', (_, rule) => {
    const tones = [0, 0, 0];
    for (let k = 0; k < 256; k++) tones[Number(rule(k % 16, k >> 4))]++;
    expect(tones[0] + tones[1] + tones[2]).toBe(256);
    expect(tones[1]).toBeGreaterThan(9); //   there is something to see
    expect(tones[1]).toBeLessThan(150); //    but the color still shows
  });
  it('are all different', () => {
    const { data, width, height } = tileTable();
    expect(data).toHaveLength(width * height);
    const all = Array.from({ length: height / 16 }, (_, k) => data.slice(k * 256, (k + 1) * 256).join(''));
    expect(new Set(all).size).toBe(FLOOR_COUNT + WALL_COUNT);
  });
});

describe('sections', () => {
  it('end at walls, gates and shores', () => {
    const g = new Game(['##########', '#@.A.~~==#', '#..#.~~==#', '##########']);
    const { section, sorts, owner } = findSections(g);
    expect(sorts).toEqual(['room', 'room', 'sand', 'water']);
    expect(section[g.index(1, 1)]).toBe(section[g.index(2, 2)]);
    expect(section[g.index(3, 1)]).toBe(-1); // the gate belongs to neither
    expect(owner[g.index(0, 1)]).toBe(0); //    walls go with the nearest room
    expect(owner[g.index(4, 0)]).toBe(1);
  });
  it.each(LEVELS.map((l, n) => [l.name, l, n]))('%s: every room, pool and sand bed looks different', (_, level, n) => {
    for (const shape of [[1440, 850], [390, 780]]) {
      const g = new Game(fitLevel(level, ...shape));
      const { sorts, owner } = findSections(g);
      const looks = dressSections(sorts, n);
      const rooms = looks.filter((_, k) => sorts[k] === 'room');
      expect(new Set(rooms.map((r) => r.floor)).size).toBe(Math.min(rooms.length, FLOOR_COUNT));
      expect(new Set(rooms.map((r) => r.wall)).size).toBe(Math.min(rooms.length, WALL_COUNT));
      for (const sort of ['sand', 'water']) {
        const pools = looks.filter((_, k) => sorts[k] === sort);
        expect(new Set(pools.map((p) => p.variant)).size).toBe(Math.min(pools.length, 4));
      }
      g.rows.join('').split('').forEach((c, i) => c === '#' && expect(owner[i]).toBeGreaterThanOrEqual(0));
      expect(dressSections(sorts, n)).toEqual(looks); // the same on every visit
    }
  });
});
