// A player made of code. It drives the demo behind the title screen, and the
// tests use it to prove that every level can be finished. It gets no special
// powers: it only fills in game.input, like the arrow keys do, and it must
// knock on a stone before it knows the symbol.
//
// It thinks in three layers:
//   1. choose a stone worth knocking on          (memory)
//   2. find the cheapest route to it             (Dijkstra's algorithm)
//   3. steer along the route without overshoot   (braking distance)

import { BALL, BRIDGE_TIME, CELL, CRACK_SPEED, FLOOR } from './config.js';
import { clamp, limit } from './math.js';

const INF = Infinity;
const COST = { floor: 1, plate: 1, sand: 3, water: 1.6, slope: 3, crumble: 40, coals: 3, gust: 2.5, glass: 300 };
const DEADLY = ['pit', 'whirl'];
const HOPELESS = 1000; // price of a pit or a shut gate when only dreaming

export class Autopilot {
  constructor(game) {
    this.game = game;
    this.seen = new Set();
    this.reset();
  }

  reset() {
    this.path = null;
    this.job = null; // { type: 'hold' | 'charge', ... }
    this.crossing = null; // the gate our echo is about to hold open
    this.revision = -1;
    this.stuckAt = -1;
  }

  // Think again, but remember that our echo is on its way to a plate.
  replan() {
    this.path = this.job = null;
    this.revision = this.stuckAt = -1;
  }

  get dirs() {
    return [1, -1, this.game.cols, -this.game.cols];
  }

  update(dt) {
    const g = this.game;
    g.input.ax = g.input.ay = 0;
    if (g.phase !== 'play') return this.reset();
    if (g.openStone) this.seen.add(g.openStone);
    const here = g.cellAt(g.ball.x, g.ball.y);
    if (this.crossing) {
      if (here === this.crossing.i) this.crossing.inside = true;
      else if (this.crossing.inside || g.time > this.crossing.until) {
        this.crossing = null;
        if (!this.job) this.replan();
      }
    }
    if (this.job?.type === 'hold') return this.hold(here, dt);
    if (this.job?.type === 'charge') return this.charge(dt);
    // Planning is the expensive part, so only do it when something changed.
    if (this.revision !== g.revision || (this.path ? !this.path.includes(here) : here !== this.stuckAt)) {
      this.revision = g.revision;
      this.stuckAt = here;
      this.plan(here);
    }
    if (this.path) this.follow(here);
    else this.steerTo(...g.center(here), 60);
  }

  // ----------------------------------------------------------- 1. choosing

  plan(here) {
    this.path = null;
    const g = this.game;
    const field = this.search(here);
    const reach = (s) => Math.min(...this.dirs.map((d) => field.dist[s.i + d] ?? INF));
    const left = g.stones.filter((s) => s.state !== 'gone');
    const mate = (s) => left.find((t) => t !== s && t.symbol === s.symbol && this.seen.has(t));

    const options = [];
    for (const s of left) {
      const d = reach(s);
      if (d === INF || s === g.openStone) continue;
      if (g.openStone && this.seen.has(s) && s.symbol === g.openStone.symbol) options.push([d, s]);
      else if (!this.seen.has(s)) options.push([1000 + d, s]);
      else {
        const m = mate(s);
        if (m && reach(m) < INF) options.push([500 + d, s]);
      }
    }
    options.sort((a, b) => a[0] - b[0]);
    if (options.length) return this.go(field, options[0][1].i, here);
    this.planBlock(here);
  }

  go(field, stone, here) {
    let cell = stone;
    let best = INF;
    for (const d of this.dirs)
      if (field.dist[stone + d] < best) best = field.dist[(cell = stone + d)];
    const path = [stone];
    for (; cell !== -1; cell = field.from[cell]) path.unshift(cell);

    if (!this.trick(path, here)) this.path = path;
  }

