// Colors are mixed in OKLCH, which describes a color the way people do:
//   L  lightness 0..1      C  chroma, how strong     H  hue, an angle in degrees
//
// Why not HSL? Its "lightness" is only arithmetic: HSL yellow at 50% glares and
// HSL blue at 50% is almost black. In OKLCH equal L really looks equally light,
// so we can vary the hue freely and no brick jumps out by accident.

import { Color } from 'three';

// OKLCH -> OKLab -> linear RGB.
// Hue and chroma are POLAR coordinates; a = C cos H, b = C sin H turns them
// into ordinary x, y. The two matrices are Björn Ottosson's published OKLab
// constants (bottosson.github.io/posts/oklab). The cube in the middle undoes
// the roughly cube-root way in which eyes respond to light.
export function oklchToLinear(L, C, H) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

// three.js keeps colors in linear light and converts for the screen once, at
// the end of the shader. So we hand it linear numbers and never convert twice.
export const oklch = (L, C, H) => new Color().setRGB(...oklchToLinear(L, C, H));

// How different do two colors look? Straight-line distance in OKLab.
export function difference([L1, C1, H1], [L2, C2, H2]) {
  const r = Math.PI / 180;
  return Math.hypot(
    L1 - L2,
    C1 * Math.cos(H1 * r) - C2 * Math.cos(H2 * r),
    C1 * Math.sin(H1 * r) - C2 * Math.sin(H2 * r),
  );
}

export const PALETTES = {
  earth: {
    label: 'Earth',
    walls: [
      [0.61, 0.105, 38], // clay
      [0.73, 0.105, 82], // ochre
      [0.69, 0.065, 140], // sage
      [0.57, 0.07, 195], // teal
      [0.55, 0.06, 250], // slate
      [0.62, 0.075, 330], // mauve
      [0.53, 0.08, 60], // umber
      [0.74, 0.065, 55], // sand
      [0.54, 0.075, 125], // olive
      [0.7, 0.06, 215], // rain
      [0.56, 0.09, 15], // brick rose
      [0.71, 0.06, 300], // heather
    ],
  },
  coast: {
    label: 'Coast',
    walls: [
      [0.56, 0.08, 230], [0.72, 0.06, 200], [0.64, 0.07, 170], [0.74, 0.07, 95],
      [0.52, 0.07, 265], [0.7, 0.07, 45], [0.6, 0.08, 150], [0.62, 0.06, 285],
      [0.75, 0.06, 235], [0.55, 0.08, 190],
    ],
  },
  orchard: {
    label: 'Orchard',
    walls: [
      [0.58, 0.12, 25], [0.75, 0.11, 90], [0.6, 0.1, 130], [0.52, 0.09, 350],
      [0.71, 0.1, 60], [0.55, 0.08, 155], [0.67, 0.09, 5], [0.72, 0.08, 115],
      [0.51, 0.08, 45], [0.64, 0.07, 310],
    ],
  },
  stone: {
    label: 'Quiet stone',
    walls: [
      [0.52, 0.02, 60], [0.6, 0.025, 90], [0.68, 0.02, 40], [0.75, 0.02, 100],
      [0.56, 0.02, 240], [0.64, 0.02, 200], [0.72, 0.02, 280], [0.5, 0.02, 320],
    ],
  },
};

// One color per symbol, well apart in hue. Each symbol also has its own shape
// and its own note, so nobody has to tell the pairs apart by color alone.
export const SYMBOL_COLORS = [
  [0.63, 0.12, 30], [0.76, 0.12, 88], [0.66, 0.1, 145], [0.63, 0.09, 195],
  [0.6, 0.1, 250], [0.64, 0.1, 305], [0.7, 0.09, 350], [0.72, 0.08, 120],
];
export const GROUP_COLORS = [null, [0.62, 0.12, 40], [0.6, 0.09, 200], [0.6, 0.1, 320]];

export const INK = oklch(0, 0, 0);
// Shadows outdoors are a little blue: the sun can't reach them, the sky can.
export const SHADOW = oklch(0.2, 0.045, 275);
export const PAGE = new Color('#ececea');
export const SHELL = oklch(0.965, 0.006, 95);
export const PIT = oklch(0.4, 0.018, 60);
export const PIT_EDGE = oklch(0.27, 0.015, 60);
// Moving grounds, each from dark to light: four tones of sand, four of water, and
// five of lava, from cold crust to bright glow.
export const GROUND_TONES = [
  oklch(0.71, 0.075, 74), oklch(0.79, 0.075, 80), oklch(0.85, 0.065, 84), oklch(0.9, 0.05, 88),
  oklch(0.66, 0.07, 228), oklch(0.76, 0.062, 224), oklch(0.84, 0.048, 220), oklch(0.94, 0.022, 215),
  oklch(0.25, 0.03, 30), oklch(0.36, 0.085, 30), oklch(0.52, 0.155, 33), oklch(0.68, 0.165, 50), oklch(0.85, 0.14, 85),
];
export const EMBER = oklch(0.72, 0.17, 50);
export const GLASS = oklch(0.86, 0.045, 205);
export const BREEZE = oklch(0.9, 0.025, 235); // the floor where the wind blows
export const RUBBER = oklch(0.6, 0.17, 5);
export const SLOPE = oklch(0.88, 0.014, 120);
export const PLANK = oklch(0.84, 0.03, 75);
export const WOOD = oklch(0.7, 0.085, 70);
export const LODE = [null, oklch(0.52, 0.1, 25), oklch(0.52, 0.08, 245)];

// GRAPH COLORING. Bricks are the points of a graph, and two bricks that touch
// are joined by a line. Go through them in order and give each one a palette
// color that differs clearly from the neighbors already colored. Trying the
// candidates in a shuffled order keeps the wall varied; pure random picks would
// put twins side by side every few bricks.
export function colorBricks(count, neighbors, walls, random) {
  const chosen = Array(count).fill(null);
  for (let i = 0; i < count; i++) {
    const near = neighbors[i].map((j) => chosen[j]).filter(Boolean);
    const gap = (c) => Math.min(1, ...near.map((n) => difference(c, n)));
    const options = walls.map((c) => [Math.min(gap(c), 0.13) + random() * 0.02, c]);
    options.sort((a, b) => b[0] - a[0]);
    chosen[i] = options[0][1];
  }
  return chosen;
}
