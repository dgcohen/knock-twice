// Draws every shape in the game with ONE draw call.
//
// INSTANCED DRAWING: the graphics card gets a single square plus a table with
// one row per shape (where, how big, which color, which kind). It stamps the
// square once per row. Making a separate mesh for each of some 500 shapes would
// cost 500 round trips between processor and graphics card per frame.
//
// Rows are painted in order, so later rows cover earlier ones. That is the
// whole layering system: add the floor first and the marble last.

import {
  BufferAttribute, Camera, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, RedFormat, ShaderMaterial, Vector2, Vector3, Vector4,
} from 'three';
import { EMBER, GROUND_TONES } from './colors.js';
import { GROUND_GLSL } from './ground.js';
import { HAZARD_GLSL } from './hazards.js';
import { LIGHT_GLSL, MAX_BLOCKS } from './light.js';
import { TEXTURE_GLSL } from './patterns.js';
import { TILE_GLSL, tileTable } from './tiles.js';
import { MOTION_GLSL } from './motions.js';

export const KIND = {
  page: 0, flat: 1, box: 2, disc: 3, ring: 4, dissolve: 5, symbol: 6, shell: 7,
  chevron: 8, crack: 9, frame: 12,
  shade: 13, metal: 14, triangle: 15, ground: 16, bridge: 17, tile: 18, hazard: 19,
};
const DEFINES = Object.entries(KIND).map(([k, v]) => `const int ${k.toUpperCase()} = ${v};`).join('\n');

const vertexShader = /* glsl */ `
attribute vec4 aRect;    // center x, y and width, height in screen pixels
attribute vec4 aColor;
attribute vec4 aInfo;    // kind, rotation, and two free numbers
uniform vec2 uScreen;
varying vec2 vLocal;     // pixels from the shape's center, before rotation
varying vec2 vHalf;
varying vec4 vColor;
varying float vExtra;
varying float vPhase;
flat varying int vKind;

void main() {
  vHalf = aRect.zw * 0.5;
  vLocal = position.xy * aRect.zw;
  // ROTATION MATRIX: turning by angle a sends (x, y) to
  //   (x cos a - y sin a,  x sin a + y cos a)
  float c = cos(aInfo.y), s = sin(aInfo.y);
  vec2 p = aRect.xy + mat2(c, s, -s, c) * vLocal;
  // Pixels (0..width, y down) to clip space (-1..1, y up).
  gl_Position = vec4(p.x / uScreen.x * 2.0 - 1.0, 1.0 - p.y / uScreen.y * 2.0, 0.0, 1.0);
  vColor = aColor;
  vKind = int(aInfo.x + 0.5);
  vExtra = aInfo.z;
  vPhase = aInfo.w;
}`;

