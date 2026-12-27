// Turns game events into sound. The sounds themselves are computed in synth.js;
// this file picks materials and pitches, and wires up the speakers:
//
//   computed sound --> pan --+------------------> limiter --> volume --> out
//                            |                      ^
//                            +--> room (reverb) ----+

import { clamp } from './math.js';
import { bubble, chirp, pluck, rattle, room, rubble, strike, touch, wallPitch } from './synth.js';
import { CHORD, detune, nearest, note } from './tuning.js';

const MIX = { wall: 'clay', crack: 'clay', stone: 'wood', gate: 'wood', block: 'wood', magnet: 'metal', bumper: 'metal' };
const PITCH = { stone: 262, gate: 147, block: 123, magnet: 392, bumper: 196 };
const MOST_AT_ONCE = 32;

export class Sound {
  constructor(settings) {
    this.settings = settings;
    this.playing = 0;
    this.lastHit = 0;
  }

  // Browsers only allow sound after a click or key press, so main.js calls this
  // from the first one.
  unlock() {
    if (!this.audio) {
      if (!window.AudioContext) return;
      const a = (this.audio = new AudioContext({ latencyHint: 'interactive' }));
      this.dry = a.createGain();
      this.wet = a.createGain();
      this.out = a.createGain();
      // Many hits at once could add up past full scale, which crackles. The
      // limiter turns only such peaks down.
      const limiter = new DynamicsCompressorNode(a, { threshold: -8, ratio: 12, knee: 6, attack: 0.002, release: 0.12 });
      this.dry.connect(limiter);
      this.wet.connect(limiter);
      limiter.connect(this.out).connect(a.destination);
      this.buildRoom();
    }
    // Not only 'suspended': after a phone call, iPhones say 'interrupted'.
    if (this.audio.state !== 'running') this.audio.resume().catch(() => {});
  }

  buildRoom() {
    const { roomSize } = this.settings;
    if (!this.audio || this.roomBuilt === roomSize) return;
    this.roomBuilt = roomSize;
    const ears = room({ rate: this.audio.sampleRate, size: roomSize });
    const buffer = this.audio.createBuffer(2, ears[0].length, this.audio.sampleRate);
    ears.forEach((data, k) => buffer.copyToChannel(data, k));
    // A fresh node each time: swapping the buffer of a sounding one clicks.
    this.reverb?.disconnect();
    this.reverb = new ConvolverNode(this.audio, { buffer, disableNormalization: true });
    this.reverb.connect(this.wet);
  }

  get ready() {
    if (!this.audio || !this.settings.sound) return false;
    this.out.gain.value = this.settings.volume;
    this.wet.gain.value = this.settings.reverb;
    return true;
  }

