// Stepping the world: players run, the ball flies, keepers save, posts ring and goals
// go in. stepPlay runs a live phase (and the menu demonstration); stepAmbient runs the
// quieter phases — countdowns, celebrations, half and full time — where the teams drift
// to their marks and the ball settles where it lies.
//
// Goals and restarts are reported on the state for main.js to act on: state.goalEvent
// when the ball crosses the line inside the frame, and state.restart while a kick-in,
// goal kick or corner is being set up.

import {
  BALL_AIR_DRAG, BALL_BOUNCE, BALL_FRICTION, BALL_R, BAR_Z, CATCH_RADIUS, CATCH_SPEED,
  DRIBBLE_MULT, GOAL_W, GRAVITY, NET_DEPTH, PITCH_H, PITCH_W, PLAYER_R, ROLE_SPEED,
  SPRINT_MULT, STAMINA_DRAIN, STAMINA_MIN_SPRINT, STAMINA_REGEN,
} from './config.js';
import { cue, passBall } from './actions.js';
import { attackGoal, defendGoal, dist, formationPos, nearestPlayer, otherTeam } from './world.js';

const ACCEL = 980;
const POST_R = 4;
const POSTS = [
  { x: 0, y: PITCH_H / 2 - GOAL_W / 2 }, { x: 0, y: PITCH_H / 2 + GOAL_W / 2 },
  { x: PITCH_W, y: PITCH_H / 2 - GOAL_W / 2 }, { x: PITCH_W, y: PITCH_H / 2 + GOAL_W / 2 },
];

/** A puff of turf dust at a player's boots. */
function spawnPuff(state, x, y) {
  if (state.fx.length > 420) return;
  state.fx.push({
    type: 'puff',
    x: x + state.random.spread(5), y: y + 6 + state.random.spread(3),
    vx: state.random.spread(16), vy: -state.random.range(6, 26),
    life: state.random.range(0.3, 0.55), maxLife: 0.55,
    size: state.random.range(2.5, 5), color: '#cfe8c9', grav: -12, sway: 0,
  });
}

/** The confetti cannon when a goal goes in: paper in both kits' colours and gold. */
export function burstConfetti(state, x, y) {
  const colors = ['#d8232a', '#2470d8', '#ffd23f', '#ffffff', '#37d67a'];
  for (let i = 0; i < 130 && state.fx.length < 460; i += 1) {
    state.fx.push({
      type: 'confetti',
      x: x + state.random.spread(180), y: y + state.random.spread(60) - 120,
      vx: state.random.spread(46), vy: state.random.range(-30, 60),
      life: state.random.range(1.4, 2.6), maxLife: 2.6,
      size: state.random.range(3, 6.5), color: state.random.pick(colors),
      grav: 130, sway: state.random.range(0, Math.PI * 2),
    });
  }
}

function updateFx(state, dt) {
  for (let i = state.fx.length - 1; i >= 0; i -= 1) {
    const f = state.fx[i];
    f.life -= dt;
    if (f.life <= 0) {
      state.fx.splice(i, 1);
      continue;
    }
    f.vy += f.grav * dt;
    f.x += (f.vx + (f.sway ? Math.sin(f.sway += dt * 6) * 22 : 0)) * dt;
    f.y += f.vy * dt;
  }
}

