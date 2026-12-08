// The computer players. Every AI player — the whole Frostvale team, Ember's outfielders
// when the human is not on them, and both teams in the menu's demonstration — decides
// here, a few times a second each: where to run (targetX/targetY and whether to sprint)
// and, now and then, what to do with the ball through actions.js.
//
// The shape of it: keep the formation, shifted toward the ball; the nearest men press
// the carrier while the rest stay goal-side; with the ball, carry it toward goal, pass
// when pressed, shoot in range; the keeper guards his line and comes for loose balls
// that are his to take.

import { GOAL_W, PITCH_H, PITCH_W, TACKLE_RANGE } from './config.js';
import { clearBall, passBall, shootBall, tackleBall } from './actions.js';
import { attackGoal, defendGoal, dist, formationPos, nearestPlayer, otherTeam } from './world.js';

const DECISION = 0.14;

/** Where a player's formation spot drifts to with the ball where it is. */
function anchorFor(state, p) {
  const team = state.teams[p.team];
  const base = formationPos(team, p.formX, p.formY);
  const push = p.role === 'DF' ? 0.17 : p.role === 'MF' ? 0.27 : 0.36;
  const x = base.x + (state.ball.x - PITCH_W / 2) * push;
  const y = base.y + (state.ball.y - PITCH_H / 2) * 0.20;
  return {
    x: Math.max(14, Math.min(PITCH_W - 14, x)),
    y: Math.max(14, Math.min(PITCH_H - 14, y)),
  };
}

/** The most open, most advanced teammate to pass to; null when nobody is worth it. */
function bestPassTarget(state, from) {
  const team = state.teams[from.team];
  const goal = attackGoal(team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== from.team || mate === from || mate.role === 'GK') continue;
    const d = dist(from.x, from.y, mate.x, mate.y);
    if (d < 36 || d > 460) continue;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === from.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const advance = 1 - dist(mate.x, mate.y, goal.x, goal.y) / (PITCH_W * 1.25);
    const laneClear = laneIsClear(state, from, mate) ? 0.25 : -0.3;
    const score = Math.min(nearestFoe, 130) / 130 + advance * 0.8 + laneClear - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return bestScore > 0.15 ? best : null;
}

/** True when no opponent stands close to the line a pass would travel. */
function laneIsClear(state, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return true;
  for (const foe of state.players) {
    if (foe.team === from.team) continue;
    const t = Math.max(0, Math.min(1, ((foe.x - from.x) * dx + (foe.y - from.y) * dy) / len2));
    const px = from.x + dx * t;
    const py = from.y + dy * t;
    if (dist(foe.x, foe.y, px, py) < 26) return false;
  }
  return true;
}

/** The nearest opponent to a point and how far he is. */
function nearestFoe(state, team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const foe of state.players) {
    if (foe.team === team) continue;
    const d = dist(x, y, foe.x, foe.y);
    if (d < bestDist) {
      bestDist = d;
      best = foe;
    }
  }
  return { foe: best, d: bestDist };
}

function setTarget(p, x, y, sprint = false) {
  p.targetX = x;
  p.targetY = y;
  p.intent.sprint = sprint;
}

/** The keeper: guard the line, track the ball, rush what is his, distribute what he holds. */
function decideKeeper(state, p, dt) {
  const team = state.teams[p.team];
  const ball = state.ball;
  const goal = defendGoal(team);
  const out = team.side * 22;

  if (ball.owner === p) {
    p.holdTimer = (p.holdTimer ?? 0) + dt;
    setTarget(p, p.x, p.y, false);
    if (p.decision <= 0) {
      p.decision = DECISION;
      if (p.holdTimer > 0.55) {
        p.holdTimer = 0;
        const mate = bestPassTarget(state, p);
        if (mate && dist(p.x, p.y, mate.x, mate.y) < 330 && state.random.chance(0.6)) passBall(state, p, mate);
        else clearBall(state, p);
      }
    }
    return;
  }

  // A loose ball close to goal that he reaches first is his to claim.
  const ballDist = dist(p.x, p.y, ball.x, ball.y);
  if (!ball.owner && ballDist < 110) {
    const foe = nearestFoe(state, p.team, ball.x, ball.y);
    if (foe.d > ballDist + 6 && Math.abs(ball.x - goal.x) < 190) {
      setTarget(p, ball.x, ball.y, ballDist > 45);
      return;
    }
  }

  // A shot is coming: get across to where it will cross the line, early and fast.
  if (ball.shotBy && ball.shotBy.team !== p.team && !ball.owner) {
    const eta = (goal.x - ball.x) / ball.vx;
    if (eta > 0 && eta < 0.9) {
      const crossY = ball.y + ball.vy * eta;
      if (Math.abs(crossY - goal.y) < GOAL_W / 2 + 34) {
        setTarget(p, goal.x + out * 0.6, crossY, true);
        return;
      }
    }
  }

  // Otherwise: on his line, a step out, following the ball's height up the pitch.
  const follow = 0.66;
  const ty = goal.y + (ball.y - goal.y) * follow;
  const clampedY = Math.max(goal.y - GOAL_W / 2 - 24, Math.min(goal.y + GOAL_W / 2 + 24, ty));
  const advance = Math.max(0, 1 - Math.abs(ball.x - goal.x) / 420) * 20;
  setTarget(p, goal.x + out + team.side * advance, clampedY, Math.abs(clampedY - p.y) > 60);
}

