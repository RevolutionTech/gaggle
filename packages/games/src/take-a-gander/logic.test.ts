import type { Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { takeAGander } from "./logic.ts";
import {
  type Action,
  type BoxRef,
  EXTRA_WORDS,
  MATERIALS,
  type Material,
  meta,
  SUPPLIES,
  suppliesFor,
  type View,
} from "./shared.ts";
import { WORDS } from "./words.ts";

const PLAYERS = ["ann", "bob", "cat"];
const ALL = Array.from({ length: meta.maxPlayers }, (_, i) => `p${i}`);

interface Saved {
  boxes: Record<PlayerId, { material: Material; word: string }[]>;
  ownClues: Record<PlayerId, number>;
  sharedClues: number;
  extraWords: string[];
}

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const saved = () => JSON.parse(JSON.stringify(match.save())) as { state: Saved } & object;
const wordsOf = (player: PlayerId) => (saved().state.boxes[player] ?? []).map(({ word }) => word);

/** Changes the match as if it had been saved like this. */
function rig(change: (state: Saved) => void) {
  const copy = JSON.parse(JSON.stringify(match.save()));
  change(copy.state);
  match = takeAGander.restore(copy, env);
}

const clue = (player: PlayerId, boxes: BoxRef[], word = "zigzag") =>
  act(player, { type: "clue", word, boxes });
const pick = (player: PlayerId, ...materials: Material[]) =>
  act(player, { type: "pick", materials });
const guess = (player: PlayerId, words: string[]) => act(player, { type: "guess", words });

const BOB_WOOD: BoxRef = { player: "bob", material: "wood" };
const CAT_WOOD: BoxRef = { player: "cat", material: "wood" };

/** Uses up every clue, with nobody picking anything. */
function skipToGuess() {
  while (view().phase === "clue") {
    const giver =
      (view().seats.find(({ ownClues }) => ownClues > 0) ?? view().seats[0])?.player ?? "";
    const other = view().seats.find(({ player }) => player !== giver);
    const material = other?.boxes[0]?.material ?? "wood";
    expect(clue(giver, [{ player: other?.player ?? "", material }])).toBe(true);
    for (const player of view().waiting) expect(pick(player)).toBe(true);
  }
  expect(view().phase).toBe("guess");
}

beforeEach(() => {
  match = takeAGander.start(PLAYERS, env);
  rig((state) => {
    state.boxes = {
      ann: [
        { material: "metal", word: "Anchor" },
        { material: "plastic", word: "Angel" },
      ],
      bob: [
        { material: "wood", word: "Banjo" },
        { material: "metal", word: "Barrel" },
      ],
      cat: [
        { material: "wood", word: "Cactus" },
        { material: "plastic", word: "Camel" },
      ],
    };
    state.extraWords = WORDS.filter((word) => word.startsWith("S")).slice(0, EXTRA_WORDS);
  });
});

test("there are enough different words for a full game", () => {
  expect(new Set(WORDS.map((word) => word.toLowerCase())).size).toBe(WORDS.length);
  expect(WORDS.length).toBeGreaterThan((meta.maxPlayers * 2 + EXTRA_WORDS) * 3);
});

test("deals every number of players different materials, shared out evenly", () => {
  for (let count = meta.minPlayers; count <= meta.maxPlayers; count++) {
    const game = takeAGander.start(ALL.slice(0, count), env);
    const { seats, sharedClues } = game.view("") as View;
    const supplies = suppliesFor(count);
    expect(sharedClues).toBe(supplies.sharedClues);
    const counts = new Map<Material, number>();
    for (const { boxes, ownClues } of seats) {
      expect(boxes).toHaveLength(supplies.boxesEach);
      expect(new Set(boxes.map(({ material }) => material)).size).toBe(boxes.length);
      expect(ownClues).toBe(supplies.ownClues);
      for (const { material } of boxes) counts.set(material, (counts.get(material) ?? 0) + 1);
    }
    expect(counts.size).toBe(MATERIALS.length);
    expect(Math.min(...counts.values())).toBeGreaterThanOrEqual(2);
    expect(Math.max(...counts.values()) - Math.min(...counts.values())).toBeLessThanOrEqual(1);
  }
});

test("at least a quarter of the clues are shared, and everyone sees at least 8 words", () => {
  for (let count = meta.minPlayers; count <= meta.maxPlayers; count++) {
    const { boxesEach, ownClues, sharedClues } = suppliesFor(count);
    expect(sharedClues / (ownClues * count + sharedClues)).toBeGreaterThanOrEqual(0.25);
    expect(ownClues).toBeGreaterThanOrEqual(1);
    expect((count - 1) * boxesEach).toBeGreaterThanOrEqual(8);
  }
  expect(Object.keys(SUPPLIES)).toHaveLength(meta.maxPlayers - meta.minPlayers + 1);
});

test("a player's own clues are used before the shared ones", () => {
  rig((state) => {
    state.ownClues = { ann: 1, bob: 1, cat: 0 };
    state.sharedClues = 1;
  });
  const give = (player: PlayerId, target: BoxRef) => {
    expect(clue(player, [target])).toBe(true);
    for (const id of view().waiting) pick(id);
  };
  give("ann", BOB_WOOD);
  expect(view()).toMatchObject({ sharedClues: 1 });
  expect(match.awaiting).toEqual([]);
  give("ann", BOB_WOOD);
  expect(view()).toMatchObject({ phase: "clue", sharedClues: 0 });
  // Only Bob's own clue is left.
  expect(match.awaiting).toEqual(["bob"]);
  expect(clue("ann", [BOB_WOOD])).toBe(false);
  expect(clue("cat", [BOB_WOOD])).toBe(false);
  give("bob", CAT_WOOD);
  expect(view().phase).toBe("guess");
});

test("a clue tells everyone how many picks of each material were right", () => {
  expect(match.awaiting).toEqual([]);
  expect(clue("ann", [BOB_WOOD, { player: "cat", material: "plastic" }])).toBe(true);
  expect(match.awaiting).toEqual(["bob", "cat"]);
  expect(pick("bob", "wood")).toBe(true);
  expect(view("cat").clues[0]).toMatchObject({ word: "zigzag", boxes: null, tallies: null });
  expect(pick("cat", "wood")).toBe(true);
  expect(view()).toMatchObject({ phase: "clue", waiting: [] });
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: ["bob", "cat"], right: 1 },
  ]);
  expect(view().seats[0]).toMatchObject({ player: "ann", ownClues: 2 });
});