/** Move every player toward his target (or along the human's held direction). */
function movePlayers(state, dt, speedScale) {
  const ball = state.ball;
  for (const p of state.players) {
    const base = ROLE_SPEED[p.role] * (0.92 + p.skill * 0.12) * speedScale;
    let maxSpeed = base;
    if (ball.owner === p) maxSpeed *= DRIBBLE_MULT;
    const wantsSprint = p.intent.sprint && p.stumble <= 0;
    p.sprinting = false;
    if (wantsSprint && p.stamina > STAMINA_MIN_SPRINT) {
      maxSpeed *= SPRINT_MULT;
      p.sprinting = true;
      p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
    } else {
      p.stamina = Math.min(1, p.stamina + STAMINA_REGEN * dt * (p === state.controlled ? 0.8 : 1));
    }
    if (p.stumble > 0) {
      maxSpeed *= 0.35;
      p.stumble -= dt;
    }
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.celebrate = Math.max(0, p.celebrate - dt);

    let desiredX = 0;
    let desiredY = 0;
    if (p.humanDir) {
      const len = Math.hypot(p.humanDir.x, p.humanDir.y);
      if (len > 0.01) {
        desiredX = (p.humanDir.x / len) * maxSpeed;
        desiredY = (p.humanDir.y / len) * maxSpeed;
      }
    } else {
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        const speed = maxSpeed * Math.min(1, d / 48 + 0.18);
        desiredX = (dx / d) * speed;
        desiredY = (dy / d) * speed;
      }
    }
    const step = ACCEL * dt;
    p.vx += Math.max(-step, Math.min(step, desiredX - p.vx));
    p.vy += Math.max(-step, Math.min(step, desiredY - p.vy));
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const speed = Math.hypot(p.vx, p.vy);
    p.stride += speed * dt * 0.062;
    if (speed > 26) p.facing = Math.atan2(p.vy, p.vx);
    else if (ball.owner !== p) p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
    if (p.sprinting && speed > 190 && state.random.chance(0.25)) spawnPuff(state, p.x, p.y);
  }
  // Shoulder to shoulder: nobody overlaps anybody.
  const players = state.players;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / 2) * 0.8;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  for (const p of players) {
    p.x = Math.max(-4, Math.min(PITCH_W + 4, p.x));
    p.y = Math.max(3, Math.min(PITCH_H - 3, p.y));
  }
}

/** Give the ball to a player who has reached it and brought it under control. */
function gainPossession(state, p) {
  const ball = state.ball;
  ball.owner = p;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.passTarget = null;
  ball.passTeam = -1;
  ball.shotBy = null;
  ball.lastTouch = p.team;
  ball.lastTouchPlayer = p;
}

/** What happens when a free ball reaches a player: control, interception, block or save. */
function ballMeetsPlayer(state, p) {
  const ball = state.ball;
  // A keeper facing a shot dives: his reach stretches well past his standing reach.
  const reach = CATCH_RADIUS + BALL_R + (p.role === 'GK' ? (ball.shotBy ? 19 : 8) : 0);
  if (dist(p.x, p.y, ball.x, ball.y) > reach || ball.z > 48) return;
  if (ball.noCatch === p && ball.noCatchTimer > 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);

  if (ball.passTarget === p && speed < CATCH_SPEED * 1.35) {
    gainPossession(state, p);
    return;
  }
  if (speed < CATCH_SPEED) {
    gainPossession(state, p);
    return;
  }
  // A driven pass can be cut out by an opponent reading it.
  if (ball.passTeam !== -1 && ball.passTeam !== p.team && ball.z < 22 && speed < 600 && state.random.chance(0.5)) {
    gainPossession(state, p);
    cue(state, 'tackle');
    return;
  }
  if (p.role === 'GK') {
    if (ball.z < 42) {
      // The save: parry it back out and wide, away from the middle.
      const goal = defendGoal(state.teams[p.team]);
      ball.vx = -ball.vx * 0.34;
      ball.vy = ball.vy * 0.15 + (ball.y <= goal.y ? -1 : 1) * 185;
      ball.vz = 70;
      ball.lastTouch = p.team;
      ball.lastTouchPlayer = p;
      ball.shotBy = null;
      ball.passTarget = null;
      state.crowd = Math.min(1, state.crowd + 0.3);
      cue(state, 'save');
    }
    return;
  }
  // An outfield block: the ball ricochets off whoever it hits.
  const nx = (ball.x - p.x) / Math.max(1, dist(p.x, p.y, ball.x, ball.y));
  const ny = (ball.y - p.y) / Math.max(1, dist(p.x, p.y, ball.x, ball.y));
  const dot = ball.vx * nx + ball.vy * ny;
  ball.vx = (ball.vx - 2 * dot * nx) * 0.34;
  ball.vy = (ball.vy - 2 * dot * ny) * 0.34;
  ball.vz = Math.max(ball.vz, 46);
  ball.lastTouch = p.team;
  ball.lastTouchPlayer = p;
  ball.shotBy = null;
  ball.passTarget = null;
  cue(state, 'bounce', true);
}

