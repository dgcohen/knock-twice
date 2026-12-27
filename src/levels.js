// Levels are small text drawings. To make one, copy a drawing, change letters,
// and run `npm test`: the autopilot will tell you whether it can be finished.
//
//   #  wall                         @  where the marble starts (exactly one)
//   .  floor                        O  memory stone, symbols shuffled each game
//   :  pit                          a-h  memory stones in fixed pairs (a with a)
//   ,  bridge over lava: burns while you are on it
//   ~  quicksand: keep moving       $  heavy block: hit it to push it one cell
//   =  water: weak grip, and it fills  %  cracked wall: hit it fast to break it
//   > < ^ v  slope, rolls you       +  lodestone that pulls
//      that way                     -  lodestone that pushes
//   _  glass: breaks when you leave it  &  hot coals: melt you in 2.4 seconds
//   6 9  whirl, turning left or right   w  wind that keeps changing direction
//   !  bumper: kicks you back
//   1 2 3  switch plate             *  spare marble
//   A B C  gate: open while any plate with its number (1=A, 2=B, 3=C) is down
//
// Rules of thumb:
//   - Every row must be equally long, with wall all the way around.
//   - O stones come in even numbers, letters exactly twice.
//   - If you can roll into a room through a gate, put a plate inside it too.
//   - Leave at least one inner row and one inner column made only of # and .
//     (~ and = also do, and : and slopes if the level has no blocks). The game repeats those to fit the window's shape.

