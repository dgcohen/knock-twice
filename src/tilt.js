// Steering by tilting the phone or tablet. Pure math: the app (app/App.js) sends
// which way is down, and this says how hard to push the marble.

import { TILT } from './config.js';
import { limit } from './math.js';

const DEG = 180 / Math.PI;

// How far the screen leans, in degrees. `down` is gravity as the device feels it:
// x to its right edge, y to its top edge, z out of the glass. `turn` is how far
// the picture is turned on the device (0, 90, 180 or 270), because "right" on the
// screen is a different edge in landscape.
export function lean([x, y, z], turn) {
  const c = Math.cos(turn / DEG);
  const s = Math.sin(turn / DEG);
  const right = x * c - y * s;
  const up = x * s + y * c;
  return {
    side: Math.asin(right / Math.hypot(x, y, z)) * DEG, // right edge down: positive
    front: Math.atan2(-up, -z) * DEG, //                   bottom edge down: positive
  };
}

// The push, as [ax, ay] of at most length 1. `rest` is the lean that counts as level.
export function tiltPush(now, rest, power) {
  // Angles run in a circle: 179 and -179 degrees are 2 apart, not 358.
  const front = ((now.front - rest.front + 540) % 360) - 180;
  const side = now.side - rest.side;
  const size = Math.hypot(side, front);
  // Hands are never quite still, so the first degree does nothing. Counting from
  // the end of it, not from zero, lets the push begin softly.
  if (size <= TILT.still) return [0, 0];
  const k = ((size - TILT.still) / size / (TILT.full - TILT.still)) * power;
  return limit(side * k, front * k, 1);
}
