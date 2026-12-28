import { expect, test } from "vitest";
import {
  applyChunk,
  countVotes,
  type Drawing,
  drawingSchema,
  MAX_POINTS,
  playerTextSchema,
  splitTeams,
  waitingFor,
} from "./index.ts";
import { testEnv } from "./testing.ts";

const line = (points: number[]) => ({ colour: 0, pen: 0, points });

test("drawing steps build up a drawing", () => {
  let drawing: Drawing = [];
  drawing = applyChunk(drawing, { type: "extend", points: [9, 9] });
  expect(drawing).toEqual([]);
  drawing = applyChunk(drawing, { type: "start", stroke: line([1, 1]) });
  drawing = applyChunk(drawing, { type: "extend", points: [2, 2] });
  drawing = applyChunk(drawing, { type: "start", stroke: line([5, 5]) });
  expect(drawing).toEqual([line([1, 1, 2, 2]), line([5, 5])]);
  expect(applyChunk(drawing, { type: "undo" })).toEqual([line([1, 1, 2, 2])]);
  expect(applyChunk(drawing, { type: "set", drawing: [] })).toEqual([]);
});

test("rejects drawings that are malformed or too big", () => {
  const valid = (drawing: unknown) => drawingSchema.safeParse(drawing).success;
  const long = Array<number>(MAX_POINTS * 2).fill(1000);
  expect(valid([line(long)])).toBe(true);
  expect(valid([line(long), line([1, 1])])).toBe(false);
  expect(valid([line([1, 1, 1])])).toBe(false);
  expect(valid([line([1, 1001])])).toBe(false);
  expect(valid([line([1, 1.5])])).toBe(false);
  expect(valid([{ ...line([1, 1]), colour: 99 }])).toBe(false);
});

test("the largest drawing fits in one message", () => {
  const strokes = Array.from({ length: 300 }, () => line(Array<number>(32).fill(1000)));
  expect(JSON.stringify(strokes).length).toBeLessThan(60 * 1024);
});

test("cleans up typed text", () => {
  const schema = playerTextSchema(5);
  expect(schema.parse("  a \n b\u202E ")).toBe("a b");
  expect(schema.safeParse(" \u200B ").success).toBe(false);
  expect(schema.safeParse("abcdef").success).toBe(false);
});

test("splits teams evenly, with everyone in exactly one", () => {
  const players = ["a", "b", "c", "d", "e", "f", "g"];
  const teams = splitTeams(players, 3, testEnv(1).random);
  expect(teams.map((team) => team.length)).toEqual([3, 2, 2]);
  expect(teams.flat().sort()).toEqual(players);
});

test("counts votes and finds who has not answered", () => {
  expect(countVotes({ a: 2, b: 0, c: 2, d: 7 }, 3)).toEqual([1, 0, 2]);
  expect(waitingFor(["a", "b"], { a: 0 })).toEqual(["b"]);
});