  // Is something on this route that needs a trick first? If so, start on it.
  trick(path, here) {
    const g = this.game;
    for (let k = 1; k < path.length - 1; k++) {
      const s = g.solid.get(path[k]);
      if (s?.type === 'crack' && g.on('cracks')) {
        this.runUp(path[k], path[k] - path[k - 1], here);
        return true;
      }
      if (s?.type === 'gate' && !this.staysOpen(s) && this.crossing?.i !== s.i) {
        const field = this.search(here);
        // Of all plates we can reach, take the one closest to the gate: the
        // echo is only a few seconds behind, so the dash must be short.
        const plate = this.plateFor(s, field.dist, this.search(path[k - 1]).dist);
        const way = this.trace(field, plate);
        // The plate itself may be behind yet another gate: solve that first.
        if (!way.includes(s.i) && this.trick([...way, -1], here)) return true;
        this.path = way;
        this.job = { type: 'hold', plate, gate: s, time: 0 };
        return true;
      }
    }
    return false;
  }

  trace(field, cell) {
    const path = [];
    for (; cell !== -1 && cell !== undefined; cell = field.from[cell]) path.unshift(cell);
    return path;
  }

  // Held down by a block, or latched because a mechanic is switched off?
  staysOpen(gate) {
    const g = this.game;
    const latch = !g.on('echo') || !g.on('blocks');
    return g.plates.some((i) => g.floor[i].group === gate.group &&
      (g.blockAt(i) || (latch && g.floor[i].down)));
  }
  plateFor(gate, dist, near = dist) {
    const g = this.game;
    return g.plates
      .filter((i) => g.floor[i].group === gate.group && dist[i] < INF)
      .sort((a, b) => near[a] - near[b])[0];
  }

  // Stand on the plate, wait nearly one echo delay, then go. By the time we
  // reach the gate our echo is standing where we stood.
  hold(here, dt) {
    const g = this.game;
    const { plate, gate } = this.job;
    if (here !== plate) {
      if (this.path && !this.path.includes(here)) return this.replan();
      return this.follow(here);
    }
    this.steerTo(...g.center(plate), 60);
    this.job.time += dt;
    const latch = !g.on('echo') || !g.on('blocks');
    if (this.job.time < (latch ? 0.1 : g.settings.echoDelay - 0.4)) return;
    this.crossing = { i: gate.i, until: g.time + g.settings.echoDelay * 2 };
    this.replan();
  }

  // ------------------------------------------------------------ 2. routes

  // What does it cost to enter a cell? Infinity means "can't".
  cost(i, reachable, { gates = true, dream = false, extra = null } = {}, before = -1) {
    const g = this.game;
    if (extra?.open === i) return 1;
    if (g.blockAt(i) && extra?.gone !== i) return INF;
    if (extra?.block === i) return INF;
    const s = g.solid.get(i);
    if (s?.type === 'gate') {
      if (this.staysOpen(s) || this.crossing?.i === i || extra?.group === s.group) return 1;
      if (gates && this.plateFor(s, reachable)) return 60;
      return dream ? HOPELESS : INF;
    }
    if (s?.type === 'crack' && g.on('cracks')) return gates && this.runway(i, i - before) >= 0 ? 25 : INF;
    if (s && s.type !== 'crack') return INF;
    const kind = g.floorKind(i);
    if (kind === 'whirl') return INF;
    if (kind === 'pit') return dream ? HOPELESS : INF;
    let c = COST[kind];
    if (kind === 'crumble') {
      // Enough left for one more careful crossing? The thinner, the dearer.
      const { worn } = g.floor[i];
      if ((1 - worn) * BRIDGE_TIME < 0.45) return dream ? HOPELESS : INF;
      c *= 1 + 2 * worn;
    }
    // Keep away from edges: a slightly longer route is a safer one.
    // The same goes for stones: brushing one in passing opens it, and shuts the
    // one we were about to match.
    for (const d of this.dirs) {
      if (g.floor[i + d] && DEADLY.includes(g.floorKind(i + d))) c += 1.5;
      if (g.solid.get(i + d)?.type === 'stone') c += 2;
    }
    // And from whirls, the more so the closer.
    if (g.on('whirls'))
      for (const w of g.whirls) {
        const d = Math.hypot((i % g.cols) - (w.i % g.cols), Math.floor(i / g.cols) - Math.floor(w.i / g.cols));
        if (d < 2.5) c += 14 / d ** 2;
      }
    return c;
  }

