export interface Random {
  /** Returns a shuffled copy. */
  shuffle<T>(items: readonly T[]): T[];
}

/** `next` returns a number from 0 up to but not including 1. */
export function createRandom(next: () => number): Random {
  return {
    shuffle(items) {
      const pool = [...items];
      const shuffled: typeof pool = [];
      while (pool.length > 0) shuffled.push(...pool.splice(Math.floor(next() * pool.length), 1));
      return shuffled;
    },
  };
}

/** The same seed always gives the same results. For tests only: it is easy to predict. */
export function seededRandom(seed: number): Random {
  let state = seed;
  // The mulberry32 generator.
  return createRandom(() => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  });
}
