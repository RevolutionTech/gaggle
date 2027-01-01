import type { Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { takeAGander } from "./logic.ts";
import {
  type Action,
  type BoxRef,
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
  boxes: Record<
    PlayerId,
    { material: Material; word: string; labelledAt: number; solved: boolean }[]
  >;
  ownClues: Record<PlayerId, number>;
  sharedClues: number;
  deck: string[];
}

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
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
const guess = (player: PlayerId, material: Material, word: string) =>
  act(player, { type: "guess", material, word });
const done = (player: PlayerId) => act(player, { type: "done" });
const edit = (player: PlayerId) => act(player, { type: "edit" });
const boxOf = (viewer: PlayerId, owner: PlayerId, material: Material) =>
  view(viewer)
    .seats.find(({ player }) => player === owner)
    ?.boxes.find((box) => box.material === material);
const restore = () => {
  match = takeAGander.restore(JSON.parse(JSON.stringify(match.save())), env);
};

const dealt = (material: Material, word: string) => ({
  material,
  word,
  labelledAt: 0,
  solved: false,
});

const BOB_WOOD: BoxRef = { player: "bob", material: "wood" };
const CAT_WOOD: BoxRef = { player: "cat", material: "wood" };

/** Uses up every clue, with nobody picking anything. */
function skipToGuess() {
  while (view().phase === "clue") {
    const giver =
      (view().seats.find(({ ownClues }) => ownClues > 0) ?? view().seats[0])?.player ?? "";
    const other = view().seats.find(({ player }) => player !== giver);
    const material = other?.boxes.find(({ solved }) => !solved)?.material ?? "wood";
    expect(clue(giver, [{ player: other?.player ?? "", material }])).toBe(true);
    for (const player of view().waiting) expect(pick(player)).toBe(true);
  }
  expect(view().phase).toBe("guess");
}

beforeEach(() => {
  match = takeAGander.start(PLAYERS, env);
  rig((state) => {
    state.boxes = {
      ann: [dealt("metal", "Anchor"), dealt("plastic", "Angel")],
      bob: [dealt("wood", "Banjo"), dealt("metal", "Barrel")],
      cat: [dealt("wood", "Cactus"), dealt("plastic", "Camel")],
    };
    state.deck = ["Bagel", "Sofa", "Tiger", "Lemon"];
  });
});

test("no word can be known from its first letter and length", () => {
  expect(new Set(WORDS.map((word) => word.toLowerCase())).size).toBe(WORDS.length);
  const sharing = new Map<string, number>();
  for (const word of WORDS) {
    const hint = `${word.charAt(0)} ${word.length}`;
    sharing.set(hint, (sharing.get(hint) ?? 0) + 1);
  }
  expect([...sharing].filter(([, words]) => words < 10)).toEqual([]);
});

test("there are enough words for a long game", () => {
  expect(WORDS.length).toBeGreaterThanOrEqual(500);
});

test("deals every number of players evenly, with boxes in one order of materials", () => {
  const order = ["cardboard", "wood", "metal", "plastic"];
  for (let seed = 1; seed <= 20; seed++) {
    for (let count = meta.minPlayers; count <= meta.maxPlayers; count++) {
      const game = takeAGander.start(ALL.slice(0, count), testEnv(seed));
      const { seats, sharedClues } = game.view("") as View;
      const supplies = suppliesFor(count);
      expect(sharedClues).toBe(supplies.sharedClues);
      const materials = new Map<string, number>(order.map((material) => [material, 0]));
      const sets = new Map<string, number>();
      for (const { boxes, ownClues } of seats) {
        expect(ownClues).toBe(supplies.ownClues);
        const held: string[] = boxes.map(({ material }) => material);
        expect(held).toHaveLength(supplies.boxesEach);
        expect(held).toEqual(order.filter((material) => held.includes(material)));
        for (const material of held) materials.set(material, (materials.get(material) ?? 0) + 1);
        sets.set(held.join(), (sets.get(held.join()) ?? 0) + 1);
      }
      expect(Math.max(...materials.values()) - Math.min(...materials.values())).toBeLessThanOrEqual(
        1,
      );
      // Four materials make this many different sets of each size.
      const possible = [1, 4, 6, 4, 1][supplies.boxesEach] ?? 0;
      expect(sets.size).toBe(Math.min(count, possible));
      expect(Math.max(...sets.values()) - Math.min(...sets.values())).toBeLessThanOrEqual(1);
    }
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
    { material: "wood", pickers: ["bob", "cat"], right: 1, passers: [], missed: 0 },
    // The clue was about Cat's plastic box, which Cat passed over.
    { material: "plastic", pickers: [], right: 0, passers: ["cat"], missed: 1 },
  ]);
  expect(view().seats[0]).toMatchObject({ player: "ann", ownClues: 2 });
});

