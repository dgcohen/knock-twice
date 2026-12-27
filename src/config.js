// Every size, speed and slider range lives here, so tuning the game never
// means hunting through the physics.
//
// The unit of length is a "board unit". One cell is 44 of them, so a wide
// board (11 cells high) is about 480 units tall on every screen. The view
// converts units to pixels at the very end; the rules never see a pixel.

export const CELL = 44;

// 120 physics steps per second, whatever the screen's refresh rate is.
export const STEP = 1 / 120;

export const BALL = {
  radius: 13,
  accel: 900, //      units/s² at full tilt from keys or the autopilot
  maxSpeed: 620, //   about 14 cells per second
  bounce: 0.55, //    share of the head-on speed that survives a wall hit
  quiet: 28, //       head-on speeds below this do not bounce at all
  mousePush: 2.1, //  units/s of speed gained per pixel of mouse travel
  touchPush: 3.4, //  fingers travel less far than mice, so they push harder
};

// Tilting, in degrees: up to `still` nothing happens, at `full` the push is full.
export const TILT = { still: 1, full: 20 };

// drag: how quickly speed bleeds away (per second, see decay() in math.js).
// grip: how much of your push reaches the marble.
export const FLOOR = {
  floor: { drag: 1.5, grip: 1 },
  water: { drag: 0.6, grip: 0.42 }, // you paddle more than you push
  sand: { drag: 4.6, grip: 1 },
  glass: { drag: 0.7, grip: 0.7 }, // smooth: you glide, and brake late
};


// Sand and water both swallow the marble, each in its own way.
// Sand takes whatever is SLOW, and the deeper you are, the heavier you steer.
// Water takes its TIME: it lets you float about, but pushes you around in its
// swell, and after eight seconds in a row the marble is full.
export const SAND = { safeSpeed: 70, sinkTime: 2.2, riseTime: 0.7, heavy: 0.5, stick: 0.4 };
export const WATER = { fillTime: 8, emptyTime: 1.2, heavy: 0.4, swell: 75 };
export const SLOPE_ACCEL = 330;
export const MAGNET = { range: 3.4 * CELL, accel: 620 };
// Coals heat the marble while it is on them. Any other floor cools it.
export const COALS = { meltTime: 2.4, coolTime: 1.2 };
// A whirl drags the marble round and in. Its middle swallows it.
export const WHIRL = { range: 3 * CELL, pull: 800, swirl: 0.7 };
// Wind blows one way for a while, falls calm for a moment, then turns.
export const GUST = { accel: 400, turn: 2.6, calm: 0.6 };
export const BUMPER = { kick: 340, gain: 1.15 }; // least speed off it, and how much faster you leave
export const CRACK_SPEED = 280; //  head-on speed that breaks a cracked wall
export const PUSH_SPEED = 80; //    head-on speed that moves a heavy block
export const BLOCK_SLIDE = 0.13; // seconds a block takes to slide one cell
// Bridges burn only while the marble is on them, and stop when it leaves. This is
// how long one tile lasts in all. A brisk crossing takes 0.2 to 0.35 seconds, so
// four of them are safe, with a little to spare.
export const BRIDGE_TIME = 1.6;
export const MARBLES = 3;
export const MAX_MARBLES = 6;
export const DEATH_TIME = 0.75;

// Broken things dissolve where they stand: dot by dot, in random order.
export const DISSOLVE = {
  hold: 0.12, // seconds at full view first, so you can see what matched
  time: 0.55, // seconds until the last dot is gone
  dot: 2, //     size of one dot, in CSS pixels
};

// The special mechanics. Each one has a switch in the settings panel.
export const MECHANICS = {
  echo: 'Echo marble',
  blocks: 'Heavy blocks',
  cracks: 'Cracked walls',
  pits: 'Pits',
  crumble: 'Burning bridges',
  sand: 'Quicksand',
  water: 'Water',
  slopes: 'Slopes',
  magnets: 'Lodestones',
  glass: 'Thin glass',
  coals: 'Hot coals',
  whirls: 'Whirls',
  gusts: 'Gusts',
  bumpers: 'Bumpers',
};

export const DEFAULTS = {
  ballSize: 1,
  speed: 1,
  push: 1,
  echoDelay: 4,
  mouse: 'push',
  haptics: true, // taps you feel; only in the phone app
  tilt: false, //   steer by tilting; only in the phone app
  tiltPower: 1, //  2 means half the angle is enough
  tiltLock: true, // the picture doesn't turn meanwhile
  tiltRest: 'held', // what counts as level: held (as you hold it) or flat
  palette: 'earth',
  texture: 'dots',
  tiles: 0.6, // strength of the tiled floors and walls
  textureStrength: 0.25,
  textureSize: 1,
  gridStrength: 0.1,
  marble: 'metal',
  sun: 'cycle', //  cycle: a day passes while you play; clock: your real time
  sunHour: 9, //    for a sun that stands still
  shadows: 0.4,
  sound: true,
  volume: 0.6,
  detune: 12, //    cents off pitch, at most
  material: 'mix',
  ring: 1, //     stretches how long things ring
  bright: 1, //   how hard the marble and the plectrum are
  body: 0.6, //   how much hollow box is behind each hit
  fm: 0.6, //     strength of the FM chirps
  reverb: 0.3, // how much of the room you hear
  roomSize: 9, // meters
  mech: Object.fromEntries(Object.keys(MECHANICS).map((k) => [k, true])),
};

// A finger covers more than a mouse pointer, and a phone is small, so on touch
// screens players start with a slightly bigger marble.
export const TOUCH = { ballSize: 1.15 };

// [min, max, step] for each slider.
export const RANGES = {
  ballSize: [0.7, 1.3, 0.05],
  speed: [0.5, 1.5, 0.05],
  push: [0.4, 2, 0.05],
  echoDelay: [3, 7, 0.5],
  tiltPower: [0.4, 2.5, 0.1],
  tiles: [0, 1, 0.05],
  textureStrength: [0, 0.6, 0.05],
  textureSize: [1, 4, 1],
  gridStrength: [0, 0.3, 0.02],
  sunHour: [5, 23, 0.5],
  shadows: [0, 0.7, 0.05],
  volume: [0, 1, 0.05],
  detune: [0, 40, 1],
  ring: [0.3, 3, 0.1],
  bright: [0.3, 3, 0.1],
  body: [0, 1.5, 0.05],
  fm: [0, 1.5, 0.05],
  reverb: [0, 1, 0.05],
  roomSize: [3, 30, 1],
};
