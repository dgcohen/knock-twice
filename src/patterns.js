// The fine texture that every solid piece shares, as shader code.
//
// ORDERED DITHERING: old Macs had few grays, so they mixed them from dots in a
// fixed grid. The whole trick is MODULAR ARITHMETIC: mod(x, 2) runs 0 1 0 1 ...
// across the pixels, so "column is even and row is even" picks one pixel in
// every 2 x 2 square:
//
//     # . # .      one dot, then a gap exactly one dot wide
//     . . . .      p = floor(pixel / dotSize)
//     # . # .      dot when mod(p.x, 2) = 0 and mod(p.y, 2) = 0
//     . . . .
//
// Dots are measured in whole screen pixels. A size like 1.3 pixels would beat
// against the pixel grid and show up as broad wavy stripes (moiré).

export const TEXTURES = {
  dots: 'Dots',
  checker: 'Checker',
  lines: 'Lines',
  weave: 'Weave',
  none: 'None',
};
export const textureId = (name) => Object.keys(TEXTURES).indexOf(name);

export const TEXTURE_GLSL = /* glsl */ `
uniform int uTexture;
uniform float uDot;       // dot size in screen pixels
uniform float uStrength;

float texturePattern(vec2 pixel) {
  vec2 p = floor(pixel / uDot);
  vec2 m = mod(p, 2.0);
  if (uTexture == 0) return (m.x == 0.0 && m.y == 0.0) ? 1.0 : 0.0;
  if (uTexture == 1) return m.x == m.y ? 0.6 : 0.0;
  if (uTexture == 2) return m.y == 0.0 ? 0.6 : 0.0;
  if (uTexture == 3) {
    vec2 w = mod(p, 4.0);
    return (w.x < 2.0) == (w.y < 2.0) ? m.x * 0.7 : m.y * 0.7;
  }
  return 0.0;
}
vec3 textured(vec3 color, vec2 pixel) {
  return mix(color, color * 0.18, texturePattern(pixel) * uStrength);
}
`;
