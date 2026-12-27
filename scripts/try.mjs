// Prints how the autopilot fares on every level: node scripts/try.mjs [level] [seeds]
import { LEVELS } from '../src/levels.js';
import { play } from '../test/play.js';

const only = process.argv[2] ? +process.argv[2] - 1 : null;
const seeds = +(process.argv[3] ?? 5);
LEVELS.forEach((level, n) => {
  if (only !== null && n !== only) return;
  for (const shape of [[1440, 850], [390, 780]]) {
    const runs = Array.from({ length: seeds }, (_, s) => play(level, shape, s + 1));
    console.log(
      `${n + 1}. ${level.name}`.padEnd(22), shape.join('x').padEnd(9),
      `won ${runs.filter((r) => r.won).length}/${seeds}`,
      `| lost marbles ${runs.map((r) => r.deaths)} | seconds ${runs.map((r) => r.time.toFixed(0))}`,
      runs.some((r) => r.escaped) ? 'ESCAPED' : '');
  }
});
