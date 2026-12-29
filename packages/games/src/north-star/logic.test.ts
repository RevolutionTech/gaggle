import { isSingleWord, type Match, type PlayerId, type SavedMatch } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { northStar } from "./logic.ts";
import { placeAt } from "./placing.ts";
import {
  type Action,
  type Board,
  cluesToPlay,
  type Difficulty,
  HAND_SIZE,
  MAX_GUESSES,
  type View,
} from "./shared.ts";
import { ADJECTIVES, ALSO_CORRECT, SECRET_WORDS } from "./words.ts";

const PLAYERS = ["ann", "bob", "cat"];
/** None of these is a secret word. */
const WRONG = [
  "Mango",
  "Tank",
  "Vault",
  "Crane",
  "Globe",
  "Frisbee",
  "Earth",
  "Boat",
  "Hat",
  "Pen",
];

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const suggest = (player: PlayerId, word: string) => act(player, { type: "suggest", word });
const arrange = (board: Board, swap: string[] = [], player = "ann") =>
  act(player, { type: "arrange", board, swap });

function begin(players = PLAYERS, difficulty: Difficulty = "Easy") {
  match = northStar.start(players, env);
  expect(act("ann", { type: "guide" })).toBe(true);
  expect(act("ann", { type: "difficulty", difficulty })).toBe(true);
}

/** The board with the next adjectives from the Guide's hand in the first free slots. */
function withClues(count = cluesToPlay(view().board)): Board {
  const { board } = view();
  const words = (view(view().guide ?? "").yourHand ?? []).slice(0, count);
  const first = board.adjectives.length;
  return {
    ...board,
    adjectives: [...board.adjectives, ...words.map((word, i) => ({ word, slot: first + i }))],
  };
}
function withGuess(slot = view().board.guesses.length): Board {
  const { board } = view();
  return { ...board, guesses: [...board.guesses, slot] };
}
const clue = () => expect(arrange(withClues())).toBe(true);
const guess = (word: string) => {
  expect(suggest("bob", word)).toBe(true);
  expect(act("cat", { type: "lockIn", word })).toBe(true);
};
/** Plays on until this many wrong guesses have been made. */
function playWrong(total: number) {
  while (view().guesses.length < total) {
    if (view().phase === "clue") clue();
    else if (view().phase === "place") expect(arrange(withGuess())).toBe(true);
    else guess(WRONG[view().guesses.length] ?? "");
  }
}

beforeEach(() => begin());

test("the words are all different, and every secret word could be guessed", () => {
  const secrets = Object.values(SECRET_WORDS).flat();
  for (const words of [ADJECTIVES, secrets]) expect(new Set(words).size).toBe(words.length);
  expect(secrets.filter((word) => !isSingleWord(word))).toEqual([]);
  expect(Object.keys(ALSO_CORRECT).filter((word) => !secrets.includes(word))).toEqual([]);
});

test("anyone may be the Guide, and may change their mind until the word is drawn", () => {
  match = northStar.start(PLAYERS, env);
  expect(view()).toMatchObject({ phase: "volunteer", guide: null });
  expect(match.awaiting).toEqual([]);
  expect(act("bob", { type: "guide" })).toBe(true);
  expect(act("ann", { type: "guide" })).toBe(false);
  expect(match.awaiting).toEqual(["bob"]);
  expect(act("ann", { type: "difficulty", difficulty: "Hard" })).toBe(false);
  expect(act("ann", { type: "stepDown" })).toBe(false);
  expect(act("bob", { type: "stepDown" })).toBe(true);
  expect(act("ann", { type: "guide" })).toBe(true);
  expect(act("ann", { type: "difficulty", difficulty: "Hard" })).toBe(true);
  expect(act("ann", { type: "stepDown" })).toBe(false);
  expect(SECRET_WORDS.Hard).toContain(view("ann").secretWord);
  expect(view("bob")).toMatchObject({ phase: "clue", difficulty: "Hard", secretWord: null });
});

test("the first round has two adjectives and later rounds one, with two guesses in each", () => {
  const phases: string[] = [];
  while (!match.isOver) {
    phases.push(view().phase);
    if (view().phase === "clue") clue();
    else if (view().phase === "place") arrange(withGuess());
    else guess(WRONG[view().guesses.length] ?? "");
    expect(match.isOver || view("ann").yourHand?.length === HAND_SIZE || phases.length === 0).toBe(
      true,
    );
  }
  // The last guess is never placed.
  const round = ["clue", "guess", "place", "guess", "place"];
  expect(phases).toEqual(Array(5).fill(round).flat().slice(0, -1));
  expect(view().board.adjectives).toHaveLength(6);
  expect(view()).toMatchObject({ phase: "over", result: "lost" });
  expect(view().guesses).toHaveLength(MAX_GUESSES);
  expect(view().secretWord).toBe(view("ann").secretWord);
});

