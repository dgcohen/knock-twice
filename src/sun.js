// Where is the sun? Pure astronomy, no drawing. The view turns the answer into
// shadows, a tint and the highlight on the marble.

import { clamp, smooth } from './math.js';

const RAD = Math.PI / 180;

// The board is a map with SOUTH AT THE TOP. North of the tropics the midday sun
// stands in the south, so here it shines from the top of the screen, as in most
// drawings, and shadows fall downward. Turning a map upside down swaps east and
// west as well, so the sun rises on the left and sets on the right.
const LATITUDE = 40;

// DECLINATION: the earth's axis leans by 23.44 degrees and keeps pointing the
// same way as we go around the sun. So the sun seems to climb and sink with the
// seasons, a cosine over the year, lowest ten days before New Year.
export const declination = (dayOfYear) =>
  -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365);

// SPHERICAL COORDINATES. The earth turns 15 degrees an hour. With latitude f,
// declination d and hour angle h (0 at noon), the arrow pointing at the sun is
//
//     up    = sin f sin d + cos f cos d cos h        up
//     north = cos f sin d - sin f cos d cos h         |   * sun
//     east  = -cos d sin h                            |  /
//                                                     | /  elevation
//                                                     |/_______ ground
//
// Its length is always 1, so `up` is also the sine of the elevation.
export function sunArrow(hour, season = 12) {
  const h = (hour - 12) * 15 * RAD;
  const f = LATITUDE * RAD;
  const d = season * RAD;
  const up = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(h);
  const north = Math.cos(f) * Math.sin(d) - Math.sin(f) * Math.cos(d) * Math.cos(h);
  const east = -Math.cos(d) * Math.sin(h);
  return { x: -east, y: north, z: up }; // screen: x right, y down, z towards you
}

// The light at one moment. By night a full moon takes over: it stands opposite
// the sun, so it is simply the sun twelve hours later in the opposite season.
export function lightAt(hour, season = 12) {
  let arrow = sunArrow(hour, season);
  const moon = arrow.z < 0;
  if (moon) arrow = sunArrow(hour + 12, -season);
  // Light fades in just above the horizon. Shadows therefore vanish before they
  // would jump from "away from the sun" to "away from the moon".
  const strength = smooth((arrow.z - 0.02) / 0.16) * (moon ? 0.5 : 1);

  // SHADOW LENGTH = height / tan(elevation). At sunset that grows without limit
  // and would paint the whole board, so for shadows the sun never sinks below
  // about 33 degrees. Shorten the flat part, then make the arrow length 1 again.
  const z = Math.max(arrow.z, 0.55);
  const flat = Math.hypot(arrow.x, arrow.y) || 1;
  const k = Math.sqrt(1 - z * z) / flat;

  // Low sun shines through more air, which scatters blue away: orange light.
  const low = moon ? 0 : 1 - smooth((arrow.z - 0.05) / 0.45);
  const night = moon ? 1 - 0.5 * smooth(0.2 - arrow.z) : 0;
  const tint = [
    1 - 0.1 * night,
    1 - 0.045 * low - 0.06 * night,
    1 - 0.13 * low - 0.005 * night,
  ];
  return { x: arrow.x * k, y: arrow.y * k, z, strength, tint, moon };
}

// "The day goes by": one day in four minutes of play, starting in the morning.
// Nights run three times as fast, because daylight is the interesting part.
export const DAY_SECONDS = 240;
export function hourAfter(seconds, start = 8) {
  const [dawn, dusk] = [5, 19];
  // Count the day in units where a night hour weighs a third of a day hour.
  const total = dusk - dawn + (24 - dusk + dawn) / 3;
  const u = (start - dawn + (seconds / DAY_SECONDS) * total) % total;
  return u < dusk - dawn ? dawn + u : (dusk + (u - (dusk - dawn)) * 3) % 24;
}

export function seasonToday(date) {
  const newYear = new Date(date.getFullYear(), 0, 1);
  return declination(clamp((date - newYear) / 864e5, 0, 366));
}
