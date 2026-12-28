import type { Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { surfwords } from "./logic.ts";
import { boardWordIn, sameGuess } from "./matching.ts";
import { type Action, BOARD_COUNT, moveNumber, type View } from "./shared.ts";
import { WORDS } from "./words.ts";

const PLAYERS = ["ann", "bob", "cat"];

const env = testEnv(1);
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const turn = () => view().turn ?? "";
const place = (board: number, word = 0) =>
  act(turn(), { type: "place", move: moveNumber(view().boards), word, board });
const fill = () => {
  for (let i = 0; i < BOARD_COUNT * 2; i++) place(i % BOARD_COUNT);
};
const all = (guess: string) => Array<string>(BOARD_COUNT).fill(guess);
const finish = (player: PlayerId, guesses: string[]) => act(player, { type: "finish", guesses });

beforeEach(() => {
  match = surfwords.start(PLAYERS, env);
});

test("the words are all different and fit on a board", () => {
  expect(new Set(WORDS).size).toBe(WORDS.length);
  expect(WORDS.filter((word) => word.length > 12)).toEqual([]);
});

test("players take turns in order, and the display refills in place", () => {
  const first = PLAYERS.indexOf(turn());
  const before = view().display;
  expect(new Set(before).size).toBe(10);
  expect(place(0, 3)).toBe(true);

  const after = view();
  expect(after.boards[0]).toEqual([before[3]]);
  expect(after.lastMove).toEqual({ player: PLAYERS[first], word: before[3], board: 0 });
  expect(after.display).toHaveLength(10);
  expect(before).not.toContain(after.display[3]);
  expect(after.display.with(3, "")).toEqual(before.with(3, ""));

  for (let i = 1; i <= 3; i++) {
    expect(turn()).toBe(PLAYERS[(first + i) % 3]);
    place(0);
  }
});

test("rejects moves out of turn, out of range or in the wrong phase", () => {
  const other = PLAYERS.find((id) => id !== turn()) ?? "";
  expect(act(other, { type: "place", move: 0, word: 0, board: 0 })).toBe(false);
  expect(place(0, 10)).toBe(false);
  expect(place(BOARD_COUNT)).toBe(false);
  expect(place(-1)).toBe(false);
  expect(finish(turn(), all("early"))).toBe(false);

  match = surfwords.start(["ann", "bob"], env);
  place(0);
  place(0);
  // It is this player's turn again, but the tap was meant for an earlier one.
  expect(act(turn(), { type: "place", move: 0, word: 0, board: 0 })).toBe(false);

  fill();
  expect(view().phase).toBe("guess");
  expect(act("ann", { type: "place", move: 12, word: 0, board: 0 })).toBe(false);
  expect(act("ann", { type: "edit" })).toBe(false);
  expect(finish("ann", all("x").with(5, " "))).toBe(false);
  expect(finish("ann", ["x"])).toBe(false);
  expect(finish("ann", all("x".repeat(31)))).toBe(false);
});

test("guessing starts only when every board has two words", () => {
  for (let i = 0; i < 30; i++) place(0);
  for (let i = 0; i < BOARD_COUNT * 2 - 3; i++) place(1 + (i % (BOARD_COUNT - 1)));
  expect(view().phase).toBe("place");
  place(BOARD_COUNT - 1);
  expect(view()).toMatchObject({ phase: "guess", turn: null, display: [], waiting: PLAYERS });
});

test("guessing starts anyway when the words run out", () => {
  for (let i = 0; i < WORDS.length; i++) expect(place(0)).toBe(true);
  expect(view().phase).toBe("guess");
  expect(view().boards[0]).toHaveLength(WORDS.length);
});

test("scores a point for each match once everyone has finished", () => {
  fill();
  finish("ann", ["The Sea", "one", "a", ...Array(3).fill("same")]);
  finish("bob", ["sea!", "two", "b", ...Array(3).fill("same")]);
  expect(view()).toMatchObject({ phase: "guess", waiting: ["cat"], result: null });
  finish("cat", ["Sea", "three", "B", ...Array(3).fill("same")]);

  expect(match.isOver).toBe(true);
  const { result } = view();
  expect(result?.boards.map(({ points }) => points)).toEqual([2, 0, 1, 2, 2, 2]);
  expect(result).toMatchObject({ score: 9, maxScore: 12 });
  expect(result?.boards[2]?.groups).toEqual([
    [
      { player: "bob", guess: "b" },
      { player: "cat", guess: "B" },
    ],
    [{ player: "ann", guess: "a" }],
  ]);
});

test("two separate pairs on a board count as two matches", () => {
  match = surfwords.start([...PLAYERS, "dan"], env);
  fill();
  for (const id of ["ann", "bob"]) finish(id, all("sea"));
  for (const id of ["cat", "dan"]) finish(id, all("sky"));
  expect(view().result).toMatchObject({ score: 12, maxScore: 18 });
});

test("ignores small differences between guesses, but no others", () => {
  for (const same of ["surf board", "Surfboard", "a surf-board", "The  SURFBOARDS!"]) {
    expect(sameGuess(same, "surfboard")).toBe(true);
  }
  expect(sameGuess("Café", "cafe")).toBe(true);
  expect(sameGuess("salt & pepper", "salt and pepper")).toBe(true);
  for (const [a, b] of [
    ["the", "a"],
    ["theatre", "atre"],
    ["?", "!"],
    ["?", "sea"],
    ["🌊", "🏄"],
  ] as const) {
    expect(sameGuess(a, b)).toBe(false);
  }
});

test.each([
  "beach beaches",
  "berry berries",
  "movie movies",
  "bus buses",
  "glass glasses",
  "quiz quizzes",
  "horse horses",
  "tomato tomatoes",
  "wolf wolves",
  "knife knives",
  "wave waves waving waved",
  "swim swims swimming swam",
  "bake bakes baking baked",
  "hop hops hopping hopped",
  "hope hoping hoped",
  "fall falls falling fell",
  "eat eating eaten",
  "carry carries carried carrying",
  "surf surfs surfing surfed",
  "mouse mice",
  "woman women",
  "run running ran",
  "toe toes",
])("counts every form of a word as the same: %s", (line) => {
  const forms = line.split(" ");
  for (const a of forms)
    for (const b of forms) expect([a, b, sameGuess(a, b)]).toEqual([a, b, true]);
});

test("counts other forms within a phrase", () => {
  expect(sameGuess("ocean waves", "the ocean wave")).toBe(true);
  expect(sameGuess("fishing boats", "fish boat")).toBe(true);
  expect(sameGuess("ocean waves", "ocean")).toBe(false);
});

test.each([
  ["cap", "cape"],
  ["caps", "capes"],
  ["hop", "hope"],
  ["hopping", "hoping"],
  ["plan", "plane"],
  ["r", "ring"],
  ["k", "king"],
  ["b", "bed"],
  ["flow", "flower"],
  ["tenni", "tennis"],
  ["glas", "glass"],
  ["constructor", "toString"],
])("keeps different words apart: %s and %s", (a, b) => {
  expect(sameGuess(a, b)).toBe(false);
});

test("a guess that matches two groups joins them", () => {
  fill();
  finish("ann", all("leaf"));
  finish("bob", all("leave"));
  finish("cat", all("leaves"));
  expect(view().result?.score).toBe(12);
});

test("boards open one at a time", () => {
  expect(place(1)).toBe(false);
  expect(place(0)).toBe(true);
  expect(place(2)).toBe(false);
  expect(place(0)).toBe(true);
  expect(place(1)).toBe(true);
  expect(place(2)).toBe(true);
  expect(place(0)).toBe(true);
});

test("boards can be named while words are being placed, even as the turn passes", () => {
  place(0);
  const { phaseKey } = match;
  const draft = all("").with(0, "sea");
  place(0);
  expect(match.act("ann", phaseKey, { type: "save", guesses: draft })).toBe(true);
  expectSecret(["ann"], (state) => {
    state.guesses = { ann: all("other") };
  });
  expect(finish("ann", all("sea"))).toBe(false);
  fill();
  expect(view("ann")).toMatchObject({ phase: "guess", yourGuesses: draft, waiting: PLAYERS });
});

test("finds a board's words inside a guess", () => {
  expect(boardWordIn("Sunflower", ["moon", "sun"])).toBe("sun");
  expect(boardWordIn("the SÚN!", ["sun"])).toBe("sun");
  expect(boardWordIn("sun-kissed", ["sun"])).toBe("sun");
  expect(boardWordIn("sharp knives", ["knife"])).toBe("knife");
  expect(boardWordIn("berry", ["strawberry"])).toBeUndefined();
  // Letters from two separate words do not count.
  expect(boardWordIn("japan trip", ["ant"])).toBeUndefined();
});

test("refuses a guess that uses a word from its own board, but keeps it as a draft", () => {
  fill();
  const word = view().boards[3]?.[1] ?? "";
  const guesses = all("same").with(3, `my ${word}s`);
  expect(finish("ann", guesses)).toBe(false);
  expect(act("ann", { type: "save", guesses })).toBe(true);
  expect(finish("ann", all("same").with(4, word))).toBe(true);
});

test("drafts are kept, and a finished player can go back", () => {
  fill();
  expect(view("ann").yourGuesses).toEqual(all(""));
  const draft = all("").with(2, "sea");
  expect(act("ann", { type: "save", guesses: draft })).toBe(true);
  expect(view("ann")).toMatchObject({ yourGuesses: draft, waiting: PLAYERS });
  finish("ann", all("sea"));
  expect(act("ann", { type: "save", guesses: draft })).toBe(false);
  expect(finish("ann", all("sky"))).toBe(false);
  expect(act("ann", { type: "edit" })).toBe(true);
  expect(view("ann")).toMatchObject({ yourGuesses: all("sea"), waiting: PLAYERS });
});

/** Checks that swapping a secret changes nothing for anyone but those who may know it. */
function expectSecret(knownTo: PlayerId[], swap: (state: Record<string, unknown>) => void) {
  const saved = structuredClone(match.save());
  swap(saved.state as Record<string, unknown>);
  const other = surfwords.restore(saved, env);
  for (const viewer of [...PLAYERS, "spectator"]) {
    if (knownTo.includes(viewer)) expect(other.view(viewer)).not.toEqual(match.view(viewer));
    else expect(other.view(viewer)).toEqual(match.view(viewer));
  }
}

test("nobody can see the coming words, or others' guesses before the end", () => {
  expectSecret([], (state) => {
    state.deck = (state.deck as string[]).toReversed();
  });
  fill();
  finish("ann", all("hidden"));
  act("bob", { type: "save", guesses: all("draft") });
  expectSecret(["ann"], (state) => {
    state.guesses = { ...(state.guesses as object), ann: all("other") };
  });
  expectSecret(["bob"], (state) => {
    state.guesses = { ...(state.guesses as object), bob: all("other") };
  });
});

test("the turn passes on correctly when anyone leaves", () => {
  for (const offset of [0, 1, 2]) {
    for (let moves = 0; moves < 3; moves++) {
      match = surfwords.start(PLAYERS, env);
      for (let i = 0; i < moves; i++) place(0);
      const current = PLAYERS.indexOf(turn());
      const leaver = PLAYERS[(current + offset) % 3] ?? "";
      match.removePlayer(leaver);
      expect(turn()).toBe(PLAYERS[offset === 0 ? (current + 1) % 3 : current]);
      expect(place(0)).toBe(true);
    }
  }
});

test("does not wait for the guesses of players who leave, and ends when one is left", () => {
  fill();
  finish("ann", all("sea"));
  finish("bob", all("sea"));
  const saved = match.save();
  match.removePlayer("cat");
  expect(view().result).toMatchObject({ score: 6, maxScore: 6 });

  match = surfwords.restore(saved, env);
  match.removePlayer("ann");
  expect(view()).toMatchObject({ phase: "guess", waiting: ["cat"] });
  match.removePlayer("bob");
  expect(match.isOver).toBe(true);
  expect(view().result).toBeNull();
});

test("a saved match continues where it was", () => {
  const reload = () => {
    match = surfwords.restore(JSON.parse(JSON.stringify(match.save())), env);
  };
  place(0);
  reload();
  fill();
  act("ann", { type: "save", guesses: all("sea") });
  reload();
  expect(view("ann").yourGuesses).toEqual(all("sea"));
  for (const id of PLAYERS) finish(id, all("sea"));
  expect(view().result?.score).toBe(12);
});

test("waits for one player to place a word, then for everyone's guesses", () => {
  expect(match.awaiting).toEqual([turn()]);
  fill();
  expect(match.awaiting).toEqual(PLAYERS);
  finish("ann", all("sea"));
  expect(match.awaiting).toEqual(["bob", "cat"]);
  for (const id of ["bob", "cat"]) finish(id, all("sea"));
  expect(match.awaiting).toEqual([]);
});

test("every turn waits for someone new, which is what sends a notification", () => {
  // The room announces a turn when `awaiting` gains a player, or when `phaseKey` changes.
  for (let i = 0; i < 6; i++) {
    const before = match.awaiting;
    act("ann", { type: "save", guesses: all("sea") });
    expect(match.awaiting).toEqual(before);
    place(0);
    expect(match.awaiting).toHaveLength(1);
    expect(match.awaiting).not.toEqual(before);
  }
});
