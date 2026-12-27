// Plays one level with the autopilot and reports how it went.
import { CELL, DEFAULTS, STEP } from '../src/config.js';
import { Autopilot } from '../src/autopilot.js';
import { Game } from '../src/game.js';
import { fitLevel } from '../src/levels.js';

export function play(level, [w, h], seed, { mech = {}, limit = 400, ...rest } = {}) {
  const settings = { ...DEFAULTS, ...rest, mech: { ...DEFAULTS.mech, ...mech } };
  const game = new Game(fitLevel(level, w, h), { settings, seed });
  const pilot = new Autopilot(game);
  const seen = {};
  let escaped = false;
  while (game.time < limit && game.phase !== 'won' && game.phase !== 'over') {
    pilot.update(STEP);
    game.step(STEP);
    for (const e of game.drain()) seen[e.type] = (seen[e.type] ?? 0) + 1;
    const { x, y } = game.ball;
    const r = game.radius;
    // The outer ring is wall, so the marble must stay inside it. NaN fails too.
    if (!(x >= CELL + r - 0.01 && y >= CELL + r - 0.01 &&
      x <= (game.cols - 1) * CELL - r + 0.01 && y <= (game.height - 1) * CELL - r + 0.01)) escaped = true;
  }
  return { game, pilot, seen, escaped, won: game.phase === 'won', time: game.time, deaths: seen.die ?? 0 };
}
