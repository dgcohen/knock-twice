// Ties everything together: the clock, the controls and the panels.

import { Autopilot } from './autopilot.js';
import { BALL, CELL, STEP } from './config.js';
import { Game } from './game.js';
import { LEVELS, fitLevel } from './levels.js';
import { limit } from './math.js';
import { app, buzz, tellApp, tooSlow } from './phone.js';
import { MOTIONS } from './motions.js';
import { Sound } from './sound.js';
import { lean, tiltPush } from './tilt.js';
import { $, buildSettings, clockText, listLevels, loadBest, loadSettings, saveBest } from './ui.js';
import { View } from './view.js';

const settings = loadSettings();
const best = loadBest();
const canvas = $('board');
const view = new View(canvas, settings);
const sound = new Sound(settings);

let mode = 'title'; // title | play | paused | ended
const nextLevel = () => Math.max(0, LEVELS.findIndex((l) => !best[l.name]));
let level = nextLevel();
let game;
let pilot; // plays the demo
let endWait = 0; // seconds until the end panel appears
let touched = false; // has the player moved in this level yet?

// ------------------------------------------------------------------- window

// The board fills the screen, and the score and buttons float on top of it. The
// outermost cells are always wall, so they may lie under the bar, the notch and
// the home bar. Only what is inside of them has to stay clear.
const BAR = 48;
// How far the phone's notch and home bar reach into the page, asked of CSS.
const inset = (side) => {
  const probe = document.body.appendChild(document.createElement('div'));
  probe.style.cssText = `position:fixed;height:env(safe-area-inset-${side})`;
  const size = probe.offsetHeight;
  probe.remove();
  return size;
};
let screenSize; // { width, height, top, bottom, left, right }: the page and its insets
let area; //       the part of it that the current board uses

function measure() {
  const { clientWidth: width, clientHeight: height } = canvas;
  // A tablet in the app has nothing in the way at the top, only a reserved strip.
  const tablet = app && Math.min(width, height) > 600;
  const top = tablet ? 0 : inset('top');
  document.documentElement.style.setProperty('--bar-top', `${top}px`);
  screenSize = { width, height, top: top + BAR, bottom: inset('bottom'), left: inset('left'), right: inset('right') };
}
function roomFor(rows) {
  const { width, height, ...sides } = screenSize;
  const cell = Math.min(width / rows[0].length, height / rows.length);
  const { top, bottom, left, right } = Object.fromEntries(
    Object.entries(sides).map(([side, size]) => [side, Math.max(0, size - cell)]));
  return { left, top, width: width - left - right, height: height - top - bottom };
}
function cut(n) {
  const { width, height } = roomFor(fitLevel(LEVELS[n], screenSize.width, screenSize.height));
  return fitLevel(LEVELS[n], width, height);
}

function resize() {
  measure();
  area = roomFor(game?.rows ?? cut(level));
  view.resize(screenSize.width, screenSize.height, area);
  // Re-cut the level to the new shape, unless that would undo someone's work.
  // A level in progress simply scales, and is re-cut at the next restart.
  if (game && (mode === 'title' || !touched) && cut(level).join() !== game.rows.join()) deal(level);
}

// -------------------------------------------------------------------- levels

function deal(n) {
  level = n;
  const rows = cut(n);
  view.area = area = roomFor(rows);
  game = new Game(rows, {
    settings,
    seed: Math.floor(Math.random() * 2 ** 32),
  });
  pilot = mode === 'title' ? new Autopilot(game) : null;
  touched = false;
  endWait = 0;
  follow = null;
  held.clear();
  view.setGame(game, n);
}

let hintTimer;
const hideHint = () => $('hint').classList.add('away');
// news: how the level before went, shown together with the hint.
function start(n, news = '') {
  closeDialogs();
  mode = 'play';
  $('title').hidden = true;
  deal(n);
  $('hint').textContent = news + LEVELS[n].hint;
  $('hint').hidden = false;
  $('hint').classList.remove('away');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, 9000);
  grabMouse();
}

function toTitle() {
  closeDialogs();
  mode = 'title';
  $('hint').hidden = true;
  $('title').hidden = false;
  deal(level);
  $('t-play').focus();
}

