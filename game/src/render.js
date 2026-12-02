// All drawing: the night harbour, the neon track, the cars, and the HUD.
// Everything is canvas vector art, no images: water, docks, containers, cranes, the
// checkered finish gantry, skid marks, drift smoke, headlight beams and the full race
// HUD (lap, position, speed, timer, minimap, data bar) are drawn every frame.

import {
  WORLD, TRACK_WIDTH, TRACK_HALF, CONTAINERS, CRANES, PALETTE,
  GAME_TITLE, GAME_SUBTITLE, TOTAL_LAPS, JUMP_START, JUMP_END,
} from './config.js';
import { clamp, formatTime } from './random.js';
import {
  TRACK_SAMPLES, SAMPLE_COUNT, TRACK_LENGTH, sampleAt, jumpHeight,
} from './track.js';
import { PHASE_TITLE, PHASE_COUNTDOWN, PHASE_RACING, PHASE_FINISHED } from './race.js';

const VIEW_HEIGHT = 980;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 720;
    this.scale = 1;
    this.camX = 0;
    this.camY = 0;
  }

  resize(w, h) {
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;
  }

  draw(race, t) {
    const ctx = this.ctx;
    const player = race.player;
    const scale = this.height / VIEW_HEIGHT;
    this.scale = scale;
    // Camera: follow the player with a look-ahead along its heading.
    const look = 130;
    this.camX = player.x + Math.cos(player.angle) * look - this.width / 2 / scale;
    this.camY = player.y + Math.sin(player.angle) * look - this.height / 2 / scale;

    ctx.save();
    ctx.fillStyle = '#04070f';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.scale(scale, scale);
    ctx.translate(-this.camX, -this.camY);

    this.drawWater(ctx, t);
    this.drawDocks(ctx);
    this.drawTrack(ctx, t);
    this.drawSkids(ctx, race);
    this.drawParticles(ctx, race);
    this.drawCars(ctx, race, t);
    ctx.restore();

    this.drawHud(ctx, race, t);
    if (race.phase === PHASE_TITLE) this.drawTitleScreen(ctx, race);
    if (race.phase === PHASE_COUNTDOWN) this.drawCountdown(ctx, race);
    if (race.phase === PHASE_FINISHED) this.drawResults(ctx, race);
    if (race.flashTimer > 0 && race.phase === PHASE_RACING) this.drawFlash(ctx, race);
  }

  drawWater(ctx, t) {
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(this.camX - 60, this.camY - 60, this.width / this.scale + 120, this.height / this.scale + 120);
    // Slow harbour swell: deterministic sine wave lines.
    ctx.strokeStyle = PALETTE.waterLine;
    ctx.lineWidth = 2;
    const step = 90;
    const x0 = Math.floor((this.camX - 60) / step) * step;
    const x1 = this.camX + this.width / this.scale + 60;
    const y0 = Math.floor((this.camY - 60) / step) * step;
    const y1 = this.camY + this.height / this.scale + 60;
    ctx.beginPath();
    for (let y = y0; y <= y1; y += step) {
      for (let x = x0; x <= x1; x += 18) {
        const yy = y + Math.sin(x * 0.01 + t * 0.7 + y * 0.05) * 6;
        if (x === x0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
    }
    ctx.stroke();
    // Moored boats: small hulls with a mast light, bobbing on the same swell.
    for (let i = 0; i < 7; i += 1) {
      const bx = 180 + i * 300;
      const by = 1500 + Math.sin(i * 2.1) * 26;
      const bob = Math.sin(t * 0.9 + i) * 3;
      ctx.fillStyle = '#1c2f4d';
      ctx.beginPath();
      ctx.ellipse(bx, by + bob, 46, 14, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffb020';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by + bob - 8);
      ctx.lineTo(bx, by + bob - 34);
      ctx.stroke();
      ctx.fillStyle = '#ff2d95';
      ctx.beginPath();
      ctx.arc(bx, by + bob - 36, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawDocks(ctx) {
    // Concrete quay slabs along the south and east edges.
    ctx.fillStyle = PALETTE.quay;
    ctx.fillRect(180, 1380, 2000, 130);
    ctx.fillRect(2180, 500, 130, 900);
    ctx.strokeStyle = '#22314d';
    ctx.lineWidth = 3;
    ctx.strokeRect(180, 1380, 2000, 130);
    // Container stacks.
    for (const yard of CONTAINERS) {
      for (let r = 0; r < yard.rows; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          const cw = yard.w / 4 - 6;
          const ch = 24;
          const cx = yard.x + c * (yard.w / 4) + 3;
          const cy = yard.y + r * (ch + 4);
          ctx.fillStyle = yard.palette[(r + c) % yard.palette.length];
          ctx.fillRect(cx, cy, cw, ch);
          ctx.strokeStyle = 'rgba(0,0,0,0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx, cy, cw, ch);
        }
      }
    }
    // Gantry cranes: legs, beam and a hook line over the north straight.
    for (const crane of CRANES) {
      ctx.strokeStyle = '#ffb020';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(crane.x - 70, crane.y + 90);
      ctx.lineTo(crane.x - 70, crane.y - 70);
      ctx.lineTo(crane.x + 70, crane.y - 70);
      ctx.lineTo(crane.x + 70, crane.y + 90);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(crane.x - 70, crane.y - 70);
      ctx.lineTo(crane.x + 40, crane.y + 30);
      ctx.moveTo(crane.x + 70, crane.y - 70);
      ctx.lineTo(crane.x - 40, crane.y + 30);
      ctx.stroke();
      ctx.strokeStyle = '#e8eefc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(crane.x + 20, crane.y - 70);
      ctx.lineTo(crane.x + 20, crane.y - 6);
      ctx.stroke();
      ctx.fillStyle = '#ff2d95';
      ctx.fillRect(crane.x + 12, crane.y - 6, 16, 14);
    }
    // Lighthouse on the point, sweeping its beam.
    ctx.fillStyle = '#e8eefc';
    ctx.fillRect(636, 330, 26, 78);
    ctx.fillStyle = '#ff2d95';
    ctx.fillRect(636, 330, 26, 16);
    ctx.fillStyle = '#fff7c0';
    ctx.beginPath();
    ctx.arc(649, 322, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  drawTrack(ctx, t) {
    // Asphalt ribbon: stroke the sampled loop with a wide line, then neon edges.
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(TRACK_SAMPLES[0].x, TRACK_SAMPLES[0].y);
      for (let i = 1; i < SAMPLE_COUNT; i += 1) ctx.lineTo(TRACK_SAMPLES[i].x, TRACK_SAMPLES[i].y);
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path();
    ctx.strokeStyle = '#05080f';
    ctx.lineWidth = TRACK_WIDTH + 16;
    ctx.stroke();
    path();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_WIDTH;
    ctx.stroke();
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    path();
    ctx.strokeStyle = 'rgba(232, 238, 252, 0.28)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
    // Neon edges: cyan on one kerb, pink on the other, offset from the centreline.
    this.drawTrackEdge(ctx, TRACK_HALF - 4, PALETTE.neonCyan);
    this.drawTrackEdge(ctx, -(TRACK_HALF - 4), PALETTE.neonPink);
    // Kerb stripes on the hairpin and chicane: alternating red/white blocks along the edge.
    this.drawKerb(ctx, 0.47, 0.56);
    this.drawKerb(ctx, 0.86, 0.93);
    // The jump bridge: planks over the harbour mouth, following the track's curve,
    // with water showing through the gap beneath the deck.
    const jStart = Math.floor(JUMP_START * SAMPLE_COUNT);
    const jEnd = Math.floor(JUMP_END * SAMPLE_COUNT);
    ctx.beginPath();
    ctx.moveTo(TRACK_SAMPLES[jStart].x, TRACK_SAMPLES[jStart].y);
    for (let i = jStart + 1; i <= jEnd; i += 1) ctx.lineTo(TRACK_SAMPLES[i].x, TRACK_SAMPLES[i].y);
    ctx.strokeStyle = '#8a6a2f';
    ctx.lineWidth = TRACK_WIDTH - 10;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 176, 32, 0.85)';
    ctx.lineWidth = 3;
    for (let i = jStart; i <= jEnd; i += 4) {
      const s = TRACK_SAMPLES[i];
      const nx = -s.ty;
      const ny = s.tx;
      ctx.beginPath();
      ctx.moveTo(s.x - nx * (TRACK_HALF - 6), s.y - ny * (TRACK_HALF - 6));
      ctx.lineTo(s.x + nx * (TRACK_HALF - 6), s.y + ny * (TRACK_HALF - 6));
      ctx.stroke();
    }
    this.drawStartLine(ctx);
  }

  drawTrackEdge(ctx, offset, color) {
    ctx.beginPath();
    for (let i = 0; i < SAMPLE_COUNT; i += 1) {
      const s = TRACK_SAMPLES[i];
      const x = s.x + -s.ty * offset;
      const y = s.y + s.tx * offset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawKerb(ctx, from, to) {
    const steps = 26;
    for (let i = 0; i < steps; i += 1) {
      const p = from + ((to - from) * i) / steps;
      const s = sampleAt(p);
      const nx = -s.ty;
      const ny = s.tx;
      ctx.fillStyle = i % 2 === 0 ? '#ff2d2d' : '#f5f5f5';
      ctx.save();
      ctx.translate(s.x + nx * (TRACK_HALF - 8), s.y + ny * (TRACK_HALF - 8));
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
  }

  drawStartLine(ctx) {
    // Checkered finish line: a 2-row band of squares across the track at progress 0,
    // with a FINISH gantry banner above it.
    const s = sampleAt(0);
    const nx = -s.ty;
    const ny = s.tx;
    const rows = 2;
    const cols = 10;
    const cell = TRACK_WIDTH / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.checkerA : PALETTE.checkerB;
        const cx = s.x + nx * (-TRACK_HALF + (c + 0.5) * cell) + s.tx * ((r - 0.5) * cell);
        const cy = s.y + ny * (-TRACK_HALF + (c + 0.5) * cell) + s.ty * ((r - 0.5) * cell);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(s.ty, s.tx));
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
    // Gantry posts and banner.
    ctx.fillStyle = '#0a1226';
    ctx.fillRect(s.x + nx * (TRACK_HALF + 4) - 6, s.y + ny * (TRACK_HALF + 4) - 6, 12, 12);
    ctx.fillRect(s.x - nx * (TRACK_HALF + 4) - 6, s.y - ny * (TRACK_HALF + 4) - 6, 12, 12);
    ctx.save();
    ctx.translate(s.x, s.y - 96);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillStyle = '#0a1226';
    ctx.fillRect(-92, -16, 184, 30);
    ctx.strokeStyle = PALETTE.neonCyan;
    ctx.lineWidth = 2;
    ctx.strokeRect(-92, -16, 184, 30);
    ctx.fillStyle = '#f5f5f5';
    ctx.font = '700 19px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ FINISH ★', 0, 0);
    ctx.restore();
  }

  drawSkids(ctx, race) {
    ctx.save();
    for (const skid of race.skids) {
      ctx.globalAlpha = clamp(skid.life, 0, 0.55);
      ctx.fillStyle = '#05070c';
      ctx.save();
      ctx.translate(skid.x, skid.y);
      ctx.rotate(skid.angle);
      ctx.fillRect(-16, -3, 32, 6);
      ctx.restore();
    }
    ctx.restore();
  }

  drawParticles(ctx, race) {
    for (const pt of race.particles) {
      const a = clamp(pt.life / pt.max, 0, 1);
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.6 - a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCars(ctx, race, t) {
    // Far cars first so the player draws on top.
    const sorted = [...race.cars].sort((a, b) => b.y - a.y);
    for (const car of sorted) this.drawCar(ctx, car, race, t);
  }

  drawCar(ctx, car, race, t) {
    const jump = jumpHeight(car.progress);
    const lift = jump * 26;
    const scale = 1 + jump * 0.22;
    const shadowX = car.x + jump * 10;
    const shadowY = car.y + jump * 16;
    // Shadow stays on the deck while the car lifts over the jump.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, 24 * scale, 12 * scale, car.angle, 0, Math.PI * 2);
    ctx.fill();
    // Headlight beams into the night.
    const hx = car.x + Math.cos(car.angle) * 20;
    const hy = car.y + Math.sin(car.angle) * 20 - lift;
    const beam = ctx.createRadialGradient(hx, hy, 4, hx, hy, 150);
    beam.addColorStop(0, 'rgba(255, 244, 190, 0.20)');
    beam.addColorStop(1, 'rgba(255, 244, 190, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.arc(hx, hy, 150, 0, Math.PI * 2);
    ctx.fill();
    // Neon underglow.
    ctx.save();
    ctx.translate(car.x, car.y - lift);
    ctx.rotate(car.angle);
    ctx.scale(scale, scale);
    ctx.shadowColor = car.def.glow;
    ctx.shadowBlur = 16;
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.roundRect(-21, -11, 42, 22, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Nose, cabin, rear wing: distinct silhouette per car.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.roundRect(8, -8, 11, 16, 3);
    ctx.fill();
    ctx.fillStyle = '#0b1526';
    ctx.beginPath();
    ctx.roundRect(-6, -8, 14, 16, 4);
    ctx.fill();
    ctx.fillStyle = car.def.color;
    ctx.fillRect(-21, -13, 5, 26);
    // Wheels.
    ctx.fillStyle = '#05070c';
    ctx.fillRect(-14, -13, 9, 5);
    ctx.fillRect(-14, 8, 9, 5);
    ctx.fillRect(9, -13, 9, 5);
    ctx.fillRect(9, 8, 9, 5);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.def.number, 1, 0);
    ctx.restore();
    // Player marker: a small chevron above the player's car.
    if (car.index === 0) {
      const bob = Math.sin(t * 4) * 3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(car.x - 8, car.y - 34 - lift + bob);
      ctx.lineTo(car.x + 8, car.y - 34 - lift + bob);
      ctx.lineTo(car.x, car.y - 24 - lift + bob);
      ctx.closePath();
      ctx.fill();
    }
    // Name tag for rivals.
    if (car.index !== 0) {
      ctx.fillStyle = 'rgba(232, 238, 252, 0.85)';
      ctx.font = '700 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(car.def.name, car.x, car.y - 28 - lift);
    }
  }

  drawHud(ctx, race, t) {
    const s = race.statusLine();
    const W = this.width;
    const H = this.height;
    ctx.textBaseline = 'alphabetic';
    // Top bar.
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(0, 0, W, 64);
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(W, 64);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(GAME_TITLE, 16, 30);
    ctx.fillStyle = PALETTE.neonCyan;
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText(`${GAME_SUBTITLE}  •  3 LAPS  •  5 CARS  •  SEED ${s.seed}`, 16, 52);
    // Lap counter, centre top.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px Arial, sans-serif';
    ctx.fillText(`LAP ${s.lap}/${s.totalLaps}`, W / 2, 32);
    ctx.fillStyle = race.position === 1 ? '#ffd23e' : PALETTE.neonCyan;
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText(`POSITION  P${s.position}/${s.cars}`, W / 2, 54);
    // Timer block, top right.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillText(s.time, W - 16, 30);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillText(`LAP ${s.lapTime}   BEST ${s.bestLap}`, W - 16, 52);
    // Speed readout, bottom left.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(12, H - 108, 250, 74);
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, H - 108, 250, 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px Arial, sans-serif';
    ctx.fillText(String(s.speedKmh), 26, H - 56);
    ctx.fillStyle = PALETTE.neonCyan;
    ctx.font = '700 15px Arial, sans-serif';
    ctx.fillText('km/h', 112, H - 56);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '700 12px Arial, sans-serif';
    ctx.fillText('SPEED', 26, H - 94);
    // Speed bar.
    const barW = 218;
    const frac = clamp(s.speedKmh / 270, 0, 1);
    ctx.fillStyle = '#16233d';
    ctx.fillRect(26, H - 46, barW, 8);
    ctx.fillStyle = frac > 0.85 ? '#ff2d95' : PALETTE.neonCyan;
    ctx.fillRect(26, H - 46, barW * frac, 8);
    if (race.player.drifting) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = '700 15px Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('DRIFT!', 250, H - 56);
      ctx.textAlign = 'left';
    }
    this.drawMinimap(ctx, race);
    this.drawDataBar(ctx, race, s);
  }

  drawMinimap(ctx, race) {
    const W = this.width;
    const H = this.height;
    const mw = 210;
    const mh = 132;
    const mx = W - mw - 14;
    const my = H - mh - 40;
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(mx - 8, my - 8, mw + 16, mh + 16);
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx - 8, my - 8, mw + 16, mh + 16);
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = '#5a7296';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(TRACK_SAMPLES[0].x * sx, TRACK_SAMPLES[0].y * sy);
    for (let i = 1; i < SAMPLE_COUNT; i += 1) ctx.lineTo(TRACK_SAMPLES[i].x * sx, TRACK_SAMPLES[i].y * sy);
    ctx.closePath();
    ctx.stroke();
    // Finish marker on the minimap.
    const f = sampleAt(0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(f.x * sx - 4, f.y * sy - 4, 8, 8);
    for (const car of race.cars) {
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(car.x * sx, car.y * sy, car.index === 0 ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.index === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '700 11px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`MINIMAP — HARBOUR LOOP ${Math.round(TRACK_LENGTH)}m`, mx - 8, my - 12);
  }

  drawDataBar(ctx, race, s) {
    const W = this.width;
    const H = this.height;
    ctx.fillStyle = '#040a18';
    ctx.fillRect(0, H - 26, W, 26);
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H - 26);
    ctx.lineTo(W, H - 26);
    ctx.stroke();
    ctx.fillStyle = '#8fe9ff';
    ctx.font = '700 12px monospace, monospace';
    ctx.textAlign = 'left';
    const parts = [
      `FRAME ${String(s.frame).padStart(6, '0')}`,
      `FPS ${s.fps}`,
      `SEED ${s.seed}`,
      `TIME ${s.time}`,
      `LAP ${s.lap}/${s.totalLaps}`,
      `POS P${s.position}/${s.cars}`,
      `SPEED ${s.speedKmh} km/h`,
      `BEST ${s.bestLap}`,
      `TRACK ${s.trackMeters}m`,
      `CARS ${s.cars}/${s.cars}`,
    ];
    ctx.fillText(parts.join('   •   '), 12, H - 8);
  }

  drawTitleScreen(ctx, race) {
    const W = this.width;
    const H = this.height;
    ctx.fillStyle = 'rgba(3, 7, 16, 0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.neonCyan;
    ctx.font = '700 64px Arial, sans-serif';
    ctx.fillText(GAME_TITLE, W / 2, H / 2 - 110);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillText(GAME_SUBTITLE, W / 2, H / 2 - 72);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 17px Arial, sans-serif';
    ctx.fillText('3 LAPS  •  5 CARS  •  HAIRPIN  •  CRANE CHICANE  •  JUMP BRIDGE  •  NIGHT NEON', W / 2, H / 2 - 38);
    ctx.fillStyle = '#e8eefc';
    ctx.font = '400 16px Arial, sans-serif';
    ctx.fillText('Out-drive VESPER, ORION, JOLT and EMBER around the harbour loop.', W / 2, H / 2 + 6);
    ctx.fillText('First across the checkered line after lap 3 wins the Grand Prix.', W / 2, H / 2 + 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO START', W / 2, H / 2 + 84);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '400 14px Arial, sans-serif';
    ctx.fillText('↑ / W accelerate    ↓ / S brake & reverse    ← → steer    SPACE drift    P pause    R restart', W / 2, H / 2 + 116);
    ctx.fillText('Mouse: click the start button. No network, no downloads — the whole game is in this page.', W / 2, H / 2 + 140);
  }

  drawCountdown(ctx, race) {
    const W = this.width;
    const H = this.height;
    const shown = race.countdownShown;
    ctx.textAlign = 'center';
    // Starting lights: three red lamps that turn green on GO.
    const cy = H / 2 - 60;
    for (let i = 0; i < 3; i += 1) {
      const lx = W / 2 - 70 + i * 70;
      const lit = shown <= 3 - i && shown > 0;
      ctx.fillStyle = '#101827';
      ctx.beginPath();
      ctx.arc(lx, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#ff2d2d' : '#3a1520';
      ctx.beginPath();
      ctx.arc(lx, cy, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 84px Arial, sans-serif';
    ctx.fillText(shown > 0 ? String(shown) : 'GO!', W / 2, H / 2 + 80);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '700 16px Arial, sans-serif';
    ctx.fillText('HOLD ↑ TO LAUNCH — THE LIGHTS DECIDE THE START', W / 2, H / 2 + 120);
  }

  drawFlash(ctx, race) {
    const W = this.width;
    ctx.textAlign = 'center';
    ctx.globalAlpha = clamp(race.flashTimer, 0, 1);
    ctx.fillStyle = race.flash === 'GO!' ? '#7dff5e' : '#ffd23e';
    ctx.font = '700 54px Arial, sans-serif';
    ctx.fillText(race.flash, W / 2, 150);
    ctx.globalAlpha = 1;
  }

  drawResults(ctx, race) {
    const W = this.width;
    const H = this.height;
    ctx.fillStyle = 'rgba(3, 7, 16, 0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    const playerPlace = race.results.findIndex((c) => c.index === 0) + 1;
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 52px Arial, sans-serif';
    ctx.fillText(playerPlace === 1 ? '🏆 HARBOUR CHAMPION!' : `RACE COMPLETE — P${playerPlace}`, W / 2, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText(`YOUR TIME  ${formatTime(race.player.finishTime ?? race.time)}   •   BEST LAP  ${formatTime(race.bestLap)}   •   SEED ${race.seed}`, W / 2, 168);
    const board = race.standings();
    const bx = W / 2 - 260;
    const by = 210;
    ctx.fillStyle = 'rgba(10, 18, 38, 0.9)';
    ctx.fillRect(bx, by, 520, 40 + board.length * 36);
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.strokeRect(bx, by, 520, 40 + board.length * 36);
    ctx.textAlign = 'left';
    ctx.font = '700 17px Arial, sans-serif';
    board.forEach((car, i) => {
      const y = by + 34 + i * 36;
      ctx.fillStyle = car.def.color;
      ctx.fillText(`P${i + 1}`, bx + 18, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${car.def.name}  #${car.def.number}`, bx + 70, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fb4d8';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', bx + 500, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 19px Arial, sans-serif';
    ctx.fillText('PRESS R OR CLICK TO RACE AGAIN', W / 2, by + 66 + board.length * 36);
  }
}
