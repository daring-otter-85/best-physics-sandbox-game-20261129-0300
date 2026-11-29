// A small seeded random number generator (mulberry32): the same seed gives
// the same world, which is what makes the screenshot scenes repeatable.
// Written for this game; the seed is fixed for ?shot= scenes and random
// for a normal visit.

export function createRandom(seed) {
  let state = (seed | 0) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one item from an array, uniformly. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