function pause() {
  if (mode !== 'play') return;
  mode = 'paused';
  held.clear();
  document.exitPointerLock?.();
  $('p-hint').textContent = LEVELS[level].hint;
  open('d-pause');
}
function resume() {
  closeDialogs();
  if (mode !== 'paused') return;
  mode = 'play';
  follow = null;
  grabMouse();
}

function finish(won) {
  let result;
  if (won) {
    const name = LEVELS[level].name;
    const old = best[name];
    const record = !old || game.time < old;
    if (record) saveBest(Object.assign(best, { [name]: game.time }));
    result = `${clockText(game.time)}${
      !old ? '' : record ? `, a new best. Before: ${clockText(old)}` : `. Best: ${clockText(old)}`}`;
    // Straight on to the next level. Only the last one ends with a panel.
    if (level < LEVELS.length - 1) return start(level + 1, `Done in ${result}. Next: `);
  }
  mode = 'ended';
  document.exitPointerLock?.();
  hideHint();
  if (won) {
    $('e-title').textContent = 'That was the last one';
    $('e-text').textContent = result;
    $('e-next').textContent = 'Back to title';
    $('e-next').onclick = toTitle;
  } else {
    $('e-title').textContent = 'Game over';
    $('e-text').textContent = 'The stones are dealt again each time.';
    $('e-next').textContent = 'Try again';
    $('e-next').onclick = () => start(level);
  }
  $('e-again').hidden = !won;
  open('d-end');
}

// ------------------------------------------------------------------- dialogs

const open = (id) => !$(id).open && $(id).showModal();
const closeDialogs = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close());

for (const b of document.querySelectorAll('[data-close]'))
  b.addEventListener('click', () => b.closest('dialog').close());
// Esc closes the top dialog by itself. On the pause panel that means resume,
// and after a finished level there is nothing to go back to.
// A tap beside the settings closes them. The click lands on the dialog itself
// only when it hits none of its contents.
$('d-settings').addEventListener('click', (e) => {
  const box = e.currentTarget.getBoundingClientRect();
  const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
  if (e.target === e.currentTarget && !inside) e.currentTarget.close();
});
$('d-pause').addEventListener('cancel', (e) => (e.preventDefault(), resume()));
$('d-end').addEventListener('cancel', (e) => e.preventDefault());

const showLevels = () => (listLevels(best, level, start), open('d-levels'));
// The demo wanders through the levels; Play still offers the right one.
$('t-play').onclick = () => start(nextLevel());
$('t-levels').onclick = $('p-levels').onclick = $('e-levels').onclick = showLevels;
$('t-help').onclick = $('p-help').onclick = () => open('d-help');
$('p-resume').onclick = resume;
$('p-restart').onclick = $('e-again').onclick = () => start(level);
$('p-title').onclick = toTitle;
// While the mouse steers there is no pointer to click the top bar with, so the
// settings must be reachable from the pause panel, too.
$('p-settings').onclick = () => open('d-settings');
$('b-pause').onclick = pause;
$('b-settings').onclick = () => {
  pause();
  open('d-settings');
};

const fullscreen = () => {
  const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  change.catch(() => {}); // refused, for example inside another page
};
$('b-full').onclick = fullscreen;
$('b-full').hidden = !!app || !document.fullscreenEnabled; // the app always fills the screen, and iPhones have no such thing

// ------------------------------------------------------------------ controls

const held = new Set();
const KEYS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
};

addEventListener('keydown', (e) => {
  sound.unlock();
  if (mode !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return;
  // e.code is the key's PLACE, so WASD works on any keyboard layout. Letters
  // that stand for words (P, R, F) go by what is printed on the key.
  if (KEYS[e.code]) {
    held.add(e.code);
    touched = true;
    follow = null;
    e.preventDefault();
  } else if (e.repeat) return;
  else if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
    pause();
    e.preventDefault();
  } else if (e.key.toLowerCase() === 'r') start(level);
  else if (e.key.toLowerCase() === 'f' && !$('b-full').hidden) fullscreen();
});
addEventListener('keyup', (e) => held.delete(e.code));

