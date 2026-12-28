import type { GameEnv } from "./game.ts";
import { createRandom } from "./random.ts";

/** An environment for tests: the same seed always plays out the same, on a clock you control. */
export function testEnv(seed: number): GameEnv & { advance(ms: number): void } {
  let state = seed;
  let time = 0;
  return {
    // The mulberry32 generator. Easy to predict, so never use it for real games.
    random: createRandom(() => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    }),
    now: () => time,
    advance(ms) {
      time += ms;
    },
  };
}
