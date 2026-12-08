// The staged scenes behind ?shot=menu|action|goal|fulltime&seed=N, used to take the
// entry's screenshots. Each scene builds a real world and then places the teams, the
// ball and the match state by hand — the same world the game itself plays — so a
// screenshot is the game exactly as it renders, frozen at a good moment. The seed
// settles every small random choice (stride phases, confetti), so a scene is the same
// frame every time it is staged.

import { PITCH_H, PITCH_W } from './config.js';
import {
  PHASE_FULLTIME, PHASE_GOAL, PHASE_MENU, PHASE_PLAY, setupKickoff,
} from './world.js';

/** Place one player (squad index within his team) at a pitch point, facing an angle. */
function place(state, team, index, x, y, facingDeg, stride = 0) {
  const p = state.players[team * 7 + index];
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.facing = (facingDeg * Math.PI) / 180;
  p.stride = stride;
  p.targetX = x;
  p.targetY = y;
  return p;
}

function setBall(state, x, y, vx = 0, vy = 0, z = 0, vz = 0) {
  const ball = state.ball;
  ball.x = x;
  ball.y = y;
  ball.vx = vx;
  ball.vy = vy;
  ball.z = z;
  ball.vz = vz;
  ball.owner = null;
  return ball;
}

function setScore(state, home, away, half, clockSeconds) {
  state.teams[0].score = home;
  state.teams[1].score = away;
  state.half = half;
  state.clock = clockSeconds;
}

/** The title screen over the demonstration's kickoff formation. */
function stageMenu(state) {
  setupKickoff(state, 0);
  state.phase = PHASE_MENU;
  // A breath of life: the front men lean into their runs, the keepers bounce.
  place(state, 0, 5, PITCH_W / 2 - 16, PITCH_H / 2 - 14, 0, 1.2);
  place(state, 0, 6, PITCH_W / 2 - 34, PITCH_H / 2 + 22, 0, 2.6);
  place(state, 1, 5, PITCH_W / 2 + 60, PITCH_H / 2 - 30, 180, 0.6);
  place(state, 1, 6, PITCH_W / 2 + 74, PITCH_H / 2 + 42, 180, 1.9);
  state.crowd = 0.45;
}

/**
 * Open play, first half, 37:42 on the clock and 1–1: Kovac has just threaded a pass
 * through for Hartley — the man under the gold ring — to run onto, with the Frostvale
 * defence turning and their keeper coming off his line.
 */
function stageAction(state) {
  state.phase = PHASE_PLAY;
  setScore(state, 1, 1, 1, 100.5);
  state.scorers = [
    { name: 'Falk', team: 1, minute: 12, ownGoal: false },
    { name: 'Mensah', team: 0, minute: 29, ownGoal: false },
  ];
  state.stats[0].shots = 5;
  state.stats[0].onTarget = 3;
  state.stats[1].shots = 4;
  state.stats[1].onTarget = 2;
  // Ember, attacking right.
  place(state, 0, 0, 42, 330, 0);
  place(state, 0, 1, 250, 178, 18, 1.1);
  place(state, 0, 2, 272, 472, -12, 2.2);
  place(state, 0, 3, 688, 388, 8, 3.4);
  place(state, 0, 4, 520, 482, 24, 0.7);
  const hartley = place(state, 0, 5, 902, 322, -4, 2.9);
  place(state, 0, 6, 828, 470, 6, 1.6);
  // Frostvale, turning back toward their goal.
  place(state, 1, 0, 1108, 318, 180);
  place(state, 1, 1, 952, 208, 168, 2.4);
  place(state, 1, 2, 962, 452, 186, 0.9);
  place(state, 1, 3, 762, 296, 150, 3.1);
  place(state, 1, 4, 642, 520, 130, 1.4);
  place(state, 1, 5, 428, 258, 172, 2.0);
  place(state, 1, 6, 352, 420, 158, 0.4);
  // The pass itself, a few feet off the ground and bending toward Hartley's run.
  const ball = setBall(state, 776, 354, 428, -104, 5, 26);
  ball.passTarget = hartley;
  ball.passTeam = 0;
  ball.lastTouch = 0;
  ball.lastTouchPlayer = state.players[3];
  state.controlled = hartley;
  state.crowd = 0.55;
}

/**
 * The moment after Hartley's second: the ball is in the net, the net is still rippling,
 * the scorer is wheeling away with his arms up and the crowd is in uproar. 41:17, 2–1.
 */
