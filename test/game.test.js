import { describe, expect, it } from 'vitest';
import { PALETTES, colorBricks, difference, oklchToLinear } from '../src/colors.js';
import { BRIDGE_TIME, CELL, COALS, DEFAULTS, GUST, STEP, WATER } from '../src/config.js';
import { Game } from '../src/game.js';
import { rng } from '../src/math.js';

const make = (rows, extra = {}) =>
  new Game(rows, { settings: { ...DEFAULTS, ...extra, mech: { ...DEFAULTS.mech, ...extra.mech } } });
function run(game, seconds, ax = 0, ay = 0) {
  for (let t = 0; t < seconds; t += STEP) {
    game.input = { ax, ay };
    game.step(STEP);
  }
  return game.drain().map((e) => e.type);
}
const put = (g, cx, cy, vx = 0, vy = 0) =>
  Object.assign(g.ball, { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, vx, vy });

describe('stones', () => {
  const rows = ['########', '#a....b#', '#......#', '#b.@..a#', '########'];
  const stone = (g, cx, cy) => g.solid.get(g.index(cx, cy));
  it('keeps one stone open, shuts it on a mismatch, breaks a pair', () => {
    const g = make(rows);
    g.knock(stone(g, 1, 1));
    expect(g.openStone).toBe(stone(g, 1, 1));
    g.knock(stone(g, 6, 1)); // not the twin
    expect(stone(g, 1, 1).state).toBe('closed');
    g.knock(stone(g, 1, 3)); // the twin of the one now open
    expect(g.found).toBe(1);
    expect(stone(g, 1, 3)).toBeUndefined();
    g.knock(stone(g, 1, 1));
    g.knock(stone(g, 1, 1)); // knocking the same stone twice is not a pair
    expect(g.found).toBe(1);
    g.knock(stone(g, 6, 3));
    expect(g.phase).toBe('won');
  });
  it('opens a stone by rolling into it', () => {
    const g = make(rows);
    put(g, 3, 1);
    expect(run(g, 1.5, -1)).toContain('open');
  });
});

describe('echo and plates', () => {
  const rows = ['###########', '#@.1...A..#', '###########'];
  it('holds the plate for as long as the marble did, one delay later', () => {
    const g = make(rows);
    put(g, 3, 1);
    run(g, 2);
    const gate = g.gates[0];
    expect(gate.open).toBe(true);
    put(g, 5, 1);
    run(g, 0.5);
    expect(gate.open).toBe(false); // 2.5 s: nobody on the plate
    run(g, 2);
    expect(gate.open).toBe(true); //  4.5 s: the echo stands there
    run(g, 2);
    expect(gate.open).toBe(false); // 6.5 s: the echo has moved on
  });
  it('never closes a gate on the marble', () => {
    const g = make(rows);
    put(g, 3, 1);
    run(g, 0.1);
    put(g, 7, 1);
    run(g, 1);
    expect(g.gates[0].open).toBe(true);
    expect(g.cellAt(g.ball.x, g.ball.y)).toBe(g.gates[0].i);
  });
  it('lets plates latch when echoes are switched off', () => {
    const g = make(rows, { mech: { echo: false } });
    put(g, 3, 1);
    run(g, 0.1);
    put(g, 1, 1);
    run(g, 1);
    expect(g.gates[0].open).toBe(true);
  });
});

