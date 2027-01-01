import { expect, test } from "vitest";
import { clientErrorSchema } from "./clientErrors.ts";

const report = {
  type: "TypeError",
  release: "0123456789abcdef0123456789abcdef01234567",
  room: "BCDF",
  positions: ["/assets/index-B3_x.y-9.js:1:23456"],
};

test("accepts a full report", () => {
  expect(clientErrorSchema.parse(report)).toEqual(report);
});

test("accepts a report with only a type and no positions", () => {
  expect(clientErrorSchema.safeParse({ type: "NonError", positions: [] }).success).toBe(true);
});

test.each([
  ["a message", { message: "Zebedee is not a function" }],
  ["a page address", { url: "https://gaggle.cc/BCDF" }],
  ["a type that is a sentence", { type: "Zebedee is not a function" }],
  ["a type that is too long", { type: `A${"a".repeat(40)}` }],
  ["a short release", { release: "0123456" }],
  ["a release in capitals", { release: "0123456789ABCDEF0123456789ABCDEF01234567" }],
  ["a room that is not a code", { room: "HELLO" }],
  ["too many positions", { positions: Array(11).fill("/assets/a.js:1:1") }],
])("rejects %s", (_name, change) => {
  expect(clientErrorSchema.safeParse({ ...report, ...change }).success).toBe(false);
});

test.each([
  "https://gaggle.cc/assets/index.js:1:2",
  "/assets/index.js?name=Zebedee:1:2",
  "/assets/../secret.js/x:1:2",
  "/assets/games/index.js:1:2",
  "/sw.js:1:2",
  "/assets/index.css:1:2",
  "/assets/index.js",
  "/assets/index.js:1",
  "/assets/index.js:1:23456789",
  `/assets/${"a".repeat(101)}.js:1:2`,
  "/assets/index.js:1:2 Zebedee",
])("rejects the position %s", (position) => {
  expect(clientErrorSchema.safeParse({ ...report, positions: [position] }).success).toBe(false);
});
