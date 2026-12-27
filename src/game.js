// The rules and physics. No drawing, no sound, no browser: this file runs in
// Node exactly as it runs on screen. Anything worth seeing or hearing is
// reported as an event, and the view and sound code decide what to do with it.

import {
  BALL, BLOCK_SLIDE, BRIDGE_TIME, BUMPER, CELL, COALS, CRACK_SPEED, DEATH_TIME, DEFAULTS, FLOOR,
  GUST, MAGNET, MARBLES, MAX_MARBLES, PUSH_SPEED, SAND, SLOPE_ACCEL, STEP, WATER, WHIRL,
} from './config.js';
import {
  clamp, decay, dot, limit, overlapCircleBox, reflect, rng, shuffle, sweepCircleBox,
} from './math.js';

const SLOPES = { '>': [1, 0], '<': [-1, 0], v: [0, 1], '^': [0, -1] };
const FLOORS = { ':': 'pit', ',': 'crumble', '~': 'sand', '=': 'water', _: 'glass', '&': 'coals', w: 'gust' };
const WINDS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // the wind turns clockwise

export class Game {
  // rows: a fitted drawing from levels.js. settings is read live, so moving a
  // slider or a switch takes effect on the very next step.
  constructor(rows, { settings = DEFAULTS, seed = 1 } = {}) {
    this.rows = rows;
    this.cols = rows[0].length;
    this.height = rows.length;
    this.settings = settings;
    this.random = rng(seed);
    this.events = [];
    this.input = { ax: 0, ay: 0 }; // -1..1 each, from keys or the autopilot
    this.impulse = [0, 0]; // velocity waiting to be added, from mouse or touch
    this.time = 0;
    this.phase = 'play'; // play | dying | won | over
    this.phaseTime = 0;
    this.marbles = MARBLES;
    this.revision = 0; // goes up when the board changes for good (not for gates)
    this.openStone = null;
    this.build();
    this.spawn();
  }

  // GRID INDEXING: one flat list instead of a list of lists.
  //   index = row * columns + column,  so  column = index % columns.
  // One number names a cell, which makes it easy to store, compare and use as
  // a key. Neighbours are index ± 1 and index ± columns.
  index(cx, cy) {
    return cy * this.cols + cx;
  }
  cellAt(x, y) {
    return this.index(
      clamp(Math.floor(x / CELL), 0, this.cols - 1),
      clamp(Math.floor(y / CELL), 0, this.height - 1),
    );
  }
  center(i) {
    return [((i % this.cols) + 0.5) * CELL, (Math.floor(i / this.cols) + 0.5) * CELL];
  }

