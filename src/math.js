// Pure geometry and number helpers. Nothing here knows about the game, so each
// function can be read, tested and reused on its own.
//
// Convention: x grows to the right and y grows DOWN, as on a screen.

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- vectors

// DOT PRODUCT: "how much of a points along b".
//   a · b = ax*bx + ay*by = |a| |b| cos(angle between them)
// When b has length 1 the answer is simply the length of a's shadow on b.
// The game uses it to ask "how hard did the marble hit, HEAD-ON?", because a
// fast marble that only grazes a cracked wall should not break it.
export const dot = (ax, ay, bx, by) => ax * bx + ay * by;

// REFLECTION: bounce velocity v off a surface with unit normal n.
//
//      v \   ^ n   / v'          Split v into the part along n and the part
//         \  |   /               along the wall. The wall can only push along
//          \ | /                 n, so only that part changes:
//     ______\|/______
//                                v' = v - (1 + e)(v · n) n
//
// e is the bounciness: 1 is a perfect mirror bounce, 0 slides along the wall.
export function reflect(vx, vy, nx, ny, e = 1) {
  const j = (1 + e) * dot(vx, vy, nx, ny);
  return [vx - j * nx, vy - j * ny];
}

// CLAMPING LENGTH: shorten a vector without turning it. Limiting x and y
// separately would let diagonals be √2 times faster, and would bend them.
export function limit(x, y, max) {
  const d = Math.hypot(x, y);
  return d > max ? [(x / d) * max, (y / d) * max] : [x, y];
}

// ------------------------------------------------------------------ decay

// EXPONENTIAL DECAY: friction that takes the same SHARE of the speed each
// second, so v(t) = v0 * e^(-k t).
// The simple approach, v *= 0.98 every frame, slows the marble twice as fast
// on a 120 Hz screen as on a 60 Hz one. e^(-k dt) has no such problem because
//   e^(-k a) * e^(-k b) = e^(-k (a + b)),
// so many small steps give exactly the answer of one big step.
export const decay = (k, dt) => Math.exp(-k * dt);

// A straight line from 0 to 1, after a short wait. The dissolve depends only on
// how long ago it began, so it looks the same at 30 and at 240 Hz.
//
//   1 |          ____      0 while age < hold
//     |        /           (age - hold) / time in between
//   0 |______/             1 afterwards
//      hold   time
export const ramp = (age, hold, time) => clamp((age - hold) / time, 0, 1);

// ----------------------------------------------------------------- easing

// Start and stop gently: slope 0 at both ends. 3t² - 2t³
export const smooth = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));
// Start fast, settle softly. 1 - (1 - t)³
export const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;

// -------------------------------------------------------- swept collision

// TIME OF IMPACT between a moving circle and a rectangle.
//
// Why not move first and test for overlap afterwards? A fast marble can be in
// front of a wall on one step and behind it on the next, and never overlap it
// ("tunnelling"). Even when it does overlap, you no longer know which side it
// came in by. So instead we ask WHEN, along this step's path, they first touch.
//
// The trick is a MINKOWSKI SUM: grow the rectangle by the circle's radius and
// shrink the circle to a point. The two questions have the same answer, and a
// point is much easier to trace. The grown rectangle has rounded corners:
//
//         .-----------------.
//       (   +-------------+   )     inside:  the real box
//       |   |             |   |     outside: where the centre may not go
//       (   +-------------+   )
//         '-----------------'       corners are quarter circles of radius r
//
// p + d*t is the centre, t from 0 to 1 across the step. Returns null or
// { t, nx, ny }: the moment of touch and the surface normal there.
export function sweepCircleBox(px, py, dx, dy, r, x0, y0, x1, y1) {
  // Step 1, SLABS. The grown box is the overlap of a vertical band and a
  // horizontal band. Find when the point is inside each; it is inside both
  // from the LATER entry to the EARLIER exit.
  let enter = -Infinity;
  let exit = Infinity;
  let nx = 0;
  let ny = 0;
  for (const [p, d, lo, hi, ax] of [
    [px, dx, x0 - r, x1 + r, 0],
    [py, dy, y0 - r, y1 + r, 1],
  ]) {
    if (d === 0) {
      if (p <= lo || p >= hi) return null; // parallel to this band, outside it
      continue;
    }
    const a = ((d > 0 ? lo : hi) - p) / d;
    const b = ((d > 0 ? hi : lo) - p) / d;
    if (a > enter) {
      enter = a;
      nx = ax ? 0 : -Math.sign(d);
      ny = ax ? -Math.sign(d) : 0;
    }
    exit = Math.min(exit, b);
  }
  if (enter >= exit || enter > 1 || exit <= 0) return null;

  // Step 2, is that a flat face or a rounded corner? Check where on the grown
  // box we entered. Beyond the real box on both axes means a corner region.
  const t0 = Math.max(enter, 0);
  const hx = px + dx * t0;
  const hy = py + dy * t0;
  const cx = clamp(hx, x0, x1);
  const cy = clamp(hy, y0, y1);
  if (cx === hx || cy === hy) {
    // Starting already inside: that is pushOut's job, not ours.
    return enter >= 0 ? { t: enter, nx, ny } : null;
  }
  return sweepPointCircle(px, py, dx, dy, cx, cy, r);
}