test("a clue that nobody picks still tells everyone how many boxes were missed", () => {
  clue("ann", [BOB_WOOD]);
  pick("bob");
  pick("cat");
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: [], right: 0, passers: ["bob", "cat"], missed: 1 },
  ]);
});

test("missed boxes are counted alongside the picked ones", () => {
  clue("ann", [BOB_WOOD, CAT_WOOD]);
  pick("bob", "wood");
  pick("cat");
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: ["bob"], right: 1, passers: ["cat"], missed: 1 },
  ]);
});

test("when every box is found, nothing counts as missed", () => {
  clue("ann", [BOB_WOOD]);
  pick("bob", "wood");
  pick("cat");
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: ["bob"], right: 1, passers: ["cat"], missed: 0 },
  ]);
});

test("the giver and players without a material never pass on it", () => {
  // Cat has a wood box and gives the clue, and Ann has none.
  clue("cat", [BOB_WOOD]);
  pick("bob");
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: [], right: 0, passers: ["bob"], missed: 1 },
  ]);
});

test("a box solved before a clue could not be picked, so its owner does not pass on it", () => {
  rig((state) => {
    state.deck = [];
  });
  guess("cat", "wood", "Cactus");
  clue("ann", [BOB_WOOD]);
  pick("bob");
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: [], right: 0, passers: ["bob"], missed: 1 },
  ]);
});

test("a box solved after a clue still counts as missed by it", () => {
  rig((state) => {
    state.deck = [];
  });
  clue("ann", [BOB_WOOD]);
  pick("bob");
  pick("cat");
  guess("bob", "wood", "Banjo");
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: [], right: 0, passers: ["bob", "cat"], missed: 1 },
  ]);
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
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: ["bob"], right: 1, passers: ["cat"], missed: 0 },
  ]);
  expect(act("bob", { type: "edit" })).toBe(false);
});

test("owners and spectators are told only the first letter and length of a word", () => {
  const hidden = { word: null, hint: { first: "A", length: 6 } };
  expect(boxOf("ann", "ann", "metal")).toMatchObject(hidden);
  expect(boxOf("", "ann", "metal")).toMatchObject(hidden);
  expect(boxOf("bob", "ann", "metal")).toMatchObject({ word: "Anchor", hint: null });
});

test("a right guess between clues scores a point and brings a new word", () => {
  clue("ann", [BOB_WOOD]);
  pick("bob", "wood");
  pick("cat");
  expect(guess("bob", "wood", "banjo")).toBe(true);
  expect(view()).toMatchObject({ phase: "clue", score: 1, strikes: 0 });
  expect(view().guesses).toEqual([
    { player: "bob", material: "wood", word: "Banjo", right: true, cluesBefore: 1 },
  ]);
  expect(boxOf("bob", "bob", "wood")).toMatchObject({
    word: null,
    hint: { first: "B", length: 5 },
    solved: false,
    // Only clues from now on are about this word.
    labelledAt: 1,
  });
  expect(boxOf("ann", "bob", "wood")?.word).toBe("Bagel");
});

test("a wrong guess costs a strike that everyone sees", () => {
  expect(guess("bob", "wood", "Bingo")).toBe(true);
  for (const viewer of ["ann", "bob", "cat", ""]) {
    expect(view(viewer)).toMatchObject({ phase: "clue", score: 0, strikes: 1 });
    expect(view(viewer).guesses).toEqual([
      { player: "bob", material: "wood", word: "Bingo", right: false, cluesBefore: 0 },
    ]);
  }
  expect(boxOf("ann", "bob", "wood")?.word).toBe("Banjo");
});

