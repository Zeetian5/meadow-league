# Meadow League

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Zeetian5/meadow-league/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Zeetian5/meadow-league/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An entry to the [make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

A seven-a-side football game that runs entirely in the browser. You manage
Ember Town (red) against Frostvale (blue): two halves of two minutes each,
shown on the clock as 45 minutes a half, with kickoffs, kick-ins, corners,
goal kicks, a celebrating crowd and a full-time result screen.

No build step, no dependencies, no network. Serve the `game/` folder with any
static file server (or open it through one) and play.

## Controls

| Action | Keys |
| --- | --- |
| Move | WASD or arrow keys |
| Sprint | Shift (drains stamina, which refills as you ease off) |
| Pass / tackle | J or X — passes lead the receiver; crosses into the box are lofted |
| Shoot | Hold K or C to charge, release to fire — the ring shows the power, and a full charge lifts the shot |
| Switch player | L or V — control snaps to the teammate nearest the ball |
| Pause | P or Esc |
| Confirm / restart | Enter |

On the menu, click **Play Match** (or press Enter). At full time, Enter plays
again and M returns to the menu.

## How it plays

- **Squad football.** A keeper and six outfielders a side (2 defenders,
  2 midfielders, 2 forwards), each with a shirt number, a name and their own
  pace, tackling, passing and shooting ratings.
- **Teammates and opponents think.** The carrier dribbles, shields, passes or
  shoots; a support player makes a run; the nearest defender presses while a
  second covers; keepers guard their line, rush loose balls, react to shots
  with a dive, and distribute with throws and clearances.
- **A real ball.** It rolls with friction, rises and dips on lofted passes and
  hard shots, bounces off the posts and crossbar, ripples the net, and can be
  parried, blocked, intercepted or caught depending on its pace and height.
- **A match that ends.** Goals bring a banner naming the scorer and a kickoff
  reset; the halves swap ends; the full-time screen shows the result, every
  scorer, shots, shots on target and a possession bar. Level scores are a
  draw — the cup is shared.
- **Match feel.** A broadcast scorebug with team chips, score and clock; an
  event ticker; a crowd that shimmers, jumps for goals and is synthesised live
  with WebAudio alongside the kicks, bounces, whistles and the goal cheer.
  Behind the title screen the two AI teams play a demo match.

## Tech

Vanilla JavaScript ES modules on a 1280×800 canvas, rendered in layers
(pre-rendered crowd, boards and pitch; players, ball and effects per frame).
The simulation runs on a fixed 120 Hz step decoupled from the display, with a
seeded random generator, so a given seed always plays the same match. Every
sound is generated with WebAudio — there are no asset files at all.

Layout of `game/src/`:

- `config.js` — every constant: pitch, physics, stamina, kits, ad boards
- `random.js` — the seeded generator the whole game shares
- `input.js` — keyboard and mouse, exposed as action bitflags
- `audio.js` — the WebAudio sound kit and the crowd loop
- `teams.js` — the two squads: formations, names, numbers, ratings
- `world.js` — match state, kickoff setup, the displayed clock
- `actions.js` — passing, shooting, clearing, tackling
- `ai.js` — keeper, carrier, support, pressing and covering decisions
- `physics.js` — the fixed-step simulation: movement, ball flight, restarts, goals
- `render.js` — all drawing: stadium, players, ball, HUD and every screen
- `shots.js` — the staged scenes behind the entry screenshots (`?shot=…&seed=N`)
- `main.js` — boot, the game loop, screens and human control

`main.ts` is the hand-in program: it copies `game/` and `screenshots/` to the
output folder and writes the `dossier.json` the competition reads, using the
kit's own `vendor/makefun-game.ts`.