  // DIJKSTRA'S ALGORITHM: cheapest route from one cell to all others.
  // Always continue from the cheapest unfinished cell. Since no step costs less
  // than nothing, no later route can ever undercut it, so its price is final.
  //
  //   A plain flood fill (breadth-first search) counts steps only. It would
  //   happily run along a pit's edge, or waste a crumbling bridge, to save one
  //   step. Costs let us say "that is possible, but expensive".
  search(start, options = {}) {
    if (options.gates === false) return this.spread(start, [], options);
    // A gate is passable if we can reach a plate for it, and that plate may be
    // behind another gate. So repeat, letting each round use the plates the
    // round before could reach, until nothing new opens up.
    let field = this.spread(start, [], { ...options, gates: false, dream: false });
    for (let round = 0; round < 4; round++) {
      const before = this.game.plates.filter((i) => field.dist[i] < INF).length;
      field = this.spread(start, field.dist, { ...options, dream: false });
      if (this.game.plates.filter((i) => field.dist[i] < INF).length === before) break;
    }
    return options.dream ? this.spread(start, field.dist, options) : field;
  }

  spread(start, reachable, options) {
    const g = this.game;
    const dist = Array(g.floor.length).fill(INF);
    const from = Array(g.floor.length).fill(-1);
    dist[start] = 0;
    const heap = new Heap();
    heap.add(0, start);
    while (heap.size) {
      const [d, i] = heap.take();
      if (d > dist[i]) continue; // an outdated, dearer entry
      for (const step of this.dirs) {
        const j = i + step;
        if (!g.floor[j]) continue;
        const c = d + this.cost(j, reachable, options, i);
        if (c < dist[j]) {
          dist[j] = c;
          from[j] = i;
          heap.add(c, j);
        }
      }
    }
    return { dist, from };
  }

  // Where must a charge begin to break this wall? Walk back from it, adding up
  // speed cell by cell, until it is enough. From v² = 2 a s, every stretch adds
  // 2 a s to v², whatever happened before, so mixed floors simply add up.
  // Returns -1 if there isn't enough room: in water you need twice the run-up,
  // and in quicksand no run-up will do.
  runway(crack, dir) {
    const g = this.game;
    let squared = 0;
    let stretch = CELL / 2 - g.radius; // from the last cell's center to contact
    for (let start = crack - dir; ; start -= dir) {
      const kind = g.floorKind(start);
      if (g.isSolid(start) || g.blockAt(start) || !['floor', 'plate', 'water'].includes(kind)) return -1;
      squared += 2 * BALL.accel * 0.8 * (FLOOR[kind]?.grip ?? 1) * stretch;
      if (squared > (CRACK_SPEED * 1.1) ** 2) return start;
      stretch = CELL;
    }
  }

  runUp(crack, dir, here) {
    const start = this.runway(crack, dir);
    const near = this.search(here, { gates: false });
    this.path = this.trace(near, start);
    this.job = { type: 'charge', start, dir, target: crack, speed: BALL.maxSpeed, time: 0 };
  }

  // ------------------------------------------------------ moving blocks

