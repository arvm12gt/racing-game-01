// NEON HARBOUR GP — boot and game loop.
// Normal play: a fixed-timestep loop (60 Hz), countdown, racing, results, restart.
// Shot mode (?shot=cover|start|drift|finish): stage one deterministic frame and draw
// it once, so a headless screenshot is exactly reproducible from the seed.

import { SEED_DEFAULT } from './config.js';
import { Race, PHASE_TITLE, PHASE_COUNTDOWN, PHASE_RACING, PHASE_FINISHED } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { stageShot, shotSeed } from './shots.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input();
input.attach();
const audio = new AudioEngine();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = shotSeed(params);
const race = new Race(seed);

function fitCanvas() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

if (shotName) {
  // Deterministic shutter: stage the scene, draw one frame at a fixed clock, stop.
  stageShot(shotName, race);
  race.fps = 60;
  const shotTime = 62.5;
  renderer.draw(race, shotTime);
  document.title = `NEON HARBOUR GP — shot ${shotName}`;
} else {
  // Live game loop with a fixed timestep accumulator.
  let last = performance.now();
  let acc = 0;
  let fpsFrames = 0;
  let fpsTime = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    acc += dt;
    fpsFrames += 1;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      race.fps = fpsFrames / fpsTime;
      fpsFrames = 0;
      fpsTime = 0;
    }
    handleMenus();
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      race.step(STEP, input.drive());
      acc -= STEP;
      steps += 1;
    }
    if (steps === 5) acc = 0;
    audio.engine(race.player.speedKmh(), race.player.drifting);
    renderer.draw(race, now / 1000);
    input.endFrame();
    requestAnimationFrame(frame);
  }

  function handleMenus() {
    const clicked = input.mouse.clicked;
    const enter = input.wasPressed('enter');
    if (race.phase === PHASE_TITLE && (enter || clicked)) {
      audio.ensure();
      race.startCountdown();
      audio.countdownTick(false);
    } else if (race.phase === PHASE_FINISHED && (input.wasPressed('r') || clicked)) {
      const fresh = new Race(seed);
      Object.assign(race, fresh);
    } else if (input.wasPressed('r') && race.phase === PHASE_RACING) {
      const fresh = new Race(seed);
      Object.assign(race, fresh);
    } else if (input.wasPressed('p')) {
      // Pause is a freeze of the loop's stepping, handled by skipping steps below.
      race.paused = !race.paused;
    }
    if (race.phase === PHASE_COUNTDOWN && race.countdownShown === 0) {
      audio.countdownTick(true);
    }
  }

  // Pause support: wrap step so a paused race holds its frame.
  const realStep = race.step.bind(race);
  race.step = function pausedStep(dt, drive) {
    if (race.paused) return;
    realStep(dt, drive);
  };

  requestAnimationFrame(frame);
}