  build() {
    this.floor = []; // one { kind, ... } per cell
    this.solid = new Map(); // cell index -> what stands there
    this.blocks = [];
    this.items = new Set();
    this.gates = [];
    this.plates = [];
    this.whirls = []; // { i, spin }, spin 1 is clockwise
    const loose = []; // stones whose symbols are shuffled
    const fixed = {}; // letter -> its stones
    this.rows.forEach((row, cy) =>
      [...row].forEach((ch, cx) => {
        const i = this.index(cx, cy);
        const floor = { kind: 'floor' };
        this.floor.push(floor);
        if (FLOORS[ch]) floor.kind = FLOORS[ch];
        else if (ch === '6' || ch === '9') {
          floor.kind = 'whirl';
          this.whirls.push({ i, spin: ch === '9' ? 1 : -1 });
        } else if (SLOPES[ch]) Object.assign(floor, { kind: 'slope', dir: SLOPES[ch] });
        else if (ch >= '1' && ch <= '3') {
          Object.assign(floor, { kind: 'plate', group: +ch, down: false });
          this.plates.push(i);
        } else if (ch >= 'A' && ch <= 'C') {
          const gate = { type: 'gate', i, group: ch.charCodeAt(0) - 64, open: false, slide: 0 };
          this.solid.set(i, gate);
          this.gates.push(gate);
        } else if (ch === 'O' || (ch >= 'a' && ch <= 'h')) {
          const stone = { type: 'stone', i, symbol: 0, state: 'closed', since: -9 };
          this.solid.set(i, stone);
          if (ch === 'O') loose.push(stone);
          else (fixed[ch] ??= []).push(stone);
        } else if (ch === '#') this.solid.set(i, { type: 'wall', i });
        else if (ch === '!') this.solid.set(i, { type: 'bumper', i });
        else if (ch === '%') this.solid.set(i, { type: 'crack', i });
        else if (ch === '+' || ch === '-')
          this.solid.set(i, { type: 'magnet', i, sign: ch === '+' ? 1 : -1 });
        else if (ch === '$') this.blocks.push({ i, from: i, slide: 1 });
        else if (ch === '*') this.items.add(i);
        else if (ch === '@') this.start = i;
        if (floor.kind === 'crumble') floor.worn = 0; // 0 whole, 1 gone
      }),
    );
    // Deal the symbols. Eight exist; which ones appear is shuffled as well.
    const symbols = shuffle([0, 1, 2, 3, 4, 5, 6, 7], this.random);
    let next = 0;
    for (const letter of Object.keys(fixed).sort()) {
      for (const s of fixed[letter]) s.symbol = symbols[next % 8];
      next++;
    }
    const deck = [];
    for (let k = 0; k < loose.length; k += 2, next++) deck.push(symbols[next % 8], symbols[next % 8]);
    shuffle(deck, this.random);
    loose.forEach((s, k) => (s.symbol = deck[k]));
    this.stones = [...loose, ...Object.values(fixed).flat()];
    this.magnets = [...this.solid.values()].filter((s) => s.type === 'magnet');
    this.findLava();
    this.usesBlocks = this.blocks.length > 0;
    this.pairs = this.stones.length / 2;
    this.found = 0;
  }

  // Lava lies wherever a bridge crosses, and in every pit joined to that place.
  // FLOOD FILL: start at the bridges and keep spreading to neighbors that are
  // pits, never visiting a cell twice, until nothing new turns up.
  findLava() {
    const queue = this.floor.map((_, i) => i).filter((i) => this.floor[i].kind === 'crumble');
    for (const i of queue) {
      this.floor[i].lava = true;
      for (const j of [i - 1, i + 1, i - this.cols, i + this.cols])
        if (this.floor[j]?.kind === 'pit' && !this.floor[j].lava) {
          this.floor[j].lava = true;
          queue.push(j); // the loop reaches it later
        }
    }
  }

  spawn() {
    const [x, y] = this.center(this.start);
    this.ball = { x, y, px: x, py: y, vx: 0, vy: 0, sink: 0, wet: 0, heat: 0 };
    this.standing = this.start; // the cell the marble is on
    // Glass is whole again for the next marble, or it could be cut off for good.
    for (const f of this.floor) if (f.glass) Object.assign(f, { kind: 'glass', glass: false });
    this.under = 'floor'; // what the marble was on a moment ago
    this.murmur = 0; //      seconds until sand or water is heard again
    this.impulse = [0, 0];
    this.history = []; // where the marble has been, newest last
    this.echo = null;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }
  drain() {
    return this.events.splice(0);
  }

  on(name) {
    return this.settings.mech[name];
  }
  get speed() {
    return Math.hypot(this.ball.vx, this.ball.vy);
  }
  get radius() {
    return BALL.radius * this.settings.ballSize;
  }

  // What the floor does, after the mechanic switches have had their say.
  floorKind(i) {
    const { kind, glass } = this.floor[i];
    if (glass && !this.on('glass')) return 'floor'; // a hole where a pane was
    const needs = { pit: 'pits', crumble: 'crumble', sand: 'sand', water: 'water', slope: 'slopes',
      glass: 'glass', coals: 'coals', whirl: 'whirls', gust: 'gusts' }[kind];
    // Some pits can only be crossed by filling them. So with blocks switched
    // off, a level that has blocks is played without its pits.
    if (kind === 'pit' && this.usesBlocks && !this.on('blocks')) return 'floor';
    return needs && !this.on(needs) ? 'floor' : kind;
  }

