import type { Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { plumpedTogether } from "./logic.ts";
import { type Action, HAND_SIZE, meta, ROUNDS, type View } from "./shared.ts";
import { CATEGORIES, OBJECTS } from "./words.ts";

const PLAYERS = ["ann", "bob", "cat", "dan"];

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const bring = (player: PlayerId, object = 0) => act(player, { type: "bring", object });
const bringAll = () => {
  for (const player of view().waiting) expect(bring(player)).toBe(true);
};
const owners = () => view().table?.objects.map(({ player }) => player) ?? [];
const next = (player = "ann") => act(player, { type: "next" });

/** The position of each player's category on the table, from what they can see themselves. */
const answers = () => {
  const categories = view().table?.categories ?? [];
  return Object.fromEntries(
    owners().map((owner) => [owner, categories.indexOf(view(owner).yourCategory ?? "")]),
  );
};

/** Matches everyone else correctly, or shifts every answer along so that all are wrong. */
function matchAll(player: PlayerId, correct = true) {
  const right = answers();
  const others = owners().filter((owner) => owner !== player);
  others.forEach((owner, i) => {
    const from = correct ? owner : (others[(i + 1) % others.length] ?? "");
    expect(act(player, { type: "match", player: owner, category: right[from] ?? -1 })).toBe(true);
  });
}
const finish = (player: PlayerId, correct = true) => {
  matchAll(player, correct);
  expect(act(player, { type: "finish" })).toBe(true);
};
const scores = () => Object.fromEntries(view().scores.map((s) => [s.player, s.points]));

beforeEach(() => {
  match = plumpedTogether.start(PLAYERS, env);
});

test("the cards are all different, fit on a phone and cannot run out", () => {
  for (const cards of [OBJECTS, CATEGORIES]) expect(new Set(cards).size).toBe(cards.length);
  expect(OBJECTS.filter((object) => object.length > 14)).toEqual([]);
  expect(OBJECTS.length).toBeGreaterThanOrEqual(meta.maxPlayers * (HAND_SIZE + ROUNDS - 1));
  expect(CATEGORIES.length).toBeGreaterThanOrEqual((meta.maxPlayers + 1) * ROUNDS);
});

test("everyone brings an object, then all are shown with a decoy category", () => {
  const hands = PLAYERS.flatMap((player) => view(player).yourHand ?? []);
  expect(new Set(hands).size).toBe(PLAYERS.length * HAND_SIZE);
  const secrets = PLAYERS.map((player) => view(player).yourCategory);

  expect(bring("ann", HAND_SIZE)).toBe(false);
  expect(bring("ann", 2)).toBe(true);
  expect(bring("ann", 3)).toBe(false);
  expect(view()).toMatchObject({ phase: "bring", table: null, waiting: ["bob", "cat", "dan"] });
  expect(act("ann", { type: "edit" })).toBe(true);
  expect(act("ann", { type: "edit" })).toBe(false);
  expect(bring("ann", 3)).toBe(true);
  bringAll();

  const { phase, table, decoy, waiting } = view();
  expect({ phase, decoy, waiting }).toEqual({ phase: "match", decoy: null, waiting: PLAYERS });
  expect(table?.objects[0]).toEqual({ player: "ann", object: hands[3] });
  expect(table?.categories).toHaveLength(PLAYERS.length + 1);
  expect(table?.categories).toEqual(expect.arrayContaining(secrets));
});

test("each object needs a different category, and never your own", () => {
  expect(act("ann", { type: "match", player: "bob", category: 0 })).toBe(false);
  bringAll();
  const { ann = -1, bob = -1, cat = -1 } = answers();
  const set = (player: PlayerId, category: number) =>
    act("ann", { type: "match", player, category });
  expect(set("ann", bob)).toBe(false);
  expect(set("bob", ann)).toBe(false);
  expect(set("bob", PLAYERS.length + 1)).toBe(false);
  expect(set("eve", bob)).toBe(false);
  expect(set("__proto__", bob)).toBe(false);

  expect(set("bob", bob)).toBe(true);
  expect(set("cat", bob)).toBe(true);
  expect(view("ann").yourMatches).toEqual({ cat: bob });
  expect(set("cat", cat)).toBe(true);
  expect(act("ann", { type: "finish" })).toBe(false);
  matchAll("ann");
  expect(act("ann", { type: "finish" })).toBe(true);
  expect(set("bob", cat)).toBe(false);
  expect(act("ann", { type: "finish" })).toBe(false);
  expect(next()).toBe(false);
  expect(act("ann", { type: "edit" })).toBe(true);
  expect(set("bob", cat)).toBe(true);
});

test("reveals one object at a time, with a point each for the guesser and the owner", () => {
  bringAll();
  const right = answers();
  finish("ann");
  finish("bob", false);
  finish("cat", false);
  expect(match.awaiting).toEqual(["dan"]);
  finish("dan", false);
  expect(match.awaiting).toEqual([]);
  expect(view()).toMatchObject({ phase: "reveal", reveals: [], decoy: null });
  expect(scores()).toEqual({ ann: 0, bob: 0, cat: 0, dan: 0 });

  const key = match.phaseKey;
  expect(next("cat")).toBe(true);
  // A second tap on the same button must not skip an object.
  expect(match.act("bob", key, { type: "next" })).toBe(false);
  expect(view().reveals).toHaveLength(1);
  expect(scores()).toEqual({ ann: 0, bob: 0, cat: 0, dan: 0 });
  next();
  expect(view().reveals[1]).toMatchObject({ player: "bob", category: right.bob });
  expect(scores()).toEqual({ ann: 1, bob: 1, cat: 0, dan: 0 });
  next();
  expect(view().decoy).toBeNull();
  next();
  expect(scores()).toEqual({ ann: 3, bob: 1, cat: 1, dan: 1 });
  expect(view().scores[0]).toEqual({ player: "ann", points: 3 });
  expect(Object.values(right)).not.toContain(view().decoy);
  expect(view().decoy).not.toBeNull();
});

test("players keep their hands, and a game lasts three rounds even after being saved", () => {
  const seen = new Set<string>();
  for (let round = 1; round <= ROUNDS; round++) {
    expect(view()).toMatchObject({ phase: "bring", round, table: null, yourObject: null });
    const hand = view("ann").yourHand ?? [];
    expect(hand).toHaveLength(HAND_SIZE);
    bringAll();
    for (const category of view().table?.categories ?? []) {
      expect(seen).not.toContain(category);
      seen.add(category);
    }
    match = plumpedTogether.restore(JSON.parse(JSON.stringify(match.save())), env);
    for (const player of PLAYERS) finish(player);
    for (const _ of PLAYERS) next();
    expect(match.isOver).toBe(false);
    next();
    if (round < ROUNDS) {
      const after = view("ann").yourHand ?? [];
      expect(after.slice(0, HAND_SIZE - 1)).toEqual(hand.slice(1));
      expect(hand).not.toContain(after[HAND_SIZE - 1]);
    }
  }
  expect(match.isOver).toBe(true);
  // Everyone was right about 3 others, and 3 others were right about them.
  expect(scores()).toEqual({ ann: 18, bob: 18, cat: 18, dan: 18 });
  expect(view()).toMatchObject({ cutShort: false, round: ROUNDS });
  expect(view().reveals).toHaveLength(PLAYERS.length);
});

test("a player's secrets change nobody else's view", () => {
  const others = ["bob", "cat", "dan", ""];
  const seen = () => JSON.stringify(others.map((viewer) => view(viewer)));

  const saved = JSON.parse(JSON.stringify(match.save()));
  const before = seen();
  saved.state.categories.ann = "Something else";
  saved.state.hands.ann = ["another", "hand"];
  match = plumpedTogether.restore(saved, env);
  expect(view("ann").yourCategory).toBe("Something else");
  expect(seen()).toBe(before);

  bring("ann", 0);
  const withFirst = seen();
  act("ann", { type: "edit" });
  bring("ann", 1);
  expect(seen()).toBe(withFirst);

  match = plumpedTogether.start(PLAYERS, env);
  bringAll();
  const unmatched = seen();
  matchAll("ann");
  expect(seen()).toBe(unmatched);
  act("ann", { type: "finish" });
  const finished = seen();
  act("ann", { type: "edit" });
  matchAll("ann", false);
  act("ann", { type: "finish" });
  expect(seen()).toBe(finished);
});

test("before each reveal, nothing hints at the answers still to come", () => {
  bringAll();
  for (const player of PLAYERS) finish(player);
  next();
  const { reveals, decoy } = view();
  expect(reveals.map(({ player }) => player)).toEqual(["ann"]);
  expect(reveals[0]?.guesses.map(({ player }) => player)).toEqual(["bob", "cat", "dan"]);
  expect(decoy).toBeNull();
  // Three were right about Ann. Nothing is said yet about how she did.
  expect(scores()).toEqual({ ann: 3, bob: 1, cat: 1, dan: 1 });
});

test("a player who leaves while bringing takes their category with them", () => {
  bring("ann");
  bring("bob");
  bring("cat");
  match.removePlayer("dan");
  expect(view().phase).toBe("match");
  expect(owners()).toEqual(["ann", "bob", "cat"]);
  expect(view().table?.categories).toHaveLength(4);
});

test("the object of a player who leaves while matching stays on the table", () => {
  bringAll();
  const right = answers();
  for (const player of ["ann", "bob", "cat"]) finish(player);
  act("dan", { type: "match", player: "ann", category: right.ann ?? -1 });
  match.removePlayer("dan");
  expect(view().phase).toBe("reveal");
  for (let i = 0; i < 4; i++) next();
  expect(view().reveals[0]?.guesses).toHaveLength(2);
  expect(view().reveals[3]).toMatchObject({ player: "dan", category: right.dan });
  expect(scores()).toEqual({ ann: 5, bob: 5, cat: 5 });
  next();
  bringAll();
  expect(owners()).toEqual(["ann", "bob", "cat"]);
});

test("the game ends when fewer than three are left, without giving away answers", () => {
  bringAll();
  match.removePlayer("dan");
  match.removePlayer("cat");
  expect(match.isOver).toBe(true);
  expect(view()).toMatchObject({ cutShort: true, reveals: [], decoy: null });
});

test("a saved match from when games had more rounds ends after its current one", () => {
  const saved = JSON.parse(JSON.stringify(match.save()));
  saved.state.round = ROUNDS + 1;
  match = plumpedTogether.restore(saved, env);
  bringAll();
  for (const player of PLAYERS) finish(player);
  for (const _ of PLAYERS) next();
  next();
  expect(match.isOver).toBe(true);
});
