// Meadow League — boot, the game loop and the match's screen flow.
//
// Screens: the menu (with a demonstration match running behind it), a kickoff
// countdown, live play, the goal celebration, half time and full time, with a pause
// over play. The world advances in fixed steps of STEP seconds however fast frames
// arrive; the human plays Ember Town with the keys input.js defines.
//
// ?seed=N fixes the random seed. ?shot=menu|action|goal|fulltime (with &seed=N)
// stages that scene from shots.js instead of running the loop, paints it, and sets
// window.__shotReady — that is how the entry's screenshots are taken.

import { GOAL_W, HALF_SECONDS, PITCH_H, PITCH_W, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, displayMinute, nearestPlayer, otherTeam, setupKickoff, swapEnds,
  PHASE_COUNTDOWN, PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME, PHASE_MENU, PHASE_PLAY,
} from './world.js';
import { decidePlayers } from './ai.js';
import { burstConfetti, stepAmbient, stepPlay } from './physics.js';
import { passBall, shootBall, tackleBall } from './actions.js';
import {
  ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT_DOWN, ACTION_SHOOT_UP,
  ACTION_SWITCH, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const GOAL_PHASE_SECONDS = 2.7;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function fitCanvas() {
  const scale = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
  canvas.style.width = `${Math.floor(canvas.width * scale)}px`;
  canvas.style.height = `${Math.floor(canvas.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function announce(message) {
  if (status) status.textContent = message;
}

/** Staged screenshot mode: build the scene, paint it, and say when it is ready. */
function runShot(name) {
  const state = createWorld(createRandom(seed), name === 'menu' ? 'demo' : 'match');
  stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, { t: 0.6, mouse: { x: -1, y: -1 } });
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** The live game. */
function runGame() {
  const input = createInput(canvas);
  let state = createWorld(createRandom(seed), 'demo');
  setupKickoff(state, 0);
  state.phase = PHASE_MENU;
  let accumulator = 0;
  let last = performance.now();
  let countdownStyle = 'numbers';
  let menuKey = false;

  window.addEventListener('keydown', (event) => {
    audio.unlock();
    if (event.code === 'KeyM' && state.phase === PHASE_FULLTIME) menuKey = true;
  });
  canvas.addEventListener('mousedown', () => audio.unlock());

  function startMatch() {
    state = createWorld(createRandom((Math.random() * 4294967296) >>> 0), 'match');
    setupKickoff(state, 0);
    state.controlled = state.ball.owner;
    beginCountdown('numbers');
    announce('Kick off. Ember Town against Frostvale.');
  }

  function beginCountdown(style) {
    state.phase = PHASE_COUNTDOWN;
    state.phaseTime = 0;
    countdownStyle = style;
  }

  function countdownDuration() {
    return countdownStyle === 'numbers' ? 1.8 : 1.15;
  }

  /** A goal has gone in (state.goalEvent is set): celebrate, record it, line up again. */
  function onGoal() {
    const event = state.goalEvent;
    const team = state.teams[event.team];
    team.score += 1;
    const minute = displayMinute(state);
    const scorer = event.scorer;
    state.scorers.push({ name: scorer.name, team: scorer.team, minute, ownGoal: event.ownGoal });
    state.lastScorer = { name: scorer.name, team: scorer.team, minute, ownGoal: event.ownGoal };
    state.ticker = `GOAL — ${scorer.name} ${minute}' · ${team.name} ${team.score}–${state.teams[otherTeam(event.team)].score} ${state.teams[otherTeam(event.team)].short}`;
    state.tickerTimer = 6;
    state.crowd = 1;
    state.goalFlash = 1;
    scorer.celebrate = 2.6;
    for (const p of state.players) {
      if (p.team === event.team && p !== scorer && p.role !== 'GK') {
        p.celebrate = Math.max(p.celebrate, 1.6);
        p.targetX = scorer.x + (p.x - scorer.x) * 0.4;
        p.targetY = scorer.y + (p.y - scorer.y) * 0.4;
      }
    }
    burstConfetti(state, state.teams[event.team].side > 0 ? PITCH_W - 40 : 40, 300);
    state.phase = PHASE_GOAL;
    state.phaseTime = 0;
    audio.goalCheer();
    audio.whistle(1);
    announce(`Goal for ${team.name}. ${team.name} ${team.score}, ${state.teams[otherTeam(event.team)].name} ${state.teams[otherTeam(event.team)].score}.`);
  }

  /** The clock has run out on a half. */
  function onHalfEnd() {
    if (state.half === 1) {
      state.phase = PHASE_HALFTIME;
      state.phaseTime = 0;
      audio.whistle(2);
      announce(`Half time. Ember Town ${state.teams[0].score}, Frostvale ${state.teams[1].score}.`);
    } else {
      state.phase = PHASE_FULLTIME;
      state.phaseTime = 0;
      audio.whistle(3);
      // The teams line up on the halfway line to shake hands.
      for (let i = 0; i < 7; i += 1) {
        const home = state.players[i];
        const away = state.players[7 + i];
        home.targetX = PITCH_W / 2 - 26;
        home.targetY = 168 + i * 54;
        away.targetX = PITCH_W / 2 + 26;
        away.targetY = 176 + i * 54;
      }
      announce(`Full time. Ember Town ${state.teams[0].score}, Frostvale ${state.teams[1].score}.`);
    }
    state.ball.owner = null;
  }

  /** Everything the human does in one step, before the AI and the physics run. */
  function humanStep(dt, actions) {
    const me = state.controlled;
    if (actions & ACTION_SWITCH) {
      const mates = state.players
        .filter((p) => p.team === 0 && p.role !== 'GK' && p !== me)
        .sort((a, b) => Math.hypot(a.x - state.ball.x, a.y - state.ball.y) - Math.hypot(b.x - state.ball.x, b.y - state.ball.y));
      if (mates[0]) state.controlled = mates[0];
    }
    const current = state.controlled;
    if (!current) return;
    const dir = input.direction();
    current.humanDir = dir;
    current.intent.sprint = input.sprinting();

    if (actions & ACTION_PASS) {
      if (state.ball.owner && state.ball.owner.team === 0) {
        const owner = state.ball.owner;
        // Aim with the held direction, or where he faces when no direction is held.
        const aim = dir.x !== 0 || dir.y !== 0 ? Math.atan2(dir.y, dir.x) : owner.facing;
        let best = null;
        let bestScore = -Infinity;
        for (const mate of state.players) {
          if (mate.team !== 0 || mate === owner || mate.role === 'GK') continue;
          const dx = mate.x - owner.x;
          const dy = mate.y - owner.y;
          const d = Math.hypot(dx, dy);
          if (d < 30 || d > 520) continue;
          const alignment = Math.cos(Math.atan2(dy, dx) - aim);
          let foe = Infinity;
          for (const q of state.players) {
            if (q.team === 0) continue;
            foe = Math.min(foe, Math.hypot(mate.x - q.x, mate.y - q.y));
          }
          const score = alignment * 1.5 + Math.min(foe, 110) / 220 - d / 1600;
          if (score > bestScore) {
            bestScore = score;
            best = mate;
          }
        }
        if (best && bestScore > 0.35) passBall(state, owner, best);
        else passBall(state, owner, null, { x: owner.x + Math.cos(aim) * 175, y: owner.y + Math.sin(aim) * 175 });
      } else if (state.ball.owner) {
        tackleBall(state, current);
      }
    }
    if ((actions & ACTION_SHOOT_DOWN) && state.ball.owner === current) {
      state.charge = 0;
    }
    if (state.charge >= 0) {
      if (state.ball.owner !== current) state.charge = -1;
      else state.charge = Math.min(1, state.charge + dt / 0.8);
    }
    if (actions & ACTION_SHOOT_UP) {
      if (state.charge >= 0 && state.ball.owner === current) {
        // Aim up or down the goal mouth with the held direction; level is the middle.
        const goalY = PITCH_H / 2 + dir.y * (GOAL_W / 2 + 14);
        shootBall(state, current, goalY, 0.3 + state.charge * 0.7);
      }
      state.charge = -1;
    }
  }

  /** Keep the human on the right man: whoever of Ember has the ball, else his pick. */
  function followPossession() {
    const owner = state.ball.owner;
    if (owner && owner.team === 0) state.controlled = owner;
    else if (!state.controlled || state.controlled.team !== 0) {
      state.controlled = nearestPlayer(state, 0, state.ball.x, state.ball.y, true);
    }
  }

  function stepMatch(dt, actions) {
    if (state.phase === PHASE_PLAY) {
      followPossession();
      humanStep(dt, actions);
      decidePlayers(state, dt);
      stepPlay(state, dt);
      state.clock += dt;
      if (state.goalEvent) onGoal();
      else if (state.clock >= HALF_SECONDS) onHalfEnd();
    } else if (state.phase === PHASE_GOAL) {
      stepAmbient(state, dt);
      if (state.phaseTime >= GOAL_PHASE_SECONDS) {
        // The team that conceded kicks off again.
        const scoredTeam = state.goalEvent.team;
        state.goalEvent = null;
        setupKickoff(state, otherTeam(scoredTeam));
        if (state.mode === 'match') {
          state.controlled = state.ball.owner && state.ball.owner.team === 0
            ? state.ball.owner
            : nearestPlayer(state, 0, PITCH_W / 2, 328, true);
        }
        beginCountdown('short');
      }
    } else if (state.phase === PHASE_COUNTDOWN) {
      stepAmbient(state, dt);
      const total = countdownDuration();
      state.countdownText = countdownStyle === 'numbers'
        ? ['3', '2', '1'][Math.min(2, Math.floor(state.phaseTime / (total / 3)))]
        : 'KICK OFF!';
      if (state.phaseTime >= total) {
        state.phase = PHASE_PLAY;
        audio.whistle(1);
      }
    } else {
      stepAmbient(state, dt);
    }
  }

  function stepDemo(dt) {
    decidePlayers(state, dt);
    stepPlay(state, dt);
    if (state.goalEvent) {
      // The demonstration just resets and plays on, to no score.
      const conceding = otherTeam(state.goalEvent.team);
      state.goalEvent = null;
      state.crowd = 0.9;
      setupKickoff(state, conceding);
    }
  }

  function handleScreenActions(actions, mouse) {
    if (state.phase === PHASE_MENU) {
      const inButton = mouse.x >= renderer.playButton.x && mouse.x <= renderer.playButton.x + renderer.playButton.w
        && mouse.y >= renderer.playButton.y && mouse.y <= renderer.playButton.y + renderer.playButton.h;
      if ((actions & ACTION_CONFIRM) && (inButton || !mouse.clicked)) {
        audio.click();
        startMatch();
      }
    } else if (state.phase === PHASE_HALFTIME) {
      if (actions & ACTION_CONFIRM) {
        state.half = 2;
        state.clock = 0;
        swapEnds(state);
        setupKickoff(state, 1);
        state.controlled = nearestPlayer(state, 0, state.ball.x, state.ball.y, true);
        beginCountdown('numbers');
        audio.click();
      }
    } else if (state.phase === PHASE_FULLTIME) {
      if (menuKey) {
        menuKey = false;
        state = createWorld(createRandom(seed), 'demo');
        setupKickoff(state, 0);
        state.phase = PHASE_MENU;
      } else if (actions & ACTION_CONFIRM) {
        audio.click();
        startMatch();
      }
    }
    if ((actions & ACTION_PAUSE) && (state.phase === PHASE_PLAY || state.phase === PHASE_COUNTDOWN)) {
      state.paused = !state.paused;
      announce(state.paused ? 'Paused.' : 'Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const mouse = input.takeMouse();
    handleScreenActions(actions, mouse);
    state.phaseTime += frameDt;
    state.tickerTimer = Math.max(0, state.tickerTimer - frameDt);
    if (!state.paused) {
      accumulator += frameDt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        if (state.phase === PHASE_MENU) stepDemo(STEP);
        else stepMatch(STEP, state.phase === PHASE_PLAY ? actions : 0);
      }
    }
    // Sound cues the simulation queued this frame.
    for (const cueEvent of state.cues.splice(0)) {
      if (cueEvent.type === 'kick') audio.kick(cueEvent.power);
      else if (cueEvent.type === 'bounce') audio.bounce(cueEvent.power);
      else if (cueEvent.type === 'post') audio.bounce(true);
      else if (cueEvent.type === 'save') audio.bounce(false);
      else if (cueEvent.type === 'tackle') audio.bounce(false);
      else if (cueEvent.type === 'whistle') audio.whistle(1);
    }
    audio.setExcitement(state.phase === PHASE_MENU ? 0.3 : state.crowd);
    renderer.draw(state, { t: now / 1000, mouse });
  }

  announce('Meadow League. Press Enter or click Play to start a match.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
