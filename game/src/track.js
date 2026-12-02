// The harbour circuit: a closed Catmull-Rom spline through the control points, sampled
// into a dense polyline with per-sample position, tangent, curvature and arc length.
// Lap progress is measured in arc length along this loop, so the lap counter, the
// minimap, the AI racing line and the jump bridge all read the same truth.

import { TRACK_POINTS, TRACK_HALF, JUMP_START, JUMP_END } from './config.js';
import { clamp } from './random.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, tx: 0, ty: 0, dist: 0, curve: 0 });
    }
  }
  // Tangents and arc lengths.
  const m = samples.length;
  let total = 0;
  for (let i = 0; i < m; i += 1) {
    const a = samples[(i - 1 + m) % m];
    const b = samples[(i + 1) % m];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    samples[i].dist = total;
    total += Math.hypot(samples[(i + 1) % m].x - samples[i].x, samples[(i + 1) % m].y - samples[i].y);
  }
  // Curvature: how sharply the tangent turns, used by the AI to brake early.
  for (let i = 0; i < m; i += 1) {
    const a = samples[(i - 6 + m) % m];
    const b = samples[(i + 6) % m];
    const angA = Math.atan2(a.ty, a.tx);
    const angB = Math.atan2(b.ty, b.tx);
    let d = angB - angA;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    const segLen = Math.max(1, samples[(i + 6) % m].dist - samples[(i - 6 + m) % m].dist);
    samples[i].curve = Math.abs(d) / segLen;
  }
  return { samples, length: total };
}

const built = buildSamples();
export const TRACK_SAMPLES = built.samples;
export const TRACK_LENGTH = built.length;
export const SAMPLE_COUNT = built.samples.length;

export function sampleAt(progress) {
  const p = ((progress % 1) + 1) % 1;
  const idx = Math.floor(p * SAMPLE_COUNT) % SAMPLE_COUNT;
  return TRACK_SAMPLES[idx];
}

export function sampleIndexAt(progress) {
  const p = ((progress % 1) + 1) % 1;
  return Math.floor(p * SAMPLE_COUNT) % SAMPLE_COUNT;
}

// Nearest sample to a point, searching outward from a hint index (cars move a little
// per frame, so the hint stays close and the search is cheap).
export function nearestSample(x, y, hint) {
  let best = hint;
  let bestD = Infinity;
  const m = SAMPLE_COUNT;
  for (let k = -40; k <= 40; k += 1) {
    const i = (((hint + k) % m) + m) % m;
    const s = TRACK_SAMPLES[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the window missed (a respawn or a big jump), fall back to a full scan.
  if (bestD > TRACK_HALF * TRACK_HALF * 4) {
    for (let i = 0; i < m; i += 1) {
      const s = TRACK_SAMPLES[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const s = TRACK_SAMPLES[best];
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = dx * -s.ty + dy * s.tx;
  const along = dx * s.tx + dy * s.ty;
  return { index: best, progress: best / m, lateral, along, dist: Math.sqrt(bestD) };
}

export function isOnTrack(x, y, hint) {
  return nearestSample(x, y, hint).dist <= TRACK_HALF;
}

export function isOnJump(progress) {
  const p = ((progress % 1) + 1) % 1;
  return p >= JUMP_START && p <= JUMP_END;
}

// Jump height 0..1 across the bridge: the car lifts, its shadow stays on the deck.
export function jumpHeight(progress) {
  if (!isOnJump(progress)) return 0;
  const t = (progress - JUMP_START) / (JUMP_END - JUMP_START);
  return Math.sin(clamp(t, 0, 1) * Math.PI);
}

export function trackPointAtDistance(distance) {
  const d = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const idx = Math.floor((d / TRACK_LENGTH) * SAMPLE_COUNT) % SAMPLE_COUNT;
  return TRACK_SAMPLES[idx];
}
