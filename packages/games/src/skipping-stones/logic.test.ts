import type { Match } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { type State, skippingStones } from "./logic.ts";
import {
  type Card,
  COLUMNS,
  neighbours,
  type Seat,
  type Shift,
  type Stone,
  scoreOf,
  shiftPond,
  shiftsOf,
  showing,
  type Thing,
  turnsOf,
  type View,
} from "./shared.ts";

let match: Match;

const look = (m = match) => m.view("a spectator") as View;
const play = (stone: number, card: number, m = match, shift: Shift | null = null) => {
  const { players, moves } = look(m);
  return m.act(players[moves % 2] as string, m.phaseKey, { shift, stone, card });
};

const LETTERS: Record<string, Thing> = {
  F: "frog",
  P: "lily pad",
  W: "flower",
  L: "log",
  S: "fish",
};

/**
 * A pond drawn as rows of cards, such as "FL" for a frog with a log underneath, or ".." for
 * a gap. A card's id is the cell it starts in.
 */
function draw(...rows: string[]): Card[] {
  return rows.flatMap((row, r) =>
    row.split(" ").flatMap((card, c): Card[] => {
      const [front, back] = [LETTERS[card.charAt(0)], LETTERS[card.charAt(1)]];
      const cell = r * COLUMNS + c;
      return front && back ? [{ id: cell, sides: [front, back], up: 0, cell }] : [];
    }),
  );
}

const stone = (seat: Seat, card: number, ripple: boolean): Stone => ({ seat, card, ripple });

function start(cards: Card[], stones: Stone[], seed = 1, changes: Partial<State> = {}): Match {
  const state: State = {
    players: ["ann", "bob"],
    pond: { cards, stones },
    collected: [[], []],
    moves: 0,
    last: null,
    result: null,
    ...changes,
  };
  return skippingStones.restore({ playing: ["ann", "bob"], state }, testEnv(seed));
}

/** Plays random turns until the game ends, checking the pond before each one. */
function finish(m: Match, seed: number) {
  const { random } = testEnv(seed);
  while (!m.isOver) {
    const { pond, collected, turn } = look(m);
    expect(new Set(pond.cards.map((card) => card.cell)).size).toBe(pond.cards.length);
    expect(pond.cards.length + collected.flat().length).toBe(20);
    const { shift, stone, card } = random.pick(turnsOf(pond, turn as Seat));
    expect(play(stone, card, m, shift)).toBe(true);
    const { last } = look(m);
    const landing = last?.flipped.cards.find((c) => c.id === card) as Card;
    for (const { thing } of last?.collected ?? []) expect(thing).toBe(showing(landing));
  }
}

const corners = [stone(0, 16, false), stone(0, 18, true), stone(1, 3, false), stone(1, 1, true)];
/** No two neighbours match, whichever side is up. */
const plain = () => draw("FL PS FL PS FL", "PS FL PS FL PS", "FL PS FL PS FL", "PS FL PS FL PS");

beforeEach(() => {
  match = skippingStones.start(["ann", "bob"], testEnv(1));
});

test("the pond has every pair of things twice, and each player's left stone is smooth", () => {
  const { pond } = look();
  const pairs = pond.cards.map((card) => card.sides.toSorted().join("+"));
  expect(pairs).toHaveLength(20);
  expect(new Set(pairs).size).toBe(10);
  for (const pair of pairs) expect(pairs.filter((p) => p === pair)).toHaveLength(2);
  expect(pond.cards.map((card) => card.cell)).toEqual([...Array(20).keys()]);
  expect(pond.stones).toEqual(corners);
});

test("either player can go first", () => {
  const first = (seed: number) =>
    look(skippingStones.start(["ann", "bob"], testEnv(seed))).players[0];
  expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(first))).toEqual(new Set(["ann", "bob"]));
});

test("a stone that was smooth turns over alone", () => {
  match = start(plain(), corners);
  expect(play(0, 11)).toBe(true);
  expect(look().pond).toEqual({
    cards: plain(),
    stones: corners.with(0, stone(0, 11, true)),
  });
  expect(look()).toMatchObject({ turn: 1, last: { shifted: null, collected: [] } });
  // It keeps its side while it moves.
  expect(look().last?.moved.stones[0]).toEqual(stone(0, 11, false));
});

test("a stone that was on its ripple side turns over with everything beside it", () => {
  // The stone at 11 is above the landing place, and its card must stay as it is.
  const others = [stone(0, 19, true), stone(1, 11, false), stone(1, 1, true)];
  match = start(plain(), [stone(0, 17, true), ...others]);
  expect(play(0, 16)).toBe(true);
  const { pond, last } = look();
  expect(pond.cards.filter((card) => card.up === 1).map((card) => card.id)).toEqual([15, 17]);
  expect(pond.stones).toEqual([
    stone(0, 16, false),
    stone(0, 19, true),
    stone(1, 11, true),
    stone(1, 1, true),
  ]);
  expect(last?.moved.cards).toEqual(plain());
  expect(last?.moved.stones[0]).toEqual(stone(0, 16, true));
});