test("the third strike ends the game, and the score stays", () => {
  guess("ann", "plastic", "Angel");
  guess("bob", "wood", "Bingo");
  guess("bob", "wood", "Bongo");
  expect(match.isOver).toBe(false);
  guess("cat", "wood", "Cabins");
  guess("cat", "wood", "Cobweb");
  expect(match.isOver).toBe(true);
  expect(view()).toMatchObject({ phase: "over", score: 1, strikes: 3, cutShort: false });
  expect(boxOf("cat", "cat", "wood")?.word).toBe("Cactus");
});

test("guesses that cannot be right cost nothing", () => {
  expect(guess("bob", "wood", "Tango")).toBe(false);
  expect(guess("bob", "wood", "Bongos")).toBe(false);
  expect(guess("bob", "plastic", "Banjo")).toBe(false);
  expect(guess("watcher", "wood", "Banjo")).toBe(false);
  expect(done("bob")).toBe(false);
  expect(guess("bob", "wood", "Bingo")).toBe(true);
  expect(guess("bob", "wood", "BINGO")).toBe(false);
  clue("ann", [BOB_WOOD]);
  expect(guess("cat", "wood", "Cactus")).toBe(false);
  expect(view()).toMatchObject({ strikes: 1, score: 0 });
});

test("a word that was wrong for one label may be tried on the next", () => {
  guess("bob", "wood", "Bingo");
  guess("bob", "wood", "Banjo");
  expect(guess("bob", "wood", "Bingo")).toBe(true);
  expect(view()).toMatchObject({ strikes: 2, score: 1 });
});

test("of two guesses sent at once, only the first counts", () => {
  const { phaseKey } = match;
  const wrong: Action = { type: "guess", material: "wood", word: "Bingo" };
  expect(match.act("bob", phaseKey, wrong)).toBe(true);
  const alsoWrong: Action = { type: "guess", material: "wood", word: "Cobweb" };
  expect(match.act("cat", phaseKey, alsoWrong)).toBe(false);
  expect(view().strikes).toBe(1);
});

test("a clue sent before a right guess does not land on the new word", () => {
  const { phaseKey } = match;
  guess("bob", "wood", "Banjo");
  const late: Action = { type: "clue", word: "strum", boxes: [BOB_WOOD] };
  expect(match.act("ann", phaseKey, late)).toBe(false);
  expect(view().clues).toEqual([]);
});

test("an earlier clue keeps the words that it was given about", () => {
  clue("ann", [BOB_WOOD]);
  pick("bob", "wood");
  pick("cat");
  guess("bob", "wood", "Banjo");
  const about = [{ ...BOB_WOOD, word: "Banjo" }];
  expect(view("ann").clues[0]?.boxes).toEqual(about);
  expect(view("cat").clues[0]?.boxes).toBeNull();
  skipToGuess();
  for (const player of PLAYERS) done(player);
  expect(view("cat").clues[0]?.boxes).toEqual(about);
});

test("with no words left, a solved box stays solved and takes no more clues", () => {
  rig((state) => {
    state.deck = [];
  });
  expect(guess("bob", "wood", "Banjo")).toBe(true);
  expect(boxOf("bob", "bob", "wood")).toMatchObject({ solved: true, word: "Banjo" });
  expect(clue("ann", [BOB_WOOD])).toBe(false);
  expect(guess("bob", "wood", "Banjo")).toBe(false);
  clue("ann", [CAT_WOOD]);
  expect(pick("bob", "wood")).toBe(false);
});

test("after the last clue, players guess until each is done or has nothing left", () => {
  skipToGuess();
  expect(match.awaiting).toEqual(PLAYERS);

  expect(guess("ann", "metal", "Anchor")).toBe(true);
  expect(boxOf("ann", "ann", "metal")).toMatchObject({ solved: true, word: "Anchor" });
  expect(boxOf("", "ann", "metal")).toMatchObject({ solved: true, word: "Anchor" });
  expect(guess("ann", "plastic", "Angel")).toBe(true);
  // Ann has nothing left to guess.
  expect(match.awaiting).toEqual(["bob", "cat"]);
  expect(done("ann")).toBe(false);

  expect(done("bob")).toBe(true);
  expect(match.awaiting).toEqual(["cat"]);
  expect(guess("bob", "wood", "Banjo")).toBe(false);
  expect(edit("bob")).toBe(true);
  expect(guess("bob", "wood", "Banjo")).toBe(true);
  expect(done("bob")).toBe(true);

  expect(guess("cat", "wood", "Cobweb")).toBe(true);
  expect(match.isOver).toBe(false);
  expect(done("cat")).toBe(true);
  expect(match.isOver).toBe(true);
  expect(view()).toMatchObject({ score: 3, strikes: 1 });
  expect(boxOf("bob", "bob", "metal")).toMatchObject({ solved: false, word: "Barrel" });
});

