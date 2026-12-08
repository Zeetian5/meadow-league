// Meadow League — every constant that shapes the game lives here: the view, the pitch,
// the match length, the speeds. The simulation works in pitch pixels (the pitch is
// PITCH_W by PITCH_H), so all distances and speeds below are in pixels and seconds.

/** The canvas is designed at this size and scaled to the window. */
export const VIEW_W = 1280;
export const VIEW_H = 800;

/** Where the grass sits inside the stadium, in canvas pixels. */
export const PITCH_X = 64;
export const PITCH_Y = 72;
export const PITCH_W = 1152;
export const PITCH_H = 656;

/** Goal mouth width and the height of the bar, in pitch pixels. */
export const GOAL_W = 84;
export const BAR_Z = 34;
/** How deep the net bulges behind each goal line. */
export const NET_DEPTH = 30;

/** Player and ball radii. */
export const PLAYER_R = 12;
export const BALL_R = 7.5;

/** A match is two halves of this many real seconds; the clock shows them scaled to 45 minutes each. */
export const HALF_SECONDS = 120;
export const MATCH_MINUTES_PER_HALF = 45;

/** Fixed simulation step; the loop runs the world at this rate whatever the frame rate. */
export const STEP = 1 / 120;

/** Top speeds by role, pixels a second, before sprint and stamina are applied. */
export const ROLE_SPEED = { GK: 215, DF: 228, MF: 238, FW: 248 };
/** The human player's base top speed; sprint multiplies it while stamina lasts. */
export const HUMAN_SPEED = 244;
export const SPRINT_MULT = 1.38;
export const DRIBBLE_MULT = 0.93;

/** Stamina: sprinting drains it, everything else lets it recover. */
export const STAMINA_DRAIN = 0.26;
export const STAMINA_REGEN = 0.17;
export const STAMINA_MIN_SPRINT = 0.12;

/** Ball behaviour. */
export const BALL_FRICTION = 0.55;
export const BALL_AIR_DRAG = 0.12;
export const BALL_BOUNCE = 0.42;
export const GRAVITY = 620;
export const PASS_MIN_SPEED = 380;
export const PASS_MAX_SPEED = 720;
export const SHOT_MIN_SPEED = 520;
export const SHOT_MAX_SPEED = 950;
/** A free ball slower than this can be controlled by a player it reaches; faster, it deflects. */
export const CATCH_SPEED = 430;
/** Distance at which a player can take the ball in. */
export const CATCH_RADIUS = 17;

/** Tackling: reach, cooldown, and the brief stumble after a failed attempt. */
export const TACKLE_RANGE = 26;
export const TACKLE_COOLDOWN = 0.7;

/** The two clubs. Kits are shirt, shorts, socks and the keeper's shirt. */
export const HOME_TEAM = {
  name: 'Ember Town',
  short: 'EMB',
  shirt: '#d8232a',
  shirtDark: '#a3121a',
  shorts: '#ffffff',
  socks: '#d8232a',
  keeper: '#ffd23f',
};
export const AWAY_TEAM = {
  name: 'Frostvale',
  short: 'FRO',
  shirt: '#2470d8',
  shirtDark: '#174f9e',
  shorts: '#123a75',
  socks: '#2470d8',
  keeper: '#37d67a',
};

/** Fake sponsors on the boards around the pitch — all invented for this game. */
export const BOARD_ADS = [
  ['MEADOW LEAGUE', '#f7f3e8', '#1d5c2e'],
  ['ZEST COLA', '#e33f4e', '#ffffff'],
  ['ORBIT BOOTS', '#20304d', '#ffd23f'],
  ['KICK ENERGY', '#ffd23f', '#20304d'],
  ['SOLSTICE AIR', '#2470d8', '#ffffff'],
  ['MEADOW LEAGUE', '#1d5c2e', '#f7f3e8'],
];
