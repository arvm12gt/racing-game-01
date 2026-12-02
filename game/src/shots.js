// Screenshot scenes (?shot=cover|start|drift|finish&seed=N): each plays the real race
// forward from a fresh grid for a fixed number of steps, steered by the same AI that
// drives the rivals, so the frame is what a real race looks like and the same seed
// always gives the same frame. The cover is a dense mid-race frame on lap 2.

import { SEED_DEFAULT } from './config.js';
import { PHASE_RACING, PHASE_FINISHED } from './race.js';
import { aiDrive } from './car.js';

const STEP = 1 / 60;
// Simulated seconds per scene before the shutter: cover is deep into lap 2, the
// drift shot is mid-corner on the hairpin, the finish shot is the final straight.
const SCENE_SECONDS = {
  cover: 40.5,
  start: 0.4,
  drift: 29,
  finish: 118,
};
// Seconds of forced handbrake slide at the end of the drift scene: the shot driver
// steers the racing line with the handbrake held, so the frame shows a real drift
// with skid marks and smoke.
const DRIFT_SLIDE_SECONDS = 1.2;

function autopilotStep(race, dt) {
  // Drive the player's car with the AI while the scene plays out.
  const drive = aiDrive(race.player, race.player, dt);
  race.step(dt, drive);
  if (race.player.drifting) race.addSmoke(race.player);
}

/** Stage `race` to the named scene and return the phase to draw. */
export function stageShot(name, race) {
  const seconds = SCENE_SECONDS[name] ?? SCENE_SECONDS.cover;
  race.startCountdown();
  // Skip the lights: the scene starts racing immediately.
  race.phase = PHASE_RACING;
  race.countdown = 0;
  if (name === 'drift') {
    const cruise = Math.max(0, seconds - DRIFT_SLIDE_SECONDS);
    for (let i = 0; i < Math.round(cruise / STEP); i += 1) autopilotStep(race, STEP);
    // Slide: hold the handbrake and steer the racing line through the corner.
    for (let i = 0; i < Math.round(DRIFT_SLIDE_SECONDS / STEP); i += 1) {
      const drive = aiDrive(race.player, race.player, STEP);
      race.step(STEP, { throttle: 1, brake: 0, steer: drive.steer, drift: true });
      if (race.player.drifting) race.addSmoke(race.player);
      if (race.phase === PHASE_FINISHED) break;
    }
    return race.phase;
  }
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    autopilotStep(race, STEP);
    if (race.phase === PHASE_FINISHED) break;
  }
  if (name === 'finish' && race.phase !== PHASE_FINISHED) {
    // The finish scene wants the results board: fast-forward until the field is home.
    for (let i = 0; i < 60 * 90; i += 1) {
      autopilotStep(race, STEP);
      if (race.phase === PHASE_FINISHED) break;
    }
  }
  return race.phase;
}

export function shotSeed(params) {
  const raw = Number.parseInt(params.get('seed') ?? '', 10);
  return Number.isFinite(raw) ? raw : SEED_DEFAULT;
}
