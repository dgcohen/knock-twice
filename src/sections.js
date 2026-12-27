// Divides a level into sections, so that each room, pool and sand bed can have
// its own look. Only for the eye: the rules never ask.

import { rng, shuffle } from './math.js';
import { FLOOR_COUNT, WALL_COUNT } from './tiles.js';

const VARIANTS = 4; // kinds of sand and kinds of water, see ground.js

// CONNECTED COMPONENTS by flood fill: start on a cell that has no section yet and
// spread to all neighbors of the same sort. When nothing is left to spread to,
// that is one section; go on with the next cell that has none.
//
// Walls, gates and cracked walls end a room. So do pits, lava, sand and water:
// the two banks of a river are different places.
export function findSections(game) {
  const { cols, floor, solid } = game;
  const sortOf = (i) => {
    const thing = solid.get(i)?.type;
    if (thing === 'wall') return 'wall';
    if (thing === 'gate' || thing === 'crack') return null;
    const { kind } = floor[i];
    if (kind === 'sand' || kind === 'water') return kind;
    return kind === 'pit' || kind === 'crumble' || kind === 'slope' ? null : 'room';
  };
  const section = Array(floor.length).fill(-1);
  const sorts = [];
  floor.forEach((_, first) => {
    const sort = sortOf(first);
    if (section[first] >= 0 || !sort || sort === 'wall') return;
    const id = sorts.push(sort) - 1;
    section[first] = id;
    const queue = [first];
    for (const i of queue)
      for (const j of [i - 1, i + 1, i - cols, i + cols])
        if (floor[j] && section[j] < 0 && sortOf(j) === sort) {
          section[j] = id;
          queue.push(j);
        }
  });

  // A wall belongs to the room nearest to it. Spreading from all rooms at once,
  // one step per round, reaches every wall cell from its nearest room first.
  const owner = section.map((id) => (sorts[id] === 'room' ? id : -1));
  const queue = owner.map((_, i) => i).filter((i) => owner[i] >= 0);
  for (const i of queue)
    for (const j of [i - 1, i + 1, i - cols, i + cols])
      if (floor[j] && owner[j] < 0) {
        owner[j] = owner[i];
        queue.push(j);
      }
  return { section, sorts, owner };
}

// Deal the looks: shuffled for each level, and none twice before all were used.
export function dressSections(sorts, level) {
  const random = rng(level * 811 + 29);
  const deck = (n) => shuffle(Array.from({ length: n }, (_, k) => k), random);
  const floors = deck(FLOOR_COUNT);
  const walls = deck(WALL_COUNT);
  const tints = deck(10);
  const pools = { sand: deck(VARIANTS), water: deck(VARIANTS) };
  const next = { room: 0, sand: 0, water: 0 };
  return sorts.map((sort) => {
    const k = next[sort]++;
    if (sort !== 'room') return { variant: pools[sort][k % VARIANTS] };
    return { floor: floors[k % FLOOR_COUNT], wall: FLOOR_COUNT + walls[k % WALL_COUNT], tint: (tints[k % 10] + 0.5) / 10 };
  });
}
