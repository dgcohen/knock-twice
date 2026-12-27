// What a stone hides: always the same black circle, on one of eight colors, and
// each time it does something else. You remember "the green one that bounces".
// Color, movement and note (see tuning.js) all say the same thing three ways, so
// nobody has to rely on one of them.

// seconds: how long one round takes.
// pose: where in the round it starts when a stone opens, from 0 to 1. Chosen so
// that even the first glance, or a picture that doesn't move, tells them apart.
export const MOTIONS = [
  { name: 'orbiting', seconds: 1.6, pose: 0.12 },
  { name: 'bouncing', seconds: 0.8, pose: 0.96 },
  { name: 'sliding', seconds: 1.5, pose: 0.25 },
  { name: 'breathing', seconds: 1.3, pose: 0.25 },
  { name: 'dissolving', seconds: 1.9, pose: 0.4 },
  { name: 'eclipsed', seconds: 2.2, pose: 0.36 },
  { name: 'splitting', seconds: 1.6, pose: 0.25 },
  { name: 'sliced', seconds: 1.4, pose: 0.25 },
];

// PHASE: how far through its round a repeating thing is. Dividing the time by
// the length of a round counts rounds; the part after the decimal point is the
// place within the current one. still: for people who prefer no motion.
export function phaseOf(motion, age, still = false) {
  const { seconds, pose } = MOTIONS[motion];
  return still ? pose : (pose + Math.max(0, age) / seconds) % 1;
}

// How much of a pixel is black. p: pixels from the stone's middle, R: half the
// stone's width, t: the phase. Needs cover() and dotRandom() from shapes.js.
export const MOTION_GLSL = /* glsl */ `
float circle(vec2 p, float r) { return cover(length(p) - r); }

float motion(int id, vec2 p, float R, float t) {
  float turn = 6.2831853 * t;
  // OSCILLATION: sin(turn) runs smoothly from -1 to 1 and back. It is what you
  // see when you look at a circling dot from the side.
  float swing = sin(turn);
  float r = 0.44 * R;

  if (id == 0) return circle(p - 0.4 * R * vec2(swing, -cos(turn)), r * 0.9);
  if (id == 1) {
    // FREE FALL: height over time is a parabola, 4 t (1 - t). It is steep at the
    // floor and flat at the top, so the circle hangs in the air for a moment.
    // A sine would look like something on a spring.
    return circle(p - vec2(0.0, R * (0.46 - 0.92 * 4.0 * t * (1.0 - t))), r * 0.9);
  }
  if (id == 2) return circle(p - vec2(0.46 * R * swing, 0.0), r * 0.9);
  if (id == 3) return circle(p, R * (0.46 + 0.28 * swing));
  if (id == 4) {
    // Dots vanish and return in a fixed random order, as in a broken stone.
    float gone = 0.46 - 0.46 * cos(turn);
    return dotRandom(floor(p / uDissolveDot) + 512.0) < gone ? 0.0 : circle(p, 0.68 * R);
  }
  if (id == 5) {
    // A second circle, the color of the ground, crosses in front: the phases of
    // the moon. "In the one but not in the other" is a product of coverages.
    float shift = 2.9 * R * (t - 0.5);
    return circle(p, 0.68 * R) * (1.0 - circle(p - vec2(shift, 0.0), 0.68 * R));
  }
  if (id == 6) {
    // EQUAL AREA: two circles hold as much black as one if each radius is
    // 1/sqrt(2) = 0.71 of it, because area grows with the radius SQUARED.
    float apart = 0.5 - 0.5 * cos(turn * 2.0);
    float each = 0.58 * R * mix(1.0, 0.7071, apart);
    vec2 off = vec2(0.46 * R * apart, 0.0);
    return max(circle(p - off, each), circle(p + off, each));
  }
  // Five strips, every other one pushed the other way.
  float strip = floor((p.y / R + 0.62) / 0.248);
  float way = mod(strip, 2.0) * 2.0 - 1.0;
  return circle(p - vec2(0.3 * R * swing * way, 0.0), 0.62 * R);
}
`;