test("collects matches only after the flip, never from under a stone, and leaves gaps", () => {
  // Landing on 12, a frog. 7 becomes a frog, 11 stops being one, and 13 has a stone on it.
  const cards = draw("PS PS PS PS PS", "PS PS LF PS PS", "PS FL FP FL PS", "PS PS PS PS PS");
  match = start(cards, [
    stone(0, 17, true),
    stone(0, 19, true),
    stone(1, 13, false),
    stone(1, 0, true),
  ]);
  expect(play(0, 12)).toBe(true);
  const { collected, last, pond } = look();
  expect(collected).toEqual([[{ id: 7, thing: "frog" }], []]);
  expect(last?.moved.cards).toHaveLength(20);
  expect(last?.flipped.cards).toHaveLength(20);
  expect(pond.cards.map((card) => card.cell)).toEqual(
    [...Array(20).keys()].filter((cell) => cell !== 7),
  );
});

/** Draws where cards are after a shift, by the id each has: "0" to "9" and then letters. */
function shifted(rows: string[], cell: number, direction: Shift["direction"]): string[] {
  const { cards } = shiftPond({ cards: draw(...rows), stones: [] }, { cell, direction });
  const at = (c: number) => cards.find((card) => card.cell === c)?.id.toString(20) ?? ".";
  return rows.map((_, r) => [0, 1, 2, 3, 4].map((c) => at(r * COLUMNS + c)).join(""));
}

test("a shift slides cards until they touch the next card or the edge", () => {
  const row = ["PS PS .. .. PS"];
  expect(shifted(row, 2, "right")).toEqual(["..014"]);
  expect(shifted(row, 3, "left")).toEqual(["014.."]);
  // Cards that are not behind the arrow stay, and gaps behind it close too.
  expect(shifted(["PS .. PS .. PS"], 1, "right")).toEqual([".02.4"]);
  expect(shifted(["PS .. PS .. PS"], 3, "right")).toEqual(["..024"]);
  expect(shifted([".. PS PS .. .."], 0, "left")).toEqual(["12..."]);
  expect(shifted([".. PS PS .. .."], 3, "right")).toEqual(["...12"]);
  const column = ["PS PS .. .. ..", ".. PS .. .. ..", ".. PS .. .. ..", "PS PS .. .. .."];
  expect(shifted(column, 5, "down")).toEqual([".1...", ".6...", "0b...", "fg..."]);
  expect(shifted(column, 10, "up")).toEqual(["01...", "f6...", ".b...", ".g..."]);
});

test("offers shifts only in the stone's own row and column", () => {
  const without = (...gone: number[]) => ({
    cards: plain().filter((card) => !gone.includes(card.id)),
    stones: [],
  });
  const at = (card: number) => stone(0, card, false);
  expect(shiftsOf(without(), at(6))).toEqual([]);
  // The gap at 7 is in the same row as 5 and the same column as 17, but neither for 10.
  expect(shiftsOf(without(7), at(5))).toEqual([
    { cell: 7, direction: "left" },
    { cell: 7, direction: "right" },
  ]);
  expect(shiftsOf(without(7), at(17))).toEqual([
    { cell: 7, direction: "up" },
    { cell: 7, direction: "down" },
  ]);
  expect(shiftsOf(without(7), at(10))).toEqual([]);
  // Nothing can slide in from beyond the edge, or from another empty cell.
  expect(shiftsOf(without(5, 6), at(9))).toEqual([{ cell: 6, direction: "left" }]);
});

test("a player can shift before they skip, and stones ride along", () => {
  const cards = plain().filter((card) => card.id !== 17);
  match = start(cards, corners);
  const shift: Shift = { cell: 17, direction: "left" };
  expect(play(0, 19)).toBe(false);
  expect(play(1, 12, match, shift)).toBe(true);
  const { last, pond } = look();
  const cellOf = (id: number) => pond.cards.find((card) => card.id === id)?.cell;
  expect([cellOf(16), cellOf(18), cellOf(19)]).toEqual([16, 17, 18]);
  expect(last?.shifted?.stones).toEqual(corners);
  expect(pond.stones[1]?.card).toBe(12);
});

test("rejects shifts into a card, from where there is none, or away from the stone", () => {
  // Stone 0 is on 16, so the gap at 15 is in its row but not its column.
  match = start(
    plain().filter((card) => card.id !== 15),
    corners,
  );
  expect(play(0, 11, match, { cell: 14, direction: "left" })).toBe(false);
  expect(play(0, 11, match, { cell: 15, direction: "right" })).toBe(false);
  expect(play(0, 11, match, { cell: 15, direction: "down" })).toBe(false);
  expect(play(0, 10, match, { cell: 15, direction: "left" })).toBe(true);
});

