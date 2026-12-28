const SWEEP_SIZE = 10_000;

/** Gives each key a bucket of `burst` tokens that refills at a steady rate. */
export class RateLimiter {
  readonly #burst: number;
  readonly #refillPerMs: number;
  readonly #buckets = new Map<string, { tokens: number; at: number }>();

  constructor(burst: number, refillPerSecond: number) {
    this.#burst = burst;
    this.#refillPerMs = refillPerSecond / 1000;
  }

  /** Whether the key has a token left. Does not use it. */
  allows(key: string): boolean {
    return this.#tokens(key) >= 1;
  }

  /** Uses a token, or returns false if there are none. */
  take(key: string): boolean {
    const tokens = this.#tokens(key);
    if (tokens < 1) return false;
    if (this.#buckets.size >= SWEEP_SIZE) this.#sweep();
    this.#buckets.set(key, { tokens: tokens - 1, at: Date.now() });
    return true;
  }

  #tokens(key: string): number {
    const bucket = this.#buckets.get(key);
    if (!bucket) return this.#burst;
    return Math.min(this.#burst, bucket.tokens + (Date.now() - bucket.at) * this.#refillPerMs);
  }

  /** Forgets full buckets, which behave the same as missing ones. */
  #sweep(): void {
    for (const key of this.#buckets.keys()) {
      if (this.#tokens(key) >= this.#burst) this.#buckets.delete(key);
    }
  }
}