describe('blocks, cracks and floors', () => {
  it('pushes a block one cell and fills a pit with it', () => {
    const g = make(['#######', '#@.$:.#', '#######']);
    put(g, 2, 1);
    expect(run(g, 1.2, 0.6)).toEqual(expect.arrayContaining(['push', 'fill']));
    expect(g.floorKind(4)).toBe('floor');
    expect(g.floor[g.index(4, 1)].filled).toBe(true);
    expect(g.phase).toBe('play'); // rolled over the filled pit unharmed
  });
  it('does not push a block into a wall', () => {
    const g = make(['######', '#@..$#', '######']);
    run(g, 2, 1);
    expect(g.blocks[0].i).toBe(g.index(4, 1));
  });
  it('breaks a cracked wall only at speed', () => {
    const rows = ['#######', '#@..%.#', '#######'];
    const slow = make(rows);
    put(slow, 3, 1, 150);
    expect(run(slow, 0.3)).not.toContain('break');
    const fast = make(rows);
    put(fast, 2, 1, 400);
    expect(run(fast, 0.3)).toContain('break');
  });
  it('burns a bridge only under the marble, and stops when it leaves', () => {
    const g = make(['#######', '#@.,,.#', '#######']);
    const [a, b] = [g.index(3, 1), g.index(4, 1)];
    put(g, 3, 1);
    run(g, BRIDGE_TIME / 2);
    const { worn } = g.floor[a];
    expect(worn).toBeCloseTo(0.5, 1);
    expect(g.floor[b].worn).toBe(0); // its neighbor is untouched
    put(g, 1, 1);
    run(g, 10);
    expect(g.floor[a].worn).toBe(worn); // left alone, nothing more happens
    put(g, 3, 1);
    expect(run(g, BRIDGE_TIME)).toEqual(expect.arrayContaining(['break', 'die']));
    expect(g.floorKind(a)).toBe('pit');
  });
  it('lets you cross every tile four times at a brisk pace', () => {
    for (const speed of [130, 200, 400]) {
      const g = make(['##########', '#@.,,,,..#', '##########']);
      for (let trip = 0; trip < 4; trip++) {
        const [from, dir] = trip % 2 ? [7, -1] : [2, 1];
        put(g, from, 1);
        while (dir > 0 ? g.ball.x < 7.5 * 44 : g.ball.x > 2.5 * 44) {
          g.ball.vx = speed * dir; // hold the pace, whatever the floor's drag
          g.step(STEP);
          expect(g.phase).toBe('play');
        }
      }
      expect(g.floor.filter((f) => f.kind === 'crumble')).toHaveLength(4);
    }
  });
  it('puts lava under bridges and in the pits joined to them, but nowhere else', () => {
    const g = make(['#########', '#@,:..:.#', '#..:..:.#', '#########']);
    const lava = [...g.floor.keys()].filter((i) => g.floor[i].lava);
    expect(lava).toEqual([g.index(2, 1), g.index(3, 1), g.index(3, 2)]);
  });
  it('steers more heavily the deeper it is in sand or water', () => {
    for (const [ch, depth] of [['~', 'sink'], ['=', 'wet']]) {
      const speeds = [0, 0.8].map((d) => {
        const g = make(['##########', `#@${ch.repeat(6)}.#`, '##########']);
        put(g, 3, 1);
        g.ball[depth] = d;
        run(g, 0.1, 1);
        return g.ball.vx;
      });
      expect(speeds[1]).toBeLessThan(speeds[0] * 0.92);
    }
  });
  it('drowns a marble that stays in water, and dries one that gets out', () => {
    const g = make(['##########', '#@======.#', '#.======.#', '##########']);
    put(g, 4, 1);
    run(g, WATER.fillTime / 2);
    expect(g.ball.wet).toBeGreaterThan(0.3);
    put(g, 8, 1);
    run(g, WATER.emptyTime);
    expect(g.ball.wet).toBe(0);
    const h = make(['###', '#=#', '#@#', '###']);
    put(h, 1, 1);
    const seen = run(h, WATER.fillTime + 0.5, 0, -1);
    expect(seen).toContain('bubble');
    expect(seen).toContain('die');
  });
  it('swallows a resting marble in quicksand but not a rolling one', () => {
    const g = make(['##########', '#@~~~~~~.#', '##########']);
    put(g, 2, 1);
    expect(run(g, 3)).toContain('die');
    const h = make(['##########', '#@~~~~~~.#', '##########']);
    expect(run(h, 3, 1)).not.toContain('die');
  });
  it('ends the game after three marbles', () => {
    const g = make(['#####', '#@:.#', '#####']);
    const seen = run(g, 12, 1);
    expect(seen.filter((e) => e === 'die')).toHaveLength(3);
    expect(g.phase).toBe('over');
  });
});

