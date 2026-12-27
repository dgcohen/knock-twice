// Sunlight, shadows and the chrome marble, as shader code.
//
// Shadows are found by RAY CASTING: walk from a spot along a line and see what is
// in the way. For that the shader needs to know the board, so the view hands it
// over as a tiny picture with one pixel per cell (uCells): 1 where something
// stands, 0 where it is flat. Positions are in cells, heights as well.

export const MAX_BLOCKS = 8; // sliding blocks are between cells, so they come apart
export const WALL_HEIGHT = 0.3;

export const LIGHT_GLSL = /* glsl */ `
uniform sampler2D uCells;
uniform vec4 uBoard;         // left, top, cell size, all in pixels
uniform vec3 uLight;         // arrow pointing at the sun: right, down, towards you
uniform float uLightPower;
uniform vec3 uTint;
uniform vec3 uBall;          // center x, y and radius
uniform vec3 uBlocks[${MAX_BLOCKS}]; // center x, y, and 1 if in use
uniform float uChunk;        // size of the shadow's coarse dots, in pixels
#define WALL ${WALL_HEIGHT.toFixed(2)}

vec2 toCells(vec2 pixel) {   // gl_FragCoord counts from the bottom, the board from the top
  return (vec2(pixel.x, uScreen.y - pixel.y) - uBoard.xy) / uBoard.z;
}
bool stands(vec2 p) {
  ivec2 c = ivec2(floor(p));
  ivec2 size = textureSize(uCells, 0);
  if (c.x < 0 || c.y < 0 || c.x >= size.x || c.y >= size.y) return false;
  return texelFetch(uCells, c, 0).r > 0.5;
}

// ORDERED DITHERING with a BAYER MATRIX. To show a gray of 40% with full dots
// only, compare it with a different threshold at each dot of a 4 x 4 tile:
//
//      0  8  2 10
//     12  4 14  6      dot on where gray > number / 16
//      3 11  1  9      Numbers close in value sit far apart, so any gray
//     15  7 13  5      comes out as an even sprinkle, not as clumps.
//
// The matrix builds itself: each 2 x 2 step repeats the pattern, one size finer.
float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a) + 1.0 / 32.0; }

// Is anything standing between p and p + d * end?
//
// GRID TRAVERSAL (DDA): don't creep along in tiny steps, which could slip past a
// corner. The line only enters a new cell where it crosses a grid line, and the
// next crossing in x and in y are both known exactly. Always jump to the nearer.
//
//     +-----+-----+-----+
//     |     |    _x--y  |      x: crosses an upright grid line
//     |   __x---- |  |  |      y: crosses a level one
//     | p-  |     |  |  |
//     +-----+-----+-----+
float blocked(vec2 p, vec2 d, float end) {
  vec2 inv = 1.0 / (abs(d) + 1e-5);
  vec2 cell = floor(p);
  vec2 way = vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0); // sign() would give 0 at noon
  vec2 next = (way * (cell - p) + max(way, 0.0)) * inv; // distance to first crossing
  for (int k = 0; k < 10; k++) {
    if (stands(cell + 0.5)) return 1.0;
    float t = min(next.x, next.y);
    if (t > end) break;
    if (next.x < next.y) { cell.x += way.x; next.x += inv.x; }
    else { cell.y += way.y; next.y += inv.y; }
  }
  // Blocks can be between cells. Same slab test as sweepCircleBox in math.js.
  for (int k = 0; k < ${MAX_BLOCKS}; k++) {
    if (uBlocks[k].z < 0.5) break;
    vec2 m = (uBlocks[k].xy - p) * way * inv;
    vec2 a = m - 0.5 * inv;
    vec2 b = m + 0.5 * inv;
    if (max(max(a.x, a.y), 0.0) < min(min(b.x, b.y), end)) return 1.0;
  }
  return 0.0;
}

// Things that stand: follow the light. It climbs by uLight.z each step, and above
// WALL nothing can be in the way, so the walk ends at  t = WALL / uLight.z
//
// PENUMBRA. The sun is a disc, not a point. Close to a wall all of it is hidden
// or none; farther out there is a strip from which you would see part of it:
//
//      sun  O                      full shadow | half shadow | light
//            \\   wall                ########## ::::::....
//             \\__|_|______________
//
// So ask three times, for the middle and two sides of the disc, and average.
// That softens the edge just as in nature: sharp at the wall, blurred at the tip.
float wallShade(vec2 p) {
  float end = WALL / uLight.z;
  vec2 side = 0.17 * vec2(-uLight.y, uLight.x);
  return (blocked(p, uLight.xy, end)
        + blocked(p, uLight.xy + side, end * 0.82)
        + blocked(p, uLight.xy - side, end * 1.18)) / 3.0;
}

// The marble's shadow: does the line to the sun pass through a ball? Find the
// point of the line closest to the center (the dot product gives how far along
// it is) and compare its distance with the radius, by PYTHAGORAS. Nobody has to
// say that the shadow is an oval, or that it stretches when the sun is low.
float ballShade(vec2 p) {
  if (uBall.z <= 0.0) return 0.0;
  vec3 m = vec3(uBall.xy - p, uBall.z);
  float along = dot(m, uLight);
  if (along <= 0.0) return 0.0;
  float miss = sqrt(max(dot(m, m) - along * along, 0.0)) / uBall.z;
  // The farther from the marble, the wider the blurred rim.
  float blur = 0.12 + 0.13 * length(m.xy) / uBall.z;
  return smoothstep(1.0 + blur * 0.4, 1.0 - blur, miss);
}

// BASIC CHROME. Real chrome mirrors a landscape, and the drawn kind is a recipe
// from old airbrush art and icons, using only how far up or down the surface
// faces:
//
//       ______
//     /  gray  \       sky, getting lighter towards the horizon
//    |  white   |
//    |##########|      the horizon: a hard jump from white to black
//    |   dark   |
//     \_ gray _/       the ground, getting lighter towards you
//
// The hard edge in the middle is the whole secret. With smooth shading alone the
// same ball looks like plastic.
//
// tube 0: a ball. Otherwise a ring, whose hole is that share of the radius.
vec3 chrome(vec2 local, float radius, float tube) {
  // One tone per pixel of the picture, eleven of them from center to rim on any
  // screen: fine enough for a crisp ball, coarse enough to still see the pixels.
  // They are fixed to the marble; fixed to the screen, its edge would crawl.
  float chunk = max(1.0, floor(radius / 11.0 + 0.4));
  vec2 dotIndex = floor(local / chunk);
  vec2 q = (dotIndex + 0.5) * chunk / radius;
  float far = min(length(q), 0.99);
  vec2 out2 = q / max(length(q), 1e-4);
  // SURFACE NORMAL: which way does the surface face here? On a ball, simply away
  // from the center. x and y are known, and x² + y² + z² = 1 gives the height z.
  float tilt = tube > 0.0 ? clamp((far - tube) / (1.0 - tube), 0.01, 0.99) * 2.0 - 1.0 : far;
  vec3 n = vec3(out2 * tilt, sqrt(1.0 - tilt * tilt));

  // The horizon sags a little at the sides, because the ball is round.
  float up = -n.y - 0.12 + 0.3 * n.x * n.x;
  float gray = up > 0.0 ? mix(1.0, 0.36, smoothstep(0.02, 0.72, up))
                        : mix(0.0, 0.84, smoothstep(0.06, 0.8, -up));

  // Few tones. Dithering softens every step, and too much of it blurs the bands
  // together. So only the last third of the way to the next tone is dithered,
  // and the rest stays flat: clear bands with a narrow ragged seam.
  const float TONES = 5.0;
  float step = gray * TONES;
  float seam = clamp((fract(step) - 0.33) * 3.0, 0.0, 1.0);
  gray = min((floor(step) + (seam > bayer4(dotIndex + 64.0) ? 1.0 : 0.0)) / TONES, 1.0);
  // The glint, on the sunny side: pure white with a hard edge, and not dithered.
  // One small sharp highlight does more for a polished look than any shading.
  if (dot(n, normalize(vec3(uLight.xy, 0.9))) > 0.972) gray = 1.0;
  return vec3(0.94, 0.97, 1.0) * gray * gray + 0.004; // squared: eyes see dark steps better
}
`;