export const LEVELS = [
  {
    name: 'First Knock',
    hint: 'Roll into a stone to look under it. Knock two alike, one after the other.',
    map: `
####################
#........##........#
#.O......##......O.#
#........##........#
#...##........##...#
#...#O...@....O#...#
#...##........##...#
#........##........#
#.O......##......O.#
#........##........#
####################`,
  },
  {
    name: 'The Echo',
    hint: 'Wait on the plate. Your echo will stand there after you have gone.',
    map: `
####################
#.......#..........#
#.O...O.#..O....O..#
#.......#..........#
#.......#..........#
#..@....A......1...#
#.......#..........#
#....1..#..........#
#.O.....#..O....O..#
#.......#....O.....#
####################`,
  },
  {
    name: 'Soft Ground',
    hint: 'Quicksand holds a marble that moves and swallows one that stops.',
    map: `
####################
#.....~~~~~~~~.....#
#.O...~~~~~~~~...O.#
#.....~~~##~~~.....#
#####.~~~##~~~.#####
#..@..~~~##~~~..O..#
#####.~~~##~~~.#####
#.....~~~##~~~.....#
#.O...~~~~~~~~...O.#
#..O..~~~~~~~~.....#
####################`,
  },
  {
    name: 'Deep Water',
    hint: 'Water carries you where it likes and slowly fills the marble. Land dries it.',
    map: `
####################
#O....===O====....O#
#.....========.....#
#..##.==::::==.##..#
#..#..==::::==..#..#
#..@..==::::==..O..#
#..#..==::::==..#..#
#..##.==::::==.##..#
#.....========.....#
#O....========....O#
####################`,
  },
  {
    name: 'There and Back',
    hint: 'Bridges burn only while you are on them. Four quick crossings are safe.',
    map: `
####################
#a..::::c..d::::..b#
#...,,,,....,,,,...#
#...::::....::::...#
########....########
########.@..########
########....########
#...::::....::::...#
#...,,,,....,,,,...#
#c..::::a..b::::..d#
####################`,
  },
  {
    name: 'Dead Weight',
    hint: 'Blocks can sit on plates and fill pits. Stuck? Pause and restart.',
    map: `
####################
#......#...........#
#..O...#..O.....O..#
#......#......$....#
#......A...1.......#
#..$...#######:#####
#.@....#...........#
#......#..O.....O..#
#..1...#...........#
#..O...#...........#
####################`,
  },
  {
    name: 'Downhill',
    hint: 'Slopes never stop pulling. Cross them on the high side.',
    map: `
####################
#O....vvvOvvvv.#..O#
#.....vvvvvvvv.#...#
#.....vvvvvvvv.#...#
#.@...::::::::1A.1.#
#.....########.#...#
#.....::::::::.#...#
#.....^^^^^^^^.#...#
#.....^^^^^^^^.#...#
#O....^^^^O^^^.#..O#
####################`,
  },
  {
    name: 'Lodestones',
    hint: 'Arrows pointing in pull the marble. Arrows pointing out push it away.',
    map: `
####################
#O.......+........O#
#........:.........#
#...:..........:...#
#..:+:..O..O..:+:..#
#...:..........:...#
#..................#
#.@......-.........#
#....:........:....#
#O.......+........O#
####################`,
  },
  {
    name: 'Run-Up',
    hint: 'Cracked walls give way to speed. Back off, then charge.',
    map: `
####################
#..O..#.....#...O..#
#.....%.....#......#
#.@...#.....A..1...#
#.....#..O..#......#
###%###.....###%####
#.....#.....#......#
#.....A..1..#......#
#..1..#.....%......#
#..O..#..O..#..O...#
####################`,
  },
  {
    name: 'All Together Now',
    hint: 'Everything you have learned, in one landscape.',
    map: `
####################
#O...#...O.:..O#..O#
#....#..$..:...#...#
#.@..A.....:.1.B...#
#....#.....:...#...#
#.1..#..1..:.2.#.2.#
####%########%######
#....=====.....~~~.#
#....=:::=.....~~~O#
#O...=====..O..~~~O#
####################`,
  },
  {
    name: 'Swimming Lesson',
    hint: 'A narrow channel with a swell. Dry off on the islands.',
    map: `
########################
#O...::::::::::::::...O#
#....======..======....#
#....======..======....#
#O...::::::==::::::...O#
######:::::==:::::######
#....::::::==::::::....#
#.@..======..======..O.#
#....======..======....#
#....::::::==::::::....#
######:::::==:::::######
#O...::::::==::::::...O#
#.....................O#
########################`,
  },
  {
    name: 'Three Locks',
    hint: 'One echo, three gates. Remember what you saw on the other side.',
    map: `
########################
#..O..#....O#....#..O..#
#.....#.....#....#.....#
#.@...A..1..#..3.C..3..#
#.....#.....#....#.....#
#.1...#..2..#.O..#..O..#
#..O..#.....B..2.#.....#
#.....#.....#....#.....#
#..O..#..O..#..O.#..O..#
########################`,
  },
  {
    name: 'Undertow',
    hint: 'Something in the sand would like you to stay.',
    map: `
########################
#O...~~~~~~O~~~~~~~...O#
#....~~~~~~~~~~~~~~....#
#....~~~+~~~~~~+~~~....#
#....~~~~~~~~~~~~~~....#
#.@..~~~~~~OO~~~~~~..O.#
#....~~~~~~~~~~~~~~....#
#....~~~-~~~~~~-~~~....#
#....~~~~~~~~~~~~~~....#
#O...~~~~~~~~~~~~~~...O#
########################`,
  },
  {
    name: 'Rapids',
    hint: 'The river always wins. Cross it high and hold your line.',
    map: `
########################
#O...vvvvvvvvvvvvvv...O#
#....vvvvvvvvvvvvvv....#
#....vvv##vvvv##vvv....#
#.@..vvvvvvvvvvvvvv..O.#
#....vvvvvvOvvvvvvv....#
#....vvvvvvvvvvvvvv....#
#O...vvv##vvvv##vvv...O#
#....vvvvvvvvvvvvvv....#
#....::::::::::::::....#
#O...::::::::::::::...O#
########################`,
  },
  {
    name: 'Warehouse',
    hint: 'Look where a block must end, then think backwards to where you must stand.',
    map: `
########################
#......#.......#.......#
#.O....#..O....#....O..#
#......#.......#.......#
#..$...#..$.#..:.......#
#.@.#..:.......#...O...#
#......#.......#.......#
#......#....O..#.O.....#
#..O...#..O....#.......#
########################`,
  },
  {
    name: 'Six Bridges',
    hint: 'Six islands, six bridges, two quick trips each. Remember where you have been.',
    map: `
########################
#a..::::::b..a::::::..b#
#...,,,,,,....,,,,,,...#
#...::::::....::::::...#
###:::::::e..f:::::::###
#e.,,,,,,,.@..,,,,,,,.f#
###:::::::....:::::::###
#...::::::....::::::...#
#...,,,,,,....,,,,,,...#
#g..::::::h..g::::::..h#
########################`,
  },
  {
    name: 'Tug of War',
    hint: 'The echo keeps its appointments. The lodestones want you to miss yours.',
    map: `
########################
#O....:...#......:....O#
#.....+...#......-.....#
#.....:...#......:.....#
#.@.......A..1.........#
#.....:...#......:.....#
#.....-...#......+.....#
#.1...:...#......:....O#
#O........#O....O......#
#..O......#........O...#
########################`,
  },
  {
    name: 'Break In',
    hint: 'Every wall has a weak spot. Line up first, then commit.',
    map: `
########################
#..O..#.O....#......O..#
#.....#......#.........#
#.....%..1...A....1....#
#.....#......#.........#
#.@...#......#....O....#
###%#####%#######%######
#.....#~~~~~~#=========#
#.....#~~~~~~#=========#
#.....#~~~~~~#=========#
#..O..#~~~O~~#====O===O#
########################`,
  },
  {
    name: 'Clockwork',
    hint: 'Block, echo, gate, crack, bridge. The order matters.',
    map: `
########################
#O....#....O:.....#...O#
#.....#..$..:.....#....#
#.@...A.....:..2..B..2.#
#.....#.....:.....#....#
#.1...#..1..:..O..#...O#
#.....#.....:.....#....#
###%#####%######%####,##
#....====....~~~~~:::,:#
#.O..=::=..O.~~~~~:....#
#....====....~~~~~:.O..#
########################`,
  },
  {
    name: 'The Long Echo',
    hint: 'Nothing new, everything at once.',
    map: `
##########################
#O....#.....#~~~~~~#....O#
#.....#..+..#~~~~~~#.....#
#.@...A.....B~~~~~~C..3..#
#.....#..1..#......#.....#
#.1...#.....#..2...#.....#
#..O..#O..2.#...3.O#..O..#
###%##########%#######%###
#....======:::====.......#
#....=::::=...=::=..:....#
#....======:::====..:....#
#O...#....#...#..#..:..O.#
##########################`,
  },
  {
    name: 'Thin Glass',
    hint: 'Glass breaks behind you. Find every pair in a room before you leave it.',
    map: `
########################
#a....::c.....d::e....f#
#.....::.......::......#
#.....::.......::......#
#..b..::...d...::..f...#
#.@...__.......__......#
#.....::.......::......#
#.....::...c...::..e...#
#.....::.......::......#
#b...a::g.....g::h....h#
########################`,
  },
  {
    name: 'Hot Coals',
    hint: 'Coals melt a marble in two seconds. Cool off on the stone between them.',
    map: `
########################
#O...&&&&&&..&&&&&&...O#
#....&&&&&&..&&&&&&....#
#....&&&O&&..&&O&&&....#
#....&&&&&&..&&&&&&....#
#.@.....##.O..##.....O.#
#....&&&&&&..&&&&&&....#
#....&&O&&&..&&&O&&....#
#....&&&&&&..&&&&&&....#
#O...&&&&&&..&&&&&&...O#
########################`,
  },
  {
    name: 'Down the Drain',
    hint: 'Whirls drag you sideways, then in. Steer against the spin.',
    map: `
########################
#O.........O..........O#
#......................#
#.....6.........9......#
#......................#
#.@.......O##O.........#
#..........##..........#
#.....9.........6......#
#......................#
#O.........O..........O#
########################`,
  },
  {
    name: 'Weathervane',
    hint: 'The wind turns every few seconds. In the calm the arrows show where next.',
    map: `
########################
#O...wwwwwwwwwwwwww...O#
#....wwwwwwwwwwwwww....#
#....ww::wwwwww::ww....#
#....ww::wwwwww::ww....#
#.@..wwwwwwOOwwwwww....#
#....ww::wwwwww::ww....#
#....ww::wwwwww::ww....#
#....wwwwwwwwwwwwww....#
#O...wwwwwwwwwwwwww...O#
########################`,
  },
  {
    name: 'Pinball',
    hint: 'Bumpers give back more than they get. Touch them only on purpose.',
    map: `
########################
#O....:....O.....:....O#
#.....:..........:.....#
#...!....!....!.....!..#
#......................#
#.@.....::O!!O::.......#
#......................#
#...!....!....!.....!..#
#.....:..........:.....#
#O....:....O.....:....O#
########################`,
  },
  {
    name: 'One Way In',
    hint: 'Two panes to every room: one in, one out.',
    map: `
########################
#a....b#........#c....d#
#......_........_......#
#......#........#......#
#......_........_......#
#b....a#........#d....c#
########...@....########
#e....f#........#g....h#
#......_........_......#
#......#........#......#
#......_........_......#
#f....e#........#h....g#
########################`,
  },
  {
    name: 'Forge',
    hint: 'Wind over the coals. Wait for the calm, or ride it.',
    map: `
########################
#O...&&&&..wwww..&&&&.O#
#....&&&&..wwww..&&&&..#
#....&&&&..w::w..&&&&..#
#....#&&#..w::w..#&&#..#
#.@..&&&&..wOOw..&&&&..#
#....#&&#..w::w..#&&#..#
#....&&&&..w::w..&&&&..#
#....&&&&..wwww..&&&&..#
#O...&&O&..wwww..&O&&.O#
########################`,
  },
  {
    name: 'Maelstrom',
    hint: 'Deep water that turns. The islands are your only friends.',
    map: `
########################
#O...=======..=====...O#
#....=======..=====....#
#....===6===..==9==....#
#....=======..=====....#
#.@..=======O.=====..O.#
#....=======..=====....#
#....===9===..==6==....#
#....=======..=====....#
#O...=======..=====...O#
########################`,
  },
  {
    name: 'Night Shift',
    hint: 'Your echo can stand the heat. You can not.',
    map: `
########################
#O....#&&&&&#.....#...O#
#.....#&&&&&#..9..#....#
#.@...A.&1&.B.....C..3.#
#.....#&&&&&#.....#....#
#.1...#&&2&&#.....#....#
#.....#&&&&&#..3..#....#
#..O..#..O..#.O...#..O.#
#.....#.....#.....#....#
#.....#..2..#..2..#....#
########################`,
  },
  {
    name: 'Event Horizon',
    hint: 'The last landscape. Glass, fire, wind and the drain.',
    map: `
##########################
#a....::&&&&&&::wwwwww::e#
#.....::&&&&&&::wwwwww::.#
#..b..::&&c&&&::ww::ww::h#
#.....::......::ww::ww::.#
#.@...__..9...__wwwwww__.#
#.....::......::w!ww!w::.#
#..a..::&&&d&&::wwwwww::h#
#.....::&&&&&&::wwwwww::.#
#b....::cg..gd::f....f::e#
##########################`,
  },
];