// QUADRATIC FORMULA: when is a moving point exactly r away from c?
//   |p + d t - c|² = r²
// With m = p - c this expands to a t² + 2 b t + q = 0, where
//   a = d·d,   b = m·d,   q = m·m - r²
//   t = (-b ± √(b² - a q)) / a
// The smaller root is the way in, the larger one is the way out. A negative
// number under the root means the path misses the circle altogether.
// (Writing the middle term as 2b cancels the usual 4 and 2.)
export function sweepPointCircle(px, py, dx, dy, cx, cy, r) {
  const mx = px - cx;
  const my = py - cy;
  const a = dot(dx, dy, dx, dy);
  const b = dot(mx, my, dx, dy);
  const q = dot(mx, my, mx, my) - r * r;
  if (a === 0 || b >= 0) return null; // still, or already moving away
  const disc = b * b - a * q;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > 1) return null;
  // On a circle, the normal is simply the direction out from its centre.
  return { t, nx: (mx + dx * t) / r, ny: (my + dy * t) / r };
}

// CLOSEST POINT: clamping a point into a box gives the box's nearest point.
// If that is nearer than r, the circle overlaps. Used when something moves
// into the marble (a sliding block), which a sweep of the marble can't see.
// Returns null or { nx, ny, depth }.
export function overlapCircleBox(px, py, r, x0, y0, x1, y1) {
  const mx = px - clamp(px, x0, x1);
  const my = py - clamp(py, y0, y1);
  const d = Math.hypot(mx, my);
  if (d >= r) return null;
  if (d > 0) return { nx: mx / d, ny: my / d, depth: r - d };
  // Centre inside the box: leave through the nearest side.
  const sides = [
    [px - x0, -1, 0],
    [x1 - px, 1, 0],
    [py - y0, 0, -1],
    [y1 - py, 0, 1],
  ].sort((a, b) => a[0] - b[0]);
  const [gap, nx, ny] = sides[0];
  return { nx, ny, depth: gap + r };
}

// --------------------------------------------------- numbers that look random

// A tiny seeded random generator (mulberry32). Unlike Math.random it replays:
// the same seed gives the same shuffle, so a failing test can be re-run.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// FISHER-YATES SHUFFLE: walk from the end, swapping each item with a random one
// at or before it. Every order is equally likely. The tempting one-liner,
// sort(() => Math.random() - 0.5), is not fair: some orders come up far more
// often, and a sharp player would learn where the pairs tend to be.
export function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// GOLDEN-RATIO SEQUENCE: 0, 0.618, 0.236, 0.854, 0.472 ...
// Step by 0.618... of a circle and wrap (keep only the fraction). Each new
// value lands in the largest gap left so far, so the first n values are always
// well spread, for EVERY n. Random values clump; n equal steps need n known in
// advance. Used to give the walls evenly varied pitches.
export const golden = (n) => (n * 0.6180339887498949) % 1;

// ------------------------------------------------------------------ music

// EQUAL TEMPERAMENT: an octave doubles the frequency, and is split into 12
// steps that each multiply by the same number. So that number is 2^(1/12),
// about 1.0595, and n steps above 440 Hz is 440 * 2^(n/12).
// Adding a fixed number of Hz instead would sound like shrinking steps,
// because ears compare frequencies by ratio.
export const semitone = (n, base = 440) => base * 2 ** (n / 12);