/** Posts and the bar: round, hard and unforgiving. */
function ballMeetsWoodwork(state, prevX) {
  const ball = state.ball;
  for (const post of POSTS) {
    if (ball.z > BAR_Z + 10) continue;
    const d = dist(ball.x, ball.y, post.x, post.y);
    if (d < BALL_R + POST_R && d > 0.01) {
      const nx = (ball.x - post.x) / d;
      const ny = (ball.y - post.y) / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
        ball.x = post.x + nx * (BALL_R + POST_R + 0.5);
        ball.y = post.y + ny * (BALL_R + POST_R + 0.5);
        cue(state, 'post');
      }
    }
  }
  // The bar itself, as the ball crosses a goal line at bar height.
  const crossed = (prevX > 0 && ball.x <= 0) || (prevX < PITCH_W && ball.x >= PITCH_W) || (prevX < 0 && ball.x >= 0) || (prevX > PITCH_W && ball.x <= PITCH_W);
  if (crossed && Math.abs(ball.y - PITCH_H / 2) < GOAL_W / 2 && Math.abs(ball.z - BAR_Z) < BALL_R + 3) {
    ball.vz = -Math.abs(ball.vz) * 0.4 - 20;
    ball.vx *= 0.45;
    cue(state, 'post');
  }
}

/** Set up a kick-in, goal kick or corner: freeze, place the ball, send everyone to a mark. */
function createRestart(state, type, team, x, y) {
  const ball = state.ball;
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.passTarget = null;
  ball.passTeam = -1;
  ball.shotBy = null;
  let taker;
  if (type === 'goalkick') {
    taker = state.players.find((p) => p.team === team && p.role === 'GK');
  } else {
    taker = nearestPlayer(state, team, x, y, true);
  }
  state.restart = { type, team, taker, timer: 0.95, x, y };
  const attack = attackGoal(state.teams[team]);
  for (const p of state.players) {
    if (p === taker) {
      p.targetX = x;
      p.targetY = y;
      continue;
    }
    const anchor = formationPos(state.teams[p.team], p.formX, p.formY);
    let tx = anchor.x + (x - PITCH_W / 2) * 0.22;
    let ty = anchor.y + (y - PITCH_H / 2) * 0.22;
    if (type === 'corner') {
      const inBox = (p.team === team && (p.role === 'FW' || p.role === 'MF'))
        || (p.team !== team && (p.role === 'DF' || p.role === 'MF'));
      if (inBox) {
        const side = state.teams[p.team].side;
        const goalX = p.team === team ? attack.x : defendGoal(state.teams[p.team]).x;
        tx = goalX - side * state.random.range(52, 128);
        ty = PITCH_H / 2 + state.random.spread(88);
        void side;
      }
    }
    // Opponents keep their distance from a restart.
    if (p.team !== team && dist(tx, ty, x, y) < 86) {
      const away = Math.atan2(ty - y, tx - x);
      tx = x + Math.cos(away) * 92;
      ty = y + Math.sin(away) * 92;
    }
    p.targetX = Math.max(10, Math.min(PITCH_W - 10, tx));
    p.targetY = Math.max(10, Math.min(PITCH_H - 10, ty));
    p.intent.sprint = false;
  }
}

