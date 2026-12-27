// Large tiled textures for floors and walls, in the way old games did it: one
// small square picture, repeated over a whole room.
//
// Each picture is 16 x 16 and is written as a rule: given column x and row y,
// what tone is this pixel? 0 is the material itself, 1 darker, 2 lighter.
//
// MODULAR ARITHMETIC does nearly all of the work. x % 8 === 0 draws a line every
// eight pixels. Shifting x by half a brick in every other row, using the row
// number's remainder by 2, turns a grid into masonry:
//
//     |_____|_____|      row 0:  lines where  x % 16 = 0
//     |__|_____|__|      row 1:  lines where (x + 8) % 16 = 0
//
// Any rule made only of x % 16, x % 8, x % 4 ... repeats without a seam.

const SIZE = 16;
const odd = (n) => n & 1;
const half = (x, y) => odd(x + y); //      a checkerboard: the classic 50% dither
const thin = (x, y) => !(x & 1) && !(y & 1); // a quarter of the dots
// Scattered but fixed: looks random, comes out the same every time.
const speck = (x, y, n) => ((x * 73 + y * 151 + x * y * 37) % 97) % n === 0;
// Distance on a tile whose edges are joined, as on a ring: never more than half.
const ring = (a, n) => Math.min(a % n, n - (a % n));

export const FLOORS = {
  // Uneven slabs, a lit edge under each joint.
  flagstones: (x, y) => {
    const low = y >= 9;
    const joint = y === 0 || y === 9 || (low ? x === 5 || x === 13 : x === 0 || x === 10);
    if (joint) return 1;
    return y === 1 || y === 10 || (low ? x === 6 || x === 14 : x === 1 || x === 11) ? 2 : 0;
  },
  // Four boards one way, four the other.
  parquet: (x, y) => {
    const turn = odd((x >> 3) + (y >> 3));
    const [a, b] = turn ? [x, y] : [y, x];
    return a % 4 === 0 || b % 8 === 0 ? 1 : a % 4 === 1 && speck(x, y, 3) ? 2 : 0;
  },
  checkers: (x, y) => (odd((x >> 3) + (y >> 3)) ? +half(x, y) : x % 8 === 0 || y % 8 === 0 ? 2 : 0),
  planks: (x, y) => {
    if (y % 8 === 0) return 1;
    if (x === (y < 8 ? 3 : 11)) return 1;
    return y % 8 === 1 ? 2 : (y % 8 === 4 && x % 7 < 4) || (y % 8 === 6 && x % 9 > 5) ? +odd(x) : 0;
  },
  cobbles: (x, y) => {
    const cx = (x + (y >> 3) * 4) % 8 - 3.5;
    const cy = y % 8 - 3.5;
    const d = Math.hypot(cx, cy);
    return d > 3.9 ? 1 : d > 2.4 && cx + cy < -2 ? 2 : 0;
  },
  // Honeycomb: a roof shape, then two upright sides, then the same half a cell on.
  hexagons: (x, y) => {
    const across = (x + (y >> 3) * 8) % 16;
    const a = Math.abs(across - 7.5);
    const row = y % 8;
    return row < 4 ? +(Math.floor(a / 2) === row) : +(across === 0 || across === 15);
  },
  terrazzo: (x, y) => (speck(x >> 1, y, 7) ? 1 : speck(x, (y + 5) >> 1, 9) ? 2 : 0),
  carpet: (x, y) => {
    const d = ring(x, 16) + ring(y, 16);
    return d === 8 ? 1 : d === 4 || d === 12 ? 2 : d < 3 ? 1 : d > 8 && thin(x, y) ? 1 : 0;
  },
  mosaic: (x, y) => (x % 4 === 0 || y % 4 === 0 ? 1 : speck(x >> 2, (y >> 2) + 3, 3) ? 2 : speck((x >> 2) + 5, y >> 2, 4) ? +half(x, y) : 0),
  // Big tiles with cut corners, and small dark ones set in the gaps.
  octagons: (x, y) => {
    const d = ring(x, 16) + ring(y, 16);
    return d < 4 ? 1 : d === 4 ? 2 : x === 0 || y === 0 ? 1 : 0;
  },
  lawn: (x, y) => {
    const [a, b] = [(x + (y >> 3) * 4) % 8, y % 8];
    return (b === 3 && (a === 1 || a === 5)) || (b === 4 && (a === 2 || a === 4)) || (b === 5 && a === 3) ? 1 : b === 2 && a === 6 ? 2 : 0;
  },
  // Raked gravel: wavy furrows.
  gravel: (x, y) => {
    const wave = (y + Math.round(1.5 * Math.sin((x * Math.PI) / 8)) + 16) % 4;
    return wave === 0 ? 1 : wave === 1 ? 2 * odd(x) : 0;
  },
};

