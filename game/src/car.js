// Car physics and drivers: one arcade model shared by the player and the AI.
// The car has a heading, a forward speed and a velocity vector; grip pulls the velocity
// toward the heading, and the handbrake loosens that grip so the car drifts, lays skid
// marks and throws sparks. The AI steers at a point ahead on the racing line and brakes
// early for corners by reading the track curvature ahead.

import { CAR_PHYSICS, SPEED_KMH, TRACK_HALF } from './config.js';
import { clamp, angleDiff } from './random.js';
import { nearestSample, sampleAt, sampleIndexAt, TRACK_SAMPLES, TRACK_LENGTH, SAMPLE_COUNT } from './track.js';

export class Car {
  constructor(def, index) {
    this.def = def;
    this.index = index;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.vx = 0;
    this.vy = 0;
    this.sampleHint = 0;
    this.progress = 0; // continuous laps + fraction, the race's ground truth
    this.totalDistance = 0;
    this.lap = 1;
    this.finished = false;
    this.finishTime = null;
    this.drifting = false;
    this.offTrack = false;
    this.jump = 0;
    this.aiOffset = 0;
    this.aiSkill = 1;
    this.skidTimer = 0;
  }

  placeAt(progress, lateral) {
    const s = sampleAt(progress);
    const nx = -s.ty;
    const ny = s.tx;
    this.x = s.x + nx * lateral;
    this.y = s.y + ny * lateral;
    this.angle = Math.atan2(s.ty, s.tx);
    this.sampleHint = sampleIndexAt(progress);
    this.progress = progress;
    this.totalDistance = progress * TRACK_LENGTH;
    this.speed = 0;
    this.vx = 0;
    this.vy = 0;
  }

  // input: { throttle 0..1, brake 0..1, steer -1..1, drift bool }. dt in seconds.
  step(dt, input, onSkid) {
    const p = CAR_PHYSICS;
    const near = nearestSample(this.x, this.y, this.sampleHint);
    this.sampleHint = near.index;
    this.offTrack = near.dist > TRACK_HALF;
    const maxSpeed = this.offTrack ? p.maxSpeed * 0.52 : p.maxSpeed;
    const accel = this.offTrack ? p.offTrackAccel : p.accel;

    // Longitudinal: throttle, brake, reverse, drag.
    if (input.throttle > 0) this.speed += accel * input.throttle * dt;
    if (input.brake > 0) {
      if (this.speed > 5) this.speed -= p.brake * input.brake * dt;
      else this.speed -= p.reverseAccel * input.brake * dt;
    }
    this.speed -= this.speed * p.drag * dt * 0.25;
    this.speed = clamp(this.speed, -p.maxReverse, maxSpeed);

    // Steering: sharper at low speed, steadier at full speed; drift boosts the turn.
    const steerAuthority = clamp(Math.abs(this.speed) / 170, 0, 1) * (1 - clamp(Math.abs(this.speed) / p.maxSpeed, 0, 1) * 0.45);
    const turnBoost = input.drift ? p.driftTurnBoost : 1;
    const dir = this.speed >= 0 ? 1 : -1;
    this.angle += input.steer * p.turnRate * steerAuthority * turnBoost * dir * dt;

    // Velocity: forward along the heading, lateral damped by grip (loose while drifting).
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const fwd = this.vx * fx + this.vy * fy;
    let latX = this.vx - fwd * fx;
    let latY = this.vy - fwd * fy;
    const grip = input.drift && Math.abs(this.speed) > 120 ? p.driftGrip : p.grip;
    const damp = Math.exp(-grip * dt);
    latX *= damp;
    latY *= damp;
    const newFwd = this.speed;
    this.vx = newFwd * fx + latX;
    this.vy = newFwd * fy + latY;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Drift state: sideways slide at speed, while steering hard or handbraking.
    const latSpeed = Math.abs(latX * -fy + latY * fx);
    this.drifting = Math.abs(this.speed) > 100 && (input.drift || latSpeed > 60);
    if (this.drifting) {
      this.skidTimer -= dt;
      if (this.skidTimer <= 0) {
        this.skidTimer = 0.03;
        if (onSkid) onSkid(this);
      }
    }

    // Soft walls: push the car back inside the track instead of stopping it dead.
    const after = nearestSample(this.x, this.y, this.sampleHint);
    this.sampleHint = after.index;
    const limit = TRACK_HALF + 14;
    if (after.dist > limit) {
      const s = TRACK_SAMPLES[after.index];
      const excess = after.dist - limit;
      const nx = (this.x - s.x) / after.dist;
      const ny = (this.y - s.y) / after.dist;
      this.x -= nx * excess;
      this.y -= ny * excess;
      // Scrub speed along the wall normal and spark.
      const vn = this.vx * nx + this.vy * ny;
      if (vn > 0) {
        this.vx -= nx * vn * 1.4;
        this.vy -= ny * vn * 1.4;
        this.speed *= 0.985;
      }
      if (onSkid) onSkid(this, true);
    }

    // Continuous progress: signed arc-length step from the sample index delta.
    let di = after.index - near.index;
    if (di > SAMPLE_COUNT / 2) di -= SAMPLE_COUNT;
    if (di < -SAMPLE_COUNT / 2) di += SAMPLE_COUNT;
    const stepDist = di * (TRACK_LENGTH / SAMPLE_COUNT) + after.along - near.along;
    this.totalDistance += stepDist;
    this.progress = this.totalDistance / TRACK_LENGTH;
    this.jump = 0;
  }

