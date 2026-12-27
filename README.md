# Knock Twice

Roll a heavy little marble into stones to see what is under them. Knock two alike, one right after the other, and both break. Pits, water, quicksand, lava, slopes lodestones, thin glass, hot coals, whirls, gusts and bumpers are in the way, and so are gates that only open with help from your own echo.

It is a new game in the spirit of *Oxyd* (Dongleware, 1990), whose free demo held ten landscapes. This one starts with ten as well, followed by twenty harder ones. The name, art, sounds, code and levels are original.

## Quick start

The same game runs in three places: in any browser, as a web page saved to a phone's home screen, and as an iPhone, iPad and Android app made with Expo. The app lives in [`app/`](app/README.md).

You need [Node.js](https://nodejs.org) 22.13 or newer.

```
npm install
npm run dev
```

Open the address it prints. Changes to the code show up at once.

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the game while you work on it |
| `npm test` | Math tests, rule tests, and the autopilot playing every level |
| `npm run build` | Make the finished site in `dist/` |
| `npm run preview` | Look at the finished site |
| `npm run check` | Test, build, then open the finished site in your installed Chrome or Edge and look for errors |
| `npm run app:html` | Pack the whole game into one file for the phone app |
| `npm run app:build` | Build the iPhone app in the cloud and send it to TestFlight. Set up first: [app/README.md](app/README.md) |
| `node scripts/try.mjs 6 20` | Let the autopilot play level 6 with 20 shuffles and print the results |

## Put it on GitHub Pages

1. Make a new, empty repository on GitHub. Any name works.
2. In this folder, with your own name and repository filled in:
   ```
   git init -b main
   git add .
   git commit -m "Knock Twice"
   git remote add origin https://github.com/YOU/REPO.git
   git push -u origin main
   ```
3. On GitHub, open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab. If the first run failed because Pages was not switched on yet, open it and choose **Re-run all jobs**.
5. The game is at `https://YOU.github.io/REPO/`. Every push to `main` tests, builds and publishes again. If a test fails, the old version stays up.

## Put it on a phone

**Without a store.** Open the Pages address on the phone. On iPhone: Safari, **Share > Add to Home Screen**. On Android: Chrome menu, **Add to Home screen**. It opens full screen with its own icon. This way needs a connection to start.

**As an app, with Expo and TestFlight.** Follow [app/README.md](app/README.md). In short, once the code is on GitHub:

```
npm install
npm --prefix app install
npm install -g eas-cli
eas login
cd app
eas init
eas build --platform ios --profile production --auto-submit
```

The app needs no connection, feels hits through the phone's vibration motor, and plays sound with the silent switch on.

## Controls

| | |
| --- | --- |
| Mouse | Move to push the marble. Push the other way to brake. The pointer is hidden while you play; Esc frees it. |
| Touch | Swipe anywhere, as on a trackpad |
| Tilt (app) | Switch on **Settings > Tilt to steer**, then lean the device. Swiping still works |
| Keys | Arrows or WASD to roll |
| P or Esc | Pause, with settings |
| R | Restart the level |
| F | Full screen |
| Android back button (app) | Closes a panel, pauses, then leaves |

If the browser won't hide the pointer, the marble follows it instead. You can also choose that under Settings > Mouse.

## Settings

The panel opens from the button at the top right. Every change shows at once and is remembered, and **Reset** puts everything back. Close it with the cross, Esc or a tap beside it.

On touch screens the marble starts at 115%. **Vibration** and the tilt settings appear only in the app, **Mouse** only on the web. Starting values are in `DEFAULTS` and `TOUCH` in `src/config.js`.

The board fills the screen. Its outer wall runs on to the edges, under the score and buttons.

**Tilt sensitivity** at 100% gives full push at 20 degrees. **Level position** is either how you hold the device when play begins (pause and resume to set it again) or flat, for a table.

## Rules worth knowing

- Only one stone stays open. Knock its twin next and both break. Knock any other and the first one shuts.
- In levels with plates, a hollow marble repeats your path four seconds later and holds plates down, too. The dots show where it goes next.
- Quicksand pulls you under when you are slow, and steering gets heavier the deeper you sink. Water pushes you about and fills the marble in about eight seconds, moving or not. Dry land empties it.
- A bridge tile burns only while the marble is on it, and lasts 1.6 seconds in all. That is enough for four quick crossings. `BRIDGE_TIME` in `src/config.js` sets this, `SAND` and `WATER` the rest.
- Glass breaks when you leave it, so a pane is good for one crossing. It is whole again after you lose a marble.
- Coals melt the marble after 2.4 seconds, and other floors cool it. Whirls pull you round and in. Wind blows for 2 seconds, then falls calm and turns; arrows show where next. Bumpers send you off faster than you came. `COALS`, `WHIRL`, `GUST` and `BUMPER` in `src/config.js` set these.
- Finishing a level starts the next one at once.
- A gate opens while any plate with the same number of dots is down.
- You have three marbles. A lost marble starts again at the beginning, and everything else stays as it was. You can push a block somewhere useless, so there is a restart button.

## Light and circles

A sun crosses the board, and everything that stands up casts a shadow away from it: longer in the morning and evening, short at noon. The edges blur with distance, as they do outdoors. Settings > Look has these:

| Setting | What it does |
| --- | --- |
| Tile patterns | Strength of the tiled floors and walls. At 0 they are plain. To add your own, write a rule in `src/tiles.js` |
| Marble | Chrome, or plain black |
| Sunlight | "Day goes by": one day every four minutes of play. "Your clock": the light at your own time of day and season, with a moon at night. "Fixed hour", or off |
| Fixed hour | The hour used by "Fixed hour" |
| Shadows | How dark they are. At 0 they are off |

"Your clock" assumes 40 degrees north, because the game doesn't ask where you are. Change `LATITUDE` in `src/sun.js`.

Under every stone is the same black circle. What differs is the color behind it and what the circle does: orbit, bounce, slide, breathe, dissolve, go into eclipse, split in two or fall into slices. They live in [`src/motions.js`](src/motions.js). With "reduce motion" switched on, each holds one telling pose instead.

## Shape the sound

Every sound is computed from a physical model when it is needed. There are no audio files and no sound library. Settings > Sound has these, and each change plays a short sample:

| Setting | What it changes |
| --- | --- |
| Detune | How far notes may be off, in hundredths of a semitone. At 0 everything is in tune |
| Material | What everything is made of. "By object" gives clay walls, wooden stones and metal lodestones |
| Ring length | How slowly vibrations die away |
| Hardness | A felt tip or a steel one |
| Hollow body | How much guitar-like box is behind each hit |
| FM chirps | Strength and color of the electronic chirps. At 0 they are off |
| Reverb, Room size | How much room you hear, and how many meters long it is |

Every pitched sound is in C Dorian (C D Eb F G A Bb), give or take the detuning. Noises such as sand and falling rubble have no pitch, and the overtones of struck things lie between the notes, as they do in real wood and metal.

How hard you hit changes the sound, not only the volume: a tap is soft and dull, a firm hit adds the hollow body and shimmer, and a slam adds a clank, grit and a bent pitch. `touch()` in `src/synth.js` decides where these begin.

To go further, edit `MATERIALS` in `src/synth.js`: `b0` and `b1` set how long a material rings, `contact` how hard it is.

## Make a level

Levels are drawings in [`src/levels.js`](src/levels.js):

```js
{
  name: 'My Level',
  hint: 'Shown at the start.',
  map: `
##########
#O.....$O#
#.@..~~..#
#O.....:O#
##########`,
},
```

1. Copy a level and change the drawing. The legend is at the top of the file.
2. Keep every row the same length, with wall all around.
3. Leave one inner row and one inner column made only of `#`, `.`, `~` and `=` (also `:` , slopes, wind and coals, if the level has no blocks). The game repeats those to fit the window.
4. If a room is entered through a gate, put a plate inside it, or you may not get out.
5. Run `npm test`. The autopilot tries your level in five window shapes with many shuffles.

