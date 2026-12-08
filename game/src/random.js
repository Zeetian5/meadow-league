// A small seeded random number generator (mulberry32). The staged screenshot scenes and
// the menu's demonstration match run on fixed seeds, so the same seed always deals the
// same game; a real match seeds from the clock.

export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max]. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** True with probability p. */
    chance(p) {
      return next() < p;
    },
    /** A random member of the array. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** A float in [-amount, amount], for aim error and other wobbles. */
    spread(amount) {
      return (next() * 2 - 1) * amount;
    },
  };
}