/** The taker's team-mate most worth finding from a restart. */
function restartTarget(state, taker) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== taker.team || mate === taker || mate.role === 'GK') continue;
    const d = dist(taker.x, taker.y, mate.x, mate.y);
    if (d < 30 || d > 430) continue;
    let foe = Infinity;
    for (const q of state.players) {
      if (q.team === taker.team) continue;
      foe = Math.min(foe, dist(mate.x, mate.y, q.x, q.y));
    }
    const score = Math.min(foe, 120) - d * 0.22;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** When the freeze ends: hand the ball to the taker, or let him play it himself. */
function releaseRestart(state) {
  const restart = state.restart;
  const { taker, type, team } = restart;
  state.restart = null;
  const ball = state.ball;
  ball.x = restart.x;
  ball.y = restart.y;
  gainPossession(state, taker);
  const humanTaker = state.mode === 'match' && team === 0;
  if (humanTaker) {
    state.controlled = taker;
    return;
  }
  if (type === 'corner') {
    const goal = attackGoal(state.teams[team]);
    const point = { x: goal.x - state.teams[team].side * 96, y: PITCH_H / 2 + state.random.spread(46) };
    passBall(state, taker, null, point, 0.85);
  } else if (type === 'kickin') {
    const mate = restartTarget(state, taker);
    if (mate) passBall(state, taker, mate);
    else passBall(state, taker, null, { x: taker.x + state.teams[team].side * 120, y: taker.y });
  }
  // A goal kick stays with the keeper; his own logic distributes it.
}

/** Crossing a goal line: a goal, or over the bar, or a corner / goal kick. */
function goalLineCrossing(state, lineX) {
  const ball = state.ball;
  const defending = state.teams.find((t) => defendGoal(t).x === lineX);
  const defendingIndex = state.teams.indexOf(defending);
  const attackingIndex = otherTeam(defendingIndex);
  const inMouth = Math.abs(ball.y - PITCH_H / 2) < GOAL_W / 2;
  if (inMouth && ball.z < BAR_Z) {
    state.goalEvent = {
      team: attackingIndex,
      scorer: ball.lastTouchPlayer && ball.lastTouchPlayer.team === attackingIndex
        ? ball.lastTouchPlayer
        : state.players.find((p) => p.team === attackingIndex && p.role === 'FW'),
      ownGoal: Boolean(ball.lastTouchPlayer && ball.lastTouchPlayer.team === defendingIndex),
    };
    state.netRipple[lineX === 0 ? 0 : 1] = 1;
    return;
  }
  if (inMouth) {
    // Over the bar: a goal kick, and a let-off for the defence.
    const goal = defendGoal(defending);
    createRestart(state, 'goalkick', defendingIndex, goal.x + defending.side * 56, PITCH_H / 2 + (ball.y < PITCH_H / 2 ? -50 : 50));
    cue(state, 'whistle', 0);
    return;
  }
  if (ball.lastTouch === defendingIndex) {
    // The defence touched it last: a corner at the end it went out.
    const goal = attackGoal(state.teams[attackingIndex]);
    createRestart(state, 'corner', attackingIndex, goal.x, ball.y < PITCH_H / 2 ? 4 : PITCH_H - 4);
  } else {
    const goal = defendGoal(defending);
    createRestart(state, 'goalkick', defendingIndex, goal.x + defending.side * 56, PITCH_H / 2 + (ball.y < PITCH_H / 2 ? -50 : 50));
  }
  cue(state, 'whistle', 0);
}

