import type { Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { takeAGander } from "./logic.ts";
import {
  type Action,
  type CartonRef,
  cluesEach,
  EXTRA_WORDS,
  type Fruit,
  meta,
  type View,
} from "./shared.ts";
import { WORDS } from "./words.ts";

const PLAYERS = ["ann", "bob", "cat"];
const ALL = Array.from({ length: meta.maxPlayers }, (_, i) => `p${i}`);

interface Saved {
  cartons: Record<PlayerId, { fruit: Fruit; word: string }[]>;
  cluesLeft: Record<PlayerId, number>;
  extraWords: string[];
}

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const saved = () => JSON.parse(JSON.stringify(match.save())) as { state: Saved } & object;
const wordsOf = (player: PlayerId) => (saved().state.cartons[player] ?? []).map(({ word }) => word);

/** Changes the match as if it had been saved like this. */
function rig(change: (state: Saved) => void) {
  const copy = JSON.parse(JSON.stringify(match.save()));
  change(copy.state);
  match = takeAGander.restore(copy, env);
}

/** Three players share three fruits: ann has a and b, bob has a and c, cat has b and c. */
const clue = (player: PlayerId, cartons: CartonRef[], word = "zigzag") =>
  act(player, { type: "clue", word, cartons });
const pick = (player: PlayerId, ...fruits: Fruit[]) => act(player, { type: "pick", fruits });
const guess = (player: PlayerId, words: string[]) => act(player, { type: "guess", words });

const BOB_MANGO: CartonRef = { player: "bob", fruit: "mango" };
const CAT_MANGO: CartonRef = { player: "cat", fruit: "mango" };

/** Uses up every clue, with nobody picking anything. */
function skipToGuess() {
  while (view().phase === "clue") {
    const giver = view().seats.find(({ cluesLeft }) => cluesLeft > 0)?.player ?? "";
    const other = view().seats.find(({ player }) => player !== giver);
    const fruit = other?.cartons[0]?.fruit ?? "mango";
    expect(clue(giver, [{ player: other?.player ?? "", fruit }])).toBe(true);
    for (const player of view().waiting) expect(pick(player)).toBe(true);
  }
  expect(view().phase).toBe("guess");
}

beforeEach(() => {
  match = takeAGander.start(PLAYERS, env);
  rig((state) => {
    state.cartons = {
      ann: [
        { fruit: "coconut", word: "Anchor" },
        { fruit: "pineapple", word: "Angel" },
      ],
      bob: [
        { fruit: "mango", word: "Banjo" },
        { fruit: "coconut", word: "Barrel" },
      ],
      cat: [
        { fruit: "mango", word: "Cactus" },
        { fruit: "pineapple", word: "Camel" },
      ],
    };
    state.extraWords = WORDS.filter((word) => word.startsWith("S")).slice(0, EXTRA_WORDS);
  });
});

test("there are enough different words for a full game", () => {
  expect(new Set(WORDS.map((word) => word.toLowerCase())).size).toBe(WORDS.length);
  expect(WORDS.length).toBeGreaterThan((meta.maxPlayers * 2 + EXTRA_WORDS) * 3);
});

test("deals every number of players two fruits each, shared out evenly", () => {
  for (let count = meta.minPlayers; count <= meta.maxPlayers; count++) {
    const game = takeAGander.start(ALL.slice(0, count), env);
    const { seats } = game.view("") as View;
    const counts = new Map<Fruit, number>();
    for (const { cartons, cluesLeft } of seats) {
      expect(new Set(cartons.map(({ fruit }) => fruit)).size).toBe(2);
      expect(cluesLeft).toBe(cluesEach(count));
      for (const { fruit } of cartons) counts.set(fruit, (counts.get(fruit) ?? 0) + 1);
    }
    expect(Math.min(...counts.values())).toBeGreaterThanOrEqual(2);
    expect(Math.max(...counts.values()) - Math.min(...counts.values())).toBeLessThanOrEqual(1);
  }
});

test("small groups get more clues each, and big groups one", () => {
  expect([3, 4, 5, 6, 9, 10, 12].map(cluesEach)).toEqual([4, 3, 3, 2, 2, 1, 1]);
});

test("a clue tells everyone how many picks of each fruit were right", () => {
  expect(match.awaiting).toEqual([]);
  expect(clue("ann", [BOB_MANGO, { player: "cat", fruit: "pineapple" }])).toBe(true);
  expect(match.awaiting).toEqual(["bob", "cat"]);
  expect(pick("bob", "mango", "coconut")).toBe(true);
  expect(view("cat").clues[0]).toMatchObject({ word: "zigzag", cartons: null, tallies: null });
  expect(pick("cat", "mango")).toBe(true);
  expect(view()).toMatchObject({ phase: "clue", waiting: [] });
  expect(view().clues[0]?.tallies).toEqual([
    { fruit: "mango", pickers: ["bob", "cat"], right: 1 },
    { fruit: "coconut", pickers: ["bob"], right: 0 },
  ]);
  expect(view().seats[0]).toMatchObject({ player: "ann", cluesLeft: 3 });
});

test("anyone with a clue left may go next, but only one clue is given at a time", () => {
  const { phaseKey } = match;
  expect(clue("cat", [BOB_MANGO])).toBe(true);
  const late: Action = { type: "clue", word: "late", cartons: [BOB_MANGO] };
  expect(match.act("ann", phaseKey, late)).toBe(false);
  expect(clue("ann", [BOB_MANGO])).toBe(false);
  pick("ann");
  pick("bob");
  expect(clue("cat", [BOB_MANGO])).toBe(true);
  pick("ann");
  pick("bob");
  rig((state) => {
    state.cluesLeft = { ann: 0, bob: 0, cat: 1 };
  });
  expect(clue("ann", [BOB_MANGO])).toBe(false);
  expect(match.awaiting).toEqual(["cat"]);
});

test("rejects clues that are not allowed", () => {
  expect(clue("ann", [])).toBe(false);
  expect(clue("ann", [BOB_MANGO, BOB_MANGO])).toBe(false);
  expect(clue("bob", [BOB_MANGO])).toBe(false);
  expect(clue("ann", [{ player: "bob", fruit: "pineapple" }])).toBe(false);
  expect(clue("ann", [{ player: "nobody", fruit: "mango" }])).toBe(false);
  expect(clue("ann", [BOB_MANGO], "two words")).toBe(false);
  expect(clue("ann", [BOB_MANGO], "cactus")).toBe(false);
  expect(clue("watcher", [BOB_MANGO])).toBe(false);
  // Refusing this would tell Ann that it is on one of her cartons.
  expect(clue("ann", [BOB_MANGO], "anchor")).toBe(true);
});

test("picks can be changed until everyone has picked", () => {
  clue("ann", [BOB_MANGO]);
  expect(pick("ann", "coconut")).toBe(false);
  expect(pick("bob", "pineapple")).toBe(false);
  expect(pick("bob", "mango", "mango")).toBe(false);
  expect(act("bob", { type: "edit" })).toBe(false);
  expect(pick("bob", "coconut")).toBe(true);
  expect(view("bob").yourPicks).toEqual(["coconut"]);
  expect(pick("bob", "mango")).toBe(false);
  expect(act("bob", { type: "edit" })).toBe(true);
  expect(pick("bob", "mango")).toBe(true);
  pick("cat");
  expect(view().clues[0]?.tallies).toEqual([{ fruit: "mango", pickers: ["bob"], right: 1 }]);
  expect(act("bob", { type: "edit" })).toBe(false);
});

test("when the clues run out, everyone guesses and each right word is a point", () => {
  skipToGuess();
  expect(view().clues).toHaveLength(PLAYERS.length * cluesEach(PLAYERS.length));
  const options = view("ann").yourOptions ?? [];
  expect(options).toHaveLength(EXTRA_WORDS + 2);
  expect(options).toEqual(expect.arrayContaining(wordsOf("ann")));
  expect(options).not.toContain("Banjo");
  expect(guess("ann", ["Anchor", "Anchor"])).toBe(false);
  expect(guess("ann", ["Anchor", "Banjo"])).toBe(false);
  expect(guess("ann", ["Angel", "Anchor"])).toBe(true);
  expect(act("ann", { type: "edit" })).toBe(true);
  expect(guess("ann", wordsOf("ann"))).toBe(true);
  expect(guess("bob", ["Barrel", "Banjo"])).toBe(true);
  expect(match.isOver).toBe(false);
  expect(guess("cat", ["Cactus", options.find((word) => word.startsWith("S")) ?? ""])).toBe(true);
  expect(match.isOver).toBe(true);
  const right = view()
    .seats.flatMap(({ cartons }) => cartons)
    .filter(({ word, guess }) => word === guess);
  expect(right.map(({ word }) => word)).toEqual(["Anchor", "Angel", "Cactus"]);
  expect(view().clues[0]?.cartons).not.toBeNull();
});

test("nobody can learn their own words, and spectators see none", () => {
  const swapAnnsWords = () =>
    rig((state) => {
      const [first, second] = state.cartons.ann ?? [];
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
  clue("bob", [{ player: "ann", fruit: "coconut" }]);
  expectHidden();
  pick("ann");
  pick("cat");
  skipToGuess();
  expectHidden();
  expect(JSON.stringify(view())).not.toMatch(/Banjo|Cactus/);
});

test("only the giver knows which cartons a clue is about", () => {
  const seenAfter = (cartons: CartonRef[], picks: Fruit[]) => {
    const start = match.save();
    clue("ann", cartons);
    const picking = [view("bob"), view("cat"), view()];
    pick("cat");
    const waiting = [view("bob"), view("cat"), view()];
    pick("bob", ...picks);
    const after = [view("bob"), view("cat"), view()];
    match = takeAGander.restore(start, env);
    return [picking, waiting, after];
  };
  // Nobody picked the mango on Cat's stall, so nothing says whether it should have been.
  expect(seenAfter([BOB_MANGO], ["mango"])).toEqual(seenAfter([BOB_MANGO, CAT_MANGO], ["mango"]));
  clue("ann", [BOB_MANGO]);
  expect(view("ann").clues[0]?.cartons).toEqual([BOB_MANGO]);
  expect(view("cat").yourPicks).toBeNull();
  pick("bob", "mango");
  expect(view("cat")).toMatchObject({ yourPicks: null, waiting: ["cat"] });
});

test("the game goes on when someone leaves", () => {
  clue("ann", [BOB_MANGO, CAT_MANGO]);
  pick("bob", "mango");
  match.removePlayer("cat");
  expect(view()).toMatchObject({ phase: "clue" });
  expect(view().clues[0]?.tallies).toEqual([{ fruit: "mango", pickers: ["bob"], right: 1 }]);
  expect(clue("ann", [CAT_MANGO])).toBe(false);
  // The giver can leave while others are picking.
  clue("ann", [BOB_MANGO]);
  match.removePlayer("ann");
  expect(view()).toMatchObject({ phase: "over", cutShort: true });
});

test("the giver's clue still counts if they leave", () => {
  clue("ann", [BOB_MANGO]);
  match.removePlayer("ann");
  expect(match.awaiting).toEqual(["bob", "cat"]);
  pick("bob", "mango");
  pick("cat");
  expect(view().clues[0]?.tallies).toEqual([{ fruit: "mango", pickers: ["bob"], right: 1 }]);
});

test("leaving with the last clues, or as the last to guess, moves the game on", () => {
  rig((state) => {
    state.cluesLeft = { ann: 0, bob: 0, cat: 2 };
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
  clue("ann", [BOB_MANGO]);
  pick("bob", "mango");
  match = takeAGander.restore(JSON.parse(JSON.stringify(match.save())), env);
  pick("cat");
  skipToGuess();
  match = takeAGander.restore(JSON.parse(JSON.stringify(match.save())), env);
  for (const player of PLAYERS) expect(guess(player, wordsOf(player))).toBe(true);
  expect(match.isOver).toBe(true);
});