If the autopilot can't finish a level, the level may still be possible: the autopilot plans one block at a time and does not combine several. If it can finish it, the level is certainly possible.

Draw levels wide. For tall windows the game flips rows and columns.

To watch the autopilot play, start a level and type `knockTwice.autoplay()` in the browser console.

## What each file does

| File | Job |
| --- | --- |
| `src/config.js` | Sizes, speeds, slider ranges |
| `src/levels.js` | The levels, and fitting them to a window |
| `src/math.js` | Pure geometry and number functions |
| `src/game.js` | Rules and physics. Runs without a screen and reports events |
| `src/autopilot.js` | A player made of code, for the demo and the tests |
| `src/sun.js` | Where the sun or moon stands, and the color of its light |
| `src/light.js` | Shader code for shadows and the chrome marble |
| `src/motions.js` | The eight things the black circle can do under a stone |
| `src/view.js` | Draws the game state, never changes it |
| `src/shapes.js` | The shader, and drawing everything in one call |
| `src/colors.js` | OKLCH colors and palettes |
| `src/patterns.js` | The fine dot texture |
| `src/tiles.js` | Large 16 x 16 tiles: flagstones, parquet, bricks, logs and more |
| `src/sections.js` | Finds the rooms, pools and sand beds, and gives each its own look |
| `src/synth.js` | Physical models: struck bars, strings, FM chirps, the room. Pure math, no browser needed |
| `src/ground.js` | Shader code for moving sand, water and lava |
| `src/hazards.js` | Shader code for coals, glass, whirls and wind |
| `src/tuning.js` | C Dorian, and playing slightly off it |
| `src/sound.js` | Decides which sound each event makes, and mixes them |
| `src/ui.js` | Settings form, level list, saved data |
| `src/tilt.js` | Turns the lean of the device into a push |
| `src/phone.js` | Talks to the phone app: vibration, and noticing a slow phone |
| `src/main.js` | The clock, the controls and the panels |
| `test/` | Math, rules, and every level played to the end |
| `scripts/check.mjs` | Opens the finished site in a real browser |
| `scripts/icons.py` | Draws the icons. Needs Python and Pillow, and only if you want to change them |
| `public/` | Icons, home screen details and the privacy page |
| `app/` | The Expo app around the game |
| `.github/workflows/deploy.yml` | Tests, builds and puts the site on GitHub Pages |

