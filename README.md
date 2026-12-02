# NEON HARBOUR GP

[![Best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/arvm12gt/racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/arvm12gt/racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A night neon harbour circuit racer for the make.fun Best racing game bounty.
Five cars, three laps, one harbour loop: a container-yard hairpin, a crane-gantry
chicane, and a jump bridge over the harbour mouth, all under neon.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no build step, no downloads.

- **↑ / W** accelerate, **↓ / S** brake & reverse, **← → / A D** steer
- **Space** handbrake drift — hold it through the hairpin and you will feel it
- **P** pause, **R** restart, **Enter** / click to start
- Mouse: click the start button and the results-screen restart

## The race

- **Track:** a closed harbour loop you can recognise from one screenshot — docks,
  container stacks, gantry cranes, moored boats, a lighthouse, and the checkered
  finish gantry on the south quay straight.
- **Cars:** you are #07 in cyan; VESPER #22, ORION #41, JOLT #58 and EMBER #93
  chase you with distinct colours, numbers and racing lines.
- **Rules:** 3 laps, positions by distance covered, best-lap tracking, a 3-2-1
  lights start, and a results board when the field comes home.
- **Feel:** braking early pays in the hairpin, drifting lays skid marks and throws
  sparks, and the jump bridge lifts your car clean over the harbour mouth.
- **HUD:** lap counter, position, speedometer, race timer, best lap, minimap, and
  a bottom data bar (frame / fps / seed / time) — everything the race needs,
  nothing on the road.

## Structure

| File | Job |
| --- | --- |
| `game/src/config.js` | Track shape, cars, physics constants, palette |
| `game/src/random.js` | Seeded RNG, angles, time formatting |
| `game/src/track.js` | Spline circuit, arc-length progress, jump zone |
| `game/src/car.js` | Arcade car physics, AI driver, collisions |
| `game/src/race.js` | Countdown, laps, positions, timing, results |
| `game/src/render.js` | Harbour, track, cars, HUD, minimap, data bar |
| `game/src/audio.js` | Synthesised engine, beeps and skid (WebAudio) |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/shots.js` | Deterministic screenshot scenes (?shot=…) |
| `game/src/main.js` | Boot, fixed-timestep loop, shot mode |

Screenshots are deterministic renders of the game's own code: `?shot=cover`,
`?shot=start`, `?shot=drift` and `?shot=finish`, each with `&seed=7`.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to
`/output` and writes `dossier.json` with `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