test("the Guide must play the right number of adjectives, from their hand", () => {
  const good = withClues();
  const [a, b] = good.adjectives;
  if (!a || !b) throw new Error("No cards");
  const unheld = ADJECTIVES.find((word) => !view("ann").yourHand?.includes(word)) ?? "";
  for (const adjectives of [
    [],
    [a],
    withClues(3).adjectives,
    [a, { ...a, slot: 5 }],
    [a, { ...b, slot: a.slot }],
    [a, { word: unheld, slot: 5 }],
    [a, { ...b, slot: 13 }],
    [a, { ...b, slot: 1.5 }],
  ]) {
    expect(arrange({ ...good, adjectives })).toBe(false);
  }
  expect(arrange({ ...good, guesses: [0] })).toBe(false);
  expect(arrange(good, [], "bob")).toBe(false);
  expect(arrange(good)).toBe(true);
  expect(arrange(good)).toBe(false);
});

test("the Guide may swap adjectives, which go to the bottom of the deck", () => {
  const hand = view("ann").yourHand ?? [];
  const [first = "", , third = "", fourth = ""] = hand;
  expect(arrange(withClues(), [first])).toBe(false);
  expect(arrange(withClues(), [third, third])).toBe(false);
  expect(arrange(withClues(), [third])).toBe(true);
  const next = view("ann").yourHand ?? [];
  expect(next).toHaveLength(HAND_SIZE);
  expect(next[0]).toBe(fourth);
  expect(next.slice(1).some((word) => hand.includes(word))).toBe(false);
  expect((match.save().state as { deck: string[] }).deck.at(-1)).toBe(third);
});

test("the Guide places each guess, and may move anything already on the board", () => {
  clue();
  guess("Mango");
  expect(arrange(view().board)).toBe(false);
  expect(arrange(withGuess(), [view("ann").yourHand?.[0] ?? ""])).toBe(false);
  const before = withGuess(12);
  const [a, b] = before.adjectives;
  if (!a || !b) throw new Error("No cards");
  // Cards may move, but not vanish or change.
  expect(arrange({ ...before, adjectives: [a] })).toBe(false);
  expect(arrange({ ...before, adjectives: [b, a] })).toBe(false);
  expect(arrange({ ...before, adjectives: [{ ...a, slot: 9 }, b] })).toBe(true);
  expect(view().board).toMatchObject({ adjectives: [{ slot: 9 }, { slot: 1 }], guesses: [12] });
  guess("Tank");
  expect(arrange(withGuess(12))).toBe(false);
  expect(arrange(withGuess(3))).toBe(true);
});

test("tokens join an adjective to a guess, and can be taken away again", () => {
  clue();
  guess("Mango");
  const board = withGuess();
  const adjective = board.adjectives[0]?.word ?? "";
  const link = { adjective, guess: 0 };
  expect(arrange({ ...board, links: [link, link] })).toBe(false);
  expect(arrange({ ...board, links: [{ adjective: "Nope", guess: 0 }] })).toBe(false);
  expect(arrange({ ...board, links: [{ adjective, guess: 1 }] })).toBe(false);
  expect(arrange({ ...board, links: [link] })).toBe(true);
  expect(view().board.links).toEqual([link]);
  guess("Tank");
  expect(arrange({ ...withGuess(), links: [] })).toBe(true);
  expect(view().board.links).toEqual([]);
});

test("guessers agree on a suggestion, and the Guide has no say", () => {
  clue();
  expect(match.awaiting).toEqual(["bob", "cat"]);
  expect(suggest("ann", "Mango")).toBe(false);
  expect(act("bob", { type: "lockIn", word: "Mango" })).toBe(false);
  expect(suggest("bob", "Mango")).toBe(true);
  expect(view("ann").suggestion).toEqual({ player: "bob", word: "Mango" });
  // A tap on a suggestion that has just been replaced does nothing.
  expect(suggest("cat", "Tank")).toBe(true);
  expect(act("bob", { type: "lockIn", word: "Mango" })).toBe(false);
  expect(act("ann", { type: "lockIn", word: "Tank" })).toBe(false);
  expect(act("bob", { type: "lockIn", word: "Tank" })).toBe(true);
  expect(view()).toMatchObject({ phase: "place", guesses: ["Tank"], suggestion: null });
  expect(match.awaiting).toEqual(["ann"]);
});