/** The man on the ball, when the computer is driving him. */
function decideCarrier(state, p) {
  const team = state.teams[p.team];
  const ball = state.ball;
  const goal = attackGoal(team);
  const { foe, d: foeDist } = nearestFoe(state, p.team, p.x, p.y);

  // Dribble: toward goal, veering away from the nearest man.
  let dx = goal.x - p.x;
  let dy = (goal.y + (p.y < goal.y ? 18 : -18)) - p.y;
  if (foe && foeDist < 95) {
    const away = Math.atan2(p.y - foe.y, p.x - foe.x);
    dx += Math.cos(away) * 130;
    dy += Math.sin(away) * 130;
  }
  const len = Math.max(1, Math.hypot(dx, dy));
  const sprint = foeDist > 85 && p.stamina > 0.25;
  setTarget(p, p.x + (dx / len) * 90, p.y + (dy / len) * 90, sprint);

  if (p.decision > 0) return;
  p.decision = DECISION * state.random.range(0.8, 1.3);

  const goalDist = dist(p.x, p.y, goal.x, goal.y);
  const pressured = foeDist < 68;
  // Shoot in range: the closer and squarer, the likelier; pressure forces the issue too.
  // Most approaches still end in a pass — a shot is a decision, not a reflex.
  const shootChance = goalDist < 300
    ? 0.07 + (1 - goalDist / 300) * 0.30 + (pressured && goalDist < 210 ? 0.13 : 0)
    : 0;
  if (state.random.chance(shootChance)) {
    const farPost = p.y <= goal.y ? goal.y + GOAL_W / 2 - 11 : goal.y - GOAL_W / 2 + 11;
    const aimY = state.random.chance(0.55) ? farPost : goal.y + state.random.spread(GOAL_W / 2 - 14);
    const power = Math.max(0.5, Math.min(0.95, 0.45 + goalDist / 430));
    shootBall(state, p, aimY, power);
    return;
  }
  // Pass when pressed, or sometimes just to keep the move flowing.
  if (pressured || state.random.chance(0.30)) {
    const mate = bestPassTarget(state, p);
    if (mate) passBall(state, p, mate);
  }
  void ball;
}

/** A teammate of the carrier: offer an angle, make a run, stay reachable. */
function decideSupport(state, p) {
  const ball = state.ball;
  if (ball.passTarget === p && !ball.owner) {
    // The pass is coming to me: run to meet it.
    setTarget(p, ball.x + ball.vx * 0.22, ball.y + ball.vy * 0.22, dist(p.x, p.y, ball.x, ball.y) > 90);
    return;
  }
  const anchor = anchorFor(state, p);
  const team = state.teams[p.team];
  const goal = attackGoal(team);
  // Forwards stretch the pitch when we have it; everyone gives the carrier room.
  let { x, y } = anchor;
  if (p.role === 'FW') {
    x += team.side * 42;
    y += (p.formY < 0.5 ? -1 : 1) * 12;
  }
  const carrier = ball.owner;
  if (carrier && dist(p.x, p.y, carrier.x, carrier.y) < 80) {
    const away = Math.atan2(p.y - carrier.y, p.x - carrier.x);
    x = p.x + Math.cos(away) * 60;
    y = p.y + Math.sin(away) * 60;
  }
  void goal;
  setTarget(p, x, y, dist(p.x, p.y, x, y) > 190 && p.stamina > 0.3);
}

