import type { Match } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { ticTacToe } from "./logic.ts";
import type { View } from "./shared.ts";

let match: Match;
let x: string;
let o: string;

const view = () => match.view("a spectator") as View;
const play = (player: string, cell: number) => match.act(player, match.phaseKey, { cell });
/** Plays cells in turn, starting with X. */
const playAll = (cells: number[]) => cells.map((cell, i) => play(i % 2 === 0 ? x : o, cell));

beforeEach(() => {
  match = ticTacToe.start(["ann", "bob"], testEnv(1));
  ({ X: x, O: o } = view().marks);
});

test("either player can go first", () => {
  const first = (seed: number) =>
    (ticTacToe.start(["ann", "bob"], testEnv(seed)).view("") as View).marks.X;
  expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(first))).toEqual(new Set(["ann", "bob"]));
});

test("players alternate, starting with X", () => {
  expect(view().turn).toBe("X");
  expect(play(o, 0)).toBe(false);
  expect(play(x, 0)).toBe(true);
  expect(view()).toMatchObject({ turn: "O", board: ["X", ...Array(8).fill(null)] });
  expect(play(x, 1)).toBe(false);
});

test("rejects taken cells, bad actions, late actions and spectators", () => {
  play(x, 4);
  expect(play(o, 4)).toBe(false);
  for (const action of [{ cell: 9 }, { cell: -1 }, { cell: 0.5 }, {}, null, "0"]) {
    expect(match.act(o, match.phaseKey, action)).toBe(false);
  }
  expect(match.act(o, "move-0", { cell: 0 })).toBe(false);
  expect(play("a spectator", 0)).toBe(false);
  expect(view().board.filter(Boolean)).toHaveLength(1);
});

test("three in a row wins and ends the game", () => {
  playAll([0, 3, 1, 4, 2]);
  expect(match.isOver).toBe(true);
  expect(view()).toMatchObject({
    turn: null,
    result: { type: "win", winner: x, cells: [0, 1, 2] },
  });
  expect(play(o, 5)).toBe(false);
});

test("a last move that finishes two lines is a win, not a draw", () => {
  playAll([0, 1, 2, 3, 4, 6, 5, 7, 8]);
  const result = view().result;
  expect(result).toMatchObject({ type: "win", winner: x });
  expect(result?.type === "win" && result.cells.toSorted()).toEqual([0, 2, 4, 5, 8]);
});

test("a full board without a line is a draw", () => {
  playAll([0, 1, 2, 4, 3, 5, 7, 6, 8]);
  expect(view().result).toEqual({ type: "draw" });
  expect(match.isOver).toBe(true);
});

test("a player who leaves forfeits, but not after the game is over", () => {
  match.removePlayer(x);
  expect(view().result).toEqual({ type: "forfeit", winner: o });
  match.removePlayer(o);
  expect(view().result).toEqual({ type: "forfeit", winner: o });
});

test("a saved match continues where it was", () => {
  playAll([0, 3, 1, 4]);
  const saved = JSON.parse(JSON.stringify(match.save()));
  const restored = ticTacToe.restore(saved, testEnv(2));
  expect(restored.view("")).toEqual(view());
  expect(restored.act(x, restored.phaseKey, { cell: 2 })).toBe(true);
  expect(restored.isOver).toBe(true);
});

test("waits for whoever's turn it is, until the game is over", () => {
  expect(match.awaiting).toEqual([x]);
  play(x, 0);
  expect(match.awaiting).toEqual([o]);
  match.removePlayer(x);
  expect(match.awaiting).toEqual([]);
});