// SIGNED DISTANCE FUNCTIONS: for any pixel, how far is it from the outline?
// Negative means inside. With a distance in hand, smooth edges, borders and
// rings each take one line, and shapes stay sharp at every size. Textures or
// polygon meshes would blur or show corners when scaled.
const fragmentShader = /* glsl */ `
${DEFINES}
uniform float uPx;       // screen pixels per CSS pixel
uniform float uGrid;
uniform float uDissolveDot;
uniform vec3 uEmber;
uniform vec2 uScreen;
varying vec2 vLocal;
varying vec2 vHalf;
varying vec4 vColor;
varying float vExtra;
varying float vPhase;
flat varying int vKind;
${TEXTURE_GLSL}
${LIGHT_GLSL}

// 1 inside, 0 outside, blended over the one pixel that the edge crosses.
float cover(float d) { return clamp(0.5 - d, 0.0, 1.0); }

// A triangle pointing up. Mirroring with abs() leaves one slanted side to measure.
float sdTriangle(vec2 p, float r) {
  return max(abs(p.x) * 0.866 - p.y * 0.5, p.y) - r * 0.5;
}

// A random number from 0 to 1 for each dot, always the same for the same dot.
// Multiplying by large odd numbers and folding high bits onto low ones mixes
// whole numbers so well that neighbors end up unrelated.
float dotRandom(vec2 cell) {
  uvec2 v = uvec2(ivec2(cell) + 32768);
  uint h = v.x * 1597334677u ^ v.y * 3812015801u;
  h = (h ^ (h >> 15)) * 2246822519u;
  h = (h ^ (h >> 13)) * 3266489917u;
  h ^= h >> 16;
  return float(h) / 4294967295.0;
}

${TILE_GLSL}
${MOTION_GLSL}
${GROUND_GLSL}
${HAZARD_GLSL}
void main() {
  vec3 color = vColor.rgb;
  float alpha = vColor.a;
  vec2 pixel = gl_FragCoord.xy;
  vec2 fromEdge = vHalf - abs(vLocal);
  float edge = min(fromEdge.x, fromEdge.y);
  float line = max(1.0, floor(uPx + 0.5));

  if (vKind == PAGE) {
    // Uniform fine dots across the whole page: one in every 4 x 4 square.
    vec2 m = mod(floor(pixel / line), 4.0);
    color = mix(color * uTint, vec3(0.0), (m.x == 0.0 && m.y == 0.0) ? uGrid * 1.6 : 0.0);
  } else if (vKind == FLAT) {
    color = mix(color, textured(color, pixel), vExtra);
  } else if (vKind == BOX) {
    // Edges sit on whole pixels, so no smoothing: a crisp line, not a gray one.
    // Wall blocks carry a tile picture (vExtra: which one, plus 1). It takes the
    // place of the fine dots: two patterns on top of each other only make noise.
    color = edge < line ? color * 0.32
      : vExtra > 0.5 ? tiled(color, pixel, int(vExtra - 0.5), 0.42, 0.3) : textured(color, pixel);
  } else if (vKind == FRAME) {
    if (edge > line * vExtra) discard;
  } else if (vKind == SHELL) {
    // A closed stone: four petals meeting at the center.
    float seam = abs(abs(vLocal.x) - abs(vLocal.y)) * 0.7071;
    float petal = max(abs(vLocal.x), abs(vLocal.y)) / vHalf.x;
    float ring = abs(petal - 0.55) * vHalf.x;
    bool side = abs(vLocal.x) > abs(vLocal.y);
    color *= side ? 0.8 : 1.0;
    color = textured(color, pixel);
    if (seam < line * 0.75 && petal > 0.2) color *= 0.35;
    if (max(abs(vLocal.x), abs(vLocal.y)) < vHalf.x * 0.2) color *= 0.35;
    if (edge < line) color = vColor.rgb * 0.12;
  } else if (vKind == DISC) {
    alpha *= cover(length(vLocal) - vHalf.x + 1.0);
  } else if (vKind == RING) {
    float w = vExtra;
    alpha *= cover(abs(length(vLocal) - vHalf.x + w * 0.5 + 1.0) - w * 0.5);
  } else if (vKind == DISSOLVE) {
    // RANDOM THRESHOLD: every dot draws a number from 0 to 1 once and vanishes
    // when progress passes it. The numbers are spread evenly, so after a third
    // of the time a third of the dots are gone: the block thins out steadily.
    //
    //   dot numbers   .1 .7 .4        progress .5     .  #  .
    //                 .9 .2 .6   -->                  #  .  #
    //
    // Drawing fresh random numbers each frame would only make static, because
    // dots would keep coming back. The usual fade (more and more transparent)
    // would need in-between tones, which a black-and-white Mac did not have.
    float progress = fract(vExtra);
    int symbol = int(vExtra) - 1; // -1: a plain block
    if (dotRandom(floor(pixel / uDissolveDot)) < progress) discard;
    color = edge < line ? color * 0.32 : textured(color, pixel);
    if (symbol >= 0) color *= 1.0 - motion(symbol, vLocal, vHalf.x, vPhase);
  } else if (vKind == SYMBOL) {
    alpha *= motion(int(vExtra + 0.5), vLocal, vHalf.x, vPhase);
  } else if (vKind == TRIANGLE) {
    alpha *= cover(sdTriangle(vLocal, vHalf.x));
  } else if (vKind == CHEVRON) {
    // ">" repeated: shift y sideways by |y| and stripes bend into arrows.
    float s = vHalf.x;
    float x = mod(vLocal.x + abs(vLocal.y) - vExtra * s + 100.0 * s, s) - s * 0.5;
    alpha *= cover(abs(x) - s * 0.09);
  } else if (vKind == CRACK) {
    // A TRIANGLE WAVE zigzags; two of different length look irregular.
    vec2 p = vLocal / vHalf.x;
    float zig = abs(fract(p.y * 1.3 + 0.2) - 0.5) * 0.7 - 0.17 + abs(fract(p.y * 2.9) - 0.5) * 0.3 - 0.07;
    float side = p.y > 0.0 ? abs(p.x - p.y * 0.8 - 0.05) : abs(p.x - p.y * 0.7);
    float d = min(abs(p.x - zig), max(side, 0.12 - p.x)) * vHalf.x;
    alpha *= cover(d - line * 0.8) * step(line * 2.0, edge);
  } else if (vKind == SHADE) {
    // Half the dots of a checkerboard, so floor and shadow both stay visible.
    // One answer per coarse dot gives shadows their stepped lo-fi edge.
    vec2 dotIndex = floor(pixel / uChunk);
    vec2 p = toCells((dotIndex + 0.5) * uChunk);
    vec2 own = toCells(pixel);
    // Where a coarse dot straddles two cells, its center may lie under a wall
    // that this pixel is only next to. Then the pixel answers for itself.
    if (floor(p) != floor(own)) p = own;
    float dark = max(wallShade(p), ballShade(p)) * uLightPower;
    if (dark * 0.5 < bayer4(dotIndex)) discard;
  } else if (vKind == GROUND) {
    vec2 dotIndex = floor(pixel / uChunk);
    int which = int(vExtra + 0.5); // kind + 3 * variant
    color = ground(which % 3, which / 3, toCells((dotIndex + 0.5) * uChunk), dotIndex);
  } else if (vKind == TILE) {
    // Floors stay pale and low in contrast: the marble and its shadow come first.
    color = tiled(color, pixel, int(vExtra + 0.5), 0.74, 0.5) * uTint;
  } else if (vKind == BRIDGE) {
    // Planks over lava, eaten away dot by dot. vExtra: how much is gone. While it
    // burns (vPhase 1), the dots next in line glow like the edge of burning
    // paper. Left alone it goes dark, and keeps the holes it has.
    float left = dotRandom(floor(pixel / uDissolveDot)) - vExtra;
    if (left < 0.0) discard;
    bool gap = abs(vLocal.y) < line * 0.75;
    color = edge < line || gap ? color * 0.32 : textured(color, pixel);
    if (vPhase > 0.5 && left < 0.13) color = uEmber;
  } else if (vKind == HAZARD) {
    vec2 dotIndex = floor(pixel / uChunk);
    vec2 p = toCells((dotIndex + 0.5) * uChunk);
    int which = int(vExtra + 0.5);
    if (which == 0) color = coals(p, dotIndex);
    else if (which == 1) color = glass(p, edge, line, dotIndex);
    else if (which == 2) {
      if (whirl((floor(vLocal / uChunk) + 0.5) * uChunk / vHalf.x, vPhase) <= bayer4(dotIndex)) discard;
    } else if (wind(vLocal / (2.0 * vHalf.x) + 0.5) < 0.5) discard;
  } else if (vKind == METAL) {
    float d = length(vLocal);
    float r = vHalf.x - 1.0;
    float hole = vExtra * r;
    alpha *= cover(max(d - r, hole - d));
    bool rim = d > r - max(1.0, 0.9 * uPx) || (hole > 0.0 && d < hole + uPx);
    bool black = vColor.r > 0.5; // plain black instead of chrome
    color = rim || black ? vec3(0.004) : chrome(vLocal, r, vExtra);
    // Going under: the ground closes over the marble from below, up to a
    // wavering line. vPhase: whole part 1 sand or 2 water, fraction how deep.
    if (vPhase >= 1.0) {
      float deep = fract(vPhase);
      vec2 dotIndex = floor(pixel / uChunk);
      vec2 q = (floor(vLocal / uChunk) + 0.5) * uChunk;
      float level = r * (1.15 - 2.2 * deep) + r * 0.09 * sin(q.x / r * 4.0 + uTime * 3.0);
      if (q.y > level) {
        int which = int(vPhase) - 1;
        vec3 over = ground(which, int(uVariant + 0.5), toCells((dotIndex + 0.5) * uChunk), dotIndex);
        // You see through water a little, but not through sand.
        color = which == 1 ? mix(color, over, 0.68) : over;
        if (q.y < level + uChunk * 1.5) color = which == 1 ? uTones[7] : uTones[0]; // its edge
      }
    }
  }

  if (alpha <= 0.0) discard;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}`;