test("guesses are single words that have not been guessed before", () => {
  clue();
  for (const word of ["", "ice cream", "R2D2", "?", "a-", "x".repeat(21)]) {
    expect(suggest("bob", word)).toBe(false);
  }
  guess("T-shirt");
  arrange(withGuess());
  expect(suggest("bob", "tshirt")).toBe(false);
  expect(suggest("bob", " Jack-o’-lantern ")).toBe(true);
});

test("a lone guesser needs nobody to agree", () => {
  begin(["ann", "bob"]);
  clue();
  expect(suggest("bob", "Mango")).toBe(true);
  expect(view()).toMatchObject({ phase: "place", guesses: ["Mango"] });
});

test("everyone wins with the secret word, even on the last guess", () => {
  playWrong(MAX_GUESSES - 1);
  arrange(withGuess());
  expect(view().phase).toBe("guess");
  const secret = view("ann").secretWord ?? "";
  guess(secret.toUpperCase());
  expect(view()).toMatchObject({ phase: "over", result: "won", secretWord: secret });
  expect(match.isOver).toBe(true);
});

test.each([
  ["Kite", "kites", true],
  ["Rose", "rosé", true],
  ["Bush", "bushes", true],
  ["Yo-yo", "yoyo", true],
  ["Airplane", "Plane", true],
  ["Headphones", "headphone", true],
  ["Glasses", "Glass", false],
  ["Book", "Bookcase", false],
  ["Snowboard", "Snow", false],
])("for %s, “%s” is correct: %s", (word, attempt, correct) => {
  clue();
  const { playing, state } = match.save();
  const secret = { word, difficulty: "Easy" };
  match = northStar.restore({ playing, state: { ...(state as object), secret } }, env);
  guess(attempt);
  expect(view().result).toBe(correct ? "won" : null);
});

test("only the Guide can see the word and hand, before and during every phase", () => {
  const check = () => {
    const { playing, state } = match.save();
    const changed: SavedMatch = {
      playing,
      state: {
        ...(state as object),
        secret: { word: "Other", difficulty: "Easy" },
        hand: ["Other"],
        deck: ["Another"],
      },
    };
    const other = northStar.restore(changed, env);
    for (const viewer of ["bob", "cat", ""]) expect(other.view(viewer)).toEqual(view(viewer));
    expect(other.view("ann")).not.toEqual(view("ann"));
  };
  check();
  clue();
  check();
  suggest("bob", "Mango");
  check();
  act("bob", { type: "lockIn", word: "Mango" });
  check();
});

test("someone can take over from a Guide who leaves", () => {
  clue();
  guess("Mango");
  const secret = view("ann").secretWord;
  const { board } = view();
  match.removePlayer("ann");
  expect(view("bob")).toMatchObject({ phase: "volunteer", secretWord: null, yourHand: null });
  expect(act("cat", { type: "guide" })).toBe(true);
  expect(view("cat")).toMatchObject({ phase: "place", secretWord: secret, board });
  expect(arrange(withGuess(), [], "cat")).toBe(true);
  expect(suggest("bob", secret ?? "")).toBe(true);
  expect(view().result).toBe("won");
});

test("the game goes on without a guesser, but not with only one player", () => {
  clue();
  suggest("bob", "Mango");
  match.removePlayer("bob");
  expect(act("cat", { type: "lockIn", word: "Mango" })).toBe(true);
  match.removePlayer("cat");
  expect(view()).toMatchObject({ phase: "over", result: "stopped" });
  expect(match.awaiting).toEqual([]);
});

test("a saved match can be finished", () => {
  playWrong(3);
  match = northStar.restore(JSON.parse(JSON.stringify(match.save())), env);
  playWrong(MAX_GUESSES);
  expect(view().result).toBe("lost");
});

test("cards make room for one placed on top of them", () => {
  // A new card pushes others down to the nearest gap, or up when there is none below.
  expect(placeAt([2, 3, 6], 3, 2)).toEqual([3, 4, 6, 2]);
  expect(placeAt([11, 12], 2, 12)).toEqual([10, 11, 12]);
  // A card that moves passes those in its way.
  expect(placeAt([2, 3], 0, 3)).toEqual([3, 2]);
  expect(placeAt([2, 3], 1, 2)).toEqual([3, 2]);
  expect(placeAt([0, 5], 0, 5)).toEqual([5, 4]);
  expect(placeAt([4, 7], 0, 9)).toEqual([9, 7]);
  expect(placeAt([4, 7], 0, 4)).toEqual([4, 7]);
});