  speedKmh() {
    return Math.abs(this.speed) * SPEED_KMH;
  }
}

// The AI driver: aim at a point ahead on the racing line, brake for curvature ahead,
// keep its own lane offset, and rubber-band gently toward the player's pace.
export function aiDrive(car, player, dt) {
  const p = CAR_PHYSICS;
  const lookAhead = clamp(90 + Math.abs(car.speed) * 0.42, 90, 320);
  const target = sampleAt(car.progress + lookAhead / TRACK_LENGTH);
  const nx = -target.ty;
  const ny = target.tx;
  const tx = target.x + nx * car.aiOffset;
  const ty = target.y + ny * car.aiOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(car.angle, wantAngle) * 2.4, -1, 1);

  // Corner speed: read the sharpest curve in the next stretch and brake early.
  let worstCurve = 0;
  for (let d = 40; d <= 320; d += 40) {
    const s = sampleAt(car.progress + d / TRACK_LENGTH);
    if (s.curve > worstCurve) worstCurve = s.curve;
  }
  let targetSpeed = p.maxSpeed;
  if (worstCurve > 0.0006) targetSpeed = Math.min(targetSpeed, p.maxSpeed - worstCurve * 30000);
  targetSpeed = clamp(targetSpeed, 140, p.maxSpeed);

  // Rubber band: a rival far ahead eases off, one far behind finds a little more.
  const gap = player ? player.totalDistance - car.totalDistance : 0;
  if (gap > 500) targetSpeed *= 1.07;
  else if (gap < -500) targetSpeed *= 0.93;
  targetSpeed *= car.aiSkill;

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 30 ? 1 : 0;
  const drift = Math.abs(steer) > 0.82 && car.speed > 190 && worstCurve > 0.0012;
  return { throttle, brake, steer, drift };
}

// Resolve car-to-car bumps: push overlapping cars apart and trade a little speed.
export function resolveCarCollisions(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_PHYSICS.radius * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = 0.5;
        const avx = a.vx;
        const avy = a.vy;
        a.vx = a.vx * (1 - swap) + b.vx * swap;
        a.vy = a.vy * (1 - swap) + b.vy * swap;
        b.vx = b.vx * (1 - swap) + avx * swap;
        b.vy = b.vy * (1 - swap) + avy * swap;
      }
    }
  }
}