test("everyone is told how many boxes of each material a clue is about", () => {
  clue("ann", [BOB_WOOD, CAT_WOOD, { player: "bob", material: "metal" }]);
  const counts = [
    { material: "wood", count: 2 },
    { material: "metal", count: 1 },
  ];
  for (const viewer of ["ann", "bob", "cat", ""])
    expect(view(viewer).clues[0]?.counts).toEqual(counts);
  // Cat's other box is plastic, which is not in the clue.
  expect(pick("cat", "plastic")).toBe(false);
  expect(pick("cat", "wood")).toBe(true);
});

test("players with none of a clue's materials are not waited for", () => {
  clue("cat", [BOB_WOOD]);
  expect(match.awaiting).toEqual(["bob"]);
  expect(view("ann").yourPicks).toEqual([]);
  expect(act("ann", { type: "edit" })).toBe(false);
  pick("bob", "wood");
  expect(view().phase).toBe("clue");
});

test("anyone with a clue left may go next, but only one clue is given at a time", () => {
  const { phaseKey } = match;
  expect(clue("cat", [BOB_WOOD])).toBe(true);
  const late: Action = { type: "clue", word: "late", boxes: [BOB_WOOD] };
  expect(match.act("ann", phaseKey, late)).toBe(false);
  expect(clue("ann", [BOB_WOOD])).toBe(false);
  pick("ann");
  pick("bob");
  expect(clue("cat", [BOB_WOOD])).toBe(true);
  pick("ann");
  pick("bob");
  rig((state) => {
    state.ownClues = { ann: 0, bob: 0, cat: 1 };
    state.sharedClues = 0;
  });
  expect(clue("ann", [BOB_WOOD])).toBe(false);
  expect(match.awaiting).toEqual(["cat"]);
});

test("rejects clues that are not allowed", () => {
  expect(clue("ann", [])).toBe(false);
  expect(clue("ann", [BOB_WOOD, BOB_WOOD])).toBe(false);
  expect(clue("bob", [BOB_WOOD])).toBe(false);
  expect(clue("ann", [{ player: "bob", material: "plastic" }])).toBe(false);
  expect(clue("ann", [{ player: "nobody", material: "wood" }])).toBe(false);
  expect(clue("ann", [BOB_WOOD], "two words")).toBe(false);
  expect(clue("ann", [BOB_WOOD], "cactus")).toBe(false);
  expect(clue("watcher", [BOB_WOOD])).toBe(false);
  // Refusing this would tell Ann that it is on one of her boxes.
  expect(clue("ann", [BOB_WOOD], "anchor")).toBe(true);
});

test("picks can be changed until everyone has picked", () => {
  clue("ann", [BOB_WOOD]);
  expect(pick("ann", "metal")).toBe(false);
  expect(pick("bob", "plastic")).toBe(false);
  expect(pick("bob", "wood", "wood")).toBe(false);
  expect(act("bob", { type: "edit" })).toBe(false);
  expect(pick("bob", "metal")).toBe(false);
  expect(pick("bob")).toBe(true);
  expect(view("bob").yourPicks).toEqual([]);
  expect(pick("bob", "wood")).toBe(false);
  expect(act("bob", { type: "edit" })).toBe(true);
  expect(pick("bob", "wood")).toBe(true);
  pick("cat");
  expect(view().clues[0]?.tallies).toEqual([{ material: "wood", pickers: ["bob"], right: 1 }]);
  expect(act("bob", { type: "edit" })).toBe(false);
});

