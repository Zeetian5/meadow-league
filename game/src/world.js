// The match state and everything that sets it up: creating the world, placing the teams
// for a kickoff, swapping ends at half time, and the helpers other modules share
// (formation maths, the match clock's display time, distances and angles).
//
// The world is plain data. physics.js steps it, ai.js reads it to make decisions, and
// render.js draws it. Phases: 'menu' (a demonstration match runs behind the title),
// 'countdown', 'play', 'goal' (the celebration pause), 'halftime' and 'fulltime'.
// A restart (kick-in, goal kick, corner) is not a phase: it is a short freeze inside
// 'play', held in state.restart while the teams take their places.

import { AWAY_TEAM, HALF_SECONDS, HOME_TEAM, MATCH_MINUTES_PER_HALF, PITCH_H, PITCH_W } from './config.js';
import { AWAY_SQUAD, HOME_SQUAD } from './teams.js';

/** Phases, named so the renderer and the loop never compare raw strings by mistake. */
export const PHASE_MENU = 'menu';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

function makePlayer(teamIndex, def, kit) {
  return {
    team: teamIndex,
    num: def.num,
    name: def.name,
    role: def.role,
    skill: def.skill,
    kit,
    formX: def.x,
    formY: def.y,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: teamIndex === 0 ? 0 : Math.PI,
    stamina: 1,
    sprinting: false,
    tackleCooldown: 0,
    stumble: 0,
    decision: 0,
    intent: { x: 0, y: 0, sprint: false },
    targetX: 0,
    targetY: 0,
    stride: Math.random() * Math.PI * 2,
    celebrate: 0,
  };
}

/**
 * A fresh world. `mode` is 'match' for a real game or 'demo' for the menu's
 * demonstration, where goals simply reset the kickoff and the clock never runs.
 */
export function createWorld(random, mode) {
  const teams = [
    { ...HOME_TEAM, side: 1, score: 0 },
    { ...AWAY_TEAM, side: -1, score: 0 },
  ];
  const players = [
    ...HOME_SQUAD.map((def) => makePlayer(0, def, HOME_TEAM)),
    ...AWAY_SQUAD.map((def) => makePlayer(1, def, AWAY_TEAM)),
  ];
  return {
    mode,
    random,
    phase: PHASE_MENU,
    phaseTime: 0,
    paused: false,
    half: 1,
    clock: 0,
    teams,
    players,
    ball: {
      x: PITCH_W / 2, y: PITCH_H / 2, z: 0,
      vx: 0, vy: 0, vz: 0,
      owner: null,
      passTarget: null,
      passTeam: -1,
      lastTouch: -1,
      lastTouchPlayer: null,
      noCatch: null,
      noCatchTimer: 0,
      shotBy: null,
      spin: 0,
    },
    controlled: null,
    charge: -1,
    restart: null,
    goalEvent: null,
    cues: [],
    kickoffTeam: 0,
    lastScorer: null,
    scorers: [],
    stats: [
      { shots: 0, onTarget: 0, possession: 0 },
      { shots: 0, onTarget: 0, possession: 0 },
    ],
    fx: [],
    crowd: 0.25,
    netRipple: [0, 0],
    goalFlash: 0,
    ticker: '',
    tickerTimer: 0,
    switchTimer: 0,
  };
}

/** The goal a team defends: its centre point on the goal line it protects. */
export function defendGoal(team) {
  return { x: team.side > 0 ? 0 : PITCH_W, y: PITCH_H / 2 };
}

/** The goal a team attacks: the far line it is trying to score in. */
export function attackGoal(team) {
  return { x: team.side > 0 ? PITCH_W : 0, y: PITCH_H / 2 };
}

/** A formation spot (team space) as a pitch position for the end the team defends now. */
export function formationPos(team, formX, formY) {
  if (team.side > 0) return { x: formX * PITCH_W, y: formY * PITCH_H };
  return { x: (1 - formX) * PITCH_W, y: (1 - formY) * PITCH_H };
}

/** Place every player on his formation spot and put the ball on the centre spot. */
export function setupKickoff(state, kickingTeam) {
  state.kickoffTeam = kickingTeam;
  for (const p of state.players) {
    const spot = formationPos(state.teams[p.team], p.formX, p.formY);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = state.teams[p.team].side > 0 ? 0 : Math.PI;
    p.stumble = 0;
    p.celebrate = 0;
  }
  // The kicking team's forwards start either side of the ball on the centre spot.
  const takers = state.players.filter((p) => p.team === kickingTeam && p.role !== 'GK');
  takers.sort((a, b) => Math.abs(a.formX - 0.66) - Math.abs(b.formX - 0.66));
  const first = takers[0];
  const second = takers[1];
  first.x = PITCH_W / 2 - state.teams[kickingTeam].side * 16;
  first.y = PITCH_H / 2 - 14;
  second.x = PITCH_W / 2 - state.teams[kickingTeam].side * 30;
  second.y = PITCH_H / 2 + 20;
  const ball = state.ball;
  ball.x = PITCH_W / 2;
  ball.y = PITCH_H / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = first;
  ball.passTarget = null;
  ball.lastTouch = kickingTeam;
  ball.shotBy = null;
  state.restart = null;
  state.charge = -1;
}

/** Swap which end each team defends, ready for the second half. */
export function swapEnds(state) {
  for (const team of state.teams) team.side = -team.side;
}

/** The match clock as a football clock: each real half is shown as 45 minutes. */
export function displayClock(state) {
  const scaled = ((state.half - 1) + state.clock / HALF_SECONDS) * MATCH_MINUTES_PER_HALF;
  const minutes = Math.floor(scaled);
  const seconds = Math.floor((scaled - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** The match minute a goal is recorded at, e.g. 63 for the scorers list. */
export function displayMinute(state) {
  const scaled = ((state.half - 1) + state.clock / HALF_SECONDS) * MATCH_MINUTES_PER_HALF;
  return Math.max(1, Math.ceil(scaled));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** The nearest player of `team` to a point; optionally only outfield players. */
export function nearestPlayer(state, team, x, y, outfieldOnly = false) {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.team !== team) continue;
    if (outfieldOnly && p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/** The opponents of a team index. */
export function otherTeam(team) {
  return team === 0 ? 1 : 0;
}
