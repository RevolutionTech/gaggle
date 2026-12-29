import type { Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { trickPaperScissors } from "./logic.ts";
import {
  type Action,
  type Card,
  DECKS,
  mayPlay,
  meta,
  type Suit,
  sameCard,
  TRICKS,
  type View,
  winningPlay,
} from "./shared.ts";

const PLAYERS = ["ann", "bob", "cat", "dan"];

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const hand = (player: PlayerId) => view(player).yourHand ?? [];
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const pass = (player: PlayerId, card = hand(player)[0] as Card) =>
  act(player, { type: "pass", card });
const passAll = () => {
  for (const player of view().waiting) expect(pass(player)).toBe(true);
};
const legal = (player: PlayerId) =>
  hand(player).filter((card) => mayPlay(hand(player), view().trick, card));

/** The player whose turn it is plays their first allowed card. */
function playOne() {
  const player = view().turn ?? "";
  expect(match.awaiting).toEqual([player]);
  expect(act(player, { type: "play", card: legal(player)[0] as Card })).toBe(true);
}
function playRound() {
  passAll();
  while (view().phase === "play") playOne();
}
const seat = (player: PlayerId) => view().seats.find((s) => s.player === player);
const card = (suit: Suit, rank: number): Card => ({ suit, rank });
const trick = (...cards: Card[]) => cards.map((c, i) => ({ player: PLAYERS[i] ?? "", card: c }));

beforeEach(() => {
  match = trickPaperScissors.start(PLAYERS, env);
});

test.each([3, 4, 5])("the deck for %i players is dealt out exactly", (count) => {
  const players = [...PLAYERS, "eve"].slice(0, count);
  match = trickPaperScissors.start(players, env);
  const cards = players.flatMap(hand);
  const deck = DECKS[count] ?? { star: 0, others: 0 };
  expect(cards).toHaveLength(count * TRICKS);
  expect(new Set(cards.map(({ suit, rank }) => `${suit}${rank}`)).size).toBe(cards.length);
  for (const { suit, rank } of cards) {
    expect(rank).toBeLessThanOrEqual(suit === "star" ? deck.star : deck.others);
  }
  expect(view().rounds).toBe(count);
});

test("the suit that beats the led suit trumps it, and stars stand apart", () => {
  const winner = (...cards: Card[]) => winningPlay(trick(...cards))?.card;
  expect(winner(card("rock", 9), card("paper", 1), card("scissors", 9))).toEqual(card("paper", 1));
  expect(winner(card("paper", 9), card("scissors", 1), card("rock", 9))).toEqual(
    card("scissors", 1),
  );
  expect(winner(card("scissors", 9), card("rock", 1), card("paper", 9))).toEqual(card("rock", 1));
  expect(winner(card("rock", 2), card("paper", 1), card("paper", 3))).toEqual(card("paper", 3));
  expect(winner(card("rock", 2), card("rock", 5), card("star", 6))).toEqual(card("rock", 5));
  expect(winner(card("star", 1), card("rock", 9), card("paper", 9))).toEqual(card("star", 1));
  expect(winner(card("star", 1), card("star", 3), card("rock", 9))).toEqual(card("star", 3));
  expect(winningPlay([])).toBeUndefined();
});

test("players must follow suit if they can", () => {
  const held = [card("rock", 1), card("paper", 2)];
  expect(mayPlay(held, [], card("paper", 2))).toBe(true);
  expect(mayPlay(held, trick(card("rock", 5)), card("rock", 1))).toBe(true);
  expect(mayPlay(held, trick(card("rock", 5)), card("paper", 2))).toBe(false);
  expect(mayPlay(held, trick(card("star", 5)), card("paper", 2))).toBe(true);
});

test("everyone passes a card to the next player at the same time", () => {
  const chosen = Object.fromEntries(PLAYERS.map((player) => [player, hand(player)[3] as Card]));
  expect(match.awaiting).toEqual(PLAYERS);
  expect(pass("ann", hand("bob")[0])).toBe(false);
  expect(act("ann", { type: "play", card: hand("ann")[0] as Card })).toBe(false);
  expect(act("ann", { type: "edit" })).toBe(false);
  expect(pass("ann")).toBe(true);
  expect(pass("ann")).toBe(false);
  expect(act("ann", { type: "edit" })).toBe(true);

  for (const player of PLAYERS) {
    expect(view().phase).toBe("pass");
    expect(pass(player, chosen[player])).toBe(true);
  }
  expect(view()).toMatchObject({ phase: "play", turn: "ann", trickNumber: 1 });
  PLAYERS.forEach((player, i) => {
    const gift = chosen[PLAYERS.at(i - 1) ?? ""] as Card;
    expect(view(player).yourGift).toEqual(gift);
    expect(hand(player)).toContainEqual(gift);
    expect(hand(player)).not.toContainEqual(chosen[player]);
    expect(hand(player)).toHaveLength(TRICKS);
  });
  expect(act("ann", { type: "edit" })).toBe(false);
});

test("cards are played in turn and the winner leads the next trick", () => {
  passAll();
  expect(act("bob", { type: "play", card: hand("bob")[0] as Card })).toBe(false);
  expect(act("ann", { type: "play", card: hand("bob")[0] as Card })).toBe(false);
  expect(act("ann", { type: "next" })).toBe(false);
  while (view().phase === "play") {
    const player = view().turn ?? "";
    for (const held of hand(player)) {
      if (legal(player).some((other) => sameCard(held, other))) continue;
      expect(act(player, { type: "play", card: held })).toBe(false);
    }
    const { trick: before, seats } = view();
    playOne();
    if (before.length < PLAYERS.length - 1) continue;
    const { lastTrick, leader, trick: after } = view();
    expect(lastTrick).toHaveLength(PLAYERS.length);
    expect(after).toEqual([]);
    expect(leader).toBe(winningPlay(lastTrick ?? [])?.player);
    expect(seat(leader)?.tricks).toBe((seats.find((s) => s.player === leader)?.tricks ?? 0) + 1);
  }
});

test("tricks score a point each, except for whoever took the most", () => {
  playRound();
  const { seats, phase } = view();
  expect(phase).toBe("score");
  expect(match.awaiting).toEqual([]);
  expect(seats.reduce((sum, { tricks }) => sum + tricks, 0)).toBe(TRICKS);
  const most = Math.max(...seats.map(({ tricks }) => tricks));
  for (const { tricks, earned, points } of seats) {
    expect(earned).toBe(tricks === most ? 0 : tricks);
    expect(points).toBe(earned);
  }
});

test("everyone leads off one round and then the game ends", () => {
  const totals: Record<PlayerId, number> = {};
  PLAYERS.forEach((starter, i) => {
    expect(view()).toMatchObject({ phase: "pass", round: i + 1, rounds: 4, leader: starter });
    playRound();
    for (const { player, earned, points } of view().seats) {
      totals[player] = (totals[player] ?? 0) + (earned ?? 0);
      expect(points).toBe(totals[player]);
    }
    if (i < 3) expect(act("dan", { type: "next" })).toBe(true);
  });
  expect(view()).toMatchObject({ phase: "over", cutShort: false });
  expect(match.isOver).toBe(true);
});

test("if someone leaves during a round, it is dealt again for the others", () => {
  playRound();
  act("ann", { type: "next" });
  const points = seat("ann")?.points;
  passAll();
  playOne();
  const key = match.phaseKey;
  match.removePlayer("dan");
  expect(match.phaseKey).not.toBe(key);
  expect(view()).toMatchObject({
    phase: "pass",
    round: 2,
    rounds: 3,
    leader: "bob",
    redealtAfter: "dan",
    trick: [],
  });
  expect(seat("ann")).toMatchObject({ points, tricks: 0, earned: null });
  expect(["ann", "bob", "cat"].flatMap(hand)).toHaveLength(3 * TRICKS);
  playRound();
  act("ann", { type: "next" });
  expect(view()).toMatchObject({ round: 3, rounds: 3, leader: "cat", redealtAfter: null });
  playRound();
  expect(view()).toMatchObject({ phase: "over", cutShort: false });
});

test("a player who leaves gives up the round they were to lead off", () => {
  match.removePlayer("ann");
  expect(view()).toMatchObject({ round: 1, rounds: 3, leader: "bob" });
});

test("if the last player to lead off a round leaves, the finished rounds decide it", () => {
  for (let round = 1; round < 4; round++) {
    playRound();
    act("ann", { type: "next" });
  }
  const { seats } = view();
  match.removePlayer("dan");
  expect(view()).toMatchObject({ phase: "over", cutShort: false });
  expect(view().seats.map((s) => s.points)).toEqual(seats.slice(0, 3).map((s) => s.points));
});

test("someone can leave between rounds without changing the scores", () => {
  playRound();
  const { seats } = view();
  match.removePlayer("ann");
  expect(view()).toMatchObject({ phase: "score", seats: seats.slice(1) });
  expect(act("bob", { type: "next" })).toBe(true);
  expect(view()).toMatchObject({ phase: "pass", round: 2, rounds: 4, leader: "bob" });
});

test("the game ends early with fewer than the minimum players", () => {
  match.removePlayer("ann");
  expect(match.isOver).toBe(false);
  match.removePlayer("bob");
  expect(PLAYERS.length - 2).toBeLessThan(meta.minPlayers);
  expect(view()).toMatchObject({ phase: "over", cutShort: true });
});

test("a saved game can be restored and finished", () => {
  passAll();
  for (let i = 0; i < 6; i++) playOne();
  const before = PLAYERS.map((player) => view(player));
  match = trickPaperScissors.restore(JSON.parse(JSON.stringify(match.save())), env);
  expect(PLAYERS.map((player) => view(player))).toEqual(before);
  while (!match.isOver) {
    if (view().phase === "play") playOne();
    else if (view().phase === "pass") passAll();
    else act("ann", { type: "next" });
  }
});

test("hands and passed cards are shown only to those who hold them", () => {
  type Saved = Record<"hands" | "passes" | "gifts", Record<PlayerId, unknown>>;
  /** Changes one of Ann's secrets and checks who can tell. */
  const expectSecret = (key: keyof Saved, value: unknown) => {
    const saved = JSON.parse(JSON.stringify(match.save()));
    const state = saved.state as Saved;
    expect(state[key].ann).toBeDefined();
    state[key].ann = value;
    const other = trickPaperScissors.restore(saved, env);
    expect(other.view("ann")).not.toEqual(match.view("ann"));
    for (const viewer of ["bob", "cat", "dan", "watcher"]) {
      expect(other.view(viewer)).toEqual(match.view(viewer));
    }
  };
  pass("ann");
  expectSecret("hands", [card("star", 1)]);
  expectSecret("passes", hand("ann")[5]);
  expect(view()).toMatchObject({ yourHand: null, yourPass: null, yourGift: null });
  passAll();
  playOne();
  expectSecret("hands", [card("star", 1)]);
  expectSecret("gifts", card("star", 99));
});