// A table of numbers for the shader, dressed up as a picture. DataTexture reads
// the nearest pixel by default, so nothing gets blended.
function numbers(data, width, height) {
  const t = new DataTexture(data, width, height, RedFormat, FloatType);
  t.needsUpdate = true;
  return t;
}

const FLOATS = { aRect: 4, aColor: 4, aInfo: 4 };

export class Shapes {
  constructor(scene, capacity = 2048) {
    this.geometry = new InstancedBufferGeometry();
    this.geometry.setAttribute('position', new BufferAttribute(
      new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    this.geometry.setIndex([0, 2, 1, 0, 3, 2]);
    this.uniforms = {
      uScreen: { value: new Vector2(1, 1) },
      uPx: { value: 1 }, uGrid: { value: 0.1 }, uDissolveDot: { value: 2 },
      uCells: { value: null }, uTiles: { value: null }, uTilePx: { value: 4 }, uTileStrength: { value: 0 },
      uVariant: { value: 0 }, uBoard: { value: new Vector4() },
      uLight: { value: new Vector3(0, 0, 1) }, uLightPower: { value: 0 }, uTint: { value: new Vector3(1, 1, 1) },
      uBall: { value: new Vector3() }, uChunk: { value: 2 }, uTime: { value: 0 }, uDepth: { value: new Vector2() }, uIn: { value: new Vector2() },
      uTones: { value: GROUND_TONES }, uEmber: { value: EMBER },
      uBlocks: { value: Array.from({ length: MAX_BLOCKS }, () => new Vector3()) },
      uTexture: { value: 0 }, uDot: { value: 1 }, uStrength: { value: 0.25 },
    };
    this.material = new ShaderMaterial({
      vertexShader, fragmentShader, uniforms: this.uniforms,
      transparent: true, depthTest: false, depthWrite: false,
    });
    const table = tileTable();
    this.uniforms.uTiles.value = numbers(table.data, table.width, table.height);
    this.reserve(capacity);
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false; // the shader places things, three.js can't know where
    scene.add(mesh);
    this.camera = new Camera(); // unused by the shader, but render() wants one
  }

  reserve(capacity) {
    this.capacity = capacity;
    this.geometry.dispose(); // let go of the old, smaller table
    for (const [name, size] of Object.entries(FLOATS)) {
      const old = this[name]?.array;
      this[name] = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      this[name].setUsage(DynamicDrawUsage);
      if (old) this[name].array.set(old);
      this.geometry.setAttribute(name, this[name]);
    }
  }

  // The board as one pixel per cell, for shadows.
  setCells(data, cols, rows) {
    const { uCells } = this.uniforms;
    if (uCells.value?.image.width !== cols || uCells.value.image.height !== rows) {
      uCells.value?.dispose();
      uCells.value = numbers(data, cols, rows);
    }
    uCells.value.image.data = data;
    uCells.value.needsUpdate = true;
  }

  begin() {
    this.count = 0;
  }

  add(kind, x, y, w, h, color, { alpha = 1, turn = 0, extra = 0, phase = 0 } = {}) {
    if (this.count === this.capacity) this.reserve(this.capacity * 2);
    const n = this.count++;
    this.aRect.array.set([x, y, w, h], n * 4);
    this.aColor.array.set([color.r, color.g, color.b, alpha], n * 4);
    this.aInfo.array.set([kind, turn, extra, phase], n * 4);
  }

  // A rectangle given by its edges, each snapped to a whole pixel. Neighbors
  // share the same rounded edge, so there are never gaps or double lines.
  box(kind, x0, y0, x1, y1, color, options) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    if (x1 > x0 && y1 > y0)
      this.add(kind, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, color, options);
  }

  end() {
    this.geometry.instanceCount = this.count;
    for (const name of Object.keys(FLOATS)) {
      this[name].clearUpdateRanges();
      this[name].addUpdateRange(0, this.count * FLOATS[name]);
      this[name].needsUpdate = true;
    }
  }
}
