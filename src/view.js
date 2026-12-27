// Draws the game state. It reads the game and never changes it, so a drawing
// mistake can look wrong but can not make a level unfair.

import { Scene, WebGLRenderer } from 'three';
import { CELL, DEATH_TIME, DISSOLVE, WHIRL } from './config.js';
import {
  BREEZE, EMBER, GLASS, GROUP_COLORS, INK, LODE, PAGE, PALETTES, PIT, PIT_EDGE, PLANK, RUBBER, SHADOW, SHELL, SLOPE,
  SYMBOL_COLORS, WOOD, colorBricks, oklch,
} from './colors.js';
import { easeOut, lerp, ramp, rng, smooth } from './math.js';
import { textureId } from './patterns.js';
import { dressSections, findSections } from './sections.js';
import { GROUND } from './ground.js';
import { HAZARD } from './hazards.js';
import { MAX_BLOCKS } from './light.js';
import { phaseOf } from './motions.js';
import { KIND, Shapes } from './shapes.js';
import { hourAfter, lightAt, seasonToday } from './sun.js';

const symbolColors = SYMBOL_COLORS.map((c) => oklch(...c));
const groupColors = GROUP_COLORS.map((c) => c && oklch(...c));

export class View {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false });
    this.renderer.setClearColor(PAGE);
    this.scene = new Scene();
    this.shapes = new Shapes(this.scene);
    this.dissolving = [];
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.area = { top: 0, width: 1, height: 1 };
    this.clock = 0;
    this.finest = 3;
    this.inSand = 0;
    this.inWater = 0;
  }

  // area: the part of the window the board may use, in CSS pixels.
  resize(width, height, area) {
    // More than 3 screen pixels per CSS pixel is wasted work, and `finest` goes
    // lower on devices that can't keep up (see main.js).
    this.px = Math.min(devicePixelRatio || 1, this.finest);
    this.width = Math.round(width * this.px);
    this.height = Math.round(height * this.px);
    this.renderer.setSize(this.width, this.height, false);
    this.shapes.uniforms.uScreen.value.set(this.width, this.height);
    this.area = area;
    this.layout();
  }

  setGame(game, level = 0) {
    this.game = game;
    this.bumped = new Map(); // bumper -> when it was last hit
    this.sections = findSections(game);
    this.looks = dressSections(this.sections.sorts, level);
    this.dissolving = [];
    this.layBricks();
    this.layout();
  }

  // The largest cell of a WHOLE number of pixels that fits, then center it.
  layout() {
    if (!this.game || !this.px) return;
    const { cols, height } = this.game;
    const w = this.area.width * this.px;
    const h = this.area.height * this.px;
    this.cell = Math.max(4, Math.floor(Math.min(w / cols, h / height)));
    this.left = Math.round((this.area.left ?? 0) * this.px + (w - this.cell * cols) / 2);
    this.top = Math.round(this.area.top * this.px + (h - this.cell * height) / 2);
    this.scale = this.cell / CELL; // screen pixels per board unit
  }

  toBoard(cssX, cssY) {
    return [(cssX * this.px - this.left) / this.scale, (cssY * this.px - this.top) / this.scale];
  }

  // Join wall cells into bricks one to three cells long. Purely decoration.
  layBricks() {
    const g = this.game;
    const random = rng(g.cols * 131 + g.height * 7 + g.start);
    const isWall = (i) => g.solid.get(i)?.type === 'wall';
    const owner = new Map();
    this.bricks = [];
    for (let i = 0; i < g.floor.length; i++) {
      if (!isWall(i) || owner.has(i)) continue;
      const wants = 1 + Math.floor(random() * 3);
      const inRow = i % g.cols < g.cols - 1 && isWall(i + 1) && !owner.has(i + 1);
      const step = inRow && random() < 0.75 ? 1 : g.cols;
      const cells = [i];
      while (cells.length < wants) {
        const j = cells.at(-1) + step;
        if (!isWall(j) || owner.has(j) || (step === 1 && j % g.cols === 0)) break;
        cells.push(j);
      }
      cells.forEach((c) => owner.set(c, this.bricks.length));
      this.bricks.push(cells);
    }
    this.neighbors = this.bricks.map((cells, me) => [
      ...new Set(cells.flatMap((c) => [c - 1, c + 1, c - g.cols, c + g.cols])
        .map((c) => owner.get(c)).filter((n) => n !== undefined && n !== me)),
    ]);
    this.palette = null;
  }

  colorAll() {
    if (this.palette === this.settings.palette) return;
    this.palette = this.settings.palette;
    const { walls } = PALETTES[this.palette] ?? PALETTES.earth;
    this.brickColors = colorBricks(this.bricks.length, this.neighbors, walls, rng(this.game.start * 31 + this.bricks.length))
      .map((c) => oklch(...c));
    // Floors are washed-out relatives of the wall colors: same hue, nearly white.
    this.floorColors = this.looks.map(({ tint = 0 }) => {
      const [, c, h] = walls[Math.floor(tint * walls.length)];
      return oklch(0.915, c * 0.27, h);
    });
    this.crackColor = oklch(...walls[7 % walls.length]);
  }

  // Broken things are gone from the game at once. The view remembers them for a
  // moment longer, so that they can dissolve instead of blinking out.
  handle(event) {
    this.colorAll();
    const still = this.reduced.matches;
    const fade = (i, color, symbol = -1) => {
      // The circle carries on from where it was when the stone broke.
      const stone = this.game.stones.find((s) => s.i === i);
      const age = stone ? this.game.time - stone.since : 0;
      this.dissolving.push({ i, color, symbol, age, still, born: this.clock });
    };
    if (event.type === 'match')
      for (const i of event.cells) fade(i, symbolColors[event.symbol], event.symbol);
    if (event.type === 'break' && event.what === 'crack') fade(event.i, this.crackColor);
    if (event.type === 'break' && event.what === 'glass') fade(event.i, GLASS);
    if (event.type === 'bounce' && event.what === 'bumper') this.bumped.set(event.i, this.clock);
  }

  // mix: how far we are between the last two physics steps, 0..1.
  // INTERPOLATION: physics runs at 120 steps per second, screens at anything.
  // Drawing the latest step only would make the marble stutter whenever the two
  // rates don't divide evenly, so we draw it part way between two steps.
  draw(mix, dt) {
    const g = this.game;
    const s = this.settings;
    this.clock += dt;
    // The whirl and the rings grow and fade, instead of popping up at the shore.
    const under = g.phase === 'play' ? g.floorKind(g.cellAt(g.ball.x, g.ball.y)) : '';
    const ease = 1 - Math.exp(-6 * dt);
    this.inSand = lerp(this.inSand, under === 'sand' ? 1 : 0, ease);
    this.inWater = lerp(this.inWater, under === 'water' ? 1 : 0, ease);
    this.colorAll();
    const u = this.shapes.uniforms;
    u.uPx.value = this.px;
    u.uDissolveDot.value = Math.max(1, Math.round(DISSOLVE.dot * this.px));
    u.uGrid.value = s.gridStrength;
    u.uTexture.value = textureId(s.texture);
    u.uDot.value = Math.max(1, Math.round(s.textureSize * this.px));
    u.uStrength.value = s.textureStrength;
    u.uTileStrength.value = s.tiles;
    u.uTilePx.value = Math.max(1, Math.round(this.cell / 16));

    u.uChunk.value = Math.max(1, Math.round(2 * this.px));
    this.ballNow = this.ballSpot(mix);
    this.setLight(u);

    const q = this.shapes;
    q.begin();
    q.box(KIND.page, 0, 0, this.width, this.height, PAGE);
    this.drawFloor(q);
    this.drawMarks(q);
    // One sheet over the whole board; the shader leaves out all that is lit.
    // Walls come afterwards, because their tops are always in the light.
    if (u.uLightPower.value > 0 && s.shadows > 0)
      q.box(KIND.shade, this.left, this.top, this.left + g.cols * this.cell, this.top + g.height * this.cell, SHADOW, { alpha: s.shadows });
    this.drawSolids(q);
    this.drawDissolving(q);
    this.drawMarbles(q, mix);
    q.end();
    this.renderer.render(this.scene, this.shapes.camera);
  }

  // Sun, tint, and the little picture of the board that light travels through.
  setLight(u) {
    const g = this.game;
    const s = this.settings;
    const now = new Date();
    // Without motion the day stands still at the chosen hour.
    const mode = s.sun === 'cycle' && this.reduced.matches ? 'fixed' : s.sun;
    const light = mode === 'clock' ? lightAt(now.getHours() + now.getMinutes() / 60, seasonToday(now))
      : lightAt(mode === 'cycle' ? hourAfter(this.clock) : s.sunHour);
    const off = mode === 'off';
    u.uLight.value.set(light.x, light.y, light.z);
    u.uLightPower.value = off ? 0 : light.strength;
    u.uTint.value.set(...(off ? [1, 1, 1] : light.tint));
    u.uBoard.value.set(this.left, this.top, this.cell, 0);
    const b = this.ballNow;
    // The deeper a marble sits, the less of it is left to cast a shadow.
    u.uBall.value.set(b.x / CELL, b.y / CELL, b.size > 0.6 ? (g.radius * b.size * (1 - Math.max(g.ball.sink, g.ball.wet))) / CELL : 0);
    // With reduced motion the grounds hold still, too.
    u.uTime.value = this.reduced.matches ? 0 : this.clock;
    u.uDepth.value.set(g.ball.sink, g.ball.wet);
    u.uIn.value.set(this.inSand, this.inWater);
    u.uVariant.value = this.lookAt(g.cellAt(g.ball.x, g.ball.y))?.variant ?? 0;

    if (this.cells?.length !== g.floor.length) this.cells = new Float32Array(g.floor.length);
    this.cells.fill(0);
    for (const t of g.solid.values())
      this.cells[t.i] = t.type === 'gate' ? +(t.slide < 0.5) : +(t.type !== 'crack' || g.on('cracks'));
    this.shapes.setCells(this.cells, g.cols, g.height);
    for (let k = 0; k < MAX_BLOCKS; k++) {
      const block = g.on('blocks') && g.blocks[k];
      if (!block) u.uBlocks.value[k].set(0, 0, 0);
      else {
        const [x, y] = this.blockSpot(block);
        u.uBlocks.value[k].set(x / CELL, y / CELL, 1);
      }
    }
  }

  X(x) { return this.left + x * this.scale; }
  Y(y) { return this.top + y * this.scale; }
  cellBox(i) {
    const x = this.left + (i % this.game.cols) * this.cell;
    const y = this.top + Math.floor(i / this.game.cols) * this.cell;
    return [x, y, x + this.cell, y + this.cell];
  }

  lookAt(i) {
    return this.looks[this.sections.section[i]];
  }

  drawFloor(q) {
    const g = this.game;
    const c = this.cell;
    const line = Math.max(1, Math.round(this.px));
    const { way, calm } = g.wind;
    const drift = this.reduced.matches ? 0 : (this.clock * 0.6) % 1;
    for (let i = 0; i < g.floor.length; i++) {
      const kind = g.floorKind(i);
      const [x0, y0, x1, y1] = this.cellBox(i);
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const same = (j) => g.floorKind(j) === kind;
      const room = this.lookAt(i);
      if (room?.floor !== undefined && this.settings.tiles > 0)
        q.box(KIND.tile, x0, y0, x1, y1, this.floorColors[this.sections.section[i]], { extra: room.floor });
      if (kind === 'pit') {
        if (g.floor[i].lava) q.box(KIND.ground, x0, y0, x1, y1, PIT, { extra: GROUND.lava });
        else q.box(KIND.flat, x0, y0, x1, y1, PIT, { extra: 1 });
        // A deep edge at the top and thin ones elsewhere make it read as a hole.
        if (!same(i - g.cols)) q.box(KIND.flat, x0, y0, x1, y0 + c * 0.2, PIT_EDGE);
        if (!same(i - 1)) q.box(KIND.flat, x0, y0, x0 + line * 2, y1, PIT_EDGE);
        if (!same(i + 1)) q.box(KIND.flat, x1 - line, y0, x1, y1, PIT_EDGE);
        if (!same(i + g.cols)) q.box(KIND.flat, x0, y1 - line, x1, y1, PIT_EDGE);
      } else if (kind === 'sand' || kind === 'water') {
        q.box(KIND.ground, x0, y0, x1, y1, INK, { extra: GROUND[kind] + 3 * (this.lookAt(i)?.variant ?? 0) });
      } else if (kind === 'slope') {
        q.box(KIND.flat, x0, y0, x1, y1, SLOPE);
        const [dx, dy] = g.floor[i].dir;
        q.add(KIND.chevron, mx, my, c, c, INK, { alpha: 0.2, turn: Math.atan2(dy, dx), extra: drift });
      } else if (kind === 'crumble') {
        const f = g.floor[i];
        const burning = g.phase === 'play' && i === g.cellAt(g.ball.x, g.ball.y);
        q.box(KIND.ground, x0, y0, x1, y1, PIT, { extra: GROUND.lava });
        q.box(KIND.bridge, x0, y0, x1, y1, PLANK, { extra: f.worn * 0.9, phase: burning ? 1 : 0 });
        if (f.worn > 0.25 && f.worn < 0.8) q.add(KIND.crack, mx, my, c, c, INK, { alpha: 0.8 - f.worn });
      } else if (kind === 'coals' || kind === 'glass') {
        q.box(KIND.hazard, x0, y0, x1, y1, INK, { extra: HAZARD[kind] });
      } else if (kind === 'gust') {
        q.box(KIND.flat, x0, y0, x1, y1, BREEZE);
        // Streaks while it blows. In the calm, arrows for where it blows next.
        const turn = (way * Math.PI) / 2;
        if (calm) q.add(KIND.chevron, mx, my, c, c, INK, { alpha: 0.28, turn });
        else q.add(KIND.hazard, mx, my, c, c, INK, { alpha: 0.3, turn, extra: HAZARD.wind });
      } else if (g.floor[i].filled) {
        q.box(KIND.box, x0, y0, x1, y1, PLANK);
      }
    }
  }

  // Flat things on the floor: plates, spare marbles, traces of found pairs.
  drawMarks(q) {
    const g = this.game;
    const c = this.cell;
    for (const i of g.plates) {
      const f = g.floor[i];
      const [x0, y0, x1, y1] = this.cellBox(i);
      const inset = Math.round(c * (f.down ? 0.2 : 0.13));
      q.box(KIND.frame, x0 + c * 0.06, y0 + c * 0.06, x1 - c * 0.06, y1 - c * 0.06, INK,
        { alpha: 0.4, extra: 1 });
      q.box(KIND.box, x0 + inset, y0 + inset, x1 - inset, y1 - inset, groupColors[f.group]);
      this.pips(q, (x0 + x1) / 2, (y0 + y1) / 2, f.group, SHELL);
    }
    if (g.on('whirls'))
      for (const w of g.whirls) {
        const [x, y] = g.center(w.i);
        const d = 2 * WHIRL.range * this.scale;
        q.add(KIND.hazard, this.X(x), this.Y(y), d, d, INK, { extra: HAZARD.whirl, phase: w.spin });
      }
    // Rings around lodestones, where the force is strong enough to notice.
    if (g.on('magnets'))
      for (const m of g.magnets)
        for (const k of [1.9, 3.1, 4.3]) {
          const [x, y] = g.center(m.i);
          q.add(KIND.ring, this.X(x), this.Y(y), c * k, c * k, LODE[m.sign > 0 ? 1 : 2],
            { alpha: 0.42 - k * 0.06, extra: 1.5 * this.px });
        }
    for (const i of g.items) {
      const [x, y] = g.center(i);
      this.disc(q, x, y, g.radius * 0.55, INK);
    }
    for (const s of g.stones) {
      if (s.state !== 'gone') continue;
      const [x, y] = g.center(s.i);
      this.disc(q, x, y, CELL * 0.14, symbolColors[s.symbol], 0.6);
    }
  }

  // One, two or three dots tell which gate a plate belongs to without color.
  pips(q, x, y, n, color, down = false) {
    const c = this.cell;
    for (let k = 0; k < n; k++) {
      const d = (k - (n - 1) / 2) * c * 0.2;
      q.add(KIND.disc, x + (down ? 0 : d), y + (down ? d : 0), c * 0.17, c * 0.17, color);
    }
  }

  drawSolids(q) {
    const g = this.game;
    const c = this.cell;
    const { owner } = this.sections;
    const patterned = this.settings.tiles > 0;
    this.bricks.forEach((cells, k) => {
      let [x0, y0] = this.cellBox(cells[0]);
      let [, , x1, y1] = this.cellBox(cells.at(-1));
      // The outermost bricks reach on to the edges of the screen.
      if (cells[0] % g.cols === 0) x0 = 0;
      if (cells[0] < g.cols) y0 = 0;
      if (cells.at(-1) % g.cols === g.cols - 1) x1 = this.width;
      if (cells.at(-1) >= g.floor.length - g.cols) y1 = this.height;
      q.box(KIND.box, x0, y0, x1, y1, this.brickColors[k], { extra: patterned ? (this.looks[owner[cells[0]]]?.wall ?? -1) + 1 : 0 });
    });
    for (const s of g.solid.values()) {
      const [x0, y0, x1, y1] = this.cellBox(s.i);
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      if (s.type === 'crack' && g.on('cracks')) {
        q.box(KIND.box, x0, y0, x1, y1, this.crackColor);
        q.add(KIND.crack, mx, my, c, c, INK, { alpha: 0.85 });
      } else if (s.type === 'bumper') {
        // Rubber rings that swell for a moment when hit.
        const swell = Math.exp(-7 * (this.clock - (this.bumped.get(s.i) ?? -9)));
        const size = c * (0.72 + 0.24 * swell);
        q.box(KIND.box, x0, y0, x1, y1, PIT);
        q.add(KIND.disc, mx, my, size, size, RUBBER);
        q.add(KIND.ring, mx, my, size * 0.72, size * 0.72, SHELL, { extra: c * 0.07 });
        q.add(KIND.disc, mx, my, c * 0.2, c * 0.2, SHELL);
      } else if (s.type === 'magnet') {
        this.drawMagnet(q, s, x0, y0, x1, y1);
      } else if (s.type === 'gate') {
        this.drawGate(q, s, x0, y0, x1, y1);
      } else if (s.type === 'stone') {
        this.drawStone(q, s, x0, y0, x1, y1);
      }
    }
    if (g.on('blocks'))
      for (const b of g.blocks) {
        const [x, y] = this.blockSpot(b);
        const x0 = Math.round(this.X(x) - c / 2);
        const y0 = Math.round(this.Y(y) - c / 2);
        const pad = Math.round(c * 0.16);
        q.box(KIND.box, x0, y0, x0 + c, y0 + c, WOOD);
        q.box(KIND.frame, x0 + pad, y0 + pad, x0 + c - pad, y0 + c - pad, INK, { alpha: 0.55, extra: 1 });
        q.box(KIND.flat, x0 + pad * 2, y0 + pad * 2, x0 + c - pad * 2, y0 + c - pad * 2, INK, { alpha: 0.3 });
      }
  }

  blockSpot(b) {
    const g = this.game;
    const [x0, y0] = g.center(b.from);
    const [x1, y1] = g.center(b.i);
    const t = easeOut(b.slide);
    return [lerp(x0, x1, t), lerp(y0, y1, t)];
  }

  drawStone(q, s, x0, y0, x1, y1) {
    const c = this.cell;
    const age = Math.max(0, this.game.time - s.since);
    const t = this.reduced.matches ? 1 : easeOut(age / 0.22);
    const shown = s.state === 'open' ? t : 1 - t;
    q.box(KIND.shell, x0, y0, x1, y1, SHELL);
    if (shown <= 0) return;
    // The colored face opens from the middle outwards.
    const pad = Math.round((c / 2) * (1 - shown));
    q.box(KIND.box, x0 + pad, y0 + pad, x1 - pad, y1 - pad, symbolColors[s.symbol]);
    const size = c * shown;
    q.add(KIND.symbol, (x0 + x1) / 2, (y0 + y1) / 2, size, size, INK,
      { extra: s.symbol, phase: phaseOf(s.symbol, age, this.reduced.matches) });
  }

  // Two halves that slide back into the walls on either side.
  drawGate(q, s, x0, y0, x1, y1) {
    const g = this.game;
    const color = groupColors[s.group];
    const upright = g.solid.has(s.i - g.cols) && g.solid.has(s.i + g.cols);
    const half = Math.round((this.cell / 2) * (1 - 0.86 * smooth(s.slide)));
    const halves = upright
      ? [[x0, y0, x1, y0 + half], [x0, y1 - half, x1, y1]]
      : [[x0, y0, x0 + half, y1], [x1 - half, y0, x1, y1]];
    const pad = Math.round(this.cell * 0.1);
    for (const [a, b, c, d] of halves) {
      // A dark frame around the color, so no gate is mistaken for a brick.
      q.box(KIND.box, a, b, c, d, PIT);
      q.box(KIND.box, a + pad, b + pad, c - pad, d - pad, color);
    }
    if (s.slide < 0.3) this.pips(q, (x0 + x1) / 2, (y0 + y1) / 2, s.group, SHELL, upright);
  }

  drawMagnet(q, s, x0, y0, x1, y1) {
    const c = this.cell;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    q.box(KIND.box, x0, y0, x1, y1, LODE[s.sign > 0 ? 1 : 2]);
    // Four small triangles, pointing in to pull or out to push.
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      q.add(KIND.triangle, mx + Math.cos(a) * c * 0.29, my + Math.sin(a) * c * 0.29, c * 0.24, c * 0.24,
        SHELL, { turn: a + (s.sign > 0 ? -1 : 1) * (Math.PI / 2) });
    }
  }

  drawDissolving(q) {
    const { hold, time } = DISSOLVE;
    this.dissolving = this.dissolving.filter((d) => this.clock - d.born < hold + time);
    for (const d of this.dissolving) {
      const progress = ramp(this.clock - d.born, hold, time);
      // Two facts in one number: whole part = symbol + 1, fraction = progress.
      q.box(KIND.dissolve, ...this.cellBox(d.i), d.color,
        {
        extra: d.symbol + 1 + Math.min(progress, 0.999),
        phase: d.symbol < 0 ? 0 : phaseOf(d.symbol, d.age + this.clock - d.born, d.still),
      });
    }
  }

  disc(q, x, y, r, color, alpha = 1) {
    const d = 2 * r * this.scale + 2; // the shader keeps one pixel for the edge
    q.add(KIND.disc, this.X(x), this.Y(y), d, d, color, { alpha });
  }

  // Where the marble is drawn, and how much of it is left when it falls or sinks.
  ballSpot(mix) {
    const { ball: b, phase, phaseTime } = this.game;
    let size = 1 - b.sink * 0.2 - b.wet * 0.12;
    if (phase === 'dying') size *= 1 - smooth(phaseTime / (DEATH_TIME * 0.7));
    if (phase === 'over' || size <= 0.02) size = 0;
    return { x: lerp(b.px, b.x, mix), y: lerp(b.py, b.y, mix), size };
  }

  // Pixel chrome, or plain black. hole > 0: a ring, with a dot in the middle.
  // under: how the ground covers it, see METAL in shapes.js.
  marble(q, x, y, r, hole = 0, under = 0) {
    const d = 2 * r * this.scale + 2;
    const plain = this.settings.marble === 'black';
    // Whole screen pixels, for the center and the size. In between two pixels the
    // picture on the marble would be cut differently in every frame, and shimmer.
    q.add(KIND.metal, Math.round(this.X(x)), Math.round(this.Y(y)), 2 * Math.round(d / 2), 2 * Math.round(d / 2),
      plain ? PAGE : INK, { extra: hole, phase: under });
    if (hole) this.disc(q, x, y, r * 0.26, INK);
  }

  drawMarbles(q, mix) {
    const g = this.game;
    const r = g.radius;
    if (g.echo) {
      // The path our echo is about to take: one dot every eighth of a second.
      const h = g.history;
      const steps = Math.round(g.settings.echoDelay * 120);
      for (let k = 15; k < steps; k += 15) {
        const n = h.length - 2 - k * 2;
        if (n >= 0) this.disc(q, h[n], h[n + 1], 1.7, INK, 0.38);
      }
      const x = lerp(g.echo.px, g.echo.x, mix);
      const y = lerp(g.echo.py, g.echo.y, mix);
      this.marble(q, x, y, r, 0.58); // an echo is no thing, so it has no shadow
    }
    const { x, y, size } = this.ballNow;
    const { sink, wet } = g.ball;
    const under = sink > 0.02 ? 1 + Math.min(sink, 0.99) : wet > 0.02 ? 2 + Math.min(wet, 0.99) : 0;
    if (size > 0) this.marble(q, x, y, r * size, 0, under);
    if (size > 0 && g.ball.heat > 0.02) this.disc(q, x, y, r * size, EMBER, g.ball.heat * 0.85); // red-hot
  }
}