function stageGoal(state) {
  state.phase = PHASE_GOAL;
  state.phaseTime = 0.12;
  setScore(state, 2, 1, 1, 110.2);
  state.scorers = [
    { name: 'Falk', team: 1, minute: 12, ownGoal: false },
    { name: 'Mensah', team: 0, minute: 29, ownGoal: false },
    { name: 'Hartley', team: 0, minute: 41, ownGoal: false },
  ];
  state.lastScorer = { name: 'Hartley', team: 0, minute: 41, ownGoal: false };
  state.stats[0].shots = 7;
  state.stats[0].onTarget = 5;
  state.stats[1].shots = 4;
  state.stats[1].onTarget = 2;
  const hartley = place(state, 0, 5, 1086, 292, -128, 1.2);
  hartley.celebrate = 2.4;
  const mensah = place(state, 0, 6, 1006, 384, -60, 2.2);
  mensah.celebrate = 1.9;
  place(state, 0, 3, 946, 296, -18, 3.0);
  place(state, 0, 4, 872, 424, -30, 0.8);
  place(state, 0, 1, 420, 210, 10, 0.4);
  place(state, 0, 2, 452, 452, -6, 1.8);
  place(state, 0, 0, 60, 330, 0);
  // Frostvale, beaten: the keeper is down where he dived, the defence is staring at the net.
  place(state, 1, 0, 1122, 372, 140);
  place(state, 1, 1, 1002, 246, 24, 0.2);
  place(state, 1, 2, 1036, 470, -14, 1.1);
  place(state, 1, 3, 838, 330, 160, 2.6);
  place(state, 1, 4, 700, 508, 140, 0.5);
  place(state, 1, 5, 470, 268, 176, 1.5);
  place(state, 1, 6, 392, 430, 168, 2.9);
  setBall(state, PITCH_W + 15, 326, 0, 0, 0, 0);
  state.goalEvent = { team: 0, scorer: hartley, ownGoal: false };
  state.netRipple[1] = 0.9;
  state.goalFlash = 0.75;
  state.crowd = 1;
  // Confetti in the air over the goal, frozen where the cannon left it.
  const colors = ['#d8232a', '#2470d8', '#ffd23f', '#ffffff', '#37d67a'];
  for (let i = 0; i < 110; i += 1) {
    state.fx.push({
      type: 'confetti',
      x: 830 + state.random.range(0, 330),
      y: state.random.range(30, 430),
      vx: 0, vy: 0,
      life: state.random.range(1.2, 2.4), maxLife: 2.4,
      size: state.random.range(3.5, 7), color: colors[i % colors.length],
      grav: 0, sway: state.random.range(0, Math.PI * 2),
    });
  }
}

/**
 * The whistle has gone: Ember Town 3, Frostvale 2. The teams are shaking hands on the
 * halfway line under the full-time panel, with the afternoon's scorers listed.
 */
function stageFulltime(state) {
  state.phase = PHASE_FULLTIME;
  setScore(state, 3, 2, 2, 120);
  state.scorers = [
    { name: 'Falk', team: 1, minute: 12, ownGoal: false },
    { name: 'Mensah', team: 0, minute: 29, ownGoal: false },
    { name: 'Hartley', team: 0, minute: 41, ownGoal: false },
    { name: 'Petrov', team: 1, minute: 58, ownGoal: false },
    { name: 'Hartley', team: 0, minute: 83, ownGoal: false },
  ];
  state.stats[0].shots = 11;
  state.stats[0].onTarget = 6;
  state.stats[0].possession = 1560;
  state.stats[1].shots = 8;
  state.stats[1].onTarget = 4;
  state.stats[1].possession = 1440;
  // Two lines on the halfway line, shaking hands pair by pair.
  for (let i = 0; i < 7; i += 1) {
    const y = 168 + i * 54;
    place(state, 0, i, PITCH_W / 2 - 26, y, 0, i * 0.7);
    place(state, 1, i, PITCH_W / 2 + 26, y + 8, 180, i * 1.1);
  }
  setBall(state, PITCH_W / 2, PITCH_H / 2 + 130);
  state.crowd = 0.7;
}

/** Set `state` to the named scene; any other name stages the menu. */
export function stageShot(name, state) {
  if (name === 'action') stageAction(state);
  else if (name === 'goal') stageGoal(state);
  else if (name === 'fulltime') stageFulltime(state);
  else stageMenu(state);
}