export const WALLS = {
  bricks: (x, y) => {
    const across = (x + (y >> 3) * 8) % 16;
    return y % 8 === 7 || across === 15 ? 1 : y % 8 === 0 || across === 0 ? 2 : speck(x, y, 11) ? 1 : 0;
  },
  // One big squared stone, lit from above.
  ashlar: (x, y) => (y === 15 || x === 15 ? 1 : y === 0 || x === 0 ? 2 : y === 14 || x === 14 ? +half(x, y) : speck(x, y, 13) ? 1 : 0),
  rubble: (x, y) => {
    // VORONOI CELLS: scatter some points and give each pixel to the nearest.
    // Where the two nearest are about equally far, there is a joint. The same
    // rule shapes dried mud, giraffe spots and soap foam.
    const points = [[2, 3], [9, 1], [14, 6], [5, 9], [11, 11], [1, 14]];
    const d = points.map(([a, b]) => Math.hypot(ring(Math.abs(x - a), 16), ring(Math.abs(y - b), 16))).sort((a, b) => a - b);
    return d[1] - d[0] < 1.1 ? 1 : d[0] < 1.6 ? 2 : 0;
  },
  boards: (x, y) => {
    if (x % 8 === 7) return 1;
    if (x % 8 === 0) return 2;
    return (x % 8 === 3 && (y === 2 || y === 10)) || (x % 8 === 5 && y % 5 < 3 && odd(y)) ? 1 : 0;
  },
  // Round logs: light on top, darker below, dithered in between.
  logs: (x, y) => [2, 2, 0, 0, 0, +half(x, y), 1, 1][y % 8] || (y % 8 === 1 ? 2 : 0),
  // Rounded shingles: each row's shadow follows the arc of a circle.
  shingles: (x, y) => {
    const across = ((x + (y >> 3) * 4) % 8) - 3.5;
    const row = y % 8;
    return Math.hypot(across, Math.max(row - 2, 0)) > 4.3 ? 1 : row === 0 || (row === 1 && Math.abs(across) < 3) ? 2 : 0;
  },
  // Riveted plates.
  plates: (x, y) => {
    if (x === 15 || y === 15) return 1;
    if (x === 0 || y === 0) return 2;
    const [a, b] = [ring(x + 1, 16), ring(y + 1, 16)];
    return a >= 3 && a <= 4 && b >= 3 && b <= 4 ? (a === 3 && b === 3 ? 2 : 1) : 0;
  },
  wattle: (x, y) => {
    const over = odd((x >> 2) + (y >> 2));
    const [a, b] = over ? [y % 4, x % 4] : [x % 4, y % 4];
    return a === 3 ? 1 : a === 0 ? 2 : b === 0 ? 1 : 0;
  },
  bamboo: (x, y) => {
    const node = (y + (x >> 2) * 5) % 16;
    return node === 0 ? 1 : node === 1 ? 2 : x % 4 === 3 ? 1 : x % 4 === 0 ? 2 : 0;
  },
  // Glazed tiles with a pointed star.
  glazed: (x, y) => {
    const [a, b] = [Math.abs(x - 7.5), Math.abs(y - 7.5)];
    if (x === 15 || y === 15) return 1;
    return a + b < 3 ? 2 : a + b < 8 && Math.min(a, b) < 2 ? 1 : a + b > 12 ? +half(x, y) : 0;
  },
};

const ALL = [...Object.values(FLOORS), ...Object.values(WALLS)];
export const FLOOR_COUNT = Object.keys(FLOORS).length;
export const WALL_COUNT = Object.keys(WALLS).length;

// Every picture below the last, one strip 16 wide, for the shader. Floors first.
export function tileTable() {
  const data = new Float32Array(ALL.length * SIZE * SIZE);
  ALL.forEach((rule, k) => {
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) data[(k * SIZE + y) * SIZE + x] = Number(rule(x, y));
  });
  return { data, width: SIZE, height: ALL.length * SIZE };
}

export const TILE_GLSL = /* glsl */ `
uniform sampler2D uTiles;
uniform float uTilePx;     // size of one tile pixel; 16 of them make about one cell
uniform float uTileStrength;

vec3 tiled(vec3 color, vec2 pixel, int which, float darkest, float lightest) {
  // Measured from the board's corner, so the pattern runs on from cell to cell.
  vec2 p = floor(vec2(pixel.x - uBoard.x, uScreen.y - pixel.y - uBoard.y) / uTilePx);
  ivec2 at = ivec2(mod(p, ${SIZE}.0));
  float tone = texelFetch(uTiles, ivec2(at.x, which * ${SIZE} + at.y), 0).r;
  vec3 other = tone > 1.5 ? mix(color, vec3(1.0), lightest) : tone > 0.5 ? color * darkest : color;
  return mix(color, other, uTileStrength);
}
`;