/** When the other team has it: press with the nearest, cover with the second, hold shape with the rest. */
function decideDefend(state, p) {
  const ball = state.ball;
  const carrier = ball.owner;
  const team = state.teams[p.team];
  const goal = defendGoal(team);
  const outfield = state.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
  const rank = outfield.indexOf(p);

  if (rank === 0) {
    // Press the carrier, arriving on his goal side, close enough to tackle.
    const dx = goal.x - carrier.x;
    const dy = goal.y - carrier.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const gx = carrier.x + (dx / len) * 13;
    const gy = carrier.y + (dy / len) * 13;
    setTarget(p, gx, gy, dist(p.x, p.y, gx, gy) > 55);
    if (p.decision <= 0) {
      p.decision = DECISION;
      if (dist(p.x, p.y, carrier.x, carrier.y) < TACKLE_RANGE + 10 && state.random.chance(0.8)) {
        tackleBall(state, p);
      }
    }
    return;
  }
  if (rank === 1) {
    // Cover: between the carrier and the goal, close enough to matter.
    const dx = goal.x - carrier.x;
    const dy = goal.y - carrier.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    setTarget(p, carrier.x + (dx / len) * 58, carrier.y + (dy / len) * 58, false);
    return;
  }
  // The rest: formation, goal-side, watching the nearest opponent in their area.
  const anchor = anchorFor(state, p);
  let { x, y } = anchor;
  const { foe, d } = nearestFoe(state, p.team, x, y);
  if (foe && d < 120 && foe.role !== 'GK') {
    x = (foe.x + x) / 2 + (goal.x - foe.x) * 0.10;
    y = (foe.y + y) / 2 + (goal.y - foe.y) * 0.10;
  }
  setTarget(p, x, y, dist(p.x, p.y, x, y) > 200 && p.stamina > 0.3);
}

/** Nobody has it: the nearest men of each team go and get it; a shot gets blocked. */
function decideLoose(state, p) {
  const ball = state.ball;
  if (ball.passTarget === p) {
    setTarget(p, ball.x + ball.vx * 0.2, ball.y + ball.vy * 0.2, true);
    return;
  }
  // A shot flying at our goal: get a body on its line.
  if (ball.shotBy && ball.shotBy.team !== p.team) {
    const goal = defendGoal(state.teams[p.team]);
    const eta = Math.abs(ball.vx) > 30 ? (goal.x - ball.x) / ball.vx : -1;
    if (eta > 0 && eta < 0.6) {
      const crossY = ball.y + ball.vy * eta;
      if (Math.abs(crossY - goal.y) < GOAL_W / 2 + 26 && dist(p.x, p.y, goal.x, crossY) < 190) {
        setTarget(p, goal.x - state.teams[p.team].side * 12, crossY, true);
        return;
      }
    }
  }
  const mates = state.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const rank = mates.indexOf(p);
  if (rank === 0 || (rank === 1 && ball.passTeam !== p.team)) {
    const lead = 0.16;
    setTarget(p, ball.x + ball.vx * lead, ball.y + ball.vy * lead, dist(p.x, p.y, ball.x, ball.y) > 70);
    return;
  }
  const anchor = anchorFor(state, p);
  setTarget(p, anchor.x, anchor.y, false);
}

/**
 * Decide for every computer player. `human` is the player under the human's keys, or
 * null in the demonstration, when everybody is driven from here.
 */
export function decidePlayers(state, dt) {
  const ball = state.ball;
  for (const p of state.players) {
    if (p === state.controlled) continue;
    p.decision -= dt;
    if (state.restart) {
      setTarget(p, p.targetX, p.targetY, false);
      continue;
    }
    // Possession is read fresh for every player: a team-mate earlier in this same
    // loop may just have passed, shot or lost the ball.
    const ownerTeam = ball.owner ? ball.owner.team : -1;
    if (p.role === 'GK') {
      decideKeeper(state, p, dt);
    } else if (ball.owner === p) {
      decideCarrier(state, p);
    } else if (ownerTeam === p.team) {
      decideSupport(state, p);
    } else if (ownerTeam === otherTeam(p.team)) {
      decideDefend(state, p);
    } else {
      decideLoose(state, p);
    }
  }
}
