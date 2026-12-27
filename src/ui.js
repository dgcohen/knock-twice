// Panels, buttons, settings and saved data. It knows nothing about physics:
// main.js passes in what each button should do.

import { DEFAULTS, MECHANICS, RANGES, TOUCH } from './config.js';
import { app } from './phone.js';
import { LEVELS } from './levels.js';
import { PALETTES } from './colors.js';
import { TEXTURES } from './patterns.js';
import { MATERIALS } from './synth.js';

export const $ = (id) => document.getElementById(id);

// Storage can be missing or forbidden (private windows, embedded pages). The
// game must work without it, so every access is guarded.
const load = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {};
  } catch {
    return {};
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* play on without saving */ }
};

// Where a new player begins, and what Reset goes back to.
const startingSettings = () => ({
  ...structuredClone(DEFAULTS),
  ...(matchMedia('(pointer: coarse)').matches && TOUCH),
});

export function loadSettings() {
  const saved = load('knock-twice.settings');
  const s = startingSettings();
  // Take over only values that still make sense, so data saved by an older
  // version of the game can never break a newer one.
  for (const k of Object.keys(s)) {
    if (k === 'mech' || typeof saved[k] !== typeof s[k]) continue;
    if (RANGES[k]) s[k] = Math.min(RANGES[k][1], Math.max(RANGES[k][0], saved[k]));
    else s[k] = saved[k];
  }
  if (!PALETTES[s.palette]) s.palette = DEFAULTS.palette;
  if (!TEXTURES[s.texture]) s.texture = DEFAULTS.texture;
  if (!MATERIALS[s.material]) s.material = DEFAULTS.material;
  if (!LIGHTS[s.sun]) s.sun = DEFAULTS.sun;
  if (!RESTS[s.tiltRest]) s.tiltRest = DEFAULTS.tiltRest;
  if (!['metal', 'black'].includes(s.marble)) s.marble = DEFAULTS.marble;
  for (const k of Object.keys(s.mech)) if (typeof saved.mech?.[k] === 'boolean') s.mech[k] = saved.mech[k];
  return s;
}

// Two levels were renamed when ice became water. Keep the times people had.
const RENAMED = { 'Thin Ice': 'Deep Water', 'Skating Lesson': 'Swimming Lesson' };
export function loadBest() {
  const best = load('knock-twice.best');
  for (const [old, now] of Object.entries(RENAMED)) if (best[old]) best[now] ??= best[old];
  return best;
}
export const saveBest = (best) => save('knock-twice.best', best);

export const clockText = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const percent = (v) => `${Math.round(v * 100)}%`;
const LIGHTS = { cycle: 'Day goes by', clock: 'Your clock', fixed: 'Fixed hour', off: 'Off' };
const RESTS = { held: 'As I hold it', flat: 'Flat' };
// A phone app has no mouse, and a web page can't vibrate or feel a tilt.
const ONLY_APP = ['haptics', 'tilt', 'tiltPower', 'tiltRest', 'tiltLock'];
const ONLY_WEB = ['mouse'];
const FORM = [
  ['Feel', [
    ['ballSize', 'Marble size', percent],
    ['speed', 'Game speed', percent],
    ['push', 'Push strength', percent],
    ['echoDelay', 'Echo delay', (v) => `${v} s`],
    ['tilt', 'Tilt to steer'],
    ['tiltPower', 'Tilt sensitivity', percent],
    ['tiltRest', 'Level position', RESTS],
    ['tiltLock', 'Lock rotation while tilting'],
    ['haptics', 'Vibration'],
    ['mouse', 'Mouse', { push: 'Push', follow: 'Follow' }],
  ]],
  ['Look', [
    ['palette', 'Colors', Object.fromEntries(Object.entries(PALETTES).map(([k, p]) => [k, p.label]))],
    ['tiles', 'Tile patterns', percent],
    ['texture', 'Texture', TEXTURES],
    ['textureStrength', 'Texture strength', percent],
    ['textureSize', 'Texture size', (v) => `${v} px`],
    ['gridStrength', 'Background dots', percent],
    ['marble', 'Marble', { metal: 'Chrome', black: 'Black' }],
    ['sun', 'Sunlight', LIGHTS],
    ['sunHour', 'Fixed hour', (v) => `${Math.floor(v)}:${v % 1 ? '30' : '00'}`],
    ['shadows', 'Shadows', percent],
  ]],
  ['Sound', [
    ['sound', 'Sound'],
    ['volume', 'Volume', percent],
    ['detune', 'Detune', (v) => `${v} ct`],
    ['material', 'Material', { mix: 'By object', ...Object.fromEntries(Object.entries(MATERIALS).map(([k, m]) => [k, m.label])) }],
    ['ring', 'Ring length', percent],
    ['bright', 'Hardness', percent],
    ['body', 'Hollow body', percent],
    ['fm', 'FM chirps', percent],
    ['reverb', 'Reverb', percent],
    ['roomSize', 'Room size', (v) => `${v} m`],
  ]],
];

