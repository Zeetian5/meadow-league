// Everything the player sees: the stadium, the pitch, the teams, the ball, the
// scoreboard and every screen laid over the match. The still layers (crowd, boards,
// grass and markings) are painted once onto offscreen canvases; each frame then just
// stamps them down and draws what moves — players, the ball, particles and the HUD.

import {
  BALL_R, BAR_Z, BOARD_ADS, GOAL_W, NET_DEPTH, PITCH_H, PITCH_W, PITCH_X, PITCH_Y,
  PLAYER_R, VIEW_H, VIEW_W,
} from './config.js';
import { createRandom } from './random.js';
import { displayClock, PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME, PHASE_MENU } from './world.js';

const SKIN_TONES = ['#f2c79b', '#e0ac82', '#c68863', '#8d5524'];
const CROWD_COLORS = ['#d9d4c5', '#b84a52', '#4a6db8', '#d8b13c', '#7a8296', '#e8e4da', '#5d8a66', '#94554a'];

function makeLayer() {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  return canvas;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** The stands: tiers of tiny spectators around the ground, under a roof sign. */
function paintCrowd() {
  const layer = makeLayer();
  const ctx = layer.getContext('2d');
  const random = createRandom(20261207);
  ctx.fillStyle = '#232a3d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Tier shading: three bands of slightly different darkness.
  ctx.fillStyle = '#1b2130';
  ctx.fillRect(0, 0, VIEW_W, 26);
  ctx.fillStyle = '#272f47';
  ctx.fillRect(0, VIEW_H - 30, VIEW_W, 30);
  const boardL = 30;
  const boardT = 38;
  const boardR = VIEW_W - 30;
  const boardB = VIEW_H - 38;
  for (let y = 6; y < VIEW_H - 4; y += 8) {
    for (let x = 6; x < VIEW_W - 4; x += 8) {
      if (x > boardL - 6 && x < boardR + 6 && y > boardT - 6 && y < boardB + 6) continue;
      const jx = x + random.spread(2.4);
      const jy = y + random.spread(2.4);
      ctx.fillStyle = random.pick(CROWD_COLORS);
      ctx.globalAlpha = random.range(0.5, 1);
      ctx.beginPath();
      ctx.arc(jx, jy, random.range(1.6, 2.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // The roof sign.
  ctx.fillStyle = '#141a29';
  ctx.fillRect(0, 0, VIEW_W, 24);
  ctx.fillStyle = '#ffd23f';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M E A D O W   L E A G U E', VIEW_W / 2, 13);
  return layer;
}

/** The advertising boards ringing the pitch, in the game's invented sponsors. */
function paintBoards() {
  const layer = makeLayer();
  const ctx = layer.getContext('2d');
  const top = PITCH_Y - 28;
  const bottom = PITCH_Y + PITCH_H;
  const left = PITCH_X - 28;
  const right = PITCH_X + PITCH_W;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Top and bottom runs: six boards each.
  const segW = PITCH_W / 6;
  for (let i = 0; i < 6; i += 1) {
    const [text, bg, fg] = BOARD_ADS[i % BOARD_ADS.length];
    for (const y of [top, bottom]) {
      ctx.fillStyle = bg;
      ctx.fillRect(PITCH_X + i * segW + 1, y, segW - 2, 27);
      ctx.fillStyle = fg;
      ctx.font = '800 15px Arial, sans-serif';
      ctx.fillText(text, PITCH_X + i * segW + segW / 2, y + 14.5);
    }
  }
  // Side runs: four boards each, lettered down the board.
  const segH = PITCH_H / 4;
  for (let i = 0; i < 4; i += 1) {
    const [text, bg, fg] = BOARD_ADS[(i + 2) % BOARD_ADS.length];
    for (const x of [left, right]) {
      ctx.fillStyle = bg;
      ctx.fillRect(x, PITCH_Y + i * segH + 1, 27, segH - 2);
      ctx.save();
      ctx.translate(x + 14, PITCH_Y + i * segH + segH / 2);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = fg;
      ctx.font = '800 14px Arial, sans-serif';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }
  return layer;
}

/** The grass: mowing stripes, a worn centre, floodlight pools and every marking. */
function paintPitch() {
  const layer = makeLayer();
  const ctx = layer.getContext('2d');
  const x0 = PITCH_X;
  const y0 = PITCH_Y;
  // Apron of darker grass between the boards and the lines.
  ctx.fillStyle = '#2c7a38';
  ctx.fillRect(x0 - 6, y0 - 6, PITCH_W + 12, PITCH_H + 12);
  // Stripes.
  const bands = 14;
  for (let i = 0; i < bands; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379146';
    ctx.fillRect(x0 + (PITCH_W / bands) * i, y0, PITCH_W / bands, PITCH_H);
  }
  // Floodlight pools in the corners.
  for (const [cx, cy] of [[x0, y0], [x0 + PITCH_W, y0], [x0, y0 + PITCH_H], [x0 + PITCH_W, y0 + PITCH_H]]) {
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 340);
    glow.addColorStop(0, 'rgba(255,255,230,0.10)');
    glow.addColorStop(1, 'rgba(255,255,230,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x0, y0, PITCH_W, PITCH_H);
  }
  // A little wear around the centre spot.
  const wear = ctx.createRadialGradient(x0 + PITCH_W / 2, y0 + PITCH_H / 2, 4, x0 + PITCH_W / 2, y0 + PITCH_H / 2, 90);
  wear.addColorStop(0, 'rgba(120,96,50,0.20)');
  wear.addColorStop(1, 'rgba(120,96,50,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(x0, y0, PITCH_W, PITCH_H);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.4;
  // Boundary and halfway line.
  ctx.strokeRect(x0, y0, PITCH_W, PITCH_H);
  ctx.beginPath();
  ctx.moveTo(x0 + PITCH_W / 2, y0);
  ctx.lineTo(x0 + PITCH_W / 2, y0 + PITCH_H);
  ctx.stroke();
  // Centre circle and spot.
  ctx.beginPath();
  ctx.ellipse(x0 + PITCH_W / 2, y0 + PITCH_H / 2, 100, 88, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x0 + PITCH_W / 2, y0 + PITCH_H / 2, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes at both ends.
  for (const flip of [0, 1]) {
    const gx = flip === 0 ? x0 : x0 + PITCH_W;
    const dir = flip === 0 ? 1 : -1;
    const cy = y0 + PITCH_H / 2;
    ctx.strokeRect(Math.min(gx, gx + dir * 181), cy - 194, 181, 388);
    ctx.strokeRect(Math.min(gx, gx + dir * 60), cy - 88, 60, 176);
    // Penalty spot and the arc outside the box.
    ctx.beginPath();
    ctx.arc(gx + dir * 121, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (flip === 0) ctx.ellipse(gx + dir * 121, cy, 92, 80, 0, -0.93, 0.93);
    else ctx.ellipse(gx + dir * 121, cy, 92, 80, 0, Math.PI - 0.93, Math.PI + 0.93);
    ctx.stroke();
  }
  // Corner arcs: a quarter circle inside each corner.
  for (const [cx, cy, start] of [
    [x0, y0, 0], [x0 + PITCH_W, y0, Math.PI / 2],
    [x0 + PITCH_W, y0 + PITCH_H, Math.PI], [x0, y0 + PITCH_H, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 13, start, start + Math.PI / 2);
    ctx.stroke();
  }
  return layer;
}

/** One goal with its net; the mesh bulges while a ripple from a goal runs through it. */
function drawGoal(ctx, state, endX, teamIndex) {
  const cy = PITCH_Y + PITCH_H / 2;
  const dir = endX === 0 ? -1 : 1;
  const ripple = state.netRipple[teamIndex] * 9;
  const backX = endX + dir * (NET_DEPTH + ripple);
  ctx.save();
  // Net mesh.
  ctx.strokeStyle = 'rgba(235,240,245,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(endX, cy - GOAL_W / 2 - 6 + t * 3);
    ctx.lineTo(backX, cy - GOAL_W / 2 - 2 + t * 2);
    ctx.moveTo(endX, cy + GOAL_W / 2 + 6 - t * 3);
    ctx.lineTo(backX, cy + GOAL_W / 2 + 2 - t * 2);
    ctx.stroke();
  }
  for (let i = 0; i <= 5; i += 1) {
    const t = i / 5;
    const gx = endX + (backX - endX) * t;
    const spread = GOAL_W / 2 + 6 - t * 4;
    ctx.beginPath();
    ctx.moveTo(gx, cy - spread);
    ctx.lineTo(gx, cy + spread);
    ctx.stroke();
  }
  // Frame.
  ctx.fillStyle = '#f4f6f8';
  ctx.strokeStyle = 'rgba(20,26,38,0.35)';
  ctx.lineWidth = 1;
  for (const py of [cy - GOAL_W / 2, cy + GOAL_W / 2]) {
    ctx.beginPath();
    ctx.arc(endX, py, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillRect(Math.min(endX, backX), cy - GOAL_W / 2 - 1.5, Math.abs(backX - endX), 3);
  ctx.restore();
}

function drawPlayer(ctx, state, p, t) {
  const x = PITCH_X + p.x;
  const y = PITCH_Y + p.y - (p.celebrate > 0 ? Math.abs(Math.sin(p.celebrate * 9)) * 6 : 0);
  const kit = p.kit;
  const shirt = p.role === 'GK' ? kit.keeper : kit.shirt;
  // Shadow.
  ctx.fillStyle = 'rgba(10,30,12,0.30)';
  ctx.beginPath();
  ctx.ellipse(PITCH_X + p.x + 3, PITCH_Y + p.y + 6, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Running legs: two boots swinging against the stride.
  const swing = Math.sin(p.stride) * 6;
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  const px = -fy;
  const py = fx;
  ctx.fillStyle = '#20242c';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + px * s * 6 + fx * swing * (s > 0 ? 1 : -1) * 0.7, y + py * s * 6 + fy * swing * (s > 0 ? 1 : -1) * 0.7, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shorts, then shirt, then head.
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.arc(x, y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(x - fx * 1.6, y - fy * 1.6, PLAYER_R - 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,16,24,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Celebration: arms up.
  if (p.celebrate > 0) {
    ctx.strokeStyle = SKIN_TONES[(p.num * 7 + p.team * 3) % SKIN_TONES.length];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 6);
    ctx.lineTo(x - 13, y - 15);
    ctx.moveTo(x + 8, y - 6);
    ctx.lineTo(x + 13, y - 15);
    ctx.stroke();
  }
  // Shirt number.
  ctx.fillStyle = p.role === 'GK' ? '#20304d' : '#ffffff';
  ctx.font = '800 8.5px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), x - fx * 4.6, y - fy * 4.6);
  // Head.
  ctx.fillStyle = SKIN_TONES[(p.num * 7 + p.team * 3) % SKIN_TONES.length];
  ctx.beginPath();
  ctx.arc(x + fx * 2.6, y + fy * 2.6, 4.3, 0, Math.PI * 2);
  ctx.fill();
  // The human's man: a gold ring, a bobbing chevron and his stamina.
  if (p === state.controlled && state.mode === 'match') {
    ctx.strokeStyle = `rgba(255,210,63,${0.75 + Math.sin(t * 6) * 0.25})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER_R + 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    const bob = Math.sin(t * 5) * 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - PLAYER_R - 13 + bob);
    ctx.lineTo(x + 6, y - PLAYER_R - 13 + bob);
    ctx.lineTo(x, y - PLAYER_R - 6 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(12,18,28,0.65)';
    ctx.fillRect(x - 14, y + PLAYER_R + 6, 28, 4.4);
    ctx.fillStyle = p.stamina > 0.3 ? '#57d95e' : '#e33f4e';
    ctx.fillRect(x - 13, y + PLAYER_R + 7, 26 * p.stamina, 2.4);
  }
  // A charged shot gathering: a ring that fills and reddens.
  if (p === state.controlled && state.charge >= 0) {
    ctx.strokeStyle = `hsl(${120 - state.charge * 120}, 90%, 55%)`;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER_R + 9, -Math.PI / 2, -Math.PI / 2 + state.charge * Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const x = PITCH_X + ball.x;
  const y = PITCH_Y + ball.y;
  const lift = ball.z;
  // Shadow stays on the ground and shrinks as the ball climbs.
  ctx.fillStyle = `rgba(10,30,12,${0.32 - Math.min(0.2, lift * 0.006)})`;
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 5, BALL_R * (1 - Math.min(0.35, lift * 0.01)) + 1.5, (BALL_R * 0.55) * (1 - Math.min(0.3, lift * 0.01)), 0, 0, Math.PI * 2);
  ctx.fill();
  const r = BALL_R + Math.min(2.2, lift * 0.05);
  const by = y - lift * 0.55;
  ctx.fillStyle = '#fbfbf7';
  ctx.beginPath();
  ctx.arc(x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,26,38,0.4)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // The pentagon pattern, turning with the ball's spin.
  ctx.fillStyle = '#23262b';
  for (let i = 0; i < 5; i += 1) {
    const a = ball.spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.58, by + Math.sin(a) * r * 0.58, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, by, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawFx(ctx, state) {
  for (const f of state.fx) {
    const lifeT = Math.max(0, f.life / f.maxLife);
    const x = PITCH_X + f.x;
    const y = PITCH_Y + f.y;
    if (f.type === 'puff') {
      ctx.fillStyle = f.color;
      ctx.globalAlpha = lifeT * 0.5;
      ctx.beginPath();
      ctx.arc(x, y, f.size * (1.6 - lifeT * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(f.sway * 2 + f.life * 3);
      ctx.globalAlpha = Math.min(1, lifeT * 1.6);
      ctx.fillStyle = f.color;
      ctx.fillRect(-f.size / 2, -f.size / 4, f.size, f.size / 2);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/** The broadcast scorebug: kits, score, clock and half, always in the same corner. */
function drawScorebug(ctx, state) {
  const x = PITCH_X + 12;
  const y = PITCH_Y + 12;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  roundRect(ctx, x, y, 316, 44, 8);
  ctx.fillStyle = 'rgba(13,19,32,0.92)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  const [home, away] = state.teams;
  ctx.textBaseline = 'middle';
  // Team chips.
  for (const [i, team] of [home, away].entries()) {
    const cx = x + 10 + i * 118;
    roundRect(ctx, cx, y + 8, 44, 28, 5);
    ctx.fillStyle = team.shirt;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(team.short, cx + 22, y + 23);
    ctx.font = '800 21px Arial, sans-serif';
    ctx.fillText(String(team.score), cx + 66, y + 23);
    if (i === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '800 15px Arial, sans-serif';
      ctx.fillText('–', cx + 88, y + 23);
    }
  }
  // Clock and half.
  ctx.fillStyle = '#ffd23f';
  ctx.font = '800 19px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(displayClock(state), x + 252, y + 19);
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = '700 9.5px Arial, sans-serif';
  ctx.fillText(state.half === 1 ? '1ST HALF' : '2ND HALF', x + 253, y + 34.5);
  ctx.restore();
  // The event ticker under the bug.
  if (state.tickerTimer > 0 && state.ticker) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.tickerTimer);
    roundRect(ctx, x, y + 52, 316, 26, 6);
    ctx.fillStyle = 'rgba(13,19,32,0.85)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12.5px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.ticker, x + 158, y + 65.5);
    ctx.restore();
  }
  // League tag, top right.
  ctx.save();
  roundRect(ctx, PITCH_X + PITCH_W - 158, y, 146, 30, 6);
  ctx.fillStyle = 'rgba(13,19,32,0.78)';
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.font = '800 11.5px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MEADOW LEAGUE', PITCH_X + PITCH_W - 85, y + 16);
  ctx.restore();
}

function veil(ctx, alpha) {
  ctx.fillStyle = `rgba(8,12,22,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panel(ctx, w, h) {
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(13,19,32,0.94)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,210,63,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  return { x, y };
}

function bigScore(ctx, state, cx, cy, size) {
  const [home, away] = state.teams;
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${size}px Arial, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillStyle = home.shirt;
  ctx.fillText(home.short, cx - size * 1.85, cy);
  ctx.textAlign = 'left';
  ctx.fillStyle = away.shirt;
  ctx.fillText(away.short, cx + size * 1.85, cy);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${home.score} – ${away.score}`, cx, cy);
}

/** The shared stats block: shots, shots on target and a possession bar for each side. */
function drawStats(ctx, state, cx, y) {
  const [h, a] = state.stats;
  const rows = [
    ['SHOTS', h.shots, a.shots],
    ['ON TARGET', h.onTarget, a.onTarget],
  ];
  ctx.textBaseline = 'middle';
  for (const [i, [label, hv, av]] of rows.entries()) {
    const ry = y + i * 30;
    ctx.font = '800 17px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(hv), cx - 78, ry);
    ctx.textAlign = 'left';
    ctx.fillText(String(av), cx + 78, ry);
    ctx.font = '700 11.5px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, ry);
  }
  const total = h.possession + a.possession;
  const share = total > 0 ? h.possession / total : 0.5;
  const py = y + rows.length * 30 + 4;
  ctx.font = '800 15px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(share * 100)}%`, cx - 78, py);
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round((1 - share) * 100)}%`, cx + 78, py);
  ctx.font = '700 11.5px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.textAlign = 'center';
  ctx.fillText('POSSESSION', cx, py);
  const bw = 240;
  roundRect(ctx, cx - bw / 2, py + 16, bw, 7, 3.5);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fill();
  roundRect(ctx, cx - bw / 2, py + 16, bw * share, 7, 3.5);
  ctx.fillStyle = state.teams[0].shirt;
  ctx.fill();
  roundRect(ctx, cx + bw / 2 - bw * (1 - share), py + 16, bw * (1 - share), 7, 3.5);
  ctx.fillStyle = state.teams[1].shirt;
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowdLayer = paintCrowd();
  const boardsLayer = paintBoards();
  const pitchLayer = paintPitch();
  // A fixed constellation of crowd members who bounce along to the match.
  const shimmer = [];
  const random = createRandom(777);
  for (let i = 0; i < 420; i += 1) {
    const top = random.chance(0.5);
    shimmer.push({
      x: random.range(8, VIEW_W - 8),
      y: top ? random.range(28, 40) : random.range(VIEW_H - 44, VIEW_H - 8),
      phase: random.range(0, Math.PI * 2),
      color: random.pick(CROWD_COLORS),
    });
  }

  /** The play button's box on the menu, shared with main.js for clicks and hover. */
  const playButton = { x: VIEW_W / 2 - 130, y: 388, w: 260, h: 56 };

  function drawCrowdShimmer(state, t) {
    const amp = 0.8 + state.crowd * 3.4;
    ctx.fillStyle = '#ffffff';
    for (const dot of shimmer) {
      const bounce = Math.abs(Math.sin(t * (2.2 + state.crowd * 2.4) + dot.phase)) * amp;
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMenu(state, ui) {
    veil(ctx, 0.45);
    const { x, y } = panel(ctx, 620, 560);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // A ball crest.
    ctx.fillStyle = '#fbfbf7';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2, y + 62, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#23262b';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2, y + 62, 8, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 + Math.cos(a) * 16, y + 62 + Math.sin(a) * 16, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 54px "Arial Black", Arial, sans-serif';
    ctx.fillText('MEADOW LEAGUE', VIEW_W / 2, y + 122);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 19px Arial, sans-serif';
    ctx.fillText('Seven-a-side football, two halves, one winner', VIEW_W / 2, y + 158);
    // The fixture.
    const [home, away] = state.teams;
    ctx.font = '800 22px Arial, sans-serif';
    ctx.fillStyle = home.shirt;
    ctx.fillText(home.name.toUpperCase(), VIEW_W / 2 - 138, y + 205);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '800 16px Arial, sans-serif';
    ctx.fillText('VS', VIEW_W / 2, y + 205);
    ctx.fillStyle = away.shirt;
    ctx.fillText(away.name.toUpperCase(), VIEW_W / 2 + 138, y + 205);
    // Kit dots under the names.
    for (const [team, cx] of [[home, VIEW_W / 2 - 138], [away, VIEW_W / 2 + 138]]) {
      ctx.fillStyle = team.shirt;
      ctx.beginPath();
      ctx.arc(cx - 12, y + 232, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.keeper;
      ctx.beginPath();
      ctx.arc(cx + 12, y + 232, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // The play button.
    const hover = ui.mouse.x >= playButton.x && ui.mouse.x <= playButton.x + playButton.w
      && ui.mouse.y >= playButton.y && ui.mouse.y <= playButton.y + playButton.h;
    roundRect(ctx, playButton.x, playButton.y, playButton.w, playButton.h, 12);
    ctx.fillStyle = hover ? '#3fae4e' : '#2f9440';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 25px Arial, sans-serif';
    ctx.fillText('▶  PLAY MATCH', VIEW_W / 2, playButton.y + playButton.h / 2 + 1);
    // Controls, two columns.
    ctx.font = '700 14.5px Arial, sans-serif';
    const controls = [
      ['MOVE', 'WASD / Arrows'],
      ['SPRINT', 'Shift (mind the stamina)'],
      ['PASS / TACKLE', 'J or X'],
      ['SHOOT', 'Hold K or C, release to fire'],
      ['SWITCH PLAYER', 'L or V'],
      ['PAUSE', 'P or Esc'],
    ];
    controls.forEach(([key, what], i) => {
      const colX = x + 92 + (i % 2) * 252;
      const rowY = y + 366 + Math.floor(i / 2) * 36;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23f';
      ctx.fillText(key, colX, rowY);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '600 13.5px Arial, sans-serif';
      ctx.fillText(what, colX, rowY + 15);
      ctx.font = '700 14.5px Arial, sans-serif';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 13px Arial, sans-serif';
    ctx.fillText('You play Ember Town, in red. Two halves of two minutes — the clock shows them as 45 each.', VIEW_W / 2, y + 528);
    void ui;
  }

  function draw(state, ui) {
    const t = ui.t;
    ctx.drawImage(crowdLayer, 0, 0);
    drawCrowdShimmer(state, t);
    ctx.drawImage(boardsLayer, 0, 0);
    ctx.drawImage(pitchLayer, 0, 0);
    drawGoal(ctx, state, PITCH_X, 0);
    drawGoal(ctx, state, PITCH_X + PITCH_W, 1);
    // Players in pitch order, far ones first so near ones overlap them.
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    const ballDrawnAfter = [];
    for (const p of sorted) {
      if (state.ball.owner === p) ballDrawnAfter.push(p);
      drawPlayer(ctx, state, p, t);
    }
    void ballDrawnAfter;
    drawBall(ctx, state);
    drawFx(ctx, state);
    // Vignette.
    const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.86);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (state.phase !== PHASE_MENU) drawScorebug(ctx, state);

    if (state.phase === PHASE_MENU) {
      drawMenu(state, ui);
    } else if (state.phase === 'countdown') {
      veil(ctx, 0.18);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const pop = 1 + Math.max(0, state.phaseTime % 1) * 0.12;
      ctx.fillStyle = '#ffd23f';
      ctx.font = `900 ${Math.round(88 * pop)}px "Arial Black", Arial, sans-serif`;
      ctx.strokeStyle = 'rgba(10,14,24,0.7)';
      ctx.lineWidth = 10;
      const label = state.countdownText ?? 'KICK OFF';
      ctx.strokeText(label, VIEW_W / 2, VIEW_H / 2 - 30);
      ctx.fillText(label, VIEW_W / 2, VIEW_H / 2 - 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 21px Arial, sans-serif';
      ctx.fillText(
        state.half === 1 ? `${state.teams[state.kickoffTeam].name} to kick off` : 'Second half — ends have swapped',
        VIEW_W / 2, VIEW_H / 2 + 42,
      );
    } else if (state.phase === PHASE_GOAL) {
      if (state.goalFlash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${state.goalFlash * 0.22})`;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      const scorer = state.lastScorer;
      const pop = 1 + Math.max(0, 0.35 - state.phaseTime) * 0.9;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23f';
      ctx.font = `900 ${Math.round(96 * pop)}px "Arial Black", Arial, sans-serif`;
      ctx.strokeStyle = 'rgba(10,14,24,0.75)';
      ctx.lineWidth = 12;
      ctx.strokeText('GOAL!', VIEW_W / 2, 168);
      ctx.fillText('GOAL!', VIEW_W / 2, 168);
      if (scorer) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 25px Arial, sans-serif';
        ctx.strokeStyle = 'rgba(10,14,24,0.6)';
        ctx.lineWidth = 6;
        const line = scorer.ownGoal
          ? `Own goal — ${scorer.name} (${state.teams[scorer.team].short}) ${scorer.minute}'`
          : `${scorer.name} (${state.teams[scorer.team].short}) ${scorer.minute}'`;
        ctx.strokeText(line, VIEW_W / 2, 226);
        ctx.fillText(line, VIEW_W / 2, 226);
      }
    } else if (state.phase === PHASE_HALFTIME) {
      veil(ctx, 0.5);
      const { y } = panel(ctx, 520, 400);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23f';
      ctx.font = '900 40px "Arial Black", Arial, sans-serif';
      ctx.fillText('HALF TIME', VIEW_W / 2, y + 58);
      bigScore(ctx, state, VIEW_W / 2, y + 122, 40);
      drawStats(ctx, state, VIEW_W / 2, y + 188);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '700 16px Arial, sans-serif';
      ctx.fillText('Ends swap for the second half.', VIEW_W / 2, y + 322);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('Press ENTER to kick off again', VIEW_W / 2, y + 356);
    } else if (state.phase === PHASE_FULLTIME) {
      veil(ctx, 0.52);
      const { y } = panel(ctx, 580, 520);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23f';
      ctx.font = '900 42px "Arial Black", Arial, sans-serif';
      ctx.fillText('FULL TIME', VIEW_W / 2, y + 54);
      const [home, away] = state.teams;
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 20px Arial, sans-serif';
      const verdict = home.score > away.score
        ? `${home.name} take the Meadow Cup!`
        : away.score > home.score
          ? `${away.name} take the Meadow Cup`
          : 'Honours even at the whistle';
      ctx.fillText(verdict, VIEW_W / 2, y + 94);
      bigScore(ctx, state, VIEW_W / 2, y + 142, 42);
      // The scorers, in the order they scored.
      ctx.font = '600 14.5px Arial, sans-serif';
      state.scorers.slice(0, 6).forEach((s, i) => {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(
          `${s.name} ${s.minute}'${s.ownGoal ? ' (og)' : ''}  ·  ${state.teams[s.team].short}`,
          VIEW_W / 2, y + 186 + i * 21,
        );
      });
      drawStats(ctx, state, VIEW_W / 2, y + 330);
      ctx.fillStyle = '#ffd23f';
      ctx.font = '700 16px Arial, sans-serif';
      ctx.fillText('ENTER — play again      M — back to the menu', VIEW_W / 2, y + 478);
    }

    if (state.paused) {
      veil(ctx, 0.45);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 52px "Arial Black", Arial, sans-serif';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 16);
      ctx.font = '700 17px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText('P or Esc — resume', VIEW_W / 2, VIEW_H / 2 + 30);
    }
  }

  return { draw, playButton };
}
