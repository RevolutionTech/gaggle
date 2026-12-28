import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AddressLimits, MAX_CONNECTIONS_PER_ADDRESS, networkOf } from "./limits.ts";
import { RateLimiter } from "./rateLimit.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("allows a burst, then refills steadily, separately for each key", () => {
  const limiter = new RateLimiter(3, 1);
  expect([1, 2, 3, 4].map(() => limiter.take("a"))).toEqual([true, true, true, false]);
  expect(limiter.take("b")).toBe(true);
  vi.advanceTimersByTime(1_000);
  expect(limiter.allows("a")).toBe(true);
  expect([1, 2].map(() => limiter.take("a"))).toEqual([true, false]);
  vi.advanceTimersByTime(60_000);
  expect([1, 2, 3, 4].map(() => limiter.take("a"))).toEqual([true, true, true, false]);
});

test("limits open connections per address", () => {
  const limits = new AddressLimits();
  for (let i = 0; i < MAX_CONNECTIONS_PER_ADDRESS; i++) expect(limits.connect("a")).toBe(true);
  expect(limits.connect("a")).toBe(false);
  expect(limits.connect("b")).toBe(true);
  limits.disconnect("a");
  expect(limits.connect("a")).toBe(true);
});

test.each([
  ["203.0.113.7", "203.0.113.7"],
  ["::ffff:203.0.113.7", "::ffff:203.0.113.7"],
  ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2"],
  ["2001:db8:1:2::9", "2001:db8:1:2"],
  ["2001:0db8::1", "2001:db8:0:0"],
  ["::1", "0:0:0:0"],
])("treats %s as part of %s", (address, network) => {
  expect(networkOf(address)).toBe(network);
});
