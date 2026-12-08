// The two squads: seven a side — a keeper, two defenders, two midfielders, two forwards.
// Formation spots are in team space: x runs 0 at the team's own goal to 1 at the far goal,
// y runs 0 at the top touchline to 1 at the bottom. world.js turns them into pitch
// positions for whichever end the team is defending this half.

/**
 * One player in a squad list: shirt number, surname (shown when he scores), role, and his
 * formation spot. Skill nudges his speed and aim a little, so forwards feel sharper than
 * the average defender.
 */
function player(num, name, role, x, y, skill) {
  return { num, name, role, x, y, skill };
}

export const HOME_SQUAD = [
  player(1, 'Ashworth', 'GK', 0.045, 0.50, 0.9),
  player(4, 'Brand', 'DF', 0.24, 0.28, 0.92),
  player(5, 'Osei', 'DF', 0.24, 0.72, 0.9),
  player(7, 'Kovac', 'MF', 0.46, 0.30, 0.97),
  player(8, 'Ferran', 'MF', 0.42, 0.62, 0.95),
  player(9, 'Hartley', 'FW', 0.66, 0.40, 1.05),
  player(10, 'Mensah', 'FW', 0.60, 0.66, 1.02),
];

export const AWAY_SQUAD = [
  player(1, 'Lindqvist', 'GK', 0.045, 0.50, 0.9),
  player(3, 'Novak', 'DF', 0.24, 0.30, 0.91),
  player(4, 'Byrne', 'DF', 0.24, 0.70, 0.92),
  player(6, 'Ilves', 'MF', 0.44, 0.34, 0.94),
  player(8, 'Soria', 'MF', 0.44, 0.64, 0.96),
  player(9, 'Falk', 'FW', 0.64, 0.42, 1.03),
  player(11, 'Petrov', 'FW', 0.60, 0.64, 1.0),
];

/** Indexes into a squad list, by job, for the AI and the staging code. */
export const ROLE_INDEX = { GK: 0, DF1: 1, DF2: 2, MF1: 3, MF2: 4, FW1: 5, FW2: 6 };
