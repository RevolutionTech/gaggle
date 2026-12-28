import type { Match } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { type State, skippingStones } from "./logic.ts";
import {
  type Card,
  COLUMNS,
  destinations,
  neighbours,
  type Seat,
  type Stone,
  scoreOf,
  showing,
  type Thing,
  type View,
} from "./shared.ts";

let match: Match;

const look = (m = match) => m.view("a spectator") as View;
const play = (stone: number, card: number, m = match) => {
  const { players, moves } = look(m);
  return m.act(players[moves % 2] as string, m.phaseKey, { stone, card });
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

/** Where each card is, by id. */
const cells = (m: Match) =>
  Object.fromEntries(look(m).pond.cards.map((card) => [card.id, card.cell]));

/** Plays random moves until the game ends. */
function finish(m: Match, seed: number) {
  const { random } = testEnv(seed);
  while (!m.isOver) {
    const { pond, turn } = look(m);
    const moves = pond.stones.flatMap((s, i) =>
      s.seat === turn ? destinations(pond, s).map((card) => [i, card.id] as const) : [],
    );
    expect(play(...random.pick(moves), m)).toBe(true);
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

test("a stone that lands smooth side up turns nothing over", () => {
  match = start(plain(), corners);
  expect(play(1, 13)).toBe(true);
  expect(look().pond).toEqual({
    cards: plain(),
    stones: corners.with(1, stone(0, 13, false)),
  });
  expect(look()).toMatchObject({ turn: 1, last: { rippled: null, collected: [], drift: null } });
});

test("a ripple turns over the cards around it, but only the stone where there is one", () => {
  // The stone at 11 is above the landing place, and its card must stay as it is.
  match = start(plain(), [
    stone(0, 17, false),
    stone(0, 19, true),
    stone(1, 11, false),
    corners[3] as Stone,
  ]);
  expect(play(0, 16)).toBe(true);
  const { pond } = look();
  expect(pond.cards.filter((card) => card.up === 1).map((card) => card.id)).toEqual([15, 17]);
  expect(pond.stones).toEqual([
    stone(0, 16, true),
    stone(0, 19, true),
    stone(1, 11, true),
    corners[3],
  ]);
});

test("collects matches only after the ripple, and never from under a stone", () => {
  // Landing on 12, a frog. 7 becomes a frog, 11 stops being one, and 13 has a stone on it.
  const cards = draw("PS PS PS PS PS", "PS PS LF PS PS", "PS FL FP FL PS", "PS PS PS PS PS");
  match = start(cards, [
    stone(0, 17, false),
    stone(0, 19, true),
    stone(1, 13, false),
    stone(1, 0, true),
  ]);
  expect(play(0, 12)).toBe(true);
  const { collected, last, pond } = look();
  expect(collected).toEqual([[{ id: 7, thing: "frog" }], []]);
  expect(last?.moved.cards).toHaveLength(20);
  expect(last?.rippled?.cards).toHaveLength(20);
  expect(pond.cards).toHaveLength(19);
});

test("the pond closes up in every direction, carrying stones along", () => {
  const cards = draw("PS PS PS PS PS", "PS PS PS PS PS", "PS PS FS FS PS", "PS PS PS PS PS");
  const stones = [stone(0, 17, true), stone(0, 11, true), stone(1, 14, false), stone(1, 3, true)];
  const seen = new Set<string>();
  for (let seed = 0; seed < 30; seed++) {
    const m = start(cards, stones, seed);
    expect(play(0, 12, m)).toBe(true);
    const drift = look(m).last?.drift as string;
    seen.add(drift);
    const moved = {
      up: { 18: 13 },
      down: { 8: 13, 3: 8 },
      left: { 14: 13 },
      right: { 12: 13, 11: 12, 10: 11 },
    }[drift];
    const before = Object.fromEntries(
      cards.filter((card) => card.id !== 13).map((card) => [card.id, card.cell]),
    );
    expect(cells(m)).toEqual({ ...before, ...moved });
    expect(look(m).pond.stones[0]?.card).toBe(12);
  }
  expect(seen).toEqual(new Set(["up", "down", "left", "right"]));
});

test("closes the gap when a whole row or column goes", () => {
  const cards = draw(".. .. .. .. ..", "PS PS PS PS PS", "FS .. .. .. ..", "FS LS WS .. ..");
  const stones = [stone(0, 16, true), stone(0, 17, true), stone(1, 5, true), stone(1, 9, true)];
  for (let seed = 0; seed < 30; seed++) {
    const m = start(cards, stones, seed);
    expect(play(0, 15, m)).toBe(true);
    const { pond } = look(m);
    expect(pond.cards).toHaveLength(8);
    expect(reachable(m)).toBe(pond.cards.length);
  }
});

/** How many cards can be reached from the first by going from neighbour to neighbour. */
function reachable(m: Match): number {
  const { pond } = look(m);
  const found = new Set([pond.cards[0]?.id ?? -1]);
  for (const id of found) for (const card of neighbours(pond, id)) found.add(card.id);
  return found.size;
}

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
  expect(match.act("bob", at, { stone: 2, card: 8 })).toBe(false);
  expect(match.act("a spectator", at, { stone: 0, card: 11 })).toBe(false);
  for (const action of [{ stone: 4, card: 1 }, { stone: 0, card: 20 }, { stone: 0 }, {}, null]) {
    expect(match.act("ann", at, action)).toBe(false);
  }
  expect(play(0, 11)).toBe(true);
  expect(match.act("bob", at, { stone: 2, card: 8 })).toBe(false); // Too late.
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
  ["the higher score wins, even for the player who is stuck", 1, { type: "win", winner: 1 }],
  ["equal scores draw", 0, { type: "draw" }],
])("ends when the next player cannot move: %s", (_, lead, result) => {
  // Bob's stones are walled in once Ann moves from 2 to 3.
  const cards = draw("PS LF WL PF", "WS SL");
  const stones = [stone(0, 1, false), stone(0, 2, true), stone(1, 0, false), stone(1, 5, true)];
  const theirs = Array.from({ length: lead }, (_, id) => ({ id: 10 + id, thing: "log" as const }));
  match = start(
    cards.filter((card) => card.id !== 6),
    stones,
    1,
    { collected: [[], theirs] },
  );
  expect(match.awaiting).toEqual(["ann"]);
  expect(play(1, 3)).toBe(true);
  expect(match.isOver).toBe(true);
  expect(match.awaiting).toEqual([]);
  expect(look()).toMatchObject({ turn: null, result });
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

test("whole games keep every card, keep the pond in one piece and end", () => {
  for (let seed = 0; seed < 50; seed++) {
    const m = skippingStones.start(["ann", "bob"], testEnv(seed));
    const { random } = testEnv(seed + 1000);
    while (!m.isOver) {
      const { pond, collected, turn } = look(m);
      expect(reachable(m)).toBe(pond.cards.length);
      expect(new Set(pond.cards.map((card) => card.cell)).size).toBe(pond.cards.length);
      expect(pond.cards.length + collected.flat().length).toBe(20);
      const moves = pond.stones.flatMap((s, i) =>
        s.seat === turn ? destinations(pond, s).map((card) => [i, card.id] as const) : [],
      );
      const [index, card] = random.pick(moves);
      expect(play(index, card, m)).toBe(true);
      const { last } = look(m);
      const landing = (last?.rippled ?? last?.moved)?.cards.find((c) => c.id === card) as Card;
      for (const { thing } of last?.collected ?? []) expect(thing).toBe(showing(landing));
    }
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