## Math in this game

Each idea is explained in a comment where it is used.

| Concept | What it is used for | Where |
| --- | --- | --- |
| Vectors, dot product | How hard a hit was, head-on | `dot` in `math.js` |
| Reflection | Bouncing off walls | `reflect` in `math.js` |
| Swept collision, time of impact | Fast marbles never pass through walls | `sweepCircleBox` in `math.js` |
| Minkowski sum | Turning "circle against box" into "point against rounded box" | `sweepCircleBox` in `math.js` |
| Quadratic formula | Hitting a corner | `sweepPointCircle` in `math.js` |
| Closest point, clamping | Pushing the marble out of a sliding block | `overlapCircleBox` in `math.js` |
| Exponential decay | Friction | `decay` in `math.js` |
| Semi-implicit Euler | Moving the marble without inventing energy | `moveBall` in `game.js` |
| Force fields | Lodestones | `forces` in `game.js` |
| Fixed time step, interpolation | Same speed and smooth motion at every refresh rate | `frame` in `main.js`, `draw` in `view.js` |
| Delay line | The echo | `moveEcho` in `game.js` |
| Random threshold, integer hashing | Matched stones and broken walls dissolve dot by dot | `DISSOLVE`, `dotRandom` in `shapes.js` |
| Polar coordinates | Colors | `colors.js` |
| Rotation matrix | Slope and lodestone arrows | vertex shader in `shapes.js` |
| Phase, oscillation | Circles that repeat their movement forever | `phaseOf`, `motion` in `motions.js` |
| Free fall, equal area | The bouncing and the splitting circle | `motion` in `motions.js` |
| Spherical coordinates, declination | The sun's path over a day and a year | `sunArrow`, `declination` in `sun.js` |
| Ray casting, grid traversal | Shadows of walls, stones and blocks | `blocked`, `wallShade` in `light.js` |
| Line against ball | The marble's oval shadow | `ballShade` in `light.js` |
| Penumbra | Shadow edges that blur with distance | `wallShade` in `light.js` |
| Surface normals | Pixel chrome with a horizon | `chrome` in `light.js` |
| Ordered dithering, Bayer matrix | Lo-fi shadows and chrome | `bayer4` in `light.js` |
| Modular arithmetic | Dot texture, background dots, polygon folding | `patterns.js`, `shapes.js` |
| Golden-ratio sequence | Spreading the pitches of the walls evenly | `golden` in `math.js`, `wallPitch` in `synth.js` |
| Seeded random numbers, fair shuffle | Dealing symbols, repeatable tests | `rng`, `shuffle` in `math.js` |
| OKLCH color | Even brightness across the walls | `colors.js` |
| Graph coloring | Touching bricks never look alike | `colorBricks` in `colors.js` |
| Connected components | Which cells form one room or one pool | `findSections` in `sections.js` |
| Voronoi cells | Rubble walls, coals | `rubble` in `tiles.js`, `coals` in `hazards.js` |
| Perpendicular vectors, logarithmic spiral | Whirls that drag you round and in | `forces` in `game.js`, `whirl` in `hazards.js` |
| Median | Telling a slow phone from one slow frame | `tooSlow` in `phone.js` |
| Grid indexing | One number per cell | `index` in `game.js` |
| Transpose | One drawing for wide and tall windows | `transpose` in `levels.js` |
| Dijkstra's algorithm, binary heap | The autopilot's routes | `search`, `Heap` in `autopilot.js` |
| Breadth-first search over states | How the autopilot pushes a block somewhere | `pushes` in `autopilot.js` |
| Braking distance | Stopping on the spot | `steerTo` in `autopilot.js` |
| Damped harmonic oscillator | Everything that rings | `resonate` in `synth.js` |
| Vibration modes and nodes | Wood, clay, metal and glass, and why the middle of a brick sounds different from its edge | `MATERIALS`, `strike` in `synth.js` |
| Hertz contact | Harder hits sound brighter, not only louder | `contactTime` in `synth.js` |
| Helmholtz resonance | The hollow body behind hits and strings | `BODY` in `synth.js` |
| Karplus-Strong, comb and all-pass filters | Plucked strings that stay in tune | `pluck` in `synth.js` |
| Frequency modulation, running phase | Chirps, bells, switches | `chirp` in `synth.js` |
| Poisson process | Crumbs of falling rubble | `rubble` in `synth.js` |
| Image sources, Sabine's formula, convolution | Reverb of a room with a real size | `room`, `reverbTime` in `synth.js` |
| Tension and bent pitch | A slam starts sharp and settles | `resonate` in `synth.js` |
| Geometric series | Loose gates and blocks rattle to rest | `rattle` in `synth.js` |
| Twelfth root of 2 | The equal-tempered C Dorian scale | `semitone` in `math.js`, `tuning.js` |
| Minnaert's formula | Bubbles: bigger ones sound deeper | `bubble` in `synth.js` |
| Traveling waves | The swell that pushes the marble in water | `forces` in `game.js` |
| Flood fill | Which pits are filled with lava | `findLava` in `game.js` |
| Value noise, domain warping | Drifting lava crust, light on the water | `ground.js` |
| Spirals in polar coordinates | The whirl in quicksand | `sand` in `ground.js` |
| Logarithms, quantizing | Moving any pitch to the nearest note | `nearest` in `tuning.js` |
| Cents, beats | Slight detuning, shimmering double strings | `detune` in `tuning.js`, `match` in `sound.js` |

## Good to know

- Turning a phone in the middle of a level scales the board but keeps your progress. The level is cut to the new shape at the next restart.
- If a phone can't keep up, the game lowers its drawing resolution by itself, one step at a time.
- iPhones don't offer full screen to web pages, so the button is hidden there.
- With "reduce motion" switched on in your system, slopes, sand, water and lava don't drift, the sun stands still and stones open without the growing effect.