/** The ball in open flight: gravity, friction, meetings and the lines. */
function stepBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    const owner = ball.owner;
    // At his feet — but never carried over a line: the ball stays in play while he dribbles.
    ball.x = Math.max(1, Math.min(PITCH_W - 1, owner.x + Math.cos(owner.facing) * (PLAYER_R + BALL_R - 1)));
    ball.y = Math.max(1, Math.min(PITCH_H - 1, owner.y + Math.sin(owner.facing) * (PLAYER_R + BALL_R - 1)));
    ball.z = Math.max(0, ball.z - 300 * dt);
    ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.05;
    return;
  }
  const prevX = ball.x;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 95) {
        ball.vz = -ball.vz * BALL_BOUNCE;
        cue(state, 'bounce', false);
      } else {
        ball.vz = 0;
      }
    }
  }
  const drag = Math.exp(-(ball.z > 1 ? BALL_AIR_DRAG : BALL_FRICTION) * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.055;
  ball.noCatchTimer = Math.max(0, ball.noCatchTimer - dt);

  if (!state.restart) {
    for (const p of state.players) ballMeetsPlayer(state, p);
    if (ball.owner) return;
  }
  ballMeetsWoodwork(state, prevX);

  // In the net after a goal: the mesh takes the pace off it and holds it.
  if (state.goalEvent) {
    ball.vx *= Math.exp(-7 * dt);
    ball.vy *= Math.exp(-7 * dt);
    ball.x = Math.max(-NET_DEPTH + BALL_R, Math.min(PITCH_W + NET_DEPTH - BALL_R, ball.x));
    ball.y = Math.max(PITCH_H / 2 - GOAL_W / 2 - 4, Math.min(PITCH_H / 2 + GOAL_W / 2 + 4, ball.y));
    return;
  }
  if (ball.x < 0 && prevX >= 0) goalLineCrossing(state, 0);
  else if (ball.x > PITCH_W && prevX <= PITCH_W) goalLineCrossing(state, PITCH_W);
  if (state.goalEvent || state.restart) return;
  if (ball.y < 0 || ball.y > PITCH_H) {
    const team = ball.lastTouch >= 0 ? otherTeam(ball.lastTouch) : 0;
    createRestart(state, 'kickin', team, Math.max(12, Math.min(PITCH_W - 12, ball.x)), ball.y < 0 ? 8 : PITCH_H - 8);
    cue(state, 'whistle', 0);
  }
}

/** One step of live play. The AI has already decided; this moves the world. */
export function stepPlay(state, dt) {
  if (state.restart) {
    state.restart.timer -= dt;
    movePlayers(state, dt, 0.85);
    if (state.restart.timer <= 0) releaseRestart(state);
    updateFx(state, dt);
    return;
  }
  movePlayers(state, dt, 1);
  stepBall(state, dt);
  if (state.ball.owner) {
    state.stats[state.ball.owner.team].possession += dt;
  }
  // The crowd stirs when the ball nears either goal and settles in midfield.
  const danger = Math.max(0, 1 - Math.min(state.ball.x, PITCH_W - state.ball.x) / 260);
  const target = 0.22 + danger * 0.33;
  state.crowd += (target - state.crowd) * Math.min(1, dt * 1.4);
  updateFx(state, dt);
}

/** One step of a quiet phase: everyone drifts to his mark, the ball settles. */
export function stepAmbient(state, dt) {
  movePlayers(state, dt, 0.5);
  const ball = state.ball;
  if (!ball.owner) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= Math.exp(-2.4 * dt);
    ball.vy *= Math.exp(-2.4 * dt);
    if (ball.z > 0 || ball.vz > 0) {
      ball.vz -= GRAVITY * dt;
      ball.z = Math.max(0, ball.z + ball.vz * dt);
      if (ball.z === 0) ball.vz = 0;
    }
    if (state.goalEvent) {
      ball.x = Math.max(-NET_DEPTH + BALL_R, Math.min(PITCH_W + NET_DEPTH - BALL_R, ball.x));
      ball.y = Math.max(PITCH_H / 2 - GOAL_W / 2 - 4, Math.min(PITCH_H / 2 + GOAL_W / 2 + 4, ball.y));
    }
  } else {
    ball.x = ball.owner.x + Math.cos(ball.owner.facing) * (PLAYER_R + BALL_R - 1);
    ball.y = ball.owner.y + Math.sin(ball.owner.facing) * (PLAYER_R + BALL_R - 1);
  }
  state.netRipple[0] *= Math.exp(-2.6 * dt);
  state.netRipple[1] *= Math.exp(-2.6 * dt);
  state.goalFlash = Math.max(0, state.goalFlash - dt * 0.7);
  updateFx(state, dt);
}