  play(samples, level, { delay = 0, pan = 0 } = {}) {
    if (this.playing >= MOST_AT_ONCE) return;
    const a = this.audio;
    const buffer = a.createBuffer(1, samples.length, a.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(a, { buffer });
    const gain = new GainNode(a, { gain: level });
    const side = new StereoPannerNode(a, { pan: clamp(pan, -1, 1) });
    source.connect(gain).connect(side).connect(this.dry);
    side.connect(this.reverb);
    this.playing++;
    source.onended = () => {
      this.playing--;
      side.disconnect();
    };
    source.start(a.currentTime + delay);
  }

  // Every pitch passes through here on its way out: moved to the nearest note
  // of the scale, then pushed off it by a few cents.
  tuned(freq) {
    const k = nearest(freq);
    return note(k) * detune(k, this.settings.detune);
  }

  // The sliders reach every model through these three helpers.
  hit(what, freq, speed, level, { at = 0.5, body = 1, bright = 1, ring = 1, bend = 0, ...where } = {}) {
    const s = this.settings;
    const material = s.material === 'mix' ? MIX[what] : s.material;
    this.play(strike({
      rate: this.audio.sampleRate, material, freq: this.tuned(freq), speed, at,
      ring: s.ring * ring, bright: s.bright * bright, body: s.body * body, bend,
    }), level, where);
  }
  string(freq, seconds, level, { bright = 1, at = 0.3, ...where } = {}) {
    const s = this.settings;
    this.play(pluck({
      rate: this.audio.sampleRate, freq: this.tuned(freq), seconds, at, ring: s.ring, bright: s.bright * bright, body: s.body,
      // A new seed each time: no two plucks of a real string are quite alike.
      seed: Math.floor(Math.random() * 1e6),
    }), level * 2.4, where); // plucks carry little energy next to knocks
  }
  fm(options, level, where) {
    if (this.settings.fm === 0) return;
    this.play(chirp({
      rate: this.audio.sampleRate, ...options,
      from: this.tuned(options.from), to: this.tuned(options.to ?? options.from),
      index: (options.index ?? 2) * this.settings.fm,
    }), level * 1.8 * Math.min(1, this.settings.fm * 1.5), where);
  }
  gravel(seconds, level, { bright = 1, ...where } = {}) {
    this.play(rubble({
      rate: this.audio.sampleRate, seconds, bright: this.settings.bright * bright, seed: Math.floor(Math.random() * 1e6),
    }), level, where);
  }

  bubble(freq, level, { rise = 0.5, ...where } = {}) {
    this.play(bubble({ rate: this.audio.sampleRate, freq: this.tuned(freq), rise }), level, where);
  }

  // pan: -1 left to 1 right, where on the board it happened.
  //
  // Each event uses its hit speed in two ways: which layers sound (see touch()
  // in synth.js), and how each one is played. Tuning and
  // vary() differ a hair each time: ears spot an exact repeat at once and hear
  // a machine.
  handle(e, pan = 0) {
    if (!this.ready) return;
    const p = { pan };
    const { power, loud, tap, full, slam } = touch(e.speed ?? 200);
    const vary = (amount) => 1 + (Math.random() - 0.5) * 2 * amount;
    const later = (delay) => ({ ...p, delay });
    switch (e.type) {
      case 'bounce': {
        // A marble rattling in a corner can hit 100 times a second.
        const now = this.audio.currentTime;
        if (now - this.lastHit < 0.035) return;
        this.lastHit = now;
        const f = PITCH[e.what] ?? wallPitch(e.i);
        this.hit(e.what, f, power, 0.08 + 0.5 * loud, {
          at: e.at,
          bright: 0.35 + 0.65 * full + 0.8 * slam, // fingertip, knuckle, hammer
          body: 0.3 + 0.7 * full + 0.5 * slam,
          ring: 0.6 + 0.4 * full,
          bend: 0.09 * slam,
          ...p,
        });
        if (e.what === 'bumper') this.fm({ from: 300, to: 780, seconds: 0.16, ratio: 1, index: 2.5 }, 0.16, p); // boing
        if (slam > 0.05) {
          // A clank on top and a thump below, and what is loose on the wall.
          this.fm({ from: f * 5.3, to: f * 4.6, seconds: 0.1 + 0.1 * slam, ratio: 1.41, index: 4 }, 0.07 * slam, p);
          this.hit('block', 62, 1, 0.3 * slam, { ...p, ring: 0.6 });
          if (e.what === 'wall' || e.what === 'crack') this.gravel(0.12 + 0.2 * slam, 0.16 * slam, later(0.012));
        }
        // Gates and blocks are loose in their frames, so they rattle.
        if ((e.what === 'gate' || e.what === 'block') && full > 0.3)
          for (const hop of rattle(0.05 + 0.05 * power, 0.62, 3 + Math.round(slam * 2)))
            this.hit(e.what, f, hop.strength * power, 0.3 * loud * hop.strength, { ...later(hop.at), at: Math.random(), ring: 0.5 });
        break;
      }
      case 'open': {
        // The note always stays true, so you can remember stones by ear. Speed
        // only changes the touch: mallet, then bell, then a string on top.
        const f = note(e.symbol);
        this.hit('stone', f, power, 0.2 + 0.34 * loud, {
          at: 0.12 + 0.2 * tap, bright: 0.4 + 0.6 * full + 0.7 * slam, ring: 0.8 + 0.4 * full, bend: 0.02 * slam, ...p,
        });
        this.fm({ from: f * 2, seconds: 0.3 + 0.5 * full, ratio: 1.41, index: 0.6 + 1.2 * full + 1.6 * slam }, 0.03 + 0.05 * full, p);
        if (slam > 0.1) {
          this.string(f * 2, 0.9, 0.12 * slam, { ...later(0.02), bright: 1.8 });
          this.fm({ from: f * 3, seconds: 0.35, ratio: 3.5, index: 1.5 }, 0.03 * slam, later(0.03));
        }
        if (e.mismatch)
          this.fm({ from: 760 + 260 * power, to: 520 - 160 * power, seconds: 0.09 + 0.07 * power, ratio: 1, index: 1 + 2 * slam },
            0.05 + 0.05 * loud, later(0.09));
        break;
      }
      case 'match': {
        // A gentle match is a slow, soft strum of three strings. A hard one is
        // a fast, bright strum that reaches further up the chord.
        const f = note(e.symbol);
        const chord = CHORD.slice(0, 3 + Math.round(slam * 2));
        const gap = (0.13 - 0.085 * full) * vary(0.1);
        chord.forEach((n, k) => this.string(note(e.symbol + n), 1.1 + 0.7 * full, 0.2 + 0.16 * loud,
          { ...later(k * gap), bright: 0.5 + 0.6 * full + 0.7 * slam, at: 0.38 - 0.24 * full }));
        // BEATS: a twin string, a few cents off, like the double strings of a
        // mandolin. Two close tones drift in and out of step |f1 - f2| times a
        // second, and the ear hears one string that shimmers.
        this.string(f, 1.4, 0.14, { ...later(0.008), bright: 0.8 });
        this.gravel(0.3 + 0.3 * power, 0.12 + 0.26 * loud, { ...p, bright: 0.6 + 0.8 * power });
        if (slam > 0.1) this.hit('block', 65, 1, 0.3 * slam, p);
        break;
      }
      case 'break':
        if (e.what === 'bridge') { // the last of it drops into the lava
          this.bubble(110, 0.3, { ...p, rise: 0.8 });
          this.gravel(0.4, 0.12, { ...p, bright: 0.4 });
          break;
        }
        if (e.what === 'glass') { // the pane goes, then its splinters
          this.gravel(0.25, 0.2, { ...p, bright: 2.4 });
          for (const hop of rattle(0.06, 0.75, 5))
            this.fm({ from: 1500 + 1800 * Math.random(), seconds: 0.18, ratio: 2.76, index: 1.2 }, 0.07 * hop.strength, later(hop.at));
          break;
        }
        this.hit(e.what === 'crack' ? 'crack' : 'block', 150, power, 0.3 + 0.3 * loud, { ...p, bend: 0.12 * slam });
        this.gravel(0.3 + 0.45 * power, 0.25 + 0.3 * loud, { ...p, bright: 0.6 + 0.9 * power });
        if (e.what === 'crack')
          for (const hop of rattle(0.09, 0.72, 3 + Math.round(4 * slam))) // falling bits
            this.hit('crack', (260 + 420 * Math.random()), hop.strength, 0.22 * hop.strength, { ...later(0.05 + hop.at), at: Math.random(), body: 0 });
        break;
      case 'grit': {
        // Sand: dry grains while you roll, brighter the faster. Standing still,
        // it closes over you with low, slow gulps that sink with you.
        const rolling = clamp(e.speed / 220, 0, 1);
        if (rolling > 0.08)
          this.gravel(0.16, 0.05 + 0.16 * rolling, { ...later(Math.random() * 0.06), bright: 0.7 + 1.3 * rolling });
        if (e.depth > 0.08 && Math.random() < 0.3 + 0.3 * e.depth) {
          const f = 175 - 90 * e.depth;
          this.fm({ from: f, to: f * 0.62, seconds: 0.24, ratio: 0.5, index: 2.5, flutter: 0.08 }, 0.06 + 0.13 * e.depth, p);
          this.gravel(0.3, 0.05 + 0.1 * e.depth, { ...p, bright: 0.35 });
        }
        break;
      }
      case 'bubble': {
        // Water: light bubbles at first. As the marble fills they come faster,
        // bigger and therefore deeper (see bubble() in synth.js).
        const f = (900 - 620 * e.depth) * 2 ** (Math.random() - 0.5);
        this.bubble(f, 0.09 + 0.14 * e.depth, { ...later(Math.random() * 0.1), rise: 0.3 + 0.4 * Math.random() });
        if (e.speed > 90) this.gravel(0.22, 0.05 * clamp(e.speed / 250, 0, 1), { ...p, bright: 0.45 });
        break;
      }
      case 'splash': // in with a slap and a burst of bubbles, out with a few drips
        this.gravel(e.into ? 0.35 : 0.2, (e.into ? 0.14 : 0.07) + 0.2 * loud, { ...p, bright: 1 + power });
        for (let k = 0; k < (e.into ? 4 : 2); k++)
          this.bubble((e.into ? 420 : 840) * 2 ** (Math.random() * 1.2), 0.08 + 0.1 * loud, later(0.03 + 0.07 * k + 0.05 * Math.random()));
        break;
      case 'sizzle': // a bridge burning under you: short hisses that end when you leave
        this.gravel(0.18, 0.06 + 0.1 * e.depth, { ...later(Math.random() * 0.05), bright: 0.9 - 0.4 * e.depth });
        if (Math.random() < 0.25 + 0.4 * e.depth) // and now and then a cracking ember
          this.hit('crack', 330 + 400 * Math.random(), 0.3, 0.06 + 0.06 * e.depth, { ...later(Math.random() * 0.1), body: 0 });
        break;
      case 'tink': // onto a pane
        this.fm({ from: 1900 * vary(0.1), seconds: 0.22, ratio: 2.76, index: 0.8 }, 0.06 + 0.06 * loud, p);
        break;
      case 'gust':
        this.gravel(0.45, 0.09, { ...later(Math.random() * 0.1), bright: 0.3 + 0.25 * Math.random() });
        break;
      case 'creak':
        this.fm({ from: 190 * vary(0.12), to: 290 * vary(0.12), seconds: 0.18 - 0.1 * power, ratio: 1.41, index: 3 + 4 * power, flutter: 0.06 + 0.12 * power }, 0.08 + 0.07 * loud, p);
        break;
      case 'push':
        this.hit('block', 98, power, 0.3 + 0.35 * loud, { ...p, bright: 0.5 + full, bend: 0.06 * slam });
        this.gravel(0.2 - 0.07 * power, 0.12 + 0.14 * loud, { ...p, bright: 0.5 + power });
        break;
      case 'fill':
        this.hit('block', 73, 0.5 + power / 2, 0.55 + 0.2 * loud, { body: 1.5, ...p });
        for (const hop of rattle(0.09 + 0.06 * power, 0.55, 3))
          this.hit('block', 92, hop.strength, 0.3 * hop.strength, later(hop.at));
        break;
      case 'plate': // rolled over fast, it chirps higher, shorter and sharper
        this.fm({
          from: (e.down ? 620 : 1200) * (1 + 0.3 * power),
          to: (e.down ? 1300 : 560) * (1 + 0.5 * power),
          seconds: 0.12 - 0.05 * power, ratio: 2, index: 1 + 1.8 * power,
        }, 0.09 + 0.06 * loud, p);
        this.hit('gate', 330, power, 0.08 + 0.12 * loud, { ...p, ring: 0.4 });
        break;
      case 'gate':
        this.hit('gate', (e.open ? 196 : 147), 0.25 + power / 2, 0.24 + 0.16 * loud, p);
        this.fm(e.open
          ? { from: 170, to: 380 + 160 * power, seconds: 0.26 - 0.08 * power, ratio: 0.5, index: 2 + 2 * power }
          : { from: 380, to: 150, seconds: 0.2, ratio: 0.5, index: 3 }, 0.13, p);
        break;
      case 'item': // quick calls, like a small bird: the faster, the more excited
        for (let k = 0; k < 3 + Math.round(2 * full); k++)
          this.fm({ from: (1500 + k * 250), to: (2700 + k * 300), seconds: 0.08 - 0.03 * power, ratio: 1, index: 1.2, flutter: 0.05 },
            0.16, later(k * (0.1 - 0.035 * power)));
        break;
      case 'die':
        if (e.how === 'water') { // the last air leaves in a falling string of bubbles
          for (let k = 0; k < 8; k++) this.bubble(note(9 - k), 0.26 - 0.015 * k, later(k * 0.085));
          break;
        }
        if (e.how === 'lava' || e.how === 'coals') this.gravel(0.9, 0.4, { ...p, bright: 1.6 });
        if (e.how === 'sand') this.gravel(0.8, 0.3, { ...p, bright: 0.4 });
        this.fm({ from: 620 + 560 * power, to: 55, seconds: 0.9 - 0.3 * power, ratio: e.how === 'sand' ? 0.5 : 1.41, index: 1.8 + 1.6 * power, flutter: e.how === 'sand' ? 0.14 : 0.04 }, 0.3, p);
        break;
      case 'over':
        [2, 1, 0].forEach((n, k) => this.string(note(CHORD[n]) / 2, 1.4, 0.35, { delay: k * 0.2 }));
        break;
      case 'won':
        CHORD.forEach((n, k) => {
          this.string(note(n), 1.8, 0.27, { delay: 0.3 + k * 0.09 });
          this.fm({ from: note(n) * 4, to: note(n + 1) * 4, seconds: 0.09, ratio: 1, index: 1 }, 0.05, { delay: 0.34 + k * 0.09 });
        });
        break;
    }
  }

  // A short taste after a sound setting changed: a hit, a string and a chirp.
  sample() {
    clearTimeout(this.waiting);
    this.waiting = setTimeout(() => {
      this.unlock();
      this.buildRoom();
      if (!this.ready) return;
      // Up the scale, soft to hard, then a chord and a chirp.
      for (let k = 0; k < 8; k++)
        this.hit('stone', note(k), 0.15 + k * 0.1, 0.2 + k * 0.03, { at: 0.15, delay: k * 0.11 });
      CHORD.forEach((n, k) => this.string(note(n), 1.4, 0.3, { delay: 1 + k * 0.05 }));
      this.fm({ from: 700, to: 1500, seconds: 0.1, ratio: 2, index: 1.5 }, 0.13, { delay: 1.35 });
    }, 180);
  }
}