// POINTER LOCK hides the mouse pointer and reports pure movement, so you can
// keep pushing one way without running into the edge of the screen. Where it is
// refused, the marble follows the visible pointer instead.
let follow = null; // where the visible pointer is, in CSS pixels
let mouse = matchMedia('(pointer: fine)').matches;
function grabMouse() {
  if (!mouse || settings.mouse !== 'push' || document.pointerLockElement) return;
  try {
    canvas.requestPointerLock()?.catch?.(() => {});
  } catch { /* not available here */ }
}
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) pause(); // Esc was pressed
  else if (mode !== 'play') document.exitPointerLock();
  else follow = null;
});

const fingers = new Map();
addEventListener('pointerdown', (e) => {
  sound.unlock();
  mouse = e.pointerType === 'mouse';
  if (e.target !== canvas || mode !== 'play') return;
  if (mouse) return grabMouse();
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
addEventListener('pointermove', (e) => {
  if (mode !== 'play') return;
  if (e.pointerType !== 'mouse') {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    touched = true;
    follow = null;
    // Scaled by cell size, so a swipe one cell long means the same on a phone
    // and on a tablet.
    const k = (BALL.touchPush * CELL * view.px) / view.cell;
    game.push((e.clientX - last[0]) * k, (e.clientY - last[1]) * k);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
  } else if (document.pointerLockElement) {
    touched = true;
    game.push(e.movementX * BALL.mousePush, e.movementY * BALL.mousePush);
  } else if (e.target === canvas) {
    touched = true;
    follow = [e.clientX, e.clientY];
  }
});
for (const type of ['pointerup', 'pointercancel'])
  addEventListener(type, (e) => fingers.delete(e.pointerId));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// iPhones allow sound only from a finger that LIFTS, desktops from one that goes
// down. Listening to both costs nothing. `capture` runs this before anything
// else, so that the very first tap can already be heard.
for (const type of ['pointerup', 'click']) addEventListener(type, () => sound.unlock(), { capture: true });

addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => document.hidden && pause());

// TILTING. The app sends which way is down, but only while it is needed. Level is
// however the device is held when play begins, so pausing and resuming sets it
// anew. So does turning the picture, because every edge then has a new meaning.
let tilting; // what the app was last told
let down = null;
let rest = null;
function askForTilt() {
  const on = settings.tilt && mode === 'play';
  if (!app || on === tilting) return;
  tilting = on;
  down = rest = null;
  tellApp({ type: 'tilt', on, lock: settings.tiltLock });
}
function tiltSteer() {
  const turn = screen.orientation?.angle ?? window.orientation ?? 0;
  const now = lean(down, turn);
  if (rest?.turn !== turn) rest = settings.tiltRest === 'flat' ? { side: 0, front: 0, turn } : { ...now, turn };
  return tiltPush(now, rest, settings.tiltPower);
}

function steer() {
  let ax = 0;
  let ay = 0;
  for (const code of held) {
    ax += KEYS[code][0];
    ay += KEYS[code][1];
  }
  if (!held.size && follow) {
    // Aim for a speed that grows with the distance to the pointer, and push
    // towards that speed. Pushing straight at the pointer without looking at
    // the current speed would make the marble orbit it like a planet.
    const [x, y] = view.toBoard(...follow);
    const b = game.ball;
    const [wx, wy] = limit((x - b.x) * 3.2, (y - b.y) * 3.2, 460);
    ax = (wx - b.vx) / 110;
    ay = (wy - b.vy) / 110;
  } else if (!held.size && down) {
    [ax, ay] = tiltSteer();
    if (ax || ay) touched = true;
  }
  const k = Math.min(1, settings.push);
  [game.input.ax, game.input.ay] = limit(ax, ay, 1).map((v) => v * k);
}

// --------------------------------------------------------------------- clock

// FIXED TIME STEP: the screen decides how often we draw, but the physics always
// advances in equal steps of 1/120 s. Time that has passed goes into a jar
// (`owed`), and we take out whole steps until less than one is left.
//
//   frame:    |------16.7 ms------|------16.7 ms------|
//   physics:  |--8.3--|--8.3--|--8.3--|--8.3--|   leftover waits in the jar
//
// Using the raw frame time instead would change jump lengths and bounces with
// the refresh rate, and one slow frame could throw the marble through a wall.
let owed = 0;
let before = performance.now();

// Phones differ a lot in drawing power. After a second and a half of play, check
// whether frames take too long, and if so draw fewer pixels: 3 per CSS pixel,
// then 2, 1.5 and 1. The picture is made of coarse dots, so it hardly shows.
const times = [];
function easeOff(seconds) {
  if (seconds > 0.25) return; // the page was asleep, not slow
  if (times.push(seconds) < 90) return;
  const next = [2, 1.5, 1].find((n) => n < view.px);
  if (tooSlow(times) && next) {
    view.finest = next;
    resize();
  }
  times.length = 0;
}

function frame(now) {
  easeOff((now - before) / 1000);
  // After a hiccup, skip time rather than race to catch up.
  const dt = Math.min((now - before) / 1000, 0.1);
  before = now;
  askForTilt();
  const running = mode === 'play' || mode === 'title';
  if (running) {
    owed += Math.max(0, dt) * settings.speed;
    while (owed >= STEP) {
      owed -= STEP;
      if (pilot) pilot.update(STEP);
      else steer();
      game.step(STEP);
    }
  }
  for (const e of game.drain()) {
    view.handle(e);
    if (mode !== 'title') {
      sound.handle(e, panOf(e));
      if (settings.haptics) buzz(e);
    }
    announce(e);
    if (e.type === 'won' || e.type === 'over') endWait = e.type === 'won' ? 1.3 : 0.3;
  }
  if (endWait > 0 && running && (endWait -= dt) <= 0) {
    if (mode === 'title') deal((level + 1) % LEVELS.length);
    else finish(game.phase === 'won');
  }
  // While paused the picture holds still, but settings still show at once.
  view.draw(owed / STEP, running || mode === 'ended' ? Math.max(0, dt) * settings.speed : 0);
  // Once the marble is rolling, the hint should stop covering the board.
  if (mode === 'play' && touched && game.time > 3.5) hideHint();
  score();
}

// Things on the left of the board sound a little to the left.
function panOf(e) {
  const i = e.i ?? e.cells?.[1];
  return i === undefined ? 0 : (((i % game.cols) + 0.5) / game.cols - 0.5) * 1.2;
}

const nameOf = (symbol) => MOTIONS[symbol].name;
function announce(e) {
  if (mode !== 'play') return;
  if (e.type === 'open') $('live').textContent = `${nameOf(e.symbol)} circle open`;
  if (e.type === 'match') $('live').textContent = `${nameOf(e.symbol)} pair found`;
  if (e.type === 'die') $('live').textContent = 'Marble lost';
}

// Touching the page is slow, so only write what really changed.
const shown = {};
function put(id, text) {
  if (shown[id] !== text) $(id).textContent = shown[id] = text;
}
function score() {
  const demo = mode === 'title';
  $('b-pause').hidden = $('score').hidden = demo;
  put('s-level', demo ? '' : `${level + 1}. ${LEVELS[level].name}`);
  put('s-short', demo ? '' : `Level ${level + 1}`);
  put('s-pairs', demo ? '' : `${game.found}/${game.pairs} pairs`);
  put('s-marbles', demo ? '' : '●'.repeat(game.marbles));
  $('s-marbles').ariaLabel = `${game.marbles} marbles`;
  put('s-time', demo ? '' : clockText(game.time));
}

for (const el of document.querySelectorAll('[data-app]')) el.hidden = !app;
buildSettings(settings, (group) => group === 'Sound' && sound.sample());
resize();
deal(level);
new ResizeObserver(resize).observe(canvas);
view.renderer.setAnimationLoop(frame);

// Android's back button, passed on by the app: one step back, whatever that is.
function back() {
  const top = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (!top) return mode === 'play' ? pause() : tellApp({ type: 'exit' });
  if (top.id === 'd-end') return toTitle();
  if (top.id === 'd-pause') return resume();
  top.close();
}

// Lets the app, the browser test and curious readers in the console look inside.
window.knockTwice = {
  back,
  gravity: (...xyz) => { if (tilting) down = xyz; }, // from the app, while tilting steers
  autoplay: () => { pilot = new Autopilot(game); }, // watch it solve this level
  get game() { return game; }, get mode() { return mode; }, 
  start, view, sound, settings,
};