// Builds the settings form. The form edits the shared settings object in place,
// and since game and view read it live, every change shows at once.
export function buildSettings(settings, changed) {
  const form = $('settings');
  const refresh = [];
  const commit = (group) => {
    save('knock-twice.settings', settings);
    changed(group);
  };
  const tick = (box, read, write, group) => {
    box.type = 'checkbox';
    box.addEventListener('change', () => (write(box.checked), commit(group)));
    refresh.push(() => (box.checked = read()));
  };
  for (const [title, rows] of FORM) {
    const set = form.appendChild(document.createElement('fieldset'));
    set.appendChild(document.createElement('legend')).textContent = title;
    for (const [key, label, how] of rows) {
      if ((app ? ONLY_WEB : ONLY_APP).includes(key)) continue;
      const row = set.appendChild(document.createElement('label'));
      row.className = how ? (typeof how === 'object' ? 'setting choice' : 'setting slider') : 'setting switch';
      row.appendChild(document.createElement('span')).textContent = label;
      if (!how) {
        const box = row.appendChild(document.createElement('input'));
        box.name = key;
        tick(box, () => settings[key], (v) => (settings[key] = v), title);
      } else if (typeof how === 'object') {
        const list = row.appendChild(document.createElement('select'));
        list.name = key;
        for (const [value, text] of Object.entries(how)) list.add(new Option(text, value));
        list.addEventListener('change', () => ((settings[key] = list.value), commit(title)));
        refresh.push(() => (list.value = settings[key]));
      } else {
        const slider = row.appendChild(document.createElement('input'));
        const out = row.appendChild(document.createElement('output'));
        const [min, max, step] = RANGES[key];
        Object.assign(slider, { type: 'range', name: key, min, max, step });
        slider.addEventListener('input', () => {
          settings[key] = +slider.value;
          out.textContent = how(settings[key]);
          commit(title);
        });
        refresh.push(() => {
          slider.value = settings[key];
          out.textContent = how(settings[key]);
        });
      }
    }
  }
  const set = form.appendChild(document.createElement('fieldset'));
  set.appendChild(document.createElement('legend')).textContent = 'Mechanics';
  const note = set.appendChild(document.createElement('p'));
  note.className = 'note';
  note.textContent = 'Every level can still be finished with any of these off. Without echoes or blocks, plates stay down once pressed. Without blocks, the pits in their levels close.';
  const grid = set.appendChild(document.createElement('div'));
  grid.className = 'switches';
  for (const [key, label] of Object.entries(MECHANICS)) {
    const row = grid.appendChild(document.createElement('label'));
    const box = row.appendChild(document.createElement('input'));
    box.name = `mech-${key}`;
    tick(box, () => settings.mech[key], (v) => (settings.mech[key] = v));
    row.append(label);
  }
  $('reset').addEventListener('click', () => {
    const { mech, ...rest } = startingSettings();
    Object.assign(settings, rest);
    Object.assign(settings.mech, mech);
    refresh.forEach((f) => f());
    commit('Sound');
  });
  refresh.forEach((f) => f());
}

export function listLevels(best, current, pick) {
  $('levels').replaceChildren(...LEVELS.map((level, n) => {
    const item = document.createElement('li');
    const button = item.appendChild(document.createElement('button'));
    const number = button.appendChild(document.createElement('i'));
    number.textContent = n + 1;
    button.append(level.name);
    const time = button.appendChild(document.createElement('small'));
    time.textContent = best[level.name] ? `Best ${clockText(best[level.name])}` : 'Not finished yet';
    if (n === current) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => pick(n));
    return item;
  }));
}