test("solving the last box ends the game", () => {
  skipToGuess();
  guess("ann", "metal", "Anchor");
  guess("ann", "plastic", "Angel");
  guess("bob", "wood", "Banjo");
  guess("bob", "metal", "Barrel");
  guess("cat", "wood", "Cactus");
  expect(match.isOver).toBe(false);
  guess("cat", "plastic", "Camel");
  expect(match.isOver).toBe(true);
  expect(view().score).toBe(6);
});

test("neither a spectator nor a player can learn an unsolved word of their own", () => {
  const swapAnnsWord = () =>
    rig((state) => {
      const box = state.boxes.ann?.[0];
      if (!box) throw new Error("Not dealt");
      box.word = box.word === "Anchor" ? "Attack" : "Anchor";
    });
  const expectHidden = () => {
    const before = [view("ann"), view()];
    const bobs = view("bob");
    swapAnnsWord();
    expect([view("ann"), view()]).toEqual(before);
    expect(view("bob")).not.toEqual(bobs);
  };
  expectHidden();
  clue("bob", [{ player: "ann", material: "metal" }]);
  expectHidden();
  pick("ann");
  pick("cat");
  guess("ann", "plastic", "Apple");
  expectHidden();
  skipToGuess();
  expectHidden();
});

test("nobody can learn which words are coming", () => {
  const expectHidden = () => {
    const everyone = () => [view("ann"), view("bob"), view("cat"), view()];
    const before = everyone();
    rig((state) => {
      state.deck.reverse();
      state.deck.push("Walrus");
    });
    expect(everyone()).toEqual(before);
  };
  expectHidden();
  clue("ann", [BOB_WOOD]);
  expectHidden();
  pick("bob");
  pick("cat");
  guess("bob", "wood", "Banjo");
  expectHidden();
  skipToGuess();
  expectHidden();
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
  expect(view("ann").clues[0]?.boxes).toEqual([{ ...BOB_WOOD, word: "Banjo" }]);
  expect(view("cat").yourPicks).toBeNull();
  pick("bob", "wood");
  expect(view("cat")).toMatchObject({ yourPicks: null, waiting: ["cat"] });
});

test("the game goes on when someone leaves", () => {
  clue("ann", [BOB_WOOD, CAT_WOOD]);
  pick("bob", "wood");
  match.removePlayer("cat");
  expect(view()).toMatchObject({ phase: "clue" });
  // Cat left without answering, so Cat's box does not count as missed.
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: ["bob"], right: 1, passers: [], missed: 0 },
  ]);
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
  expect(view().clues[0]?.tallies).toEqual([
    { material: "wood", pickers: ["bob"], right: 1, passers: ["cat"], missed: 0 },
  ]);
});

test("leaving with the last clues moves the game on to the last guesses", () => {
  rig((state) => {
    state.ownClues = { ann: 0, bob: 0, cat: 2 };
    state.sharedClues = 0;
  });
  match.removePlayer("cat");
  expect(view()).toMatchObject({ phase: "guess", cutShort: false });
  expect(match.awaiting).toEqual(["ann", "bob"]);
});

test("the last player who is still guessing can leave", () => {
  skipToGuess();
  done("ann");
  done("bob");
  match.removePlayer("cat");
  expect(match.isOver).toBe(true);
  expect(view()).toMatchObject({ cutShort: false });
});

test("a saved match can be finished", () => {
  guess("bob", "wood", "Banjo");
  clue("ann", [BOB_WOOD]);
  pick("bob", "wood");
  restore();
  pick("cat");
  guess("cat", "wood", "Cobweb");
  skipToGuess();
  done("ann");
  restore();
  expect(guess("ann", "metal", "Anchor")).toBe(false);
  expect(done("bob")).toBe(true);
  expect(done("cat")).toBe(true);
  expect(match.isOver).toBe(true);
  expect(view()).toMatchObject({ score: 1, strikes: 1 });
});