  // Try every place each block could be pushed to and ask: would that make
  // the remaining stones cheaper to reach? "Dreaming" prices pits and shut
  // gates high instead of forbidding them, so we can tell what helps.
  planBlock(here) {
    const g = this.game;
    if (!g.on('blocks')) return;
    const worth = (extra) => {
      const { dist } = this.search(here, { dream: true, extra });
      return g.stones.filter((s) => s.state !== 'gone')
        .reduce((sum, s) => sum + Math.min(1e6, ...this.dirs.map((d) => dist[s.i + d] ?? INF)), 0);
    };
    const now = worth(null);
    let best = null;
    for (const block of g.blocks) {
      for (const [to, push] of this.pushes(block.i, here)) {
        const kind = g.floorKind(to);
        if (to === block.i || (kind !== 'pit' && kind !== 'plate')) continue;
        const extra = kind === 'pit' ? { gone: block.i, open: to }
          : { gone: block.i, block: to, group: g.floor[to].group };
        // Stick to a plan once begun. Judged afresh after every push, two almost
        // equally good places could take turns and the block would never arrive.
        const value = now - worth(extra) - push.count;
        const score = to === this.blockGoal ? INF : value;
        if (value > HOPELESS / 2 && (!best || score > best.score)) best = { score, push, block, to };
      }
    }
    if (!best) return;
    this.blockGoal = best.to;
    const { stand, dir } = best.push.first;
    const path = this.trace(this.search(here), stand);
    if (this.trick([...path, -1], here)) return; // a gate or crack comes first
    this.path = path;
    this.job = { type: 'charge', start: stand, dir, target: best.block.i, speed: 170, time: 0 };
  }

  // BREADTH-FIRST SEARCH over (block cell, side we stand on). This is a small
  // Sokoban solver for one block: from each state, which sides can we walk to,
  // and where does a push from there send the block?
  pushes(block, here) {
    const g = this.game;
    const found = new Map();
    const queue = [{ block, me: here, count: 0, first: null }];
    const known = new Set();
    while (queue.length) {
      const s = queue.shift();
      if (!found.has(s.block)) found.set(s.block, s);
      if (g.floorKind(s.block) === 'pit') continue; // it has fallen in
      // Getting to the block may take a gate trick; working on it may not.
      const walk = (s.first ? this.search(s.me, { gates: false, extra: { gone: block, block: s.block } })
        : this.search(s.me)).dist;
      for (const dir of this.dirs) {
        const to = s.block + dir;
        const stand = s.block - dir;
        const key = s.block * 1000 + this.dirs.indexOf(dir);
        if (known.has(key) || !(walk[stand] < INF)) continue;
        if (to !== block && !g.canHoldBlock(to)) continue;
        known.add(key);
        queue.push({ block: to, me: s.block, count: s.count + 1, first: s.first ?? { stand, dir } });
      }
    }
    return found;
  }

  charge(dt) {
    const g = this.game;
    const { start, dir, target, speed } = this.job;
    const here = g.cellAt(g.ball.x, g.ball.y);
    if (!this.job.running) {
      if (this.revision !== g.revision) return this.replan();
      const [x, y] = g.center(start);
      const still = Math.hypot(g.ball.vx, g.ball.vy) < 25;
      if (here === start && still && Math.hypot(g.ball.x - x, g.ball.y - y) < 5) this.job.running = true;
      else if (here === start) return this.steerTo(x, y, 90);
      else if (!this.path?.includes(here)) return this.replan();
      else return this.follow(here);
    }
    this.job.time += dt;
    if (this.revision !== g.revision || this.job.time > 2) return this.replan();
    // Full speed along the charge, gentle correction across it.
    const [x, y] = g.center(target);
    if (Math.abs(dir) === 1) this.wish(dir * speed, (y - g.ball.y) * 6);
    else this.wish((x - g.ball.x) * 6, Math.sign(dir) * speed);
  }

  // ----------------------------------------------------------- 3. steering

