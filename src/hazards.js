// Glass, whirls and wind, as shader code. Like the grounds in ground.js they
// use few flat tones and dithered borders.

export const HAZARD = { glass: 0, whirl: 1, wind: 2 };

export const HAZARD_GLSL = /* glsl */ `
// A pane with slanted glints. edge: pixels to the rim of the cell.
vec3 glass(vec2 p, float edge, float line, vec2 dotIndex) {
  if (edge < line) return vec3(0.16, 0.33, 0.36);
  if (edge < line * 3.0) return vec3(0.86, 0.96, 0.97);
  float slant = fract((p.x + p.y) * 0.5);
  bool glint = (slant > 0.3 && slant < 0.42) || (slant > 0.47 && slant < 0.51);
  return glint ? vec3(0.9, 0.98, 0.98) : bayer4(dotIndex) < 0.35 ? vec3(0.4, 0.66, 0.69) : vec3(0.5, 0.75, 0.78);
}

// How dark a whirl is here, 0..1. q: from its center, 1 at its rim.
float whirl(vec2 q, float spin) {
  float d = length(q);
  if (d < 0.15) return 1.0;
  // LOGARITHMIC SPIRAL: the angle grows with the logarithm of the distance, so
  // the arms look the same at every size. Time makes them turn, and run inward.
  float arm = fract(atan(q.y, q.x) / 6.2831853 * 3.0 - spin * (1.1 * log(d) + uTime * 0.8));
  return smoothstep(0.0, 0.7, arm) * smoothstep(1.0, 0.15, d) * 0.8;
}

// Streaks that fly to the right; the shape itself is turned to where the wind blows.
float wind(vec2 q) {
  float lane = floor(q.y * 5.0);
  float gap = abs(fract(q.y * 5.0) - 0.5);
  float x = fract(q.x - uTime * (1.3 + 0.2 * mod(lane, 3.0)) + dotRandom(vec2(lane, 3.0)));
  return step(gap, 0.17) * step(x, 0.42);
}
`;