describe('glass, coals, whirls, gusts and bumpers', () => {
  it('breaks a pane when the marble leaves it, and mends it after a loss', () => {
    const g = make(['#######', '#@._..#', '#######']);
    const pane = g.index(3, 1);
    put(g, 3, 1);
    expect(run(g, 5)).not.toContain('break'); // standing on it is safe
    put(g, 4, 1);
    expect(run(g, 0.1)).toContain('break');
    expect(g.floorKind(pane)).toBe('pit');
    put(g, 3, 1);
    expect(run(g, 1)).toEqual(expect.arrayContaining(['die', 'spawn']));
    expect(g.floorKind(pane)).toBe('glass');
  });
  it('leaves no hole behind when glass is switched off later', () => {
    const g = make(['#######', '#@._..#', '#######']);
    put(g, 3, 1);
    run(g, 0.1);
    put(g, 4, 1);
    run(g, 0.1);
    g.settings.mech.glass = false;
    expect(g.floorKind(g.index(3, 1))).toBe('floor');
  });
  it('melts a marble on coals, and cools it elsewhere', () => {
    const g = make(['######', '#@&..#', '######']);
    put(g, 2, 1);
    expect(run(g, COALS.meltTime * 0.8)).not.toContain('die');
    put(g, 4, 1);
    run(g, COALS.coolTime);
    expect(g.ball.heat).toBe(0);
    put(g, 2, 1);
    expect(run(g, COALS.meltTime + 0.1)).toContain('die');
  });
  it('drags a marble round and into a whirl, but lets you steer out', () => {
    const rows = ['#########', '#@......#', '#.......#', '#...9...#', '#.......#', '#.......#', '#########'];
    const g = make(rows);
    put(g, 5, 3);
    run(g, 0.1);
    expect(g.ball.vx).toBeLessThan(0);
    expect(g.ball.vy).toBeGreaterThan(0); // 9 turns clockwise: down on the right side
    expect(run(g, 4)).toContain('die');
    const h = make(rows);
    put(h, 5, 3);
    expect(run(h, 2, 1, -0.5)).not.toContain('die');
  });
  it('blows one way, falls calm, then turns', () => {
    const g = make(['#####', '#www#', '#w@w#', '#www#', '#####']);
    const [x, y] = g.center(g.index(1, 1));
    const at = (t) => ((g.time = t), g.forces(x, y));
    expect(at(0.1)).toEqual([GUST.accel, 0]);
    expect(at(GUST.turn - 0.1)).toEqual([0, 0]);
    expect(g.wind.way).toBe(1); // already names the next one
    expect(at(GUST.turn + 0.1)).toEqual([0, GUST.accel]);
  });
  it('sends a marble off a bumper faster than it came', () => {
    for (const [on, faster] of [[true, true], [false, false]]) {
      const g = make(['#######', '#@...!#', '#######'], { mech: { bumpers: on } });
      put(g, 4, 1, 200);
      run(g, 0.1);
      expect(g.ball.vx).toBeLessThan(0);
      expect(-g.ball.vx > 200).toBe(faster);
    }
  });
});

describe('motion', () => {
  it('keeps full-speed marbles inside a room, whatever the angle', () => {
    const g = make(['######', '#@...#', '#....#', '######']);
    const random = rng(3);
    for (let k = 0; k < 400; k++) {
      const a = random() * 7;
      Object.assign(g.ball, { vx: 620 * Math.cos(a), vy: 620 * Math.sin(a) });
      run(g, 0.05);
      expect(g.isSolid(g.cellAt(g.ball.x, g.ball.y))).toBe(false);
    }
  });
});

describe('colors', () => {
  it('turns OKLCH white, black and gray into the right light', () => {
    for (const v of oklchToLinear(1, 0, 0)) expect(v).toBeCloseTo(1, 3);
    for (const v of oklchToLinear(0, 0, 0)) expect(v).toBeCloseTo(0, 6);
    for (const v of oklchToLinear(0.5, 0, 0)) expect(v).toBeCloseTo(0.125, 3); // the cube
  });
  it('gives touching bricks clearly different colors', () => {
    const n = 12;
    const near = Array.from({ length: n * n }, (_, i) =>
      [i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1, i - n, i + n].filter((j) => j >= 0 && j < n * n));
    const colors = colorBricks(n * n, near, PALETTES.earth.walls, rng(2));
    near.forEach((list, i) => list.forEach((j) =>
      expect(difference(colors[i], colors[j])).toBeGreaterThan(0.07)));
  });
});