  follow(here) {
    const g = this.game;
    const k = this.path.indexOf(here);
    const last = this.path.length - 1;
    if (k === last) return this.steerTo(...g.center(here), 90);
    // Wait in front of a gate until the echo opens it.
    const gate = g.solid.get(this.path[k + 1]);
    if (gate?.type === 'gate' && !gate.open) return this.steerTo(...g.center(here), 90);

    // Look ahead to the end of the straight run.
    const dir = this.path[k + 1] - here;
    let end = k + 1;
    while (end < last && this.path[end + 1] - this.path[end] === dir) {
      const s = g.solid.get(this.path[end + 1]);
      if (s?.type === 'gate' && !s.open) break;
      end++;
    }
    const goal = this.path[end];
    const knock = end === last && g.isSolid(goal); // meant to hit it
    const [x, y] = g.center(goal);
    this.steerTo(x, y, knock ? 230 : this.cruise(here, dir), knock);
  }

  cruise(here, dir) {
    const g = this.game;
    const kind = g.floorKind(here);
    if (kind === 'sand') return 260;
    const edge = this.dirs.some((d) =>
      [here, here + dir].some((c) => g.floor[c + d] && DEADLY.includes(g.floorKind(c + d))));
    if (kind === 'water') return edge ? 80 : 130;
    return edge ? 130 : 250;
  }

  // BRAKING DISTANCE: to stop within s units while slowing at a units/s², you
  // may go no faster than v = √(2 a s). Following that curve gives the
  // quickest approach that still stops on the spot. "Speed proportional to
  // distance" also stops, but crawls for ages at the end.
  steerTo(x, y, cruise, hit = false) {
    const g = this.game;
    const kind = g.floorKind(g.cellAt(g.ball.x, g.ball.y));
    const brake = BALL.accel * (FLOOR[kind]?.grip ?? 1) * 0.45;
    const toward = (d) => Math.sign(d) * Math.min(cruise, Math.sqrt(2 * brake * Math.abs(d)), Math.abs(d) * 8);
    const dx = x - g.ball.x;
    const dy = y - g.ball.y;
    let wx = toward(dx);
    let wy = toward(dy);
    if (hit) {
      if (Math.abs(dx) > Math.abs(dy)) wx = Math.sign(dx) * cruise;
      else wy = Math.sign(dy) * cruise;
    }
    this.wish(wx, wy);
  }

  // Turn a wished-for velocity into a push, cancelling slopes and lodestones.
  wish(vx, vy) {
    const g = this.game;
    const b = g.ball;
    const { grip, drag } = FLOOR[g.floorKind(g.cellAt(b.x, b.y))] ?? FLOOR.floor;
    const [fx, fy] = g.forces(b.x, b.y);
    const full = BALL.accel * grip;
    const [ax, ay] = limit(((vx - b.vx) * 10 + vx * drag - fx) / full, ((vy - b.vy) * 10 + vy * drag - fy) / full, 1);
    g.input.ax = clamp(ax, -1, 1);
    g.input.ay = clamp(ay, -1, 1);
  }
}

// BINARY HEAP: a list that always knows its smallest item. Item k's children
// sit at 2k+1 and 2k+2, and no parent is larger than its children, so adding
// or taking touches only one branch: about log2(n) swaps instead of n.
class Heap {
  items = [];
  get size() {
    return this.items.length;
  }
  add(key, value) {
    const a = this.items;
    let k = a.push([key, value]) - 1;
    while (k > 0) {
      const up = (k - 1) >> 1;
      if (a[up][0] <= a[k][0]) break;
      [a[up], a[k]] = [a[k], a[up]];
      k = up;
    }
  }
  take() {
    const a = this.items;
    const top = a[0];
    const end = a.pop();
    if (a.length) {
      a[0] = end;
      for (let k = 0; ;) {
        let small = k;
        for (const c of [2 * k + 1, 2 * k + 2]) if (c < a.length && a[c][0] < a[small][0]) small = c;
        if (small === k) break;
        [a[small], a[k]] = [a[k], a[small]];
        k = small;
      }
    }
    return top;
  }
}
