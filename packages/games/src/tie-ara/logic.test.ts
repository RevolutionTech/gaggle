import type { Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { tieAra } from "./logic.ts";
import {
  type Action,
  type BidCard,
  LOTS_PER_ROUND,
  type Lot,
  ROUNDS,
  STARTING_BIDS,
  scoreOf,
  tiaraPoints,
  type View,
} from "./shared.ts";

const PLAYERS = ["ann", "bob", "cat"];
const RING: Lot = { kind: "ring" };
const TIARA: Lot = { kind: "tiara" };
const GLASS: Lot = { kind: "fake", fake: "glass" };
const STOLEN: Lot = { kind: "fake", fake: "stolen" };
const COUNTERFEIT: Lot = { kind: "fake", fake: "counterfeit" };
const brooch = (points: number): Lot => ({ kind: "brooch", points });

interface Saved {
  lots: Lot[];
  current: number;
  bids: Record<PlayerId, number>;
  cards: Record<PlayerId, BidCard[]>;
  won: Record<PlayerId, Lot[]>;
}

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const seat = (player: PlayerId) => {
  const found = view().seats.find((s) => s.player === player);
  if (!found) throw new Error(`${player} is not playing`);
  return found;
};
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const values = (player: PlayerId) => seat(player).cards.map(({ value }) => value);
const unused = (player: PlayerId) =>
  seat(player)
    .cards.filter(({ spent }) => !spent)
    .map(({ value }) => value);

/** Bids the unused card with this value. */
const bid = (player: PlayerId, value: number) =>
  act(player, {
    type: "bid",
    card: seat(player).cards.findIndex((card) => card.value === value && !card.spent),
  });
function bidAll(bids: Record<PlayerId, number>) {
  for (const [player, value] of Object.entries(bids)) expect(bid(player, value)).toBe(true);
}

/** Changes the match as if it had been saved like this. */
function rig(change: (state: Saved) => void) {
  const saved = JSON.parse(JSON.stringify(match.save()));
  change(saved.state);
  match = tieAra.restore(saved, env);
}
const rigLots = (...lots: Lot[]) =>
  rig((state) => {
    state.lots.splice(state.current, lots.length, ...lots);
  });

/** Makes one legal move for somebody, chosen by the seed. */
function playOne() {
  const player = env.random.pick(match.awaiting);
  const { phase } = view();
  const options = (phase === "piece" ? seat(player).won : seat(player).cards).flatMap((item, i) =>
    ("spent" in item ? item.spent : item.kind === "fake") ? [] : [i],
  );
  const index = env.random.pick(options);
  const action: Action = phase === "bid" ? { type: "bid", card: index } : { type: "lose", index };
  expect(act(player, action)).toBe(true);
}

beforeEach(() => {
  match = tieAra.start(PLAYERS, env);
  rigLots(RING, brooch(7), TIARA, brooch(3), RING);
});

test("everyone starts with the same cards and sees this lot and the next", () => {
  expect(view()).toMatchObject({ phase: "bid", round: 1, lotNumber: 1, lot: RING });
  expect(view().next).toEqual(brooch(7));
  for (const player of PLAYERS) expect(values(player)).toEqual(STARTING_BIDS);
  expect(match.awaiting).toEqual(PLAYERS);
});

test("the highest bid takes the lot, and every bid is used up", () => {
  bidAll({ ann: 5, bob: 16, cat: 9 });
  expect(seat("bob")).toMatchObject({ won: [RING], points: 2 });
  expect(view()).toMatchObject({ lotNumber: 2, lot: brooch(7), next: TIARA, attempts: [] });
  expect(view().recent).toMatchObject([{ lot: RING, taker: "bob", lost: null }]);
  expect(unused("ann")).toEqual([2, 9, 13, 16]);
  expect(unused("bob")).toEqual([2, 5, 9, 13]);
  expect(values("bob")).toEqual(STARTING_BIDS);
  expect(act("bob", { type: "bid", card: 4 })).toBe(false);
});

test("a bid can be changed until everyone has bid, but not made twice", () => {
  expect(act("ann", { type: "edit" })).toBe(false);
  expect(bid("ann", 16)).toBe(true);
  expect(bid("ann", 2)).toBe(false);
  expect(act("ann", { type: "edit" })).toBe(true);
  expect(act("ann", { type: "bid", card: 5 })).toBe(false);
  expect(act("ann", { type: "lose", index: 0 })).toBe(false);
  expect(act("watcher", { type: "bid", card: 0 })).toBe(false);
  bidAll({ ann: 2, bob: 5, cat: 9 });
  expect(view().recent[0]?.taker).toBe("cat");
});

test("a tie for the lot lowers the tied cards, and only those players bid again", () => {
  bidAll({ ann: 13, bob: 13, cat: 9 });
  expect(view()).toMatchObject({ lotNumber: 1, lot: RING, bidders: ["ann", "bob"], recent: [] });
  expect(view().attempts[0]?.tied).toEqual(["ann", "bob"]);
  expect(values("ann")).toEqual([2, 5, 9, 12, 16]);
  expect(values("cat")).toEqual(STARTING_BIDS);
  expect(bid("cat", 16)).toBe(false);
  // The tied cards came back, so they can be bid again and even tie again.
  expect(unused("ann")).toEqual([2, 5, 9, 12, 16]);
  expect(unused("cat")).toEqual([2, 5, 13, 16]);
  bidAll({ ann: 12, bob: 12 });
  expect(unused("bob")).toEqual([2, 5, 9, 11, 16]);
  bidAll({ ann: 11, bob: 2 });
  expect(seat("ann").won).toEqual([RING]);
  expect(unused("ann")).toEqual([2, 5, 9, 16]);
  expect(unused("bob")).toEqual([5, 9, 11, 16]);
  expect(view().recent[0]?.attempts).toHaveLength(3);
});

test("a tie that does not take the lot changes nothing", () => {
  bidAll({ ann: 5, bob: 5, cat: 9 });
  expect(seat("cat").won).toEqual([RING]);
  expect(values("ann")).toEqual(STARTING_BIDS);
});

test("the lowest bid takes a fake, and ties for the lowest bid again", () => {
  rigLots(GLASS);
  bidAll({ ann: 2, bob: 2, cat: 16 });
  expect(view().bidders).toEqual(["ann", "bob"]);
  expect(values("ann")[0]).toBe(1);
  bidAll({ ann: 5, bob: 9 });
  expect(seat("ann")).toMatchObject({ won: [GLASS], points: -5 });
});

test("a card never goes below 1, and is used up if it ties at 1", () => {
  rig((state) => {
    for (const cards of Object.values(state.cards)) cards[0] = { value: 1, spent: false };
  });
  rigLots(GLASS);
  bidAll({ ann: 1, bob: 1, cat: 5 });
  expect(seat("ann").cards[0]).toEqual({ value: 1, spent: true });
  expect(view().bidders).toEqual(["ann", "bob"]);
  expect(bid("ann", 1)).toBe(false);
  // It comes back for the next round, still worth 1.
  bidAll({ ann: 5, bob: 9 });
  rig((state) => {
    state.current = LOTS_PER_ROUND - 1;
  });
  bidAll({ ann: 16, bob: 13, cat: 9 });
  expect(view().round).toBe(2);
  expect(seat("ann").cards[0]).toEqual({ value: 1, spent: false });
});

test("unused cards go up at the end of the round and all cards come back", () => {
  bidAll({ ann: 2, bob: 5, cat: 9 });
  bidAll({ ann: 5, bob: 9, cat: 2 });
  bidAll({ ann: 9, bob: 2, cat: 5 });
  bidAll({ ann: 13, bob: 16, cat: 16 });
  // Bob and Cat tied, and then Bob outbids Cat with the card he got back.
  bidAll({ bob: 15, cat: 13 });
  expect(view().recent).toMatchObject([{ lot: brooch(3), taker: "bob" }]);
  expect(view()).toMatchObject({ round: 2, lotNumber: 1 });
  expect(unused("ann")).toEqual([2, 5, 9, 13, 17]);
  expect(unused("bob")).toEqual([2, 5, 9, 14, 15]);
  expect(unused("cat")).toEqual([2, 5, 9, 13, 16]);
});

test("players without cards sit out, and a lone bidder takes the lot for free", () => {
  rig((state) => {
    for (const player of ["ann", "bob"]) {
      state.cards[player] = STARTING_BIDS.map((value, i) => ({ value, spent: i > 0 }));
    }
  });
  bidAll({ ann: 2, bob: 2, cat: 16 });
  // Only Cat can bid on the rest of the round.
  expect(view().recent.map(({ taker }) => taker)).toEqual(["cat", "cat", "cat", "cat"]);
  expect(view()).toMatchObject({ round: 2, lotNumber: 1, bidders: PLAYERS });
  expect(values("cat")).toEqual([3, 6, 10, 14, 16]);
});

test("players who tie with the last card they each have leave the lot unsold", () => {
  rig((state) => {
    for (const player of ["ann", "bob"]) {
      state.cards[player] = STARTING_BIDS.map((value, i) => ({ value, spent: i < 4 }));
    }
  });
  bidAll({ ann: 16, bob: 16, cat: 2 });
  expect(view().recent[0]).toMatchObject({ lot: RING, taker: null });
  // Cat takes the rest of the round alone. The tied cards were used, so they do not go up.
  expect(view().round).toBe(2);
  expect(values("ann")).toEqual([2, 5, 9, 13, 15]);
});

test("a tied player with a single card left can bid it again", () => {
  rig((state) => {
    state.cards.ann = STARTING_BIDS.map((value, i) => ({ value, spent: i < 4 }));
  });
  bidAll({ ann: 16, bob: 16, cat: 2 });
  expect(view().bidders).toEqual(["ann", "bob"]);
  bidAll({ ann: 15, bob: 13 });
  expect(seat("ann").won).toEqual([RING]);
});

test("a tied player whose only card was a 1 drops out", () => {
  rigLots(GLASS);
  rig((state) => {
    state.cards.ann = [{ value: 1, spent: false }];
    state.cards.bob = [1, 5].map((value) => ({ value, spent: false }));
  });
  bidAll({ ann: 1, bob: 1, cat: 2 });
  expect(seat("bob").won).toEqual([GLASS]);
  expect(unused("bob")).toEqual([5]);
});

test("whoever takes stolen goods chooses a piece to give up, but not a fake", () => {
  rigLots(STOLEN);
  rig((state) => {
    state.won.ann = [brooch(7), GLASS, RING];
  });
  bidAll({ ann: 2, bob: 5, cat: 9 });
  expect(view()).toMatchObject({ phase: "piece", chooser: "ann", lot: STOLEN });
  expect(match.awaiting).toEqual(["ann"]);
  expect(act("bob", { type: "lose", index: 0 })).toBe(false);
  expect(act("ann", { type: "lose", index: 1 })).toBe(false);
  expect(act("ann", { type: "lose", index: 3 })).toBe(false);
  expect(act("ann", { type: "lose", index: 2 })).toBe(true);
  expect(seat("ann").won).toEqual([brooch(7), GLASS]);
  expect(view()).toMatchObject({ phase: "bid", lotNumber: 2, chooser: null });
  expect(view().recent).toMatchObject([{ taker: "ann", lost: { piece: RING } }]);
});

test("stolen goods cost nothing without jewelry, and leave no choice with one piece", () => {
  rigLots(STOLEN, STOLEN);
  rig((state) => {
    state.won.bob = [RING];
  });
  bidAll({ ann: 2, bob: 5, cat: 9 });
  expect(view()).toMatchObject({ phase: "bid", lotNumber: 2 });
  expect(seat("ann").won).toEqual([]);
  bidAll({ ann: 5, bob: 2, cat: 13 });
  expect(view()).toMatchObject({ phase: "bid", lotNumber: 3 });
  expect(seat("bob").won).toEqual([]);
});

test("whoever takes counterfeit cash chooses a bid card to lose for the round", () => {
  rigLots(COUNTERFEIT);
  bidAll({ ann: 2, bob: 5, cat: 9 });
  expect(view()).toMatchObject({ phase: "card", chooser: "ann" });
  expect(act("ann", { type: "lose", index: 0 })).toBe(false);
  expect(act("ann", { type: "lose", index: 2 })).toBe(true);
  expect(unused("ann")).toEqual([5, 13, 16]);
  expect(values("ann")).toEqual(STARTING_BIDS);
  expect(view().recent).toMatchObject([{ lost: { card: 9 } }]);
});

test("each kind of jewelry scores in its own way", () => {
  const many = (lot: Lot, count: number) => Array<Lot>(count).fill(lot);
  const totals = (lot: Lot) => [1, 2, 3, 4, 5].map((count) => scoreOf(many(lot, count), []));
  expect(totals(RING)).toEqual([2, 5, 9, 14, 20]);
  expect(totals({ kind: "necklace" })).toEqual([1, 4, 9, 16, 25]);
  expect(scoreOf([brooch(3), brooch(6), GLASS, RING], [])).toBe(6);
  expect(scoreOf([TIARA], [[TIARA, TIARA], [RING]])).toBe(5);
});

test("tied tiaras share a place, and a tie for the most leaves no second", () => {
  expect(tiaraPoints(0, [0, 0])).toBe(0);
  expect(tiaraPoints(2, [2, 1])).toBe(10);
  expect(tiaraPoints(1, [2, 2])).toBe(0);
  expect(tiaraPoints(1, [3, 1])).toBe(5);
});

test.each([3, 4, 5])("%i players can always finish a game", (count) => {
  const players = [...PLAYERS, "dan", "eve"].slice(0, count);
  for (let game = 0; game < 50; game++) {
    match = tieAra.start(players, env);
    let lots = 0;
    while (!match.isOver) {
      const before = view().recent;
      playOne();
      const { recent, phase } = view();
      if (recent !== before && phase !== "piece" && phase !== "card") lots += recent.length;
    }
    expect(lots).toBe(ROUNDS * LOTS_PER_ROUND);
    expect(view()).toMatchObject({ phase: "over", cutShort: false, lot: null });
  }
});

test("bidding goes on when someone leaves", () => {
  bidAll({ ann: 5, bob: 9 });
  match.removePlayer("cat");
  expect(view()).toMatchObject({ phase: "bid", lotNumber: 2 });
  expect(seat("bob").won).toEqual([RING]);
  match.removePlayer("bob");
  expect(view()).toMatchObject({ phase: "over", cutShort: true });
});

test("if someone leaves a tie, the player they tied with takes the lot", () => {
  bidAll({ ann: 13, bob: 13, cat: 9 });
  expect(bid("ann", 16)).toBe(true);
  match.removePlayer("bob");
  expect(seat("ann").won).toEqual([RING]);
  expect(unused("ann")).toEqual([2, 5, 9, 12, 16]);
  expect(view()).toMatchObject({ phase: "bid", lotNumber: 2, bidders: ["ann", "cat"] });
});

test("a player who is out of the bidding can leave without disturbing it", () => {
  bidAll({ ann: 13, bob: 13, cat: 9 });
  const key = match.phaseKey;
  match.removePlayer("cat");
  expect(match.phaseKey).toBe(key);
  expect(view().bidders).toEqual(["ann", "bob"]);
});

test("the game moves on if whoever has to choose leaves", () => {
  rigLots(COUNTERFEIT);
  bidAll({ ann: 2, bob: 5, cat: 9 });
  match.removePlayer("ann");
  expect(view()).toMatchObject({ phase: "bid", lotNumber: 2, bidders: ["bob", "cat"] });
});

test("a saved game can be restored and finished", () => {
  for (let i = 0; i < 20; i++) playOne();
  const before = [...PLAYERS, ""].map(view);
  rig(() => {});
  expect([...PLAYERS, ""].map(view)).toEqual(before);
  while (!match.isOver) playOne();
});

test("a bid is shown only to whoever made it until all are in", () => {
  bidAll({ ann: 13 });
  const before = PLAYERS.map(view);
  const watching = view();
  rig((state) => {
    state.bids.ann = 0;
  });
  expect(view("ann")).not.toEqual(before[0]);
  expect(view("bob")).toEqual(before[1]);
  expect(view("cat")).toEqual(before[2]);
  expect(view()).toEqual(watching);
});

test("nobody can see beyond the next lot", () => {
  const before = [...PLAYERS, ""].map(view);
  rig((state) => {
    state.lots = [...state.lots.slice(0, 2), ...state.lots.slice(2).map(() => GLASS)];
  });
  expect([...PLAYERS, ""].map(view)).toEqual(before);
});
