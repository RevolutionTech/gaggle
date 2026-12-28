import type { Drawing, Match, PlayerId } from "@gaggle/game-kit";
import { testEnv } from "@gaggle/game-kit/testing";
import { beforeEach, expect, test } from "vitest";
import { playground } from "./logic.ts";
import type { Action, View } from "./shared.ts";

const PLAYERS = ["ann", "bob", "cat", "dan"];
const DRAWING: Drawing = [{ colour: 0, pen: 0, points: [1, 2, 3, 4] }];

let env: ReturnType<typeof testEnv>;
let match: Match;

const view = (viewer: PlayerId = "") => match.view(viewer) as View;
const act = (player: PlayerId, action: Action) => match.act(player, match.phaseKey, action);
const artist = () => view().artist;
const guessers = () => PLAYERS.filter((id) => id !== artist());
const word = () => view(artist()).word ?? "";
const optionOf = (title: string) => view().options?.indexOf(title) ?? -1;

beforeEach(() => {
  env = testEnv(1);
  match = playground.start(PLAYERS, env);
});

const draw = () => act(artist(), { type: "drawing", drawing: DRAWING });
const write = () => {
  for (const id of guessers()) act(id, { type: "title", title: `by ${id}` });
};

test("plays through both rounds and scores by team", () => {
  expect(view().teams.map((team) => team.length)).toEqual([2, 2]);
  const firstArtist = artist();
  draw();
  expect(view()).toMatchObject({ phase: "write", drawing: DRAWING, options: null });
  write();
  expect(view().options).toHaveLength(4);

  const [fooled, ...right] = guessers() as [string, string, string];
  const author = right[0] ?? "";
  act(fooled, { type: "vote", option: optionOf(`by ${author}`) });
  for (const id of right) act(id, { type: "vote", option: optionOf(word()) });

  expect(view().phase).toBe("reveal");
  const teamOf = (id: string) => view().teams.findIndex((team) => team.includes(id));
  const expected = [0, 0];
  for (const id of [author, ...right, firstArtist, firstArtist]) {
    expected[teamOf(id)] = (expected[teamOf(id)] ?? 0) + 1;
  }
  expect(view().scores).toEqual(expected);

  expect(act("ann", { type: "continue" })).toBe(true);
  expect(view()).toMatchObject({ round: 1, phase: "draw", drawing: null, options: null });
  expect(teamOf(artist())).not.toBe(teamOf(firstArtist));
  draw();
  write();
  for (const id of guessers()) act(id, { type: "vote", option: optionOf(word()) });
  act("ann", { type: "continue" });
  expect(match.isOver).toBe(true);
});

test("rejects actions from the wrong player, at the wrong time or for your own title", () => {
  const [guesser] = guessers() as [string];
  expect(act(guesser, { type: "drawing", drawing: DRAWING })).toBe(false);
  expect(act(artist(), { type: "title", title: "early" })).toBe(false);
  draw();
  expect(act(artist(), { type: "title", title: "mine" })).toBe(false);
  expect(act(guesser, { type: "title", title: " \u200B " })).toBe(false);
  expect(act(guesser, { type: "title", title: "first" })).toBe(true);
  expect(act(guesser, { type: "title", title: "second" })).toBe(false);
  for (const id of guessers()) act(id, { type: "title", title: `by ${id}` });
  expect(act(guesser, { type: "vote", option: optionOf("first") })).toBe(false);
  expect(act(guesser, { type: "vote", option: 99 })).toBe(false);
  expect(act(artist(), { type: "vote", option: 0 })).toBe(false);
});

test("the timer moves an unfinished game all the way to the reveal", () => {
  const expire = () => {
    env.advance((match.deadline ?? 0) - env.now() - 1);
    const { phase } = view();
    match.expire();
    expect(view().phase).toBe(phase);
    env.advance(1);
    match.expire();
  };
  expire();
  expect(view()).toMatchObject({ phase: "write", drawing: [] });
  expire();
  expect(view().phase).toBe("vote");
  expect(view().options).toHaveLength(4);
  expire();
  expect(view().phase).toBe("reveal");
  expect(match.deadline).toBeNull();
});

test("only the artist may stream, and only well-formed strokes while drawing", () => {
  const chunk = { type: "start", stroke: DRAWING[0] };
  const { phaseKey } = match;
  expect(match.checkChunk(artist(), phaseKey, chunk)).toEqual({ chunk });
  expect(match.checkChunk(guessers()[0] ?? "", phaseKey, chunk)).toBeNull();
  expect(match.checkChunk(artist(), phaseKey, { type: "extend", points: [1] })).toBeNull();
  draw();
  expect(match.checkChunk(artist(), phaseKey, chunk)).toBeNull();
  expect(match.checkChunk(artist(), match.phaseKey, chunk)).toBeNull();
});

/** Checks that swapping a secret changes nothing for anyone but those who may know it. */
function expectSecret(knownTo: PlayerId[], swap: (state: Record<string, unknown>) => void) {
  const saved = structuredClone(match.save());
  swap(saved.state as Record<string, unknown>);
  const other = playground.restore(saved, env);
  for (const viewer of [...PLAYERS, "spectator"]) {
    if (knownTo.includes(viewer)) expect(other.view(viewer)).not.toEqual(match.view(viewer));
    else expect(other.view(viewer)).toEqual(match.view(viewer));
  }
}

test("nobody but the artist can learn the word before the reveal", () => {
  const swapWord = (state: Record<string, unknown>) => {
    state.words = ["another word", "and another"];
  };
  expectSecret([artist()], swapWord);
  draw();
  expectSecret([artist()], swapWord);
  write();
  // Everyone sees the options, so what must stay hidden is which one is real.
  expectSecret([artist()], (state) => {
    state.words = [`by ${guessers()[0]}`, "and another"];
  });
});

test("titles, authors and votes stay secret until their phase ends", () => {
  draw();
  const [first, second, third] = guessers() as [string, string, string];
  act(first, { type: "title", title: "hidden" });
  expectSecret([], (state) => {
    state.titles = { [first]: "something else" };
  });
  act(second, { type: "title", title: "b" });
  act(third, { type: "title", title: "c" });
  expectSecret([second, third], (state) => {
    const swapped: Record<string, string> = { [second]: third, [third]: second };
    state.options = (state.options as { author: string }[]).map((option) => ({
      ...option,
      author: swapped[option.author] ?? option.author,
    }));
  });
  act(first, { type: "vote", option: optionOf(word()) });
  expectSecret([first], (state) => {
    state.votes = { [first]: optionOf("b") };
  });
});

test("goes on without players who leave, and ends when one is left", () => {
  const firstArtist = artist();
  match.removePlayer(firstArtist);
  expect(view()).toMatchObject({ round: 1, phase: "draw" });
  draw();
  const [a, b] = view().waiting as [string, string];
  act(a, { type: "title", title: "only one" });
  match.removePlayer(b);
  expect(view().phase).toBe("vote");
  match.removePlayer(a);
  expect(match.isOver).toBe(true);
});

test("a saved match continues where it was", () => {
  draw();
  match = playground.restore(JSON.parse(JSON.stringify(match.save())), env);
  write();
  expect(view().phase).toBe("vote");
});

test("waits for the artist, then the others, and for nobody to continue", () => {
  expect(match.awaiting).toEqual([artist()]);
  draw();
  expect(match.awaiting).toEqual(guessers());
  write();
  for (const id of guessers()) act(id, { type: "vote", option: optionOf(word()) });
  expect(view().phase).toBe("reveal");
  expect(match.awaiting).toEqual([]);
});
