// Which pitches exist, and how far off them we play. Every pitched sound in the
// game goes through here, so whatever the marble hits, it stays in one scale.

import { golden, semitone } from './math.js';

// C DORIAN: C D Eb F G A Bb. A minor scale with a raised sixth, the A. Its steps
// read the same forwards and backwards (2 1 2 2 2 1 2 semitones), which is part of
// why it sounds neither sad nor cheerful.
//
// As frequency RATIOS within one octave: n semitones are a factor of 2^(n/12).
const RATIOS = [0, 2, 3, 5, 7, 9, 10].map((n) => 2 ** (n / 12));
const ROOT = semitone(-9); // middle C, nine semitones below the A of 440 Hz

// Scale steps that sound well together: root, fifth, octave, and then the third
// and fifth above it. Shifted along the scale they always stay inside it.
export const CHORD = [0, 4, 7, 9, 11];

// Step 0 is the root, step 1 the next note up; past the end it wraps into the
// next octave. MODULO finds the note, the whole part of the division its octave.
// The extra "+ size) % size" keeps the answer positive for steps below the root,
// where JavaScript's % would give a negative one.
export function note(step) {
  const size = RATIOS.length;
  return ROOT * RATIOS[((step % size) + size) % size] * 2 ** Math.floor(step / size);
}

// QUANTIZING: the scale step nearest to any frequency. "Near" must be measured
// in ratios, because that is how ears measure: 110 is as far below 220 as 440
// is above it. The logarithm turns ratios into plain distances.
export function nearest(freq) {
  const start = Math.floor(Math.log2(freq / ROOT)) * RATIOS.length;
  let best = start;
  const off = (step) => Math.abs(Math.log2(freq / note(step)));
  for (let s = start; s <= start + RATIOS.length; s++) if (off(s) < off(best)) best = s;
  return best;
}

// CENTS divide a semitone into 100 equal ratios: 1 cent = 2^(1/1200). Most
// people start to notice about 5 to 10 of them.
//
// Real instruments are off in two ways. Each key has its own fixed error, like
// an old piano, and each stroke lands a little differently. We use 60% of the
// first and 40% of the second. The fixed part keeps a stone recognizable by
// ear; purely random errors would make the same stone sound like another one.
export function detune(step, cents, random = Math.random) {
  const fixed = golden(Math.abs(step) * 7 + 3) * 2 - 1;
  const loose = random() * 2 - 1;
  return 2 ** ((cents * (0.6 * fixed + 0.4 * loose)) / 1200);
}
