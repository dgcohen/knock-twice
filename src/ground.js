// Sand, water and lava, as shader code. All three move, all three are drawn in a
// few flat tones with dithered borders, and each has its own kind of motion:
//
//   sand    ridges that creep, and turn into a whirl around a sinking marble
//   water   a swell of crossing waves, with rings spreading from the marble
//   lava    dark crust drifting apart over the glow below
//
// Sand and water come in four variants each, so that every pool in a level can be
// a different body of water.
//
// p is always a place on the board in cells, so patterns run on across cells.

export const GROUND = { sand: 0, water: 1, lava: 2 };

export const GROUND_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uDepth;       // how deep the marble is: x in sand, y in water, 0..1
uniform vec2 uIn;          // is it in sand, in water? eases between 0 and 1
uniform float uVariant;    // which sand or water the marble is in
uniform vec3 uTones[13];   // sand 0-3, water 4-7, lava 8-12, dark to light

// VALUE NOISE: random numbers on a grid, blended smoothly in between. The blend
// has slope 0 at the grid points (3t² - 2t³), or you would see the squares.
float noise(vec2 p) {
  vec2 c = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dotRandom(c), dotRandom(c + vec2(1, 0)), f.x),
             mix(dotRandom(c + vec2(0, 1)), dotRandom(c + vec2(1, 1)), f.x), f.y);
}

// Choose one of n tones. Dithering decides between the two nearest.
vec3 toned(int first, float n, float v, vec2 dotIndex) {
  return uTones[first + int(clamp(floor(v * (n - 1.0) + bayer4(dotIndex)), 0.0, n - 1.0))];
}

vec3 sand(vec2 p, int variant, vec2 dotIndex) {
  // Wind ridges: stripes, bent by slower waves, creeping down the board.
  float ridge = p.y * 2.6 + 0.42 * sin(p.x * 1.9 + uTime * 0.35) + 0.2 * sin(p.x * 4.3 - uTime * 0.22) - uTime * 0.16;
  float a = abs(fract(ridge) - 0.5) * 2.0;
  if (variant == 1) { // two sets of ripples crossing, as on a tidal flat
    float s = 0.25 * sin(p.x * 1.3 - p.y * 0.9 + uTime * 0.2);
    a = min(abs(fract((p.x + p.y) * 1.3 + s - uTime * 0.08) - 0.5), abs(fract((p.x - p.y) * 1.3 - s) - 0.5)) * 2.0 + 0.12;
  } else if (variant == 2) { // dunes: contour lines of a drifting height map
    a = abs(fract(noise(p * 0.75 + vec2(uTime * 0.05, 0.0)) * 5.0 - uTime * 0.05) - 0.5) * 2.0;
  } else if (variant == 3) { // coarse grit that shifts in small patches
    a = 0.75 * noise(p * 5.0 + 0.5 * sin(uTime * 0.3 + p.yx * 2.0)) + 0.12 * sin(p.y * 4.0 + uTime * 0.4);
  }
  // Around the marble they give way to a SPIRAL. In polar coordinates that is
  // simple: a ring pattern depends on the distance, spokes on the angle, and
  // their sum is a spiral. Time added on top makes it flow inward.
  vec2 m = p - uBall.xy;
  float d = length(m);
  float whirl = d * 3.2 + atan(m.y, m.x) / 6.2831853 * 2.0 + uTime * (0.5 + 0.9 * uDepth.x);
  float reach = uIn.x * smoothstep(0.75 + 0.85 * uDepth.x, 0.2, d);
  float b = abs(fract(whirl) - 0.5) * 2.0;
  float v = 0.3 + 0.62 * smoothstep(0.02, 0.5, mix(a, b, reach));
  v -= reach * (0.18 + 0.3 * uDepth.x) * smoothstep(0.9, 0.1, d); // a hollow, darker inside
  return toned(0, 4.0, v, dotIndex);
}

vec3 water(vec2 p, int variant, vec2 dotIndex) {
  // DOMAIN WARPING: bend the coordinates with one wave before drawing another.
  // Straight stripes turn into the wandering net of light on a pool floor.
  vec2 w = p + 0.35 * vec2(sin(p.y * 2.1 + uTime * 0.9), sin(p.x * 1.8 - uTime * 0.7));
  float net = sin(w.x * 2.7 + uTime * 0.5) + sin(w.y * 3.1 - uTime * 0.6) + sin((w.x + w.y) * 1.9 + uTime * 0.4);
  float v = 0.42 + 0.13 * net;
  v += 0.4 * smoothstep(0.24, 0.0, abs(net)); // light gathers in thin lines
  if (variant == 1) { // long rollers, all going one way
    float roll = fract(p.y * 0.9 + 0.22 * sin(p.x * 1.1 + uTime * 0.4) - uTime * 0.16);
    v = 0.25 + 0.5 * roll + 0.6 * smoothstep(0.86, 0.98, roll);
  } else if (variant == 2) { // rows of scalloped wavelets, the sea on old maps
    float row = floor(p.y * 2.2);
    vec2 q = vec2(fract(p.x * 1.1 + 0.5 * mod(row, 2.0) + 0.12 * sin(uTime * 0.8 + row)) - 0.5, fract(p.y * 2.2));
    float crest = abs(length(q * vec2(1.5, 0.75) - vec2(0.0, 0.05)) - 0.55);
    v = 0.36 + 0.08 * sin(uTime * 0.7 + p.x) + 0.6 * smoothstep(0.12, 0.03, crest) * step(0.25, q.y);
  } else if (variant == 3) { // a still pond, with drops falling here and there
    vec2 c = floor(p * 0.7);
    float when = fract(uTime * 0.23 + dotRandom(c));
    float away = length(fract(p * 0.7) - 0.35 - 0.3 * vec2(dotRandom(c + 7.0), dotRandom(c + 19.0)));
    v = 0.4 + 0.07 * net + 0.6 * (1.0 - when) * smoothstep(0.07, 0.02, abs(away - when * 0.5));
  }
  // Rings around the marble: a sine of the distance, running outward because
  // time is subtracted, and fading as each ring spreads over more water.
  float d = distance(p, uBall.xy);
  v += uIn.y * 0.4 * sin(d * 13.0 - uTime * 5.0) * exp(-d * 1.7);
  v -= uIn.y * uDepth.y * 0.5 * smoothstep(1.0, 0.2, d);
  return toned(4, 4.0, v, dotIndex);
}

vec3 lava(vec2 p, vec2 dotIndex) {
  // Noise warped by noise that drifts: slabs of crust slide and tear, and the
  // glow shows in the seams, where the noise passes through its middle value.
  float t = uTime * 0.11;
  vec2 warp = vec2(noise(p * 0.9 + vec2(t, 0.0)), noise(p * 0.9 + vec2(40.0, -t)));
  float h = noise(p * 1.35 + 2.2 * warp + vec2(t * 1.6, t * 0.7));
  float seam = 1.0 - smoothstep(0.0, 0.3, abs(h - 0.5));
  float pulse = 0.12 * sin(uTime * 0.8 + 6.0 * warp.x); // the glow breathes
  return toned(8, 5.0, seam * seam * 0.95 + pulse * seam + 0.06, dotIndex);
}

vec3 ground(int which, int variant, vec2 p, vec2 dotIndex) {
  if (which == 0) return sand(p, variant, dotIndex);
  if (which == 1) return water(p, variant, dotIndex);
  return lava(p, dotIndex);
}
`;
