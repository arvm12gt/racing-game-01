// Race state: the countdown, the laps, the positions, the clock and the finish.
// The player and the four AI cars all race the same 3 laps; position is whoever has
// covered the most arc length. The race is deterministic from its seed: the grid,
// the AI skill spread and the autopilot all derive from it.

import { CARS, TOTAL_LAPS, SEED_DEFAULT } from './config.js';
import { makeRng, range, formatTime, angleDiff } from './random.js';
import { Car, aiDrive, resolveCarCollisions } from './car.js';
import { TRACK_LENGTH, sampleAt } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export class Race {
  constructor(seed = SEED_DEFAULT) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.cars = CARS.map((def, i) => new Car(def, i));
    this.phase = PHASE_TITLE;
    this.countdown = 0;
    this.countdownShown = 3;
    this.time = 0;
    this.frame = 0;
    this.fps = 60;
    this.lapStartTime = 0;
    this.currentLapTime = 0;
    this.bestLap = null;
    this.lastLap = null;
    this.position = 1;
    this.positions = [];
    this.results = [];
    this.flash = '';
    this.flashTimer = 0;
    this.skids = [];
    this.particles = [];
    this.message = '';
    this.setupGrid();
  }

  setupGrid() {
    // Grid slots behind the start line, staggered two by two; the player starts last
    // so the race is a fight forward from the first corner.
    const order = [1, 2, 3, 4, 0];
    const slots = [0.994, 0.984, 0.974, 0.964, 0.954];
    const laterals = [-34, 34, -34, 34, -34];
    for (let slot = 0; slot < order.length; slot += 1) {
      const car = this.cars[order[slot]];
      car.placeAt(slots[slot], laterals[slot]);
      car.aiOffset = range(this.rng, -42, 42);
      car.aiSkill = range(this.rng, 0.94, 1.0);
    }
    // The player is the fastest car on paper; the field stays close for a whole race.
    this.cars[0].aiSkill = 1;
    this.updatePositions();
  }

  startCountdown() {
    this.phase = PHASE_COUNTDOWN;
    this.countdown = 3.6;
    this.countdownShown = 3;
    this.time = 0;
    this.frame = 0;
    this.lapStartTime = 0;
    this.bestLap = null;
    this.lastLap = null;
    this.results = [];
    for (const car of this.cars) {
      car.finished = false;
      car.finishTime = null;
      car.lap = 1;
    }
  }

  get player() {
    return this.cars[0];
  }

  updatePositions() {
    const sorted = [...this.cars].sort((a, b) => b.totalDistance - a.totalDistance);
    this.positions = sorted.map((car) => car.index);
    this.position = this.positions.indexOf(0) + 1;
  }

  // One fixed step. `input` is the player's keyboard state; AI cars drive themselves.
  step(dt, input) {
    this.frame += 1;
    if (this.phase === PHASE_COUNTDOWN) {
      this.countdown -= dt;
      const shown = Math.ceil(this.countdown - 0.6);
      if (shown !== this.countdownShown && shown >= 0) this.countdownShown = shown;
      if (this.countdown <= 0) {
        this.phase = PHASE_RACING;
        this.flash = 'GO!';
        this.flashTimer = 1.0;
      }
      return;
    }
    if (this.phase !== PHASE_RACING) return;

    this.time += dt;
    this.currentLapTime = this.time - this.lapStartTime;

    const player = this.player;
    for (const car of this.cars) {
      const drive = car.def.ai ? aiDrive(car, player, dt) : input;
      car.step(dt, drive, (c, scrape) => this.addSkid(c, scrape));
    }
    resolveCarCollisions(this.cars);
    this.updatePositions();

    // Wrong-way recovery: a shunt can spin a car around, and the racing line then
    // sits behind it. After 2.5 s facing the wrong way, reset the car onto the
    // centreline at its own progress, facing the right way — nobody gets a DNF.
    for (const car of this.cars) {
      const tangent = sampleAt(car.progress);
      const wrongWay = Math.abs(angleDiff(car.angle, Math.atan2(tangent.ty, tangent.tx))) > 1.9;
      car.wrongWayTime = wrongWay ? (car.wrongWayTime ?? 0) + dt : 0;
      if (car.wrongWayTime > 2.5) {
        car.placeAt(car.progress, 0);
        car.wrongWayTime = 0;
        if (car.index === 0) {
          this.flash = 'RESET TO TRACK';
          this.flashTimer = 1.2;
        }
      }
    }

    // Lap counting off the player's continuous progress. The grid sits just behind
    // the line, so the first crossing only starts lap timing — it is not a lap.
    // Only forward crossings count: a collision can shove a car back over the line,
    // and that must never record a bogus lap time.
    const lap = Math.floor(player.progress) + 1;
    if (lap > player.lap) {
      if (player.lap === 1 && lap === 2) {
        this.lapStartTime = this.time;
      } else if (lap <= TOTAL_LAPS + 1) {
        const lapTime = this.time - this.lapStartTime;
        this.lastLap = lapTime;
        if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
        this.lapStartTime = this.time;
      }
      player.lap = lap;
      if (lap === TOTAL_LAPS) {
        this.flash = 'FINAL LAP';
        this.flashTimer = 1.6;
      } else if (lap <= TOTAL_LAPS) {
        this.flash = `LAP ${lap}`;
        this.flashTimer = 1.4;
      }
    }

    // Finish: the player crosses the line after lap 3; rivals finish on their own time.
    for (const car of this.cars) {
      if (!car.finished && Math.floor(car.progress) >= TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = this.time;
        this.results.push(car);
      }
    }
    if (player.finished && this.results.length === this.cars.length) {
      this.phase = PHASE_FINISHED;
    } else if (player.finished && this.phase === PHASE_RACING) {
      // Keep racing until the field comes home, but the player's race is done.
      this.message = 'FINISHED — waiting for the field';
    }
    if (this.flashTimer > 0) this.flashTimer -= dt;
    this.updateParticles(dt);
  }

  addSkid(car, scrape) {
    if (this.skids.length > 400) this.skids.shift();
    const back = 16;
    const bx = car.x - Math.cos(car.angle) * back;
    const by = car.y - Math.sin(car.angle) * back;
    this.skids.push({ x: bx, y: by, angle: car.angle, life: scrape ? 0.5 : 1.6, spark: !!scrape });
    if (scrape && this.particles.length < 240) {
      this.particles.push({
        x: car.x, y: car.y,
        vx: (this.rng() - 0.5) * 260, vy: (this.rng() - 0.5) * 260,
        life: 0.5, max: 0.5, color: '#ffd23e', size: 2.5,
      });
    }
  }

  addSmoke(car) {
    if (this.particles.length > 260) return;
    this.particles.push({
      x: car.x - Math.cos(car.angle) * 16 + (this.rng() - 0.5) * 14,
      y: car.y - Math.sin(car.angle) * 16 + (this.rng() - 0.5) * 14,
      vx: (this.rng() - 0.5) * 40, vy: (this.rng() - 0.5) * 40 - 12,
      life: 0.9, max: 0.9, color: '#9fb4d8', size: 7,
    });
  }

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const skid of this.skids) skid.life -= dt * 0.55;
    this.skids = this.skids.filter((s) => s.life > 0);
  }

  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalDistance - a.totalDistance;
    });
  }

  statusLine() {
    const p = this.player;
    return {
      lap: Math.min(p.lap, TOTAL_LAPS),
      totalLaps: TOTAL_LAPS,
      position: this.position,
      cars: this.cars.length,
      speedKmh: Math.round(p.speedKmh()),
      time: formatTime(this.time),
      // After the finish the lap clock is frozen on the last completed lap.
      lapTime: formatTime(this.phase === PHASE_FINISHED ? this.lastLap : this.currentLapTime),
      bestLap: formatTime(this.bestLap),
      lastLap: formatTime(this.lastLap),
      frame: this.frame,
      fps: Math.round(this.fps),
      seed: this.seed,
      trackMeters: Math.round(TRACK_LENGTH),
    };
  }
}