export const parse = (map) => map.trim().split('\n').map((r) => r.trim());

// TRANSPOSE: swap rows and columns, a mirror flip across the diagonal \ .
// A wide drawing becomes a tall one with every route intact, which is how one
// drawing serves both a desktop window and a phone. Slopes must flip too:
// "right" becomes "down" and "left" becomes "up". In a mirror a whirl turns the
// other way.
const FLIP = { 6: '9', 9: '6', '>': 'v', v: '>', '<': '^', '^': '<' };
export const transpose = (rows) =>
  [...rows[0]].map((_, x) => rows.map((r) => FLIP[r[x]] ?? r[x]).join(''));

// Repeat plain rows until the drawing has `want` of them. Only rows without
// anything special may repeat, so puzzles stay the same and just get roomier.
// Pits and slopes may repeat only where no block has to fill or cross them:
// a pit two cells wide would need two blocks.
function stretch(rows, want, hasBlocks) {
  const inner = rows.map((_, i) => i).slice(1, -1);
  const plain = inner.filter((i) => /^[#.]+$/.test(rows[i]));
  const soft = inner.filter((i) => /^[#.~=]+$/.test(rows[i]));
  const rough = hasBlocks ? [] : inner.filter((i) => /^[#.~=:<>^vw&]+$/.test(rows[i]));
  const pick = [plain, soft, rough].find((list) => list.length) ?? [];
  if (!pick.length) return rows;
  const copies = rows.map(() => 1);
  for (let k = 0; k < want - rows.length; k++) copies[pick[k % pick.length]]++;
  return rows.flatMap((r, i) => Array(copies[i]).fill(r));
}

// Fit a drawing to a window: turn it if the window is tall, find the largest
// square cell that fits, then use up leftover space with extra rows or columns.
export function fitLevel(level, width, height) {
  let rows = parse(level.map);
  if (height > width) rows = transpose(rows);
  const cols = rows[0].length;
  const cell = Math.min(width / cols, height / rows.length);
  // At most 1.8 times as many: on a very long window, thick outer walls are
  // better than endless corridors.
  const wantRows = Math.min(Math.floor(height / cell + 1e-6), Math.floor(rows.length * 1.8));
  const wantCols = Math.min(Math.floor(width / cell + 1e-6), Math.floor(cols * 1.8));
  const hasBlocks = level.map.includes('$');
  rows = stretch(rows, wantRows, hasBlocks);
  return transpose(stretch(transpose(rows), wantCols, hasBlocks));
}
