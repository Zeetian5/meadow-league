// The things a player can do to the ball: pass it, shoot it, cross it, clear it and win
// it with a tackle. The AI, the restart takers and the human's keys all act through
// these functions, so a pass feels the same whoever plays it. Each one releases the
// ball with a velocity; physics.js flies it from there.

import {
  BALL_R, BAR_Z, CATCH_RADIUS, GOAL_W, PASS_MAX_SPEED, PASS_MIN_SPEED, PITCH_H, PITCH_W,
  PLAYER_R, SHOT_MAX_SPEED, SHOT_MIN_SPEED, TACKLE_COOLDOWN, TACKLE_RANGE,
} from './config.js';
import { attackGoal, dist } from './world.js';

/** Put a cue on the world's sound queue; main.js drains it into the audio module. */
export function cue(state, type, power = 0) {
  state.cues.push({ type, power });
}

/** Release the ball from its owner with a velocity, remembering who played it. */
function release(state, from, vx, vy, vz, target) {
  const ball = state.ball;
  ball.owner = null;
  // The ball leaves his boot a step in front of him — clamped inside the pitch, so a
  // pass played on a line never starts a step beyond it.
  ball.x = Math.max(1, Math.min(PITCH_W - 1, from.x + Math.cos(from.facing) * (PLAYER_R + BALL_R - 2)));
  ball.y = Math.max(1, Math.min(PITCH_H - 1, from.y + Math.sin(from.facing) * (PLAYER_R + BALL_R - 2)));
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  ball.passTarget = target ?? null;
  ball.passTeam = from.team;
  ball.lastTouch = from.team;
  ball.lastTouchPlayer = from;
  ball.noCatch = from;
  ball.noCatchTimer = 0.28;
  ball.shotBy = null;
}

/**
 * Pass the ball. With a receiver, the ball is led into his run; with only a point, it is
 * played into that space. `loft` (0..1) chips it into the air for crosses and clearances.
 */
export function passBall(state, from, receiver, point = null, loft = 0) {
  const ball = state.ball;
  if (ball.owner !== from) return false;
  let tx;
  let ty;
  if (receiver) {
    const d = dist(from.x, from.y, receiver.x, receiver.y);
    const flight = d / 560;
    tx = receiver.x + receiver.vx * flight * 0.85;
    ty = receiver.y + receiver.vy * flight * 0.85;
  } else if (point) {
    tx = point.x;
    ty = point.y;
  } else {
    return false;
  }
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.max(24, Math.hypot(dx, dy));
  const speed = Math.min(PASS_MAX_SPEED, Math.max(PASS_MIN_SPEED, 300 + d * 1.12)) * (1 - loft * 0.25);
  const vz = loft * (120 + d * 0.42);
  release(state, from, (dx / d) * speed, (dy / d) * speed, vz, receiver);
  from.facing = Math.atan2(dy, dx);
  cue(state, 'kick', 0.3 + Math.min(0.4, d / 600));
  return true;
}

/**
 * Shoot at goal. aimY is the height up the goal mouth aimed at (a pitch y); power is
 * 0..1. Hard shots rise: past about three-quarter power the ball leaves the ground and
 * can beat the keeper over the top — but it can also clear the bar.
 */
export function shootBall(state, from, aimY, power) {
  const ball = state.ball;
  if (ball.owner !== from) return false;
  const team = state.teams[from.team];
  const goal = attackGoal(team);
  const dx0 = goal.x - from.x;
  const dy0 = aimY - from.y;
  const distToGoal = Math.max(30, Math.hypot(dx0, dy0));
  // Aim error grows with distance: a snapshot from the edge of the box is true, a
  // thirty-yarder can go anywhere in the frame's neighbourhood.
  const error = state.random.spread((1.08 - from.skill) * 20 + distToGoal * 0.05) * (1.15 - power * 0.4);
  const ty = Math.max(6, Math.min(PITCH_H - 6, aimY + error));
  const dx = goal.x - from.x;
  const dy = ty - from.y;
  const d = Math.max(30, Math.hypot(dx, dy));
  const speed = (SHOT_MIN_SPEED + power * (SHOT_MAX_SPEED - SHOT_MIN_SPEED)) * (0.92 + from.skill * 0.1);
  const vz = power > 0.55 ? (power - 0.55) * 430 : power * 46;
  release(state, from, (dx / d) * speed, (dy / d) * speed, vz, null);
  ball.shotBy = from;
  from.facing = Math.atan2(dy, dx);
  const stats = state.stats[from.team];
  stats.shots += 1;
  // On target if the aim point is inside the frame and the lift will not clear the bar.
  const flight = Math.abs(dx) / Math.max(60, Math.abs((dx / d) * speed));
  const zAtLine = vz * flight - 0.5 * 620 * flight * flight;
  if (Math.abs(ty - PITCH_H / 2) < GOAL_W / 2 - 3 && zAtLine < BAR_Z) stats.onTarget += 1;
  cue(state, 'kick', 0.55 + power * 0.45);
  return true;
}

/** A keeper's clearance or a defender's hoof: long, high and toward a wing. */
export function clearBall(state, from) {
  const team = state.teams[from.team];
  const dir = team.side;
  const wingY = state.random.chance(0.5) ? PITCH_H * 0.22 : PITCH_H * 0.78;
  const point = { x: from.x + dir * state.random.range(330, 430), y: wingY };
  const dx = point.x - from.x;
  const dy = point.y - from.y;
  const d = Math.max(40, Math.hypot(dx, dy));
  const speed = 640;
  release(state, from, (dx / d) * speed, (dy / d) * speed, 210, null);
  from.facing = Math.atan2(dy, dx);
  cue(state, 'kick', 0.8);
  return true;
}

/**
 * Try to win the ball from its owner. Reach and timing decide it; a failed tackle
 * leaves the tackler stumbling while the carrier runs on.
 */
export function tackleBall(state, tackler) {
  const ball = state.ball;
  if (tackler.tackleCooldown > 0 || tackler.stumble > 0) return false;
  tackler.tackleCooldown = TACKLE_COOLDOWN;
  const carrier = ball.owner;
  if (!carrier || carrier.team === tackler.team) return false;
  if (dist(tackler.x, tackler.y, carrier.x, carrier.y) > TACKLE_RANGE + PLAYER_R) return false;
  const carrierSprint = carrier.sprinting ? 0.07 : 0;
  const chance = 0.52 + (tackler.skill - 0.95) * 0.6 - carrierSprint;
  if (state.random.chance(chance)) {
    const away = Math.atan2(carrier.y - tackler.y, carrier.x - tackler.x);
    ball.owner = null;
    ball.vx = Math.cos(away) * 150 + carrier.vx * 0.3;
    ball.vy = Math.sin(away) * 150 + carrier.vy * 0.3;
    ball.vz = 30;
    ball.passTarget = null;
    ball.shotBy = null;
    ball.lastTouch = tackler.team;
    ball.lastTouchPlayer = tackler;
    ball.noCatch = carrier;
    ball.noCatchTimer = 0.3;
    carrier.stumble = 0.35;
    cue(state, 'tackle');
    return true;
  }
  tackler.stumble = 0.45;
  return false;
}

/** Is this player close enough to the ball to be the one who should chase it? */
export function reachOf(player) {
  return CATCH_RADIUS + (player.role === 'GK' ? 6 : 0);
}