  // Does something solid stand in this cell? (Blocks are handled separately,
  // because they move.)
  isSolid(i) {
    const s = this.solid.get(i);
    if (!s) return false;
    if (s.type === 'gate') return !s.open;
    if (s.type === 'crack') return this.on('cracks');
    return true;
  }
  blockAt(i) {
    return this.on('blocks') ? this.blocks.find((b) => b.i === i) : undefined;
  }

  // Mouse and touch: a flick adds speed directly. That is the feel of the
  // original, where the marble has weight and you nudge it rather than place it.
  push(dvx, dvy) {
    this.impulse[0] += dvx * this.settings.push;
    this.impulse[1] += dvy * this.settings.push;
  }

  step(dt = STEP) {
    this.phaseTime += dt;
    if (this.phase === 'won' || this.phase === 'over') return;
    this.slideThings(dt);
    if (this.phase === 'dying') {
      this.ball.px = this.ball.x;
      this.ball.py = this.ball.y;
      if (this.phaseTime < DEATH_TIME) return;
      if (this.marbles === 0) {
        this.setPhase('over');
        this.emit('over');
      } else {
        this.spawn();
        this.setPhase('play');
        this.emit('spawn');
      }
      return;
    }
    this.time += dt;
    this.moveBall(dt);
    this.useFloor(dt);
    if (this.phase !== 'play') return;
    this.moveEcho(dt);
    this.updatePlates();
  }