test("when the clues run out, everyone guesses and each right word is a point", () => {
  skipToGuess();
  expect(view().clues).toHaveLength(12);
  const options = view("ann").yourOptions ?? [];
  expect(options).toHaveLength(EXTRA_WORDS + 2);
  expect(options).toEqual(expect.arrayContaining(wordsOf("ann")));
  expect(options).not.toContain("Banjo");
  expect(guess("ann", ["Anchor", "Anchor"])).toBe(false);
  expect(guess("ann", ["Anchor"])).toBe(false);
  expect(guess("ann", ["Anchor", "Banjo"])).toBe(false);
  expect(guess("ann", ["Angel", "Anchor"])).toBe(true);
  expect(act("ann", { type: "edit" })).toBe(true);
  expect(guess("ann", wordsOf("ann"))).toBe(true);
  expect(guess("bob", ["Barrel", "Banjo"])).toBe(true);
  expect(match.isOver).toBe(false);
  expect(guess("cat", ["Cactus", options.find((word) => word.startsWith("S")) ?? ""])).toBe(true);
  expect(match.isOver).toBe(true);
  const right = view()
    .seats.flatMap(({ boxes }) => boxes)
    .filter(({ word, guess }) => word === guess);
  expect(right.map(({ word }) => word)).toEqual(["Anchor", "Angel", "Cactus"]);
  expect(view().clues[0]?.boxes).not.toBeNull();
});

test("nobody can learn their own words, and spectators see none", () => {
  const swapAnnsWords = () =>
    rig((state) => {
      const [first, second] = state.boxes.ann ?? [];
      const [a, b] = state.extraWords;
      if (!first || !second || !a || !b) throw new Error("Not dealt");
      state.extraWords.splice(0, 2, first.word, second.word);
      first.word = a;
      second.word = b;
    });
  const expectHidden = () => {
    const before = [view("ann"), view()];
    const bobs = view("bob");
    swapAnnsWords();
    expect([view("ann"), view()]).toEqual(before);
    expect(view("bob")).not.toEqual(bobs);
  };
  expectHidden();
  clue("bob", [{ player: "ann", material: "metal" }]);
  expectHidden();
  pick("ann");
  pick("cat");
  skipToGuess();
  expectHidden();
  expect(JSON.stringify(view())).not.toMatch(/Banjo|Cactus/);
});

test("only the giver knows which boxes a clue is about", () => {
  const seenAfter = (boxes: BoxRef[], picks: Material[]) => {
    const start = match.save();
    clue("ann", boxes);
    const picking = [view("bob"), view("cat"), view()];
    pick("cat");
    const waiting = [view("bob"), view("cat"), view()];
    pick("bob", ...picks);
    const after = [view("bob"), view("cat"), view()];
    match = takeAGander.restore(start, env);
    return [picking, waiting, after];
  };
  expect(seenAfter([BOB_WOOD], [])).toEqual(seenAfter([CAT_WOOD], []));
  clue("ann", [BOB_WOOD]);
  expect(view("ann").clues[0]?.boxes).toEqual([BOB_WOOD]);
  expect(view("cat").yourPicks).toBeNull();
  pick("bob", "wood");
  expect(view("cat")).toMatchObject({ yourPicks: null, waiting: ["cat"] });
});

test("the game goes on when someone leaves", () => {
  clue("ann", [BOB_WOOD, CAT_WOOD]);
  pick("bob", "wood");
  match.removePlayer("cat");
  expect(view()).toMatchObject({ phase: "clue" });
  expect(view().clues[0]?.tallies).toEqual([{ material: "wood", pickers: ["bob"], right: 1 }]);
  expect(clue("ann", [CAT_WOOD])).toBe(false);
  // The giver can leave while others are picking.
  clue("ann", [BOB_WOOD]);
  match.removePlayer("ann");
  expect(view()).toMatchObject({ phase: "over", cutShort: true });
});

test("the giver's clue still counts if they leave", () => {
  clue("ann", [BOB_WOOD]);
  match.removePlayer("ann");
  expect(match.awaiting).toEqual(["bob", "cat"]);
  pick("bob", "wood");
  pick("cat");
  expect(view().clues[0]?.tallies).toEqual([{ material: "wood", pickers: ["bob"], right: 1 }]);
});

test("leaving with the last clues, or as the last to guess, moves the game on", () => {
  rig((state) => {
    state.ownClues = { ann: 0, bob: 0, cat: 2 };
    state.sharedClues = 0;
  });
  match.removePlayer("cat");
  expect(view().phase).toBe("guess");
  guess("ann", wordsOf("ann"));
  match = takeAGander.start(["ann", "bob", "cat"], env);
  skipToGuess();
  guess("ann", wordsOf("ann"));
  guess("bob", wordsOf("bob"));
  match.removePlayer("cat");
  expect(match.isOver).toBe(true);
  expect(view()).toMatchObject({ cutShort: false });
});

test("a saved match can be finished", () => {
  clue("ann", [BOB_WOOD]);
  pick("bob", "wood");
  match = takeAGander.restore(JSON.parse(JSON.stringify(match.save())), env);
  pick("cat");
  skipToGuess();
  match = takeAGander.restore(JSON.parse(JSON.stringify(match.save())), env);
  for (const player of PLAYERS) expect(guess(player, wordsOf(player))).toBe(true);
  expect(match.isOver).toBe(true);
});
