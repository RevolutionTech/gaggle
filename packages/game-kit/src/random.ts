export interface Random {
  /** Returns a shuffled copy. */
  shuffle<T>(items: readonly T[]): T[];
  /** Returns one item. Throws if there are none. */
  pick<T>(items: readonly T[]): T;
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
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) throw new Error("Nothing to pick from");
      return items[Math.floor(next() * items.length)] as T;
    },
  };
}