  setPhase(phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  // ----------------------------------------------------------- marble motion

  // Which way the wind blows (0 right, 1 down, 2 left, 3 up), and whether it is
  // calm. In the calm it already names the NEXT direction, so you can prepare.
  get wind() {
    const calm = this.time % GUST.turn > GUST.turn - GUST.calm;
    return { way: (Math.floor(this.time / GUST.turn) + calm) % 4, calm };
  }

  forces(x, y) {
    // Everything that pushes the marble apart from the player.
    let ax = 0;
    let ay = 0;
    const i = this.cellAt(x, y);
    if (this.floorKind(i) === 'slope') {
      ax += this.floor[i].dir[0] * SLOPE_ACCEL;
      ay += this.floor[i].dir[1] * SLOPE_ACCEL;
    }
    if (this.floorKind(i) === 'water') {
      // SWELL: a push that swings slowly to and fro. Where you are shifts its
      // timing, so it rolls across the pool as a wave instead of shaking all
      // of it at once. The two directions keep different time, so the pattern
      // takes long to repeat. A fuller marble offers it more to push against.
      const s = WATER.swell * (1 + this.ball.wet);
      ax += s * Math.sin(this.time * 1.7 + y * 0.02);
      ay += s * Math.sin(this.time * 1.3 + x * 0.02 + 2);
    }
    if (this.floorKind(i) === 'gust' && !this.wind.calm) {
      const [wx, wy] = WINDS[this.wind.way];
      ax += wx * GUST.accel;
      ay += wy * GUST.accel;
    }
    if (this.on('whirls')) {
      // A lodestone's pull plus a push at a RIGHT ANGLE to it. Turning (x, y) by
      // 90 degrees gives (-y, x). Together they bend every path into a spiral.
      for (const { i: hole, spin } of this.whirls) {
        const [hx, hy] = this.center(hole);
        const dx = hx - x;
        const dy = hy - y;
        const d = Math.hypot(dx, dy);
        if (d === 0 || d > WHIRL.range) continue;
        const f = (WHIRL.pull * (1 - d / WHIRL.range) ** 2) / d;
        ax += (dx + dy * spin * WHIRL.swirl) * f;
        ay += (dy - dx * spin * WHIRL.swirl) * f;
      }
    }
    if (this.on('magnets')) {
      // FORCE FIELD: every lodestone adds a pull along the line to it.
      // Real magnets grow without limit up close, which would fling the marble
      // about. This one fades from full strength at the centre to nothing at
      // its range:   strength = (1 - d / range)²
      // The square makes it reach zero smoothly, with no edge you can feel.
      for (const m of this.magnets) {
        const [mx, my] = this.center(m.i);
        const d = Math.hypot(mx - x, my - y);
        if (d === 0 || d > MAGNET.range) continue;
        const f = (m.sign * MAGNET.accel * (1 - d / MAGNET.range) ** 2) / d;
        ax += (mx - x) * f;
        ay += (my - y) * f;
      }
    }
    return [ax, ay];
  }

  moveBall(dt) {
    const b = this.ball;
    b.px = b.x;
    b.py = b.y;
    const kind = this.floorKind(this.cellAt(b.x, b.y));
    let { grip, drag } = FLOOR[kind] ?? FLOOR.floor;
    // The deeper in, the less your push counts. Sand clings to you as well.
    if (kind === 'sand') {
      grip *= 1 - SAND.heavy * b.sink;
      drag *= 1 + SAND.stick * b.sink;
    } else if (kind === 'water') grip *= 1 - WATER.heavy * b.wet;
    const [fx, fy] = this.forces(b.x, b.y);
    const [ix, iy] = limit(this.input.ax, this.input.ay, 1);

    // SEMI-IMPLICIT EULER: update the speed first, then move with the NEW
    // speed. Moving with the old speed instead (plain Euler) adds a little
    // energy every step, so a marble held by a lodestone would circle wider
    // and wider by itself.
    b.vx += (ix * BALL.accel * grip + fx) * dt + this.impulse[0] * grip;
    b.vy += (iy * BALL.accel * grip + fy) * dt + this.impulse[1] * grip;
    this.impulse = [0, 0];
    const keep = decay(drag, dt);
    [b.vx, b.vy] = limit(b.vx * keep, b.vy * keep, BALL.maxSpeed);

    // Travel for one step, stopping at each thing hit on the way. After a
    // bounce, the REST of the step continues in the new direction. Four rounds
    // are plenty: a corner uses two.
    let left = 1;
    for (let round = 0; round < 4 && left > 0; round++) {
      const dx = b.vx * dt * left;
      const dy = b.vy * dt * left;
      const hit = this.firstHit(b.x, b.y, dx, dy);
      if (!hit) {
        b.x += dx;
        b.y += dy;
        break;
      }
      b.x += dx * hit.t + hit.nx * 1e-4; // a hair clear of the surface
      b.y += dy * hit.t + hit.ny * 1e-4;
      left *= 1 - hit.t;
      const speed = -dot(b.vx, b.vy, hit.nx, hit.ny); // head-on part only
      const soft = hit.block ? 0.1 : BALL.bounce;
      [b.vx, b.vy] = reflect(b.vx, b.vy, hit.nx, hit.ny, speed > BALL.quiet ? soft : 0);
      if (speed > BALL.quiet && this.solid.get(hit.i)?.type === 'bumper' && this.on('bumpers')) {
        const kick = Math.max(BUMPER.kick, speed * BUMPER.gain) - speed * BALL.bounce;
        b.vx += hit.nx * kick;
        b.vy += hit.ny * kick;
      }
      this.touch(hit, speed);
      if (this.phase !== 'play') return;
    }

    // Something may have moved into the marble, or the size slider may have
    // grown it. Push it out along the shortest way.
    for (const box of this.boxesNear(b.x, b.y, 0, 0)) {
      const o = overlapCircleBox(b.x, b.y, this.radius, ...box.rect);
      if (!o) continue;
      b.x += o.nx * o.depth;
      b.y += o.ny * o.depth;
      const into = dot(b.vx, b.vy, o.nx, o.ny);
      if (into < 0) [b.vx, b.vy] = reflect(b.vx, b.vy, o.nx, o.ny, 0);
    }
  }

  // BROAD PHASE: only cells the marble could reach this step are worth testing.
  // Checking the whole board would work too, just forty times slower.
  *boxesNear(x, y, dx, dy) {
    const r = this.radius + 1;
    const x0 = clamp(Math.floor((Math.min(x, x + dx) - r) / CELL), 0, this.cols - 1);
    const x1 = clamp(Math.floor((Math.max(x, x + dx) + r) / CELL), 0, this.cols - 1);
    const y0 = clamp(Math.floor((Math.min(y, y + dy) - r) / CELL), 0, this.height - 1);
    const y1 = clamp(Math.floor((Math.max(y, y + dy) + r) / CELL), 0, this.height - 1);
    for (let cy = y0; cy <= y1; cy++)
      for (let cx = x0; cx <= x1; cx++) {
        const i = this.index(cx, cy);
        if (this.isSolid(i))
          yield { i, rect: [cx * CELL, cy * CELL, (cx + 1) * CELL, (cy + 1) * CELL] };
      }
    if (this.on('blocks'))
      for (const block of this.blocks) {
        const [bx, by] = this.blockPosition(block);
        if (Math.abs(bx - x) < CELL * 1.5 && Math.abs(by - y) < CELL * 1.5)
          yield { block, rect: [bx - CELL / 2, by - CELL / 2, bx + CELL / 2, by + CELL / 2] };
      }
  }

  firstHit(x, y, dx, dy) {
    let best = null;
    for (const box of this.boxesNear(x, y, dx, dy)) {
      const hit = sweepCircleBox(x, y, dx, dy, this.radius, ...box.rect);
      if (hit && (!best || hit.t < best.t)) best = { ...hit, ...box };
    }
    return best;
  }

  // ------------------------------------------------------------ touching things

  touch(hit, speed) {
    if (hit.block) return this.pushBlock(hit, speed);
    const s = this.solid.get(hit.i);
    if (s.type === 'stone') this.knock(s, speed);
    else if (s.type === 'crack' && speed >= CRACK_SPEED) {
      this.solid.delete(s.i);
      this.revision++;
      this.emit('break', { what: 'crack', i: s.i, speed });
      return;
    }
    if (speed > BALL.quiet)
      this.emit('bounce', { speed, i: s.i, what: s.type, at: this.along(s.i, hit) });
  }

  // Where along the face was it hit? 0 is one end, 1 the other. Only the sound
  // cares: the middle of a brick rings differently from its edge.
  along(i, hit) {
    const [x, y] = this.center(i);
    const offset = Math.abs(hit.nx) > Math.abs(hit.ny) ? this.ball.y - y : this.ball.x - x;
    return clamp(offset / CELL + 0.5, 0, 1);
  }

  // The heart of the game. One stone may stand open. Knock its twin next and
  // both break; knock any other and the first one shuts again.
  knock(stone, speed = 200) {
    if (stone.state === 'open') return;
    const first = this.openStone;
    this.revision++;
    stone.state = 'open';
    stone.since = this.time;
    if (first && first.symbol === stone.symbol) {
      this.openStone = null;
      this.found++;
      for (const s of [first, stone]) {
        s.state = 'gone';
        this.solid.delete(s.i);
      }
      this.emit('match', { cells: [first.i, stone.i], symbol: stone.symbol, speed });
      if (this.found === this.pairs) {
        this.setPhase('won');
        this.emit('won', { time: this.time });
      }
      return;
    }
    if (first) {
      first.state = 'closed';
      first.since = this.time;
    }
    this.openStone = stone;
    this.emit('open', { i: stone.i, symbol: stone.symbol, mismatch: !!first, speed });
  }

  // A block moves one whole cell, along the axis it was hit on. Whole cells
  // keep the puzzle honest: it is always clear what fits where.
  pushBlock({ block, nx, ny }, speed) {
    if (block.slide < 1 || speed < PUSH_SPEED || Math.abs(nx) === Math.abs(ny)) return;
    const flat = Math.abs(nx) > Math.abs(ny);
    if (Math.max(Math.abs(nx), Math.abs(ny)) < 0.9) return; // clipped a corner
    const step = flat ? -Math.sign(nx) : -Math.sign(ny) * this.cols;
    const to = block.i + step;
    if (!this.canHoldBlock(to)) {
      this.emit('bounce', { speed, i: block.i, what: 'block' });
      return;
    }
    Object.assign(block, { from: block.i, i: to, slide: 0, speed });
    this.revision++;
    this.emit('push', { i: to, speed });
  }

  // Never onto the start: a marble must always have somewhere to come back to.
  canHoldBlock(i) {
    return !['glass', 'whirl'].includes(this.floorKind(i)) && !this.solid.has(i) && !this.blockAt(i) && !this.items.has(i) && i !== this.start;
  }

  blockPosition(b) {
    const [x0, y0] = this.center(b.from);
    const [x1, y1] = this.center(b.i);
    return [x0 + (x1 - x0) * b.slide, y0 + (y1 - y0) * b.slide];
  }

  slideThings(dt) {
    for (const b of [...this.blocks]) {
      if (b.slide >= 1) continue;
      b.slide = Math.min(1, b.slide + dt / BLOCK_SLIDE);
      if (b.slide === 1 && this.floorKind(b.i) === 'pit') {
        // Block and pit cancel out: the pit becomes floor you can cross.
        this.floor[b.i] = { kind: 'floor', filled: true };
        this.blocks.splice(this.blocks.indexOf(b), 1);
        this.revision++;
        this.emit('fill', { i: b.i, speed: b.speed });
      }
    }
    for (const g of this.gates) g.slide = clamp(g.slide + (g.open ? dt : -dt) * 7, 0, 1);
  }

  // ------------------------------------------------------------- floors, items

  useFloor(dt) {
    const b = this.ball;
    const i = this.cellAt(b.x, b.y);
    const kind = this.floorKind(i);

    // A pane holds as long as you are on it, and breaks when you leave.
    if (i !== this.standing) {
      const left = this.standing;
      this.standing = i;
      if (this.floorKind(left) === 'glass') {
        Object.assign(this.floor[left], { kind: 'pit', glass: true });
        this.revision++;
        this.emit('break', { what: 'glass', i: left, speed: this.speed });
      }
    }

    if (kind === 'whirl') return this.die('whirl', i);
    if (kind === 'pit' && !this.blockAt(i)) return this.die(this.floor[i].lava ? 'lava' : 'pit', i);

    const slow = Math.hypot(b.vx, b.vy) < SAND.safeSpeed;
    b.sink = clamp(
      b.sink + (kind === 'sand' && slow ? dt / SAND.sinkTime : -dt / SAND.riseTime), 0, 1);
    if (b.sink === 1) return this.die('sand', i);
    b.wet = clamp(b.wet + (kind === 'water' ? dt / WATER.fillTime : -dt / WATER.emptyTime), 0, 1);
    if (b.wet === 1) return this.die('water', i);
    b.heat = clamp(b.heat + (kind === 'coals' ? dt / COALS.meltTime : -dt / COALS.coolTime), 0, 1);
    if (b.heat === 1) return this.die('coals', i);
    this.listen(kind, i, dt);

    if (this.items.delete(i)) {
      this.marbles = Math.min(MAX_MARBLES, this.marbles + 1);
      this.emit('item', { i, speed: this.speed });
    }

    // Only the tile under the marble's center burns. Time is what counts, not
    // the number of visits: rush and it lasts many crossings, dawdle and it
    // doesn't survive one.
    if (kind === 'crumble') {
      const f = this.floor[i];
      f.worn += dt / BRIDGE_TIME;
      if (f.worn >= 1) {
        this.floor[i] = { kind: 'pit', lava: true };
        this.revision++;
        this.emit('break', { what: 'bridge', i, speed: 100 });
      }
    }
  }

  // Sand, water and burning bridges are heard while you are on them, so they report again
  // and again. How often depends on what the marble is doing.
  listen(kind, i, dt) {
    const { sink, wet } = this.ball;
    if (kind !== this.under) {
      if (kind === 'water' || this.under === 'water') this.emit('splash', { i, speed: this.speed, into: kind === 'water' });
      this.under = kind;
      if (kind === 'crumble') this.emit('creak', { i, speed: this.speed });
      if (kind === 'glass') this.emit('tink', { i, speed: this.speed });
      this.murmur = 0.1;
    }
    this.murmur -= dt;
    if (this.murmur > 0) return;
    if (kind === 'sand') {
      this.emit('grit', { i, speed: this.speed, depth: sink });
      this.murmur = 0.13;
    } else if (kind === 'crumble') {
      this.emit('sizzle', { i, depth: this.floor[i].worn });
      this.murmur = 0.12;
    } else if (kind === 'coals') {
      this.emit('sizzle', { i, depth: this.ball.heat });
      this.murmur = 0.16;
    } else if (kind === 'gust') {
      if (!this.wind.calm) this.emit('gust', { i });
      this.murmur = 0.3;
    } else if (kind === 'water') {
      this.emit('bubble', { i, speed: this.speed, depth: wet });
      this.murmur = 0.42 - 0.3 * wet; // more and more bubbles as it fills
    }
  }

  die(how, i) {
    if (this.phase !== 'play') return;
    this.marbles--;
    this.setPhase('dying');
    this.revision++;
    this.emit('die', { how, i, speed: this.speed });
  }

  // --------------------------------------------------------- echo and plates

  // THE ECHO is a delay line, the same idea as an echo in a sound studio:
  // write down the position every step, and play back what was written a fixed
  // number of steps ago. It repeats the PATH, not your key presses. Replaying
  // key presses would drift as soon as a gate or block had moved in between.
  moveEcho(dt) {
    if (!this.on('echo') || !this.plates.length) {
      this.echo = null;
      this.history.length = 0;
      return;
    }
    this.history.push(this.ball.x, this.ball.y);
    const steps = Math.round(this.settings.echoDelay / dt);
    // Drop old entries in big batches; shifting the whole list every step
    // would copy a thousand numbers 120 times a second.
    if (this.history.length > steps * 4) this.history.splice(0, this.history.length - steps * 2 - 2);
    const k = this.history.length - 2 - steps * 2;
    if (k < 0) this.echo = null;
    else
      this.echo = {
        px: this.echo?.x ?? this.history[k],
        py: this.echo?.y ?? this.history[k + 1],
        x: this.history[k],
        y: this.history[k + 1],
      };
  }

  updatePlates() {
    // With echoes or blocks switched off some plates could never be held, so
    // plates then stay down once pressed and every level can still be finished.
    const latch = !this.on('echo') || !this.on('blocks');
    const ball = this.cellAt(this.ball.x, this.ball.y);
    const echo = this.echo ? this.cellAt(this.echo.x, this.echo.y) : -1;
    const held = [false, false, false, false];
    for (const i of this.plates) {
      const p = this.floor[i];
      const down = i === ball || i === echo || !!this.blockAt(i) || (latch && p.down);
      if (down !== p.down) {
        p.down = down;
        this.emit('plate', { i, down, speed: this.speed });
      }
      if (down) held[p.group] = true;
    }
    for (const g of this.gates) {
      const [x, y] = this.center(g.i);
      const h = CELL / 2;
      // A gate never closes on the marble.
      const blocked = g.open &&
        overlapCircleBox(this.ball.x, this.ball.y, this.radius, x - h, y - h, x + h, y + h);
      const open = held[g.group] || !!blocked;
      if (open !== g.open) {
        g.open = open;
        this.emit('gate', { i: g.i, open, speed: this.speed });
      }
    }
  }
}