test("rejects moves that are not allowed", () => {
  match = start(plain(), [
    stone(0, 16, false),
    stone(0, 17, true),
    corners[2] as Stone,
    corners[3] as Stone,
  ]);
  expect(play(0, 17)).toBe(false); // Taken by a stone.
  expect(play(0, 16)).toBe(false); // Where it already is.
  expect(play(0, 10)).toBe(false); // Diagonal.
  expect(play(0, 6)).toBe(false); // Two away.
  expect(play(2, 8)).toBe(false); // Someone else's stone.
  const at = match.phaseKey;
  expect(match.act("bob", at, { shift: null, stone: 2, card: 8 })).toBe(false);
  expect(match.act("a spectator", at, { shift: null, stone: 0, card: 11 })).toBe(false);
  for (const action of [
    { shift: null, stone: 4, card: 1 },
    { shift: null, stone: 0, card: 20 },
    { shift: { cell: 20, direction: "up" }, stone: 0, card: 11 },
    { shift: { cell: 7, direction: "north" }, stone: 0, card: 11 },
    { stone: 0, card: 11 },
    {},
    null,
  ]) {
    expect(match.act("ann", at, action)).toBe(false);
  }
  expect(play(0, 11)).toBe(true);
  expect(match.act("bob", at, { shift: null, stone: 2, card: 8 })).toBe(false); // Too late.
  expect(look().moves).toBe(1);
});

test("cells at the ends of neighbouring rows do not touch", () => {
  expect(neighbours({ cards: plain(), stones: [] }, 5).map((card) => card.id)).toEqual([0, 6, 10]);
});

test("scores each card, and again for the kind collected most", () => {
  const collected = (["frog", "log", "frog", "fish"] as const).map((thing, id) => ({ id, thing }));
  expect(scoreOf(collected)).toMatchObject({ cards: 4, bonus: 2, total: 6 });
  expect(scoreOf([])).toMatchObject({ cards: 0, bonus: 0, total: 0 });
});

test.each([
  ["the higher score wins, even for the player who is stuck", ["log", "log"], "win"],
  ["equal scores draw", ["log", "fish"], "draw"],
] as const)("ends when the next player cannot move: %s", (_, theirs, type) => {
  // Ann skips from 4 to 3 and collects 4, which leaves only the cards with stones on them.
  const cards = draw("PS PS FL FS FL");
  const stones = [stone(0, 1, false), stone(0, 4, false), stone(1, 0, false), stone(1, 2, true)];
  match = start(cards, stones, 1, {
    collected: [[{ id: 10, thing: "log" }], theirs.map((thing, i) => ({ id: 11 + i, thing }))],
  });
  expect(match.awaiting).toEqual(["ann"]);
  expect(play(1, 3)).toBe(true);
  expect(look().pond.cards).toHaveLength(4);
  expect(match.isOver).toBe(true);
  expect(match.awaiting).toEqual([]);
  expect(look()).toMatchObject({ turn: null, result: { type } });
});

test("goes on while a shift would free the next player", () => {
  const cards = draw("PS PS .. FL WL", ".. .. .. .. ..", "PS FL PS .. ..");
  const stones = [stone(0, 10, false), stone(0, 11, false), stone(1, 0, false), stone(1, 1, true)];
  match = start(cards, stones);
  expect(play(1, 12)).toBe(true);
  expect(match.isOver).toBe(false);
  expect(turnsOf(look().pond, 1).every((turn) => turn.shift !== null)).toBe(true);
  expect(play(2, 3, match)).toBe(false);
  expect(play(3, 3, match, { cell: 2, direction: "left" })).toBe(true);
});

test("a player who leaves forfeits, but not after the game is over", () => {
  const [first, second] = look().players;
  match.removePlayer(first);
  expect(look()).toMatchObject({ turn: null, result: { type: "forfeit", winner: 1 } });
  match.removePlayer(second);
  expect(look().result).toEqual({ type: "forfeit", winner: 1 });
});

test("waits for whoever's turn it is", () => {
  match = start(plain(), corners);
  expect(match.awaiting).toEqual(["ann"]);
  play(1, 13);
  expect(match.awaiting).toEqual(["bob"]);
});

test("whole games keep every card and end", () => {
  for (let seed = 0; seed < 50; seed++) {
    finish(skippingStones.start(["ann", "bob"], testEnv(seed)), seed + 1000);
  }
});

test("a saved match continues where it was", () => {
  play(0, 11);
  const saved = JSON.parse(JSON.stringify(match.save()));
  const restored = skippingStones.restore(saved, testEnv(2));
  expect(look(restored)).toEqual(look());
  finish(restored, 3);
  expect(look(restored).result).not.toBeNull();
});
